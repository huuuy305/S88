const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const {
	all,
	get,
	run,
	execTransaction,
	getAllSettings,
	setSetting,
	getDbHealthStats,
} = require('../db');
const { requireStaff, sanitizeUser, getTierConfigMap } = require('../middleware/auth');
const { getEnvIntegrationStatus } = require('../config/env');
const { DEFAULT_CMS, DEFAULT_FAQS, buildCmsPayload } = require('../config/cmsDefaults');
const { getClientIp } = require('../middleware/rateLimit');
const { encryptSecret, decryptSecret } = require('../services/cryptoVault');
const { recordAuditLog, listAuditLogs } = require('../services/auditService');
const { getAffiliateLevels, getAffiliateRewardConfig } = require('../services/affiliateService');
const {
	getCurrentReviewCycle,
	getTierReviewConfig,
	runSemiAnnualTierReview,
} = require('../services/tierReviewService');
const baostarClient = require('../services/baostarClient');
const {
	syncOrders,
	getAwaitingFundingSummary,
	retryAwaitingOrder,
	processAwaitingFundingQueue,
	simulateAwaitingFundingOrder,
} = require('../services/orderService');
const {
	toVndCost,
	computeSellRate,
	computeMarkupPercent,
	computePartialRefund,
} = require('../services/pricingEngine');
const {
	applyWalletDelta,
	getEffectiveDepositBonus,
	getPaymentChannels,
} = require('../services/walletService');
const { approvePendingDeposit, rejectPendingDeposit } = require('../services/depositService');
const telegramService = require('../services/telegramService');
const { processBankTransaction } = require('./webhooks');
const {
	buildDemoCatalogForProvider,
	fetchNormalizedCatalog,
	compareAcrossAllProviders,
	switchServiceProvider,
} = require('../services/providerRouter');
const automationWorker = require('../services/automationWorker');
const providerWatchdog = require('../services/providerWatchdog');
const backupService = require('../services/backupService');
const mailService = require('../services/mailService');
const leaderboardService = require('../services/leaderboardService');
const { recordServiceChange, getProfitAnalytics } = require('../services/healthMetricsService');
const {
	VALID_SOURCE_MODES,
	sanitizeProviderForAdmin,
	getActiveProviderMap,
	computeProductStockInfo,
	syncResourceProvider,
	syncAllActiveResourceProviders,
	clearDemoResourceData,
	saveResourceProvider,
} = require('../services/resourceFulfillmentService');
const { hydrateCombo } = require('./combos');

const router = express.Router();
router.use(requireStaff);

/**
 * Deny-by-default RBAC Guard for 'support' staff accounts:
 * - 'admin' has 100% sovereignty over every route.
 * - 'support' is strictly limited to operational CSKH routes (view dashboard, view/sync orders,
 *   fulfill manual resource orders, resolve warranties, read-only customer 360° lookup).
 *   Zero access to money adjustments, deposit approvals, API keys, bank settings, backups, or exports!
 */
const SUPPORT_ALLOWLIST = [
	{ method: 'GET', pattern: /^\/stats$/ },
	{ method: 'GET', pattern: /^\/orders$/ },
	{ method: 'POST', pattern: /^\/orders\/sync-all$/ },
	{ method: 'POST', pattern: /^\/orders\/\d+\/sync$/ },
	{ method: 'GET', pattern: /^\/resources\/orders$/ },
	{ method: 'POST', pattern: /^\/resources\/orders\/\d+\/fulfill$/ },
	{ method: 'GET', pattern: /^\/resource-warranties$/ },
	{ method: 'POST', pattern: /^\/resource-warranties\/\d+\/resolve$/ },
	{ method: 'GET', pattern: /^\/users$/ },
	{ method: 'GET', pattern: /^\/users\/\d+\/profile$/ },
	{ method: 'GET', pattern: /^\/users\/\d+\/transactions$/ },
	{ method: 'GET', pattern: /^\/catalog-groups$/ },
];

router.use((req, res, next) => {
	if (req.user.role === 'admin') return next();
	const allowed = SUPPORT_ALLOWLIST.some(
		(rule) => rule.method === req.method && rule.pattern.test(req.path),
	);
	if (!allowed) {
		return res.status(403).json({
			error: 'Quyền này chỉ dành cho Quản trị viên tối cao (Admin). Tài khoản Nhân viên Hỗ trợ (Support) không được thao tác.',
		});
	}
	return next();
});

function maskSecret(key) {
	if (!key) return '';
	if (key.length <= 8) return '••••••••';
	return `${key.slice(0, 4)}••••••••${key.slice(-4)}`;
}

// 1. Admin Dashboard Stats
router.get('/stats', (_req, res) => {
	const orderTotals = get(
		`SELECT
			COUNT(*) AS total_orders,
			COALESCE(SUM(CASE WHEN status != 'Canceled' THEN charge ELSE 0 END), 0) AS total_revenue,
			COALESCE(SUM(CASE WHEN status != 'Canceled' THEN provider_cost ELSE 0 END), 0) AS total_cost,
			SUM(CASE WHEN status IN ('Pending', 'Processing', 'In progress') THEN 1 ELSE 0 END) AS active_orders,
			SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed_orders
		 FROM orders`,
	);
	const userStats = get(
		`SELECT COUNT(*) AS total_users, COALESCE(SUM(balance), 0) AS total_user_balance FROM users`,
	);
	const depositStats = get(
		`SELECT
			COALESCE(SUM(CASE WHEN status = 'approved' THEN amount ELSE 0 END), 0) AS total_approved_deposits,
			SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_deposits
		 FROM deposits`,
	);
	const openTickets = get(`SELECT COUNT(*) AS count FROM tickets WHERE status = 'open'`)?.count || 0;
	const serviceStats = get(
		`SELECT COUNT(*) AS total, SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active FROM services`,
	);
	const resourceStats = get(
		`SELECT
			(SELECT COUNT(*) FROM resource_products WHERE is_active = 1) AS active_products,
			(SELECT COUNT(*) FROM resource_stock_items WHERE status = 'available') AS available_stock,
			(SELECT COUNT(*) FROM resource_orders) AS total_orders,
			(SELECT COUNT(*) FROM resource_orders WHERE status IN ('pending', 'processing')) AS pending_manual_orders,
			(SELECT COALESCE(SUM(total_price), 0) FROM resource_orders WHERE status = 'completed') AS total_revenue,
			(SELECT COALESCE(SUM(total_cost), 0) FROM resource_orders WHERE status = 'completed') AS total_cost`,
	);

	// 7-day revenue & profit chart
	const dailyRows = all(
		`SELECT substr(created_at, 1, 10) AS day,
		        COALESCE(SUM(CASE WHEN status != 'Canceled' THEN charge ELSE 0 END), 0) AS revenue,
		        COALESCE(SUM(CASE WHEN status != 'Canceled' THEN (charge - provider_cost) ELSE 0 END), 0) AS profit,
		        COUNT(*) AS orders
		 FROM orders
		 WHERE created_at >= datetime('now', '-6 days')
		 GROUP BY substr(created_at, 1, 10)
		 ORDER BY day ASC`,
	);
	const rowMap = {};
	dailyRows.forEach((r) => {
		rowMap[r.day] = r;
	});
	const categories = [];
	const revenueSeries = [];
	const profitSeries = [];
	for (let i = 6; i >= 0; i -= 1) {
		const d = new Date(Date.now() - i * 86400000);
		const iso = d.toISOString().slice(0, 10);
		categories.push(`${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`);
		revenueSeries.push(Math.round(Number(rowMap[iso]?.revenue || 0)));
		profitSeries.push(Math.round(Number(rowMap[iso]?.profit || 0)));
	}

	const recentOrders = all(
		`SELECT o.*, u.username FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.id DESC LIMIT 8`,
	);
	const pendingDeposits = all(
		`SELECT d.*, u.username, u.full_name FROM deposits d JOIN users u ON u.id = d.user_id WHERE d.status = 'pending' ORDER BY d.id DESC LIMIT 10`,
	);
	const providersSummary = all(
		`SELECT p.id, p.name, p.api_url, p.mode, p.currency, p.last_balance, p.last_balance_currency, p.is_active,
		        CASE WHEN p.api_key != '' THEN 1 ELSE 0 END AS has_key,
		        (SELECT COUNT(*) FROM services s WHERE s.provider_id = p.id AND s.is_active = 1) AS active_services
		 FROM api_providers p
		 ORDER BY p.id ASC`,
	);
	const activeResProvMap = getActiveProviderMap();
	const lowStockResources = all(
		`SELECT p.*,
		        (SELECT COUNT(*) FROM resource_stock_items s WHERE s.product_id = p.id AND s.status = 'available') AS available_stock
		 FROM resource_products p
		 WHERE p.is_active = 1 AND COALESCE(p.delivery_type, 'instant_stock') != 'manual_fulfill'`,
	)
		.map((p) => {
			const info = computeProductStockInfo(p, activeResProvMap);
			return {
				id: p.id,
				name: p.name,
				category: p.category,
				available_stock: info.effective_stock,
				local_stock: info.local_stock,
				api_stock: info.api_stock,
				source_mode: info.source_mode,
			};
		})
		.filter((p) => p.available_stock < 8)
		.sort((a, b) => a.available_stock - b.available_stock)
		.slice(0, 8);

	const settings = getAllSettings();
	const smmRevenue = Number(orderTotals?.total_revenue || 0);
	const smmCost = Number(orderTotals?.total_cost || 0);
	const resRevenue = Number(resourceStats?.total_revenue || 0);
	const resCost = Number(resourceStats?.total_cost || 0);
	const revenue = smmRevenue + resRevenue;
	const cost = smmCost + resCost;

	const awaitingFundingSummary = getAwaitingFundingSummary();
	const awaitingFundingOrders = awaitingFundingSummary.reduce((sum, g) => sum + g.order_count, 0);

	return res.json({
		stats: {
			total_orders: Number(orderTotals?.total_orders || 0) + Number(resourceStats?.total_orders || 0),
			smm_orders: Number(orderTotals?.total_orders || 0),
			smm_revenue: smmRevenue,
			resource_orders: Number(resourceStats?.total_orders || 0),
			resource_products: Number(resourceStats?.active_products || 0),
			resource_stock: Number(resourceStats?.available_stock || 0),
			resource_revenue: resRevenue,
			resource_cost: resCost,
			resource_profit: Math.max(0, resRevenue - resCost),
			pending_manual_resources: Number(resourceStats?.pending_manual_orders || 0),
			active_orders: Number(orderTotals?.active_orders || 0),
			awaiting_funding_orders: awaitingFundingOrders,
			completed_orders: Number(orderTotals?.completed_orders || 0),
			total_revenue: revenue,
			total_cost: cost,
			estimated_profit: Math.max(0, revenue - cost),
			total_users: Number(userStats?.total_users || 0),
			total_user_balance: Number(userStats?.total_user_balance || 0),
			total_approved_deposits: Number(depositStats?.total_approved_deposits || 0),
			pending_deposits: Number(depositStats?.pending_deposits || 0),
			open_tickets: Number(openTickets),
			total_services: Number(serviceStats?.total || 0),
			active_services: Number(serviceStats?.active || 0),
			provider_count: providersSummary.length,
			provider_mode: providersSummary.some((p) => p.mode === 'live' && p.has_key)
				? 'live'
				: settings.provider_mode === 'live' && settings.provider_api_key
				? 'live'
				: 'demo',
			has_provider_key: providersSummary.some((p) => p.has_key) || !!settings.provider_api_key,
		},
		chart: {
			categories,
			revenue: revenueSeries,
			profit: profitSeries,
		},
		providers_summary: providersSummary,
		awaiting_funding_summary: awaitingFundingSummary,
		low_stock_resources: lowStockResources,
		recent_orders: recentOrders,
		pending_deposits: pendingDeposits,
	});
});

// 1B. CMS Content, Branding, Contact & Tiers Settings
router.get('/cms', (_req, res) => {
	const s = getAllSettings();
	const cmsData = buildCmsPayload(s);
	return res.json({
		cms: {
			...cmsData,
			modules: {
				resources: s.module_resources !== '0',
				combos: s.module_combos !== '0',
				vip: s.module_vip !== '0',
				tools: s.module_tools !== '0',
				updates: s.module_updates !== '0',
				checkin: s.checkin_enabled === '1',
				leaderboard: s.module_leaderboard !== '0',
				usdt: s.usdt_enabled === '1',
				show_demo_login: s.show_demo_login !== '0',
				affiliate_withdraw: s.affiliate_withdraw_enabled !== '0',
				affiliate_rewards: s.affiliate_rewards_enabled !== '0',
			},
			tiers: Object.values(getTierConfigMap()),
			tier_review: {
				...getTierReviewConfig(s),
				current_cycle: getCurrentReviewCycle(),
			},
		},
		defaults: {
			terms_content: DEFAULT_CMS.terms_content,
			faqs: DEFAULT_FAQS,
		},
	});
});

router.put('/cms', (req, res) => {
	const textKeys = [
		'site_name',
		'site_domain',
		'site_tagline',
		'login_slogan',
		'hero_badge',
		'hero_title',
		'hero_highlight',
		'hero_description',
		'hero_slide2_badge',
		'hero_slide2_title',
		'hero_slide2_desc',
		'hero_slide3_badge',
		'hero_slide3_title',
		'hero_slide3_desc',
		'hero_image',
		'landing_years_exp',
		'promo_section_title',
		'promo_section_desc',
		'terms_content',
		'footer_text',
		'legal_disclaimer',
		'order_notice',
		'deposit_notice',
		'support_zalo',
		'support_telegram',
		'support_facebook',
		'support_hotline',
		'support_hours',
	];

	execTransaction(() => {
		const validBrandSeasons = new Set(['default', 'noel', 'tet', 'trungthu']);
		textKeys.forEach((k) => {
			if (req.body[k] !== undefined) {
				setSetting(k, String(req.body[k]), { skipSave: true });
			}
		});
		if (Array.isArray(req.body.faqs)) {
			const cleanFaqs = req.body.faqs
				.map((item) => ({
					q: String(item?.q || '').trim(),
					a: String(item?.a || '').trim(),
				}))
				.filter((item) => item.q && item.a);
			setSetting('faqs_json', JSON.stringify(cleanFaqs), { skipSave: true });
		}
		if (req.body.brand_season !== undefined) {
			const cleanSeason = String(req.body.brand_season || 'default').trim().toLowerCase();
			setSetting(
				'brand_season',
				validBrandSeasons.has(cleanSeason) ? cleanSeason : 'default',
				{ skipSave: true },
			);
		}
		if (Array.isArray(req.body.tiers) && req.body.tiers.length > 0) {
			const sanitizedTiers = req.body.tiers.map((t) => ({
				key: String(t.key),
				label: String(t.label || t.key),
				discountPercent: Math.max(0, Math.min(80, Number(t.discountPercent || 0))),
				minDeposit: Math.max(0, Number(t.minDeposit || 0)),
				color: String(t.color || 'primary'),
			}));
			setSetting('tiers_json', JSON.stringify(sanitizedTiers), { skipSave: true });
		}
		if (req.body.tier_review && typeof req.body.tier_review === 'object') {
			if (req.body.tier_review.enabled !== undefined) {
				setSetting('tier_review_enabled', req.body.tier_review.enabled ? '1' : '0', {
					skipSave: true,
				});
			}
			if (req.body.tier_review.keep_ratio_percent !== undefined) {
				setSetting(
					'tier_review_keep_ratio_percent',
					String(
						Math.max(
							5,
							Math.min(100, Math.round(Number(req.body.tier_review.keep_ratio_percent ?? 20))),
						),
					),
					{ skipSave: true },
				);
			}
		}
		if (req.body.modules && typeof req.body.modules === 'object') {
			const m = req.body.modules;
			const flagMap = {
				resources: 'module_resources',
				combos: 'module_combos',
				vip: 'module_vip',
				tools: 'module_tools',
				updates: 'module_updates',
				checkin: 'checkin_enabled',
				leaderboard: 'module_leaderboard',
				usdt: 'usdt_enabled',
				show_demo_login: 'show_demo_login',
				affiliate_withdraw: 'affiliate_withdraw_enabled',
				affiliate_rewards: 'affiliate_rewards_enabled',
			};
			Object.entries(flagMap).forEach(([prop, dbKey]) => {
				if (m[prop] !== undefined) {
					setSetting(dbKey, m[prop] ? '1' : '0', { skipSave: true });
				}
			});
		}
	});

	return res.json({ message: 'Đã lưu toàn bộ nội dung hiển thị web, liên hệ & cấp bậc thành công!' });
});

// 2. Provider (Baostar API V2) & System Settings
router.get('/provider', (_req, res) => {
	const s = getAllSettings();
	return res.json({
		settings: {
			site_name: s.site_name || 'S88 Social Media',
			site_tagline: s.site_tagline || '',
			provider_api_url: s.provider_api_url || 'https://smm.baostar.net/api/v2',
			provider_api_key_masked: maskSecret(s.provider_api_key || ''),
			has_provider_key: !!(s.provider_api_key || ''),
			provider_mode: s.provider_mode || 'demo',
			provider_currency: s.provider_currency || 'VND',
			usd_to_vnd: Number(s.usd_to_vnd || 27000),
			default_markup_percent: Number(s.default_markup_percent || 25),
			bank_id: s.bank_id || 'VCB',
			bank_name: s.bank_name || 'Vietcombank',
			bank_account_no: s.bank_account_no || '',
			bank_account_name: s.bank_account_name || '',
			payment_channels: getPaymentChannels(s),
			deposit_prefix: s.deposit_prefix ?? 'S88',
			deposit_bonus_percent: Number(s.deposit_bonus_percent || 0),
			deposit_bonus_start: s.deposit_bonus_start || '',
			deposit_bonus_end: s.deposit_bonus_end || '',
			deposit_bonus_label: s.deposit_bonus_label || '',
			deposit_bonus_promo: getEffectiveDepositBonus(s),
			deposit_min_amount: Number(s.deposit_min_amount || 10000),
			support_zalo: s.support_zalo || '',
			support_telegram: s.support_telegram || '',
			support_facebook: s.support_facebook || '',
			support_hours: s.support_hours || '',
		},
	});
});

router.put('/provider', (req, res) => {
	const allowedKeys = [
		'site_name',
		'site_tagline',
		'provider_api_url',
		'provider_mode',
		'provider_currency',
		'usd_to_vnd',
		'default_markup_percent',
		'bank_id',
		'bank_name',
		'bank_account_no',
		'bank_account_name',
		'deposit_prefix',
		'deposit_bonus_percent',
		'deposit_bonus_start',
		'deposit_bonus_end',
		'deposit_bonus_label',
		'deposit_min_amount',
		'support_zalo',
		'support_telegram',
		'support_facebook',
		'support_hours',
	];

	execTransaction(() => {
		allowedKeys.forEach((k) => {
			if (req.body[k] !== undefined) {
				setSetting(k, req.body[k], { skipSave: true });
			}
		});
		if (Array.isArray(req.body.payment_channels)) {
			const cleanChannels = req.body.payment_channels
				.map((ch, idx) => {
					const type = String(ch?.type || '').toLowerCase() === 'momo' ? 'momo' : 'bank';
					const bankId =
						type === 'momo'
							? 'MOMO'
							: String(ch?.bank_id || 'VCB')
									.trim()
									.toUpperCase();
					return {
						id: String(ch?.id || `ch_${Date.now()}_${idx + 1}`).trim(),
						type,
						bank_id: bankId,
						bank_name: String(
							ch?.bank_name || (type === 'momo' ? 'Ví MoMo' : bankId),
						).trim(),
						account_no: String(ch?.account_no || '').trim(),
						account_name: String(ch?.account_name || '').trim(),
						note: String(ch?.note || '').trim(),
						qr_image_url: String(ch?.qr_image_url || '').trim(),
						is_active: ch?.is_active !== false && ch?.is_active !== 0,
					};
				})
				.filter((ch) => ch.bank_id);
			setSetting('payment_channels_json', JSON.stringify(cleanChannels), { skipSave: true });
			// Keep legacy single bank_* settings synced with the first active bank channel (or first channel)
			const primaryBank =
				cleanChannels.find((c) => c.type === 'bank' && c.is_active && c.account_no) ||
				cleanChannels.find((c) => c.is_active && c.account_no) ||
				cleanChannels[0];
			if (primaryBank) {
				setSetting('bank_id', primaryBank.bank_id, { skipSave: true });
				setSetting('bank_name', primaryBank.bank_name, { skipSave: true });
				setSetting('bank_account_no', primaryBank.account_no, { skipSave: true });
				setSetting('bank_account_name', primaryBank.account_name, { skipSave: true });
			}
		}
		if (typeof req.body.provider_api_key === 'string' && req.body.provider_api_key.trim() !== '') {
			setSetting('provider_api_key', req.body.provider_api_key.trim(), { skipSave: true });
		}
		if (req.body.clear_provider_key === true) {
			setSetting('provider_api_key', '', { skipSave: true });
			setSetting('provider_mode', 'demo', { skipSave: true });
		}
	});

	return res.json({ message: 'Đã lưu cấu hình hệ thống & kết nối API thành công!' });
});

router.post('/provider/test', async (_req, res) => {
	try {
		const s = getAllSettings();
		if (!s.provider_api_key) {
			return res.json({
				mode: 'demo',
				balance: '15000000',
				currency: 'VND',
				message: 'Đang chạy ở chế độ Demo (chưa nhập API Key Baostar thật).',
			});
		}
		const balanceRes = await baostarClient.getBalance(s.provider_api_url, s.provider_api_key);
		return res.json({
			mode: 'live',
			balance: balanceRes.balance,
			currency: balanceRes.currency || s.provider_currency || 'VND',
			message: 'Kết nối API nguồn smm.baostar.net thành công!',
		});
	} catch (err) {
		return res.status(502).json({ error: `Lỗi kết nối API nguồn: ${err.message}` });
	}
});

router.post('/provider/sync', async (req, res) => {
	try {
		const s = getAllSettings();
		const markupPercent = Number(req.body.markup_percent ?? s.default_markup_percent ?? 25);
		const usdToVnd = Number(req.body.usd_to_vnd ?? s.usd_to_vnd ?? 27000);
		const sourceCurrency = String(req.body.provider_currency || s.provider_currency || 'VND').toUpperCase();

		if (!s.provider_api_key) {
			return res.status(400).json({
				error: 'Chưa cấu hình API Key nguồn smm.baostar.net. Vui lòng nhập API Key và bấm Lưu trước khi đồng bộ thật.',
			});
		}

		const remoteServices = await baostarClient.getServices(s.provider_api_url, s.provider_api_key);
		let created = 0;
		let updated = 0;

		execTransaction(() => {
			remoteServices.forEach((item, idx) => {
				const providerServiceId = String(item.service);
				const name = String(item.name || `Service #${providerServiceId}`);
				const category = String(item.category || 'Dịch vụ khác');
				const platform = baostarClient.detectPlatform(category, name);
				const rawRate = Number(item.rate || 0);
				const providerRateVnd = toVndCost(rawRate, sourceCurrency, usdToVnd);
				const sellRateVnd = computeSellRate(providerRateVnd, markupPercent);
				const minQty = Number(item.min || 100);
				const maxQty = Number(item.max || 50000);
				const refill = item.refill ? 1 : 0;
				const cancel = item.cancel ? 1 : 0;
				const desc = String(item.desc || item.description || '');
				const type = String(item.type || 'Default');

				const existing = get('SELECT id FROM services WHERE provider_service_id = ?', [
					providerServiceId,
				]);
				if (existing) {
					run(
						`UPDATE services
						 SET platform = ?, category = ?, name = ?, description = CASE WHEN ? != '' THEN ? ELSE description END,
						     type = ?, provider_rate = ?, sell_rate = ?, markup_percent = ?,
						     min_qty = ?, max_qty = ?, refill = ?, cancel = ?, updated_at = datetime('now')
						 WHERE id = ?`,
						[
							platform,
							category,
							name,
							desc,
							desc,
							type,
							providerRateVnd,
							sellRateVnd,
							markupPercent,
							minQty,
							maxQty,
							refill,
							cancel,
							existing.id,
						],
						{ skipSave: true },
					);
					updated += 1;
				} else {
					run(
						`INSERT INTO services (provider_id, remote_service_id, provider_service_id, platform, category, name, description, type, provider_rate, sell_rate, markup_percent, min_qty, max_qty, refill, cancel, is_active, sort_order)
						 VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
						[
							providerServiceId,
							providerServiceId,
							platform,
							category,
							name,
							desc,
							type,
							providerRateVnd,
							sellRateVnd,
							markupPercent,
							minQty,
							maxQty,
							refill,
							cancel,
							idx + 1,
						],
						{ skipSave: true },
					);
					created += 1;
				}
			});
		});

		return res.json({
			total: remoteServices.length,
			created,
			updated,
			message: `Đồng bộ thành công ${remoteServices.length} dịch vụ từ Baostar (Thêm mới: ${created}, Cập nhật: ${updated})!`,
		});
	} catch (err) {
		return res.status(502).json({ error: `Đồng bộ thất bại: ${err.message}` });
	}
});

// 2B. Multi-Provider SMM API Manager (Add unlimited external cheap SMM sources & cherry-pick services)
function sanitizeProvider(p) {
	const plainKey = decryptSecret(p.api_key || '');
	return {
		id: p.id,
		name: p.name,
		api_url: p.api_url,
		api_key_masked: maskSecret(plainKey),
		has_key: !!plainKey,
		mode: p.mode || 'demo',
		currency: p.currency || 'VND',
		exchange_rate: Number(p.exchange_rate || 27000),
		default_markup: Number(p.default_markup || 25),
		last_balance: Number(p.last_balance || 0),
		last_balance_currency: p.last_balance_currency || p.currency || 'VND',
		last_synced_at: p.last_synced_at || '',
		note: p.note || '',
		is_active: !!p.is_active,
		health_status: p.health_status || 'unknown',
		last_latency_ms: Number(p.last_latency_ms || 0),
		consecutive_failures: Number(p.consecutive_failures || 0),
		last_health_check_at: p.last_health_check_at || '',
		last_health_error: p.last_health_error || '',
		service_count: Number(p.service_count || 0),
		order_count: Number(p.order_count || 0),
		created_at: p.created_at,
	};
}

// 2C. Background Automation Worker Controls (Auto-sync live orders & auto-refund)
router.get('/automation', (_req, res) => {
	return res.json({ automation: automationWorker.getWorkerStatus() });
});

router.put('/automation', (req, res) => {
	const status = automationWorker.updateWorkerConfig({
		enabled: req.body.enabled,
		intervalSec: req.body.interval_sec,
	});
	return res.json({
		automation: status,
		message: status.enabled
			? `Đã bật tự động đồng bộ đơn mỗi ${status.interval_sec} giây!`
			: 'Đã tạm dừng đồng bộ đơn tự động.',
	});
});

router.post('/automation/run-now', async (req, res) => {
	const includeDemo = Boolean(req.body?.include_demo);
	const result = await automationWorker.runSyncCycle({ includeDemo });
	return res.json({
		result,
		automation: automationWorker.getWorkerStatus(),
		message: result.skipped
			? 'Hệ thống đang chạy một vòng đồng bộ khác, vui lòng đợi vài giây.'
			: `Đã kiểm tra ${result.checked || 0} đơn và cập nhật ${result.updatedCount || 0} đơn hàng!`,
	});
});

// 2C-bis. Auto-Guard Provider Health Watchdog & Real-Time Circuit Breaker Controls
router.get('/watchdog', (_req, res) => {
	return res.json({ watchdog: providerWatchdog.getWatchdogStatus() });
});

router.put('/watchdog', (req, res) => {
	const status = providerWatchdog.updateWatchdogConfig({
		enabled: req.body.enabled,
		interval_sec: req.body.interval_sec,
		fail_threshold: req.body.fail_threshold,
		slow_ms: req.body.slow_ms,
		auto_recover: req.body.auto_recover,
		funding_queue_enabled: req.body.funding_queue_enabled,
		order_breaker_threshold: req.body.order_breaker_threshold,
		min_balance_vnd: req.body.min_balance_vnd,
	});
	return res.json({
		watchdog: status,
		message: status.enabled
			? `Đã bật Auto-Guard giám sát API mỗi ${Math.round(status.interval_sec / 60)} phút (tự chuyển Bảo trì & tự mở lại)!`
			: 'Đã tạm dừng Auto-Guard giám sát API tự động.',
	});
});

router.post('/watchdog/run-now', async (req, res) => {
	try {
		const providerId = req.body?.provider_id ? Number(req.body.provider_id) : null;
		const result = await providerWatchdog.runWatchdogCycle({ providerId });
		return res.json({
			result,
			watchdog: providerWatchdog.getWatchdogStatus(),
			message: result.skipped
				? result.reason
				: result.checked === 0
				? 'Chưa có nguồn API nào đang bật chế độ LIVE có API Key (bạn có thể dùng nút Mô phỏng để test ngay!).'
				: `Đã kiểm tra ${result.checked} nguồn LIVE: tự khóa bảo trì ${result.maintained} gói, tự mở lại ${result.recovered} gói!`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

router.post('/watchdog/simulate', (req, res) => {
	try {
		const providerId = Number(req.body?.provider_id);
		const targetState = String(req.body?.state || '').trim();
		const result = providerWatchdog.simulateProviderIncident(providerId, targetState);
		return res.json({
			result,
			watchdog: providerWatchdog.getWatchdogStatus(),
			message: result.message,
		});
	} catch (err) {
		return res.status(err.status || 400).json({ error: err.message });
	}
});

// 2D. Cross-Provider Best-Price Comparison across ALL active API providers
router.post('/providers/compare-prices', async (req, res) => {
	try {
		const result = await compareAcrossAllProviders({
			platform: req.body.platform || 'all',
			keyword: req.body.keyword || '',
			refillOnly: Boolean(req.body.refill_only),
			markupPercent: Number(req.body.markup_percent ?? 25),
			limit: Number(req.body.limit || 200),
		});
		return res.json(result);
	} catch (err) {
		return res.status(500).json({ error: `Lỗi so sánh giá đa nguồn: ${err.message}` });
	}
});

// 1-click Switch an existing S88 service to a cheaper provider
router.post('/services/:id/switch-provider', (req, res) => {
	try {
		const updated = switchServiceProvider({
			serviceId: Number(req.params.id),
			providerId: Number(req.body.provider_id),
			remoteServiceId: req.body.remote_service_id,
			costVnd: req.body.cost_vnd,
			recalculateSellRate: Boolean(req.body.recalculate_sell_rate),
		});
		return res.json({
			service: updated,
			message: `Đã chuyển dịch vụ #${updated.provider_service_id} sang nguồn "${updated.provider_name}" thành công!`,
		});
	} catch (err) {
		return res.status(err.status || 400).json({ error: err.message });
	}
});

// 2E. Integrations: Bank Webhook (SePay / Casso), Telegram Bot Alerts & Affiliate Commission
router.get('/integrations', (_req, res) => {
	const s = getAllSettings();
	return res.json({
		integrations: {
			webhook_provider: s.webhook_provider || 'sepay',
			webhook_secret: s.webhook_secret || '',
			webhook_enabled: s.webhook_enabled === '1',
			deposit_prefix: s.deposit_prefix || 'S88',
			telegram_bot_token_masked: maskSecret(s.telegram_bot_token || ''),
			has_telegram_token: Boolean(s.telegram_bot_token),
			telegram_chat_id: s.telegram_chat_id || '',
			telegram_promo_chat_id: s.telegram_promo_chat_id || '',
			telegram_promo_cta_url: s.telegram_promo_cta_url || '',
			telegram_notify_deposit: s.telegram_notify_deposit === '1',
			telegram_notify_order: s.telegram_notify_order === '1',
			telegram_notify_ticket: s.telegram_notify_ticket === '1',
			telegram_notify_error: s.telegram_notify_error === '1',
			affiliate_enabled: s.affiliate_enabled === '1',
			affiliate_percent: Number(s.affiliate_percent || 5),
			affiliate_levels: getAffiliateLevels(),
			usdt_enabled: s.usdt_enabled === '1',
			usdt_wallet_trc20: s.usdt_wallet_trc20 || '',
			usdt_wallet_bep20: s.usdt_wallet_bep20 || '',
			usdt_rate_vnd: Number(s.usdt_rate_vnd || 25500),
			usdt_rate_mode: s.usdt_rate_mode || 'auto_spread',
			usdt_rate_spread_vnd:
				s.usdt_rate_spread_vnd !== undefined && String(s.usdt_rate_spread_vnd).trim() !== ''
					? Number(s.usdt_rate_spread_vnd)
					: -300,
			usdt_bonus_percent:
				s.usdt_bonus_percent !== undefined && String(s.usdt_bonus_percent).trim() !== ''
					? Number(s.usdt_bonus_percent)
					: 0,
			usdt_min_amount: Number(s.usdt_min_amount || 5),
			checkin_enabled: s.checkin_enabled === '1',
			checkin_rewards: s.checkin_rewards || '100,100,100,100,100,100,100',
			vip_discount_percent: Number(s.vip_discount_percent ?? 10),
			child_panel_price_monthly: Number(s.child_panel_price_monthly || 299000),
			child_panel_nameservers: s.child_panel_nameservers || 'ns1.s88cloud.vn\nns2.s88cloud.vn',
		},
	});
});

router.put('/integrations', (req, res) => {
	const b = req.body || {};
	execTransaction(() => {
		if (b.webhook_provider !== undefined) {
			setSetting('webhook_provider', String(b.webhook_provider), { skipSave: true });
		}
		if (b.webhook_enabled !== undefined) {
			setSetting('webhook_enabled', b.webhook_enabled ? '1' : '0', { skipSave: true });
		}
		if (b.regenerate_webhook_secret === true) {
			setSetting('webhook_secret', `s88_wh_${crypto.randomBytes(12).toString('hex')}`, {
				skipSave: true,
			});
		} else if (typeof b.webhook_secret === 'string' && b.webhook_secret.trim()) {
			setSetting('webhook_secret', b.webhook_secret.trim(), { skipSave: true });
		}
		if (typeof b.telegram_bot_token === 'string' && b.telegram_bot_token.trim()) {
			setSetting('telegram_bot_token', b.telegram_bot_token.trim(), { skipSave: true });
		}
		if (b.clear_telegram_token === true) {
			setSetting('telegram_bot_token', '', { skipSave: true });
		}
		if (b.telegram_chat_id !== undefined) {
			setSetting('telegram_chat_id', String(b.telegram_chat_id).trim(), { skipSave: true });
		}
		if (b.telegram_promo_chat_id !== undefined) {
			setSetting('telegram_promo_chat_id', String(b.telegram_promo_chat_id).trim(), { skipSave: true });
		}
		if (b.telegram_promo_cta_url !== undefined) {
			setSetting('telegram_promo_cta_url', String(b.telegram_promo_cta_url).trim(), { skipSave: true });
		}
		['telegram_notify_deposit', 'telegram_notify_order', 'telegram_notify_ticket', 'telegram_notify_error'].forEach(
			(k) => {
				if (b[k] !== undefined) setSetting(k, b[k] ? '1' : '0', { skipSave: true });
			},
		);
		if (b.affiliate_enabled !== undefined) {
			setSetting('affiliate_enabled', b.affiliate_enabled ? '1' : '0', { skipSave: true });
		}
		if (b.affiliate_percent !== undefined && Number.isFinite(Number(b.affiliate_percent))) {
			const pct = Math.max(0, Math.min(50, Number(b.affiliate_percent)));
			setSetting('affiliate_percent', String(pct), { skipSave: true });
		}
		if (Array.isArray(b.affiliate_levels) && b.affiliate_levels.length >= 2) {
			const sanitized = b.affiliate_levels.slice(0, 10).map((lv, idx) => ({
				level: idx + 1,
				key: String(lv.key || `lv${idx + 1}`).trim() || `lv${idx + 1}`,
				name: String(lv.name || `Cấp ${idx + 1}`).trim() || `Cấp ${idx + 1}`,
				percent: Math.max(0, Math.min(40, Number(lv.percent || 0))),
				min_active_refs: idx === 0 ? 0 : Math.max(0, Math.round(Number(lv.min_active_refs || 0))),
				min_f1_deposited: idx === 0 ? 0 : Math.max(0, Math.round(Number(lv.min_f1_deposited || 0))),
				badge_color: String(lv.badge_color || 'primary'),
			}));
			setSetting('affiliate_levels_json', JSON.stringify(sanitized), { skipSave: true });
		}
		// USDT Crypto, Daily Check-in & Child Panel settings
		if (b.usdt_enabled !== undefined) {
			setSetting('usdt_enabled', b.usdt_enabled ? '1' : '0', { skipSave: true });
		}
		if (b.usdt_wallet_trc20 !== undefined) {
			setSetting('usdt_wallet_trc20', String(b.usdt_wallet_trc20).trim(), { skipSave: true });
		}
		if (b.usdt_wallet_bep20 !== undefined) {
			setSetting('usdt_wallet_bep20', String(b.usdt_wallet_bep20).trim(), { skipSave: true });
		}
		if (b.usdt_rate_vnd !== undefined && Number(b.usdt_rate_vnd) > 0) {
			setSetting('usdt_rate_vnd', String(Math.round(Number(b.usdt_rate_vnd))), { skipSave: true });
		}
		if (
			b.usdt_rate_mode !== undefined &&
			['auto_spread', 'highest_plus', 'auto_mid', 'manual'].includes(String(b.usdt_rate_mode))
		) {
			setSetting('usdt_rate_mode', String(b.usdt_rate_mode), { skipSave: true });
		}
		if (b.usdt_rate_spread_vnd !== undefined && Number.isFinite(Number(b.usdt_rate_spread_vnd))) {
			const clamped = Math.max(-5000, Math.min(5000, Math.round(Number(b.usdt_rate_spread_vnd))));
			setSetting('usdt_rate_spread_vnd', String(clamped), { skipSave: true });
		}
		if (b.usdt_bonus_percent !== undefined && Number.isFinite(Number(b.usdt_bonus_percent))) {
			setSetting('usdt_bonus_percent', String(Math.max(0, Math.min(50, Number(b.usdt_bonus_percent)))), {
				skipSave: true,
			});
		}
		if (b.usdt_min_amount !== undefined && Number(b.usdt_min_amount) > 0) {
			setSetting('usdt_min_amount', String(Number(b.usdt_min_amount)), { skipSave: true });
		}
		if (b.checkin_enabled !== undefined) {
			setSetting('checkin_enabled', b.checkin_enabled ? '1' : '0', { skipSave: true });
		}
		if (b.checkin_rewards !== undefined && String(b.checkin_rewards).trim()) {
			setSetting('checkin_rewards', String(b.checkin_rewards).trim(), { skipSave: true });
		}
		if (b.vip_discount_percent !== undefined && Number.isFinite(Number(b.vip_discount_percent))) {
			setSetting(
				'vip_discount_percent',
				String(Math.max(0, Math.min(50, Number(b.vip_discount_percent)))),
				{ skipSave: true },
			);
		}
		if (b.child_panel_price_monthly !== undefined && Number(b.child_panel_price_monthly) > 0) {
			setSetting('child_panel_price_monthly', String(Math.round(Number(b.child_panel_price_monthly))), {
				skipSave: true,
			});
		}
		if (b.child_panel_nameservers !== undefined) {
			setSetting('child_panel_nameservers', String(b.child_panel_nameservers).trim(), {
				skipSave: true,
			});
		}
	});
	const s = getAllSettings();
	return res.json({
		webhook_secret: s.webhook_secret,
		message: 'Đã lưu cấu hình Webhook SePay/Casso, Bot Telegram & Hoa hồng giới thiệu!',
	});
});

router.post('/integrations/test-telegram', async (req, res) => {
	try {
		const out = await telegramService.sendTelegramMessage(
			`✅ <b>Kết nối Bot Telegram S88 Social Media thành công!</b>\nThời gian: ${new Date().toLocaleString(
				'vi-VN',
			)}\nHệ thống đã sẵn sàng nhận lệnh /sodu, /baocao, /thieuvon, /backup và cảnh báo tức thì.`,
			{
				botToken: req.body?.telegram_bot_token || undefined,
				chatId: req.body?.telegram_chat_id || undefined,
			},
		);
		if (!out.sent) {
			return res.status(400).json({ error: out.reason });
		}
		return res.json({ message: 'Đã gửi tin nhắn thử nghiệm về Telegram thành công!' });
	} catch (err) {
		return res.status(502).json({ error: `Lỗi gửi Telegram: ${err.message}` });
	}
});

router.post('/integrations/broadcast-promo', async (req, res) => {
	try {
		const title = String(req.body?.title || '').trim();
		const content = String(req.body?.content || '').trim();
		const badge = String(req.body?.badge || 'ƯU ĐÃI S88').trim();
		const promoCode = String(req.body?.promo_code || '').trim().toUpperCase();
		const ctaUrl = String(req.body?.cta_url || '').trim();
		const chatIdOverride = String(req.body?.telegram_promo_chat_id || '').trim();

		if (!title || !content) {
			return res.status(400).json({ error: 'Vui lòng nhập đầy đủ Tiêu đề và Nội dung tin khuyến mãi.' });
		}
		const out = await telegramService.sendPromoBroadcast({
			title,
			content,
			badge,
			promoCode,
			ctaUrl,
			chatIdOverride,
		});
		if (!out.sent) {
			return res.status(400).json({ error: out.reason || 'Không gửi được tin vào Kênh khách hàng.' });
		}
		return res.json({
			ok: true,
			message_id: out.message_id,
			message: 'Đã đăng tin khuyến mãi lên Kênh Telegram Khách hàng thành công!',
		});
	} catch (err) {
		return res.status(400).json({
			error: `Chưa đăng được vào Kênh/Nhóm khách: ${err.message} (Hãy kiểm tra đã thêm Bot làm Quản trị viên của Kênh/Nhóm và nhập đúng @username hoặc ID -100...)`,
		});
	}
});

router.post('/integrations/test-webhook', (req, res) => {
	try {
		const username = String(req.body.username || 'demo').trim();
		const amount = Math.round(Number(req.body.amount || 50000));
		const settings = getAllSettings();
		const prefix = (settings.deposit_prefix || 'S88').trim().toUpperCase();
		const txId = `SIM-${Date.now().toString().slice(-7)}`;
		const result = processBankTransaction({
			txId,
			amount,
			content: `MBVCB.9988.${prefix} ${username.toUpperCase()}.CT TU APP`,
			bankName: settings.bank_name || 'MB Bank (Mô phỏng)',
			source: 'SePay Test Simulator',
		});
		if (!result.ok) {
			return res.status(400).json({ error: result.reason || 'Mô phỏng thất bại', result });
		}
		return res.json({
			result,
			message: `Mô phỏng Webhook thành công! Đã tự cộng +${result.amount.toLocaleString(
				'vi-VN',
			)} đ cho @${result.username}${
				result.affiliate
					? ` & thưởng hoa hồng +${result.affiliate.commissionAmount.toLocaleString(
							'vi-VN',
					  )} đ cho @${result.affiliate.referrerUsername}`
					: ''
			}.`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

// 2F. Vouchers & Giftcodes Management (CRUD)
router.get('/vouchers', (_req, res) => {
	const vouchers = all(
		`SELECT v.*, u.username AS assigned_username
		 FROM vouchers v
		 LEFT JOIN users u ON u.id = v.assigned_user_id
		 ORDER BY v.id DESC
		 LIMIT 200`,
	);
	return res.json({ vouchers });
});

router.post('/vouchers', (req, res) => {
	try {
		const code = String(req.body.code || '')
			.trim()
			.toUpperCase()
			.replace(/\s+/g, '');
		const type = String(req.body.type || 'order_percent');
		const allowedTypes = ['order_percent', 'order_fixed', 'wallet_gift'];
		if (!code || code.length < 3) {
			return res.status(400).json({ error: 'Mã voucher phải có ít nhất 3 ký tự.' });
		}
		if (!allowedTypes.includes(type)) {
			return res.status(400).json({ error: 'Loại mã khuyến mãi không hợp lệ.' });
		}
		const val = Number(req.body.value || 0);
		if (!Number.isFinite(val) || val <= 0) {
			return res.status(400).json({ error: 'Giá trị khuyến mãi phải lớn hơn 0.' });
		}
		const minOrder = Number.isFinite(Number(req.body.min_order))
			? Math.max(0, Math.round(Number(req.body.min_order)))
			: 0;
		const maxDiscount = Number.isFinite(Number(req.body.max_discount))
			? Math.max(0, Math.round(Number(req.body.max_discount)))
			: 0;
		const maxUses = Number.isFinite(Number(req.body.max_uses))
			? Math.max(1, Math.round(Number(req.body.max_uses)))
			: 100;

		const r = run(
			`INSERT INTO vouchers (code, type, value, min_order, max_discount, max_uses, expires_at, is_active, note)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			[
				code,
				type,
				val,
				minOrder,
				maxDiscount,
				maxUses,
				String(req.body.expires_at || '').trim(),
				req.body.is_active === false ? 0 : 1,
				String(req.body.note || '').trim(),
			],
		);
		return res.status(201).json({
			voucher: get('SELECT * FROM vouchers WHERE id = ?', [r.lastInsertRowid]),
			message: `Đã tạo mã ${code} thành công!`,
		});
	} catch (err) {
		return res.status(400).json({ error: err.message });
	}
});

router.patch('/vouchers/:id', (req, res) => {
	const id = Number(req.params.id);
	const v = get('SELECT * FROM vouchers WHERE id = ?', [id]);
	if (!v) return res.status(404).json({ error: 'Không tìm thấy mã khuyến mãi.' });
	const isActive = req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : v.is_active;
	run('UPDATE vouchers SET is_active = ? WHERE id = ?', [isActive, id]);
	return res.json({ voucher: get('SELECT * FROM vouchers WHERE id = ?', [id]) });
});

router.delete('/vouchers/:id', (req, res) => {
	const id = Number(req.params.id);
	run('DELETE FROM voucher_redemptions WHERE voucher_id = ?', [id]);
	run('DELETE FROM vouchers WHERE id = ?', [id]);
	return res.json({ message: 'Đã xóa mã khuyến mãi.' });
});

router.get('/providers', (_req, res) => {
	const rows = all(
		`SELECT p.*,
		        (SELECT COUNT(*) FROM services s WHERE s.provider_id = p.id) AS service_count,
		        (SELECT COUNT(*) FROM orders o WHERE o.provider_id = p.id) AS order_count
		 FROM api_providers p
		 ORDER BY p.id ASC`,
	);
	return res.json({ providers: rows.map(sanitizeProvider) });
});

router.post('/providers', (req, res) => {
	try {
		const name = String(req.body.name || '').trim();
		const apiUrl = String(req.body.api_url || '').trim();
		if (!name || !apiUrl) {
			return res.status(400).json({ error: 'Vui lòng nhập tên nhà cung cấp và API URL.' });
		}
		const exchangeRate = Number(req.body.exchange_rate);
		const defaultMarkup = Number(req.body.default_markup);
		const rawApiKey = String(req.body.api_key || '').trim();
		const r = run(
			`INSERT INTO api_providers (name, api_url, api_key, mode, currency, exchange_rate, default_markup, note, is_active)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			[
				name,
				apiUrl,
				rawApiKey ? encryptSecret(rawApiKey) : '',
				req.body.mode === 'live' ? 'live' : 'demo',
				String(req.body.currency || 'VND').toUpperCase() === 'USD' ? 'USD' : 'VND',
				Number.isFinite(exchangeRate) && exchangeRate > 0 ? exchangeRate : 27000,
				Number.isFinite(defaultMarkup) && defaultMarkup >= 0 ? defaultMarkup : 25,
				String(req.body.note || '').trim(),
				req.body.is_active === false ? 0 : 1,
			],
		);
		const created = get('SELECT * FROM api_providers WHERE id = ?', [r.lastInsertRowid]);
		return res.status(201).json({
			provider: sanitizeProvider(created),
			message: `Đã thêm nguồn API "${name}" thành công!`,
		});
	} catch (err) {
		return res.status(400).json({ error: err.message });
	}
});

router.put('/providers/:id', (req, res) => {
	const id = Number(req.params.id);
	const existing = get('SELECT * FROM api_providers WHERE id = ?', [id]);
	if (!existing) return res.status(404).json({ error: 'Không tìm thấy nguồn API.' });

	const nextKey =
		req.body.clear_api_key === true
			? ''
			: typeof req.body.api_key === 'string' && req.body.api_key.trim() !== ''
			? encryptSecret(req.body.api_key.trim())
			: existing.api_key;
	const nextMode =
		req.body.clear_api_key === true
			? 'demo'
			: req.body.mode !== undefined
			? req.body.mode === 'live'
				? 'live'
				: 'demo'
			: existing.mode;

	run(
		`UPDATE api_providers
		 SET name = ?, api_url = ?, api_key = ?, mode = ?, currency = ?, exchange_rate = ?,
		     default_markup = ?, note = ?, is_active = ?, updated_at = datetime('now')
		 WHERE id = ?`,
		[
			req.body.name !== undefined ? String(req.body.name).trim() : existing.name,
			req.body.api_url !== undefined ? String(req.body.api_url).trim() : existing.api_url,
			nextKey,
			nextMode,
			req.body.currency !== undefined
				? String(req.body.currency).toUpperCase() === 'USD'
					? 'USD'
					: 'VND'
				: existing.currency,
			req.body.exchange_rate !== undefined
				? Number(req.body.exchange_rate)
				: existing.exchange_rate,
			req.body.default_markup !== undefined
				? Number(req.body.default_markup)
				: existing.default_markup,
			req.body.note !== undefined ? String(req.body.note).trim() : existing.note,
			req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active,
			id,
		],
	);

	// Keep legacy settings in sync if provider #1 updated
	if (id === 1) {
		setSetting('provider_api_url', req.body.api_url ?? existing.api_url);
		setSetting('provider_api_key', nextKey);
		setSetting('provider_mode', nextMode);
	}

	const updated = get('SELECT * FROM api_providers WHERE id = ?', [id]);
	return res.json({
		provider: sanitizeProvider(updated),
		message: `Đã lưu cấu hình nguồn "${updated.name}"!`,
	});
});

router.delete('/providers/:id', (req, res) => {
	const id = Number(req.params.id);
	if (id === 1) {
		return res.status(400).json({ error: 'Không thể xóa nguồn mặc định #1 (có thể tắt hoạt động nếu không dùng).' });
	}
	const existing = get('SELECT * FROM api_providers WHERE id = ?', [id]);
	if (!existing) return res.status(404).json({ error: 'Không tìm thấy nguồn API.' });

	const svcRef = get('SELECT COUNT(*) AS count FROM services WHERE provider_id = ?', [id]);
	if (svcRef && svcRef.count > 0) {
		run("UPDATE api_providers SET is_active = 0, updated_at = datetime('now') WHERE id = ?", [id]);
		return res.json({
			archived: true,
			message: `Nguồn đang gắn ${svcRef.count} dịch vụ nên đã chuyển sang tạm tắt thay vì xóa.`,
		});
	}

	run('DELETE FROM api_providers WHERE id = ?', [id]);
	return res.json({ archived: false, message: `Đã xóa nguồn API "${existing.name}".` });
});

router.post('/providers/:id/test', async (req, res) => {
	try {
		const id = Number(req.params.id);
		const provider = get('SELECT * FROM api_providers WHERE id = ?', [id]);
		if (!provider) return res.status(404).json({ error: 'Không tìm thấy nguồn API.' });

		if (!provider.api_key) {
			const demoBal = provider.currency === 'USD' ? 250 : 12500000;
			run(
				`UPDATE api_providers SET last_balance = ?, last_balance_currency = ?, updated_at = datetime('now') WHERE id = ?`,
				[demoBal, provider.currency, id],
			);
			return res.json({
				mode: 'demo',
				balance: String(demoBal),
				currency: provider.currency,
				message: `Nguồn "${provider.name}" đang ở chế độ Demo (chưa nhập API Key thật).`,
			});
		}

		const balanceRes = await baostarClient.getBalance(provider.api_url, provider.api_key);
		const numBal = Number(balanceRes.balance || 0);
		const cur = balanceRes.currency || provider.currency || 'VND';
		run(
			`UPDATE api_providers SET last_balance = ?, last_balance_currency = ?, updated_at = datetime('now') WHERE id = ?`,
			[numBal, cur, id],
		);
		return res.json({
			mode: 'live',
			balance: String(balanceRes.balance),
			currency: cur,
			message: `Kết nối "${provider.name}" thành công!`,
		});
	} catch (err) {
		return res.status(502).json({ error: `Lỗi kết nối nguồn API: ${err.message}` });
	}
});

// Preview remote services from a provider for price comparison & selective cherry-pick import
router.post('/providers/:id/fetch-services', async (req, res) => {
	try {
		const id = Number(req.params.id);
		const provider = get('SELECT * FROM api_providers WHERE id = ?', [id]);
		if (!provider) return res.status(404).json({ error: 'Không tìm thấy nguồn API.' });

		const { mode, services } = await fetchNormalizedCatalog(provider, req.body.markup_percent);
		return res.json({
			mode,
			provider: sanitizeProvider(provider),
			total: services.length,
			services,
		});
	} catch (err) {
		return res.status(502).json({ error: `Không thể lấy danh sách dịch vụ từ nguồn: ${err.message}` });
	}
});

// Selectively import chosen cheap services from a provider into S88 catalog
router.post('/providers/:id/import-services', (req, res) => {
	try {
		const providerId = Number(req.params.id);
		const provider = get('SELECT * FROM api_providers WHERE id = ?', [providerId]);
		if (!provider) return res.status(404).json({ error: 'Không tìm thấy nguồn API.' });

		const items = Array.isArray(req.body.services) ? req.body.services : [];
		const markupPercent = Number(req.body.markup_percent ?? provider.default_markup ?? 25);
		if (items.length === 0) {
			return res.status(400).json({ error: 'Vui lòng tích chọn ít nhất 1 dịch vụ để nhập.' });
		}

		let created = 0;
		let updated = 0;

		execTransaction(() => {
			items.forEach((item, idx) => {
				const remoteId = String(item.remote_service_id || item.service || '').trim();
				if (!remoteId) return;

				const name = String(item.name || `Service #${remoteId}`).trim();
				const category = String(item.category || 'Dịch vụ khác').trim();
				const platform = item.platform || baostarClient.detectPlatform(category, name);
				const costVnd = Math.max(0, Math.round(Number(item.cost_vnd ?? item.provider_rate ?? 0)));
				const sellVnd =
					item.custom_sell_rate && Number(item.custom_sell_rate) > 0
						? Math.round(Number(item.custom_sell_rate))
						: computeSellRate(costVnd, markupPercent);
				const effMarkup = computeMarkupPercent(costVnd, sellVnd, markupPercent);

				const existing = get(
					'SELECT id FROM services WHERE provider_id = ? AND remote_service_id = ?',
					[providerId, remoteId],
				);

				if (existing) {
					run(
						`UPDATE services
						 SET platform = ?, category = ?, name = ?, description = CASE WHEN ? != '' THEN ? ELSE description END,
						     type = ?, provider_rate = ?, sell_rate = ?, markup_percent = ?,
						     min_qty = ?, max_qty = ?, refill = ?, cancel = ?, updated_at = datetime('now')
						 WHERE id = ?`,
						[
							platform,
							category,
							name,
							String(item.description || ''),
							String(item.description || ''),
							String(item.type || 'Default'),
							costVnd,
							sellVnd,
							effMarkup,
							Number(item.min_qty || 100),
							Number(item.max_qty || 50000),
							item.refill ? 1 : 0,
							item.cancel ? 1 : 0,
							existing.id,
						],
						{ skipSave: true },
					);
					updated += 1;
				} else {
					// Avoid unique collision on provider_service_id across multiple providers
					let displayCode = providerId === 1 ? remoteId : `P${providerId}-${remoteId}`;
					const clash = get('SELECT id FROM services WHERE provider_service_id = ?', [displayCode]);
					if (clash) {
						displayCode = `P${providerId}-${remoteId}-${Date.now().toString().slice(-3)}`;
					}

					run(
						`INSERT INTO services (
							provider_id, remote_service_id, provider_service_id, platform, category, name,
							description, type, provider_rate, sell_rate, markup_percent,
							min_qty, max_qty, refill, cancel, is_active, sort_order
						) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
						[
							providerId,
							remoteId,
							displayCode,
							platform,
							category,
							name,
							String(item.description || ''),
							String(item.type || 'Default'),
							costVnd,
							sellVnd,
							effMarkup,
							Number(item.min_qty || 100),
							Number(item.max_qty || 50000),
							item.refill ? 1 : 0,
							item.cancel ? 1 : 0,
							100 + idx,
						],
						{ skipSave: true },
					);
					created += 1;
				}
			});
			run(`UPDATE api_providers SET last_synced_at = datetime('now') WHERE id = ?`, [providerId], {
				skipSave: true,
			});
		});

		return res.json({
			created,
			updated,
			message: `Đã nhập xong dịch vụ từ "${provider.name}" (Thêm mới: ${created}, Cập nhật: ${updated})!`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

// Sync prices for ONLY already-imported services from this provider
router.post('/providers/:id/sync-prices', async (req, res) => {
	try {
		const providerId = Number(req.params.id);
		const provider = get('SELECT * FROM api_providers WHERE id = ?', [providerId]);
		if (!provider) return res.status(404).json({ error: 'Không tìm thấy nguồn API.' });

		const localServices = all('SELECT * FROM services WHERE provider_id = ?', [providerId]);
		if (localServices.length === 0) {
			return res.status(400).json({ error: 'Nguồn này chưa có dịch vụ nào được nhập vào S88.' });
		}

		const remoteList = !provider.api_key
			? buildDemoCatalogForProvider(provider)
			: await baostarClient.getServices(provider.api_url, provider.api_key);
		const remoteMap = {};
		remoteList.forEach((r) => {
			remoteMap[String(r.service)] = r;
		});

		let updated = 0;
		execTransaction(() => {
			localServices.forEach((svc) => {
				const remote = remoteMap[String(svc.remote_service_id || svc.provider_service_id)];
				if (!remote) return;
				const rawRate = Number(remote.rate || 0);
				const costVnd = toVndCost(rawRate, provider.currency, provider.exchange_rate);
				const markup = Number(svc.markup_percent ?? provider.default_markup ?? 25);
				const newSell = computeSellRate(costVnd, markup);
				run(
					`UPDATE services SET provider_rate = ?, sell_rate = ?, min_qty = ?, max_qty = ?, updated_at = datetime('now') WHERE id = ?`,
					[costVnd, newSell, Number(remote.min || svc.min_qty), Number(remote.max || svc.max_qty), svc.id],
					{ skipSave: true },
				);
				updated += 1;
			});
			run(`UPDATE api_providers SET last_synced_at = datetime('now') WHERE id = ?`, [providerId], {
				skipSave: true,
			});
		});

		return res.json({
			updated,
			message: `Đã cập nhật giá vốn & giá bán mới nhất cho ${updated} dịch vụ thuộc nguồn "${provider.name}"!`,
		});
	} catch (err) {
		return res.status(502).json({ error: `Lỗi đồng bộ giá: ${err.message}` });
	}
});

// 3. Services Management (Multi-Provider aware)
router.get('/services', (req, res) => {
	const platform = String(req.query.platform || '').trim().toLowerCase();
	const providerId = String(req.query.provider_id || '').trim();
	const search = String(req.query.q || '').trim().toLowerCase();
	const clauses = ['1=1'];
	const params = [];
	if (platform && platform !== 'all') {
		clauses.push('s.platform = ?');
		params.push(platform);
	}
	if (providerId && providerId !== 'all') {
		clauses.push('s.provider_id = ?');
		params.push(Number(providerId));
	}
	if (search) {
		clauses.push(
			'(LOWER(s.name) LIKE ? OR LOWER(s.category) LIKE ? OR LOWER(s.provider_service_id) LIKE ? OR LOWER(s.remote_service_id) LIKE ?)',
		);
		const like = `%${search}%`;
		params.push(like, like, like, like);
	}
	const services = all(
		`SELECT s.*,
		        COALESCE(p.name, 'Thủ công / Nội bộ') AS provider_name,
		        COALESCE(bp.name, '') AS backup_provider_name
		 FROM services s
		 LEFT JOIN api_providers p ON p.id = s.provider_id
		 LEFT JOIN api_providers bp ON bp.id = s.backup_provider_id
		 WHERE ${clauses.join(' AND ')}
		 ORDER BY s.sort_order ASC, s.id ASC`,
		params,
	);
	return res.json({ services });
});

router.post('/services', (req, res) => {
	try {
		const {
			provider_id,
			remote_service_id,
			provider_service_id,
			platform,
			category,
			name,
			description,
			provider_rate,
			sell_rate,
			min_qty,
			max_qty,
			refill,
			cancel,
			dripfeed,
			backup_provider_id,
			backup_remote_service_id,
			backup_provider_rate,
			average_time,
			service_status,
			status_note,
		} = req.body;
		const remoteId = String(remote_service_id || provider_service_id || '').trim();
		const displayCode = String(provider_service_id || remoteId).trim();
		if (!displayCode || !name || !category) {
			return res.status(400).json({ error: 'Vui lòng nhập ID nguồn, tên dịch vụ và danh mục.' });
		}
		const pRate = Number(provider_rate || 0);
		const sRate = Number(sell_rate || pRate);
		const markup = computeMarkupPercent(pRate, sRate, 25);
		const backupPid = backup_provider_id ? Number(backup_provider_id) : null;
		const safeOpStatus = ['active', 'slow', 'maintenance'].includes(String(service_status))
			? String(service_status)
			: 'active';
		const r = run(
			`INSERT INTO services (provider_id, remote_service_id, provider_service_id, backup_provider_id, backup_remote_service_id, backup_provider_rate, platform, category, name, description, provider_rate, sell_rate, markup_percent, min_qty, max_qty, refill, cancel, dripfeed, average_time, service_status, status_note, is_active)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
			[
				Number(provider_id || 1),
				remoteId,
				displayCode,
				backupPid,
				String(backup_remote_service_id || '').trim(),
				Number(backup_provider_rate || 0),
				platform || baostarClient.detectPlatform(category, name),
				String(category).trim(),
				String(name).trim(),
				String(description || '').trim(),
				pRate,
				sRate,
				markup,
				Number(min_qty || 100),
				Number(max_qty || 50000),
				refill ? 1 : 0,
				cancel ? 1 : 0,
				dripfeed ? 1 : 0,
				String(average_time || '15 - 60 phút'),
				safeOpStatus,
				String(status_note || '').trim(),
			],
		);
		const createdSvc = get('SELECT * FROM services WHERE id = ?', [r.lastInsertRowid]);
		recordServiceChange({
			serviceId: createdSvc.id,
			providerServiceId: createdSvc.provider_service_id,
			serviceName: createdSvc.name,
			platform: createdSvc.platform,
			changeType: 'new',
			newValue: `${Math.round(Number(createdSvc.sell_rate)).toLocaleString('vi-VN')} đ`,
			note: 'Vừa mở bán gói dịch vụ mới trên hệ thống S88.',
		});
		return res.status(201).json({ service: createdSvc });
	} catch (err) {
		return res.status(400).json({ error: err.message });
	}
});

router.put('/services/:id', (req, res) => {
	const id = Number(req.params.id);
	const existing = get('SELECT * FROM services WHERE id = ?', [id]);
	if (!existing) return res.status(404).json({ error: 'Không tìm thấy dịch vụ.' });

	const providerRate = req.body.provider_rate !== undefined ? Number(req.body.provider_rate) : existing.provider_rate;
	const sellRate = req.body.sell_rate !== undefined ? Number(req.body.sell_rate) : existing.sell_rate;
	const markup = providerRate > 0 ? Math.round(((sellRate - providerRate) / providerRate) * 100) : existing.markup_percent;

	const nextOpStatus =
		req.body.service_status !== undefined &&
		['active', 'slow', 'maintenance'].includes(String(req.body.service_status))
			? String(req.body.service_status)
			: existing.service_status || 'active';
	const nextStatusNote =
		req.body.status_note !== undefined
			? String(req.body.status_note).trim()
			: existing.status_note || '';

	const manualStatusOverride = req.body.service_status !== undefined;
	run(
		`UPDATE services
		 SET provider_id = ?, remote_service_id = ?, backup_provider_id = ?, backup_remote_service_id = ?, backup_provider_rate = ?,
		     name = ?, category = ?, platform = ?, description = ?,
		     provider_rate = ?, sell_rate = ?, markup_percent = ?,
		     min_qty = ?, max_qty = ?, refill = ?, cancel = ?, dripfeed = ?, is_active = ?, average_time = ?,
		     service_status = ?, status_note = ?,
		     auto_status_locked = CASE WHEN ? = 1 THEN 0 ELSE auto_status_locked END,
		     consecutive_order_errors = CASE WHEN ? = 1 THEN 0 ELSE consecutive_order_errors END,
		     updated_at = datetime('now')
		 WHERE id = ?`,
		[
			req.body.provider_id !== undefined ? Number(req.body.provider_id) : existing.provider_id,
			req.body.remote_service_id !== undefined
				? String(req.body.remote_service_id).trim()
				: existing.remote_service_id,
			req.body.backup_provider_id !== undefined
				? req.body.backup_provider_id
					? Number(req.body.backup_provider_id)
					: null
				: existing.backup_provider_id,
			req.body.backup_remote_service_id !== undefined
				? String(req.body.backup_remote_service_id).trim()
				: existing.backup_remote_service_id,
			req.body.backup_provider_rate !== undefined
				? Number(req.body.backup_provider_rate || 0)
				: existing.backup_provider_rate,
			req.body.name ?? existing.name,
			req.body.category ?? existing.category,
			req.body.platform ?? existing.platform,
			req.body.description ?? existing.description,
			providerRate,
			sellRate,
			markup,
			req.body.min_qty !== undefined ? Number(req.body.min_qty) : existing.min_qty,
			req.body.max_qty !== undefined ? Number(req.body.max_qty) : existing.max_qty,
			req.body.refill !== undefined ? (req.body.refill ? 1 : 0) : existing.refill,
			req.body.cancel !== undefined ? (req.body.cancel ? 1 : 0) : existing.cancel,
			req.body.dripfeed !== undefined ? (req.body.dripfeed ? 1 : 0) : existing.dripfeed,
			req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active,
			req.body.average_time ?? existing.average_time,
			nextOpStatus,
			nextStatusNote,
			manualStatusOverride ? 1 : 0,
			manualStatusOverride ? 1 : 0,
			id,
		],
	);
	const updatedSvc = get('SELECT * FROM services WHERE id = ?', [id]);
	const prevOpStatus = existing.service_status || 'active';
	if (nextOpStatus !== prevOpStatus) {
		const labelMap = {
			active: 'Hoạt động tốt',
			slow: 'Đang chậm / Quá tải',
			maintenance: 'Đang bảo trì',
		};
		recordServiceChange({
			serviceId: updatedSvc.id,
			providerServiceId: updatedSvc.provider_service_id,
			serviceName: updatedSvc.name,
			platform: updatedSvc.platform,
			changeType:
				nextOpStatus === 'maintenance'
					? 'disabled'
					: nextOpStatus === 'active'
					? 'enabled'
					: 'info',
			oldValue: labelMap[prevOpStatus] || prevOpStatus,
			newValue: labelMap[nextOpStatus] || nextOpStatus,
			note:
				nextStatusNote ||
				(nextOpStatus === 'maintenance'
					? 'Server tạm bảo trì để nâng cấp - vui lòng chọn Server ổn định khác.'
					: nextOpStatus === 'slow'
					? 'Server đang có lượng đơn cao nên tốc độ có thể chậm hơn bình thường.'
					: 'Server đã hoạt động ổn định trở lại!'),
		});
	} else if (Number(updatedSvc.sell_rate) !== Number(existing.sell_rate)) {
		const isDown = Number(updatedSvc.sell_rate) < Number(existing.sell_rate);
		recordServiceChange({
			serviceId: updatedSvc.id,
			providerServiceId: updatedSvc.provider_service_id,
			serviceName: updatedSvc.name,
			platform: updatedSvc.platform,
			changeType: isDown ? 'price_down' : 'price_up',
			oldValue: `${Math.round(Number(existing.sell_rate)).toLocaleString('vi-VN')} đ`,
			newValue: `${Math.round(Number(updatedSvc.sell_rate)).toLocaleString('vi-VN')} đ`,
			note: isDown
				? 'Đã giảm giá bán lẻ cho toàn bộ thành viên & đại lý.'
				: 'Điều chỉnh bảng giá theo chính sách tối ưu hệ thống S88.',
		});
	} else if (Number(updatedSvc.is_active) !== Number(existing.is_active)) {
		const nowActive = Boolean(updatedSvc.is_active);
		recordServiceChange({
			serviceId: updatedSvc.id,
			providerServiceId: updatedSvc.provider_service_id,
			serviceName: updatedSvc.name,
			platform: updatedSvc.platform,
			changeType: nowActive ? 'enabled' : 'disabled',
			oldValue: nowActive ? 'Tạm bảo trì' : 'Đang hoạt động',
			newValue: nowActive ? 'Đang hoạt động' : 'Tạm bảo trì',
			note: nowActive
				? 'Server đã mở lại và sẵn sàng nhận đơn.'
				: 'Server tạm ẩn để bảo trì / cập nhật thuật toán.',
		});
	}
	return res.json({ service: updatedSvc });
});

router.delete('/services/:id', (req, res) => {
	const id = Number(req.params.id);
	const existing = get('SELECT * FROM services WHERE id = ?', [id]);
	if (!existing) return res.status(404).json({ error: 'Không tìm thấy dịch vụ.' });

	const orderRef = get('SELECT COUNT(*) AS count FROM orders WHERE service_id = ?', [id]);
	if (orderRef && orderRef.count > 0) {
		run("UPDATE services SET is_active = 0, updated_at = datetime('now') WHERE id = ?", [id]);
		return res.json({
			archived: true,
			message: 'Dịch vụ đã có lịch sử đơn hàng nên hệ thống tự động ẩn (tắt) thay vì xóa vĩnh viễn.',
		});
	}

	run('DELETE FROM services WHERE id = ?', [id]);
	return res.json({ archived: false, message: 'Đã xóa dịch vụ thành công!' });
});

router.post('/services/bulk-markup', (req, res) => {
	const markupPercent = Number(req.body.markup_percent);
	const providerId = req.body.provider_id && req.body.provider_id !== 'all' ? Number(req.body.provider_id) : null;
	const platform = req.body.platform && req.body.platform !== 'all' ? String(req.body.platform).toLowerCase() : null;

	if (!Number.isFinite(markupPercent) || markupPercent < 0 || markupPercent > 500) {
		return res.status(400).json({ error: 'Phần trăm lợi nhuận phải từ 0% đến 500%.' });
	}
	let affected = 0;
	execTransaction(() => {
		const clauses = ['provider_rate > 0'];
		const params = [];
		if (providerId) {
			clauses.push('provider_id = ?');
			params.push(providerId);
		}
		if (platform) {
			clauses.push('platform = ?');
			params.push(platform);
		}
		const rows = all(`SELECT id, provider_rate FROM services WHERE ${clauses.join(' AND ')}`, params);
		rows.forEach((s) => {
			const newSell = computeSellRate(s.provider_rate, markupPercent);
			run(
				`UPDATE services SET sell_rate = ?, markup_percent = ?, updated_at = datetime('now') WHERE id = ?`,
				[newSell, markupPercent, s.id],
				{ skipSave: true },
			);
			affected += 1;
		});
		if (!providerId && !platform) {
			setSetting('default_markup_percent', markupPercent, { skipSave: true });
		}
	});
	return res.json({
		affected,
		message: `Đã cập nhật mức lãi +${markupPercent}% cho ${affected} dịch vụ phù hợp bộ lọc!`,
	});
});

// 4. Orders Management (Multi-Provider filter + Partial refund)
router.get('/orders', (req, res) => {
	const status = String(req.query.status || '').trim();
	const providerId = String(req.query.provider_id || '').trim();
	const search = String(req.query.q || '').trim().toLowerCase();
	const clauses = ['1=1'];
	const params = [];
	if (status && status !== 'all') {
		if (status === 'awaiting_funding') {
			clauses.push("o.awaiting_funding = 1 AND o.status = 'Pending'");
		} else {
			clauses.push('LOWER(o.status) = LOWER(?)');
			params.push(status);
		}
	}
	if (providerId && providerId !== 'all') {
		clauses.push('o.provider_id = ?');
		params.push(Number(providerId));
	}
	if (search) {
		clauses.push('(CAST(o.id AS TEXT) LIKE ? OR LOWER(u.username) LIKE ? OR LOWER(o.link) LIKE ? OR LOWER(o.provider_order_id) LIKE ?)');
		const like = `%${search}%`;
		params.push(like, like, like, like);
	}
	const orders = all(
		`SELECT o.*, u.username, u.full_name
		 FROM orders o JOIN users u ON u.id = o.user_id
		 WHERE ${clauses.join(' AND ')}
		 ORDER BY o.awaiting_funding DESC, o.id DESC LIMIT 250`,
		params,
	);
	return res.json({
		orders,
		awaiting_summary: getAwaitingFundingSummary(),
	});
});

// Retry dispatching a single awaiting_funding order (or switch it to another provider)
router.post('/orders/:id/retry-dispatch', async (req, res) => {
	try {
		const id = Number(req.params.id);
		const overrideProviderId = req.body?.provider_id ? Number(req.body.provider_id) : null;
		const overrideRemoteServiceId = String(req.body?.remote_service_id || '').trim();
		const result = await retryAwaitingOrder(id, { overrideProviderId, overrideRemoteServiceId });
		if (!result.ok) {
			return res.status(502).json({
				error: `Đẩy đơn #${id} chưa thành công: ${result.error}`,
				insufficient_funds: Boolean(result.insufficientFunds),
				order: result.order,
			});
		}
		return res.json({
			order: result.order,
			awaiting_summary: getAwaitingFundingSummary(),
			message: result.message,
		});
	} catch (err) {
		return res.status(err.status || 500).json({ error: err.message });
	}
});

// Resume ALL awaiting_funding orders (optionally for 1 provider) after Admin tops up
router.post('/orders/retry-funding-queue', async (req, res) => {
	try {
		const providerId = req.body?.provider_id ? Number(req.body.provider_id) : null;
		const result = await processAwaitingFundingQueue({ providerId, forceDispatch: true });
		return res.json({
			result,
			awaiting_summary: getAwaitingFundingSummary(),
			message:
				result.dispatched > 0
					? `Đã đẩy chạy tiếp thành công ${result.dispatched}/${result.checked} đơn chờ nạp vốn!${
							result.remaining > 0 ? ` (Còn ${result.remaining} đơn chờ thêm vốn)` : ''
					  }`
					: result.checked === 0
					? 'Hiện không có đơn nào đang chờ nạp vốn.'
					: `Chưa đẩy được đơn nào (nguồn vẫn báo thiếu số dư hoặc lỗi kết nối - hãy kiểm tra số dư nguồn).`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

// 1-Click Demo Simulator to test Low-Balance Hold -> Admin Alert -> Resume workflow
router.post('/orders/simulate-funding-hold', (req, res) => {
	try {
		const providerId = req.body?.provider_id ? Number(req.body.provider_id) : null;
		const order = simulateAwaitingFundingOrder({ providerId });
		return res.status(201).json({
			order,
			awaiting_summary: getAwaitingFundingSummary(),
			message: `Đã tạo đơn mô phỏng #${order.id} đang chờ nạp vốn tại "${order.provider_name}" (đã gửi cảnh báo Telegram nếu có cấu hình)!`,
		});
	} catch (err) {
		return res.status(err.status || 400).json({ error: err.message });
	}
});

router.post('/orders/:id/partial-refund', (req, res) => {
	try {
		const id = Number(req.params.id);
		const order = get('SELECT * FROM orders WHERE id = ?', [id]);
		if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
		if (['Canceled', 'Partial'].includes(order.status)) {
			return res.status(400).json({ error: 'Đơn này đã được hủy hoặc hoàn 1 phần trước đó.' });
		}

		const remains = Math.round(Number(req.body.remains ?? order.remains));
		if (!Number.isFinite(remains) || remains <= 0 || remains > order.quantity) {
			return res.status(400).json({
				error: `Số lượng còn thiếu phải từ 1 đến ${order.quantity}.`,
			});
		}

		const refundAmount = computePartialRefund(order.charge, remains, order.quantity);

		execTransaction(() => {
			run(
				`UPDATE orders SET status = 'Partial', remains = ?, updated_at = datetime('now') WHERE id = ?`,
				[remains, id],
				{ skipSave: true },
			);
			if (refundAmount > 0) {
				applyWalletDelta({
					userId: order.user_id,
					type: 'refund',
					delta: refundAmount,
					spentDelta: -refundAmount,
					description: `Hoàn 1 phần đơn #${order.id} (thiếu ${remains.toLocaleString('vi-VN')}/${order.quantity.toLocaleString('vi-VN')})`,
					refId: `PARTIAL-${order.id}`,
					inTransaction: true,
				});
			}
		});

		return res.json({
			refund_amount: refundAmount,
			order: get('SELECT * FROM orders WHERE id = ?', [id]),
			message: `Đã chuyển đơn #${id} sang Hoàn 1 phần và hoàn ${refundAmount.toLocaleString('vi-VN')} đ cho khách!`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

router.patch('/orders/:id', (req, res) => {
	try {
		const id = Number(req.params.id);
		const order = get('SELECT * FROM orders WHERE id = ?', [id]);
		if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });

		const validStatuses = ['Pending', 'Processing', 'In progress', 'Completed', 'Partial', 'Canceled'];
		const newStatus = String(req.body.status || order.status);
		if (!validStatuses.includes(newStatus)) {
			return res.status(400).json({ error: 'Trạng thái đơn hàng không hợp lệ.' });
		}
		const refundUser =
			!!req.body.refund &&
			newStatus === 'Canceled' &&
			!['Canceled', 'Partial'].includes(order.status);
		const parsedRemains = Number(req.body.remains);
		const remains =
			req.body.remains !== undefined && Number.isFinite(parsedRemains)
				? Math.max(0, Math.round(parsedRemains))
				: newStatus === 'Completed'
				? 0
				: order.remains;

		execTransaction(() => {
			run(
				`UPDATE orders
				 SET status = ?, remains = ?,
				     awaiting_funding = CASE WHEN ? IN ('Completed', 'Canceled', 'Partial', 'Processing', 'In progress') THEN 0 ELSE awaiting_funding END,
				     updated_at = datetime('now')
				 WHERE id = ?`,
				[newStatus, remains, newStatus, id],
				{ skipSave: true },
			);
			if (refundUser) {
				applyWalletDelta({
					userId: order.user_id,
					type: 'refund',
					delta: Number(order.charge),
					spentDelta: -Number(order.charge),
					description: `Hoàn tiền đơn hủy #${order.id} bởi Admin`,
					refId: `REFUND-${order.id}`,
					inTransaction: true,
				});
			}
		});

		return res.json({
			order: get('SELECT * FROM orders WHERE id = ?', [id]),
			message: refundUser ? `Đã hủy đơn #${id} và hoàn tiền cho khách!` : `Đã cập nhật đơn #${id}.`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

router.post('/orders/sync-all', async (_req, res) => {
	try {
		const activeOrders = all(
			`SELECT * FROM orders WHERE status NOT IN ('Completed', 'Canceled', 'Partial') ORDER BY id DESC LIMIT 100`,
		);
		const updated = await syncOrders(activeOrders);
		return res.json({
			updated_count: updated.length,
			message: `Đã đồng bộ trạng thái ${updated.length} đơn hàng đang hoạt động.`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

// 5. Users, Customer 360°, Exclusive Compensation Vouchers & Deposits Management
router.get('/users', (req, res) => {
	const q = String(req.query.q || '').trim().toLowerCase();
	const tier = String(req.query.tier || 'all').trim().toLowerCase();
	const status = String(req.query.status || 'all').trim().toLowerCase();
	const sort = String(req.query.sort || 'id_desc').trim().toLowerCase();
	const limit = Math.max(5, Math.min(200, Number(req.query.limit) || 50));
	const page = Math.max(1, Number(req.query.page) || 1);
	const offset = (page - 1) * limit;

	const clauses = [];
	const params = [];
	if (q) {
		clauses.push(
			'(LOWER(username) LIKE ? OR LOWER(full_name) LIKE ? OR LOWER(email) LIKE ? OR LOWER(phone) LIKE ? OR CAST(id AS TEXT) = ?)',
		);
		const like = `%${q}%`;
		params.push(like, like, like, like, q);
	}
	if (tier && tier !== 'all') {
		clauses.push('tier = ?');
		params.push(tier);
	}
	if (status === 'active') {
		clauses.push('is_active = 1');
	} else if (status === 'locked') {
		clauses.push('is_active = 0');
	} else if (status === 'admin') {
		clauses.push("role = 'admin'");
	}

	const orderMap = {
		id_desc: 'u.id DESC',
		balance_desc: 'u.balance DESC, u.id DESC',
		deposited_desc: 'u.total_deposited DESC, u.id DESC',
		spent_desc: 'u.total_spent DESC, u.id DESC',
	};
	const orderSql = orderMap[sort] || 'u.id DESC';
	const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';

	const totalFiltered = Number(
		get(`SELECT COUNT(*) AS cnt FROM users ${whereSql}`, params)?.cnt || 0,
	);
	const rows = all(
		`SELECT u.*,
		        (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS order_count,
		        (SELECT COUNT(*) FROM deposits d WHERE d.user_id = u.id AND d.status = 'approved') AS deposit_count
		 FROM users u
		 ${whereSql}
		 ORDER BY ${orderSql}
		 LIMIT ? OFFSET ?`,
		[...params, limit, offset],
	);

	const summaryRow = get(
		`SELECT
			COUNT(*) AS total_users,
			SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_users,
			SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END) AS locked_users,
			SUM(CASE WHEN date(created_at, '+7 hours') = date('now', '+7 hours') THEN 1 ELSE 0 END) AS new_today,
			SUM(CASE WHEN created_at >= datetime('now', '-7 days') THEN 1 ELSE 0 END) AS new_7d,
			COALESCE(SUM(balance), 0) AS total_wallet_balance,
			COALESCE(SUM(total_deposited), 0) AS total_deposited,
			COALESCE(SUM(total_spent), 0) AS total_spent
		 FROM users`,
	);

	const users = rows.map((u) => ({
		...sanitizeUser(u, { includeAdminMeta: true }),
		order_count: Number(u.order_count || 0),
		deposit_count: Number(u.deposit_count || 0),
	}));

	return res.json({
		users,
		summary: {
			total_users: Number(summaryRow?.total_users || 0),
			active_users: Number(summaryRow?.active_users || 0),
			locked_users: Number(summaryRow?.locked_users || 0),
			new_today: Number(summaryRow?.new_today || 0),
			new_7d: Number(summaryRow?.new_7d || 0),
			total_wallet_balance: Math.round(Number(summaryRow?.total_wallet_balance || 0)),
			total_deposited: Math.round(Number(summaryRow?.total_deposited || 0)),
			total_spent: Math.round(Number(summaryRow?.total_spent || 0)),
		},
		pagination: {
			page,
			limit,
			total: totalFiltered,
			total_pages: Math.max(1, Math.ceil(totalFiltered / limit)),
		},
	});
});

// Full Customer 360° Inspector for Admin troubleshooting, refunding & gifting
router.get('/users/:id/profile', (req, res) => {
	const userId = Number(req.params.id);
	const user = get('SELECT * FROM users WHERE id = ?', [userId]);
	if (!user) return res.status(404).json({ error: 'Không tìm thấy thành viên.' });

	const referrer = user.referred_by
		? get('SELECT id, username, full_name FROM users WHERE id = ?', [user.referred_by])
		: null;
	const orders = all(
		`SELECT id, service_name, platform, link, quantity, charge, provider_cost, status, remains, provider_name, created_at
		 FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 30`,
		[userId],
	);
	const deposits = all(
		`SELECT * FROM deposits WHERE user_id = ? ORDER BY id DESC LIMIT 30`,
		[userId],
	);
	const transactions = all(
		`SELECT * FROM transactions WHERE user_id = ? ORDER BY id DESC LIMIT 50`,
		[userId],
	);
	const tickets = all(
		`SELECT id, subject, category, order_id, status, created_at, updated_at
		 FROM tickets WHERE user_id = ? ORDER BY id DESC LIMIT 20`,
		[userId],
	);
	const exclusiveVouchers = all(
		`SELECT * FROM vouchers WHERE assigned_user_id = ? ORDER BY id DESC LIMIT 20`,
		[userId],
	);
	const stats = {
		order_count: Number(get('SELECT COUNT(*) AS cnt FROM orders WHERE user_id = ?', [userId])?.cnt || 0),
		active_orders: Number(
			get(
				"SELECT COUNT(*) AS cnt FROM orders WHERE user_id = ? AND status IN ('Pending', 'Processing', 'In progress')",
				[userId],
			)?.cnt || 0,
		),
		deposit_count: Number(
			get("SELECT COUNT(*) AS cnt FROM deposits WHERE user_id = ? AND status = 'approved'", [
				userId,
			])?.cnt || 0,
		),
		ticket_count: Number(get('SELECT COUNT(*) AS cnt FROM tickets WHERE user_id = ?', [userId])?.cnt || 0),
		resource_order_count: Number(
			get('SELECT COUNT(*) AS cnt FROM resource_orders WHERE user_id = ?', [userId])?.cnt || 0,
		),
	};

	return res.json({
		user: sanitizeUser(user, { includeAdminMeta: true }),
		referrer,
		stats,
		orders,
		deposits,
		transactions,
		tickets,
		exclusive_vouchers: exclusiveVouchers,
	});
});

// 1-Click Exclusive Giftcode / Compensation Voucher locked strictly to THIS specific user
router.post('/users/:id/grant-voucher', async (req, res) => {
	try {
		const userId = Number(req.params.id);
		const user = get('SELECT * FROM users WHERE id = ?', [userId]);
		if (!user) return res.status(404).json({ error: 'Không tìm thấy thành viên.' });

		const type = ['wallet_gift', 'order_percent', 'order_fixed'].includes(String(req.body.type))
			? String(req.body.type)
			: 'wallet_gift';
		const value = Math.round(Number(req.body.value || 0));
		if (!Number.isFinite(value) || value <= 0) {
			return res.status(400).json({ error: 'Giá trị quà tặng / giảm giá phải lớn hơn 0.' });
		}
		if (type === 'order_percent' && value > 90) {
			return res.status(400).json({ error: 'Mã giảm phần trăm tối đa 90%.' });
		}

		const customCode = String(req.body.code || '')
			.trim()
			.toUpperCase()
			.replace(/[^A-Z0-9_-]/g, '');
		const userTag = user.username
			.toUpperCase()
			.replace(/[^A-Z0-9]/g, '')
			.slice(0, 6);
		const code =
			customCode.length >= 3
				? customCode
				: `S88-${userTag || 'VIP'}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

		const expiresDays = Number(req.body.expires_days ?? 14);
		const expiresAt =
			Number.isFinite(expiresDays) && expiresDays > 0
				? new Date(Date.now() + expiresDays * 86400000).toISOString().slice(0, 10)
				: '';
		const note = String(
			req.body.note || `Quà tặng / đền bù độc quyền dành riêng cho @${user.username}`,
		).trim();
		const minOrder = type === 'wallet_gift' ? 0 : Math.max(0, Math.round(Number(req.body.min_order || 0)));
		const maxDiscount =
			type === 'order_percent' ? Math.max(0, Math.round(Number(req.body.max_discount || 50000))) : 0;

		const r = run(
			`INSERT INTO vouchers (code, type, value, min_order, max_discount, max_uses, expires_at, is_active, note, assigned_user_id)
			 VALUES (?, ?, ?, ?, ?, 1, ?, 1, ?, ?)`,
			[code, type, value, minOrder, maxDiscount, expiresAt, note, user.id],
		);
		const voucher = get('SELECT * FROM vouchers WHERE id = ?', [r.lastInsertRowid]);

		recordAuditLog({
			actorId: req.user.id,
			actorUsername: req.user.username,
			action: 'grant_exclusive_voucher',
			targetType: 'user',
			targetId: String(user.id),
			summary: `Tặng mã độc quyền ${code} (${type}: ${value.toLocaleString('vi-VN')}) cho @${user.username}`,
			detail: { code, type, value, expires_at: expiresAt, note },
			ip: getClientIp(req),
		});

		let emailSent = false;
		let emailNote = '';
		if (req.body.send_email && user.email && mailService.isMailConfigured()) {
			try {
				const mailRes = await mailService.sendExclusiveVoucherEmail({
					to: user.email,
					username: user.username,
					code,
					type,
					value,
					note,
					expiresAt,
				});
				emailSent = Boolean(mailRes.sent);
			} catch (mailErr) {
				emailNote = ` (Chưa gửi được email: ${mailErr.message})`;
			}
		}

		return res.status(201).json({
			voucher,
			email_sent: emailSent,
			message: `Đã tạo mã độc quyền ${code} khóa riêng cho @${user.username}!${
				emailSent ? ` Đã gửi thẳng về email ${user.email}.` : emailNote
			}`,
		});
	} catch (err) {
		return res.status(400).json({ error: err.message });
	}
});

router.get('/users/:id/transactions', (req, res) => {
	const userId = Number(req.params.id);
	const user = get('SELECT * FROM users WHERE id = ?', [userId]);
	if (!user) return res.status(404).json({ error: 'Không tìm thấy thành viên.' });
	const transactions = all(
		'SELECT * FROM transactions WHERE user_id = ? ORDER BY id DESC LIMIT 100',
		[userId],
	);
	return res.json({ user: sanitizeUser(user, { includeAdminMeta: true }), transactions });
});

router.post('/users/:id/adjust-balance', (req, res) => {
	try {
		const userId = Number(req.params.id);
		const amount = Math.round(Number(req.body.amount || 0));
		const reason = String(req.body.reason || 'Admin điều chỉnh số dư').trim();
		if (!Number.isFinite(amount) || amount === 0) {
			return res.status(400).json({ error: 'Số tiền điều chỉnh phải là số hợp lệ khác 0.' });
		}

		const user = get('SELECT * FROM users WHERE id = ?', [userId]);
		if (!user) return res.status(404).json({ error: 'Không tìm thấy thành viên.' });

		const balanceBefore = Number(user.balance || 0);
		applyWalletDelta({
			userId,
			type: amount > 0 ? 'deposit' : 'adjust',
			delta: amount,
			countAsDepositAmount: amount > 0 ? amount : 0,
			description: reason,
			refId: `ADMIN-${Date.now().toString().slice(-6)}`,
			allowNegativeClamp: true,
		});

		const updated = get('SELECT * FROM users WHERE id = ?', [userId]);
		recordAuditLog({
			actorId: req.user.id,
			actorUsername: req.user.username,
			action: amount > 0 ? 'balance_credit' : 'balance_debit',
			targetType: 'user',
			targetId: String(userId),
			summary: `${amount > 0 ? 'Cộng' : 'Trừ'} ${Math.abs(amount).toLocaleString('vi-VN')} đ cho @${
				user.username
			} (${reason})`,
			detail: {
				balance_before: balanceBefore,
				balance_after: Number(updated?.balance || 0),
				delta: amount,
				reason,
			},
			ip: getClientIp(req),
		});

		return res.json({
			user: sanitizeUser(updated, { includeAdminMeta: true }),
			message: `Đã ${amount > 0 ? 'cộng' : 'trừ'} ${Math.abs(amount).toLocaleString('vi-VN')} đ cho tài khoản ${user.username}!`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

router.patch('/users/:id', (req, res) => {
	const userId = Number(req.params.id);
	const user = get('SELECT * FROM users WHERE id = ?', [userId]);
	if (!user) return res.status(404).json({ error: 'Không tìm thấy thành viên.' });

	const allowedTiers = ['member', 'ctv', 'agency', 'npp'];
	const allowedRoles = ['user', 'support', 'admin'];
	const tier = req.body.tier !== undefined ? String(req.body.tier) : user.tier;
	const role = req.body.role !== undefined ? String(req.body.role) : user.role;
	const isActive = req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : user.is_active;
	const nextFullName =
		req.body.full_name !== undefined ? String(req.body.full_name || '').trim() : user.full_name;
	const nextEmail =
		req.body.email !== undefined
			? String(req.body.email || '')
					.trim()
					.toLowerCase()
			: user.email;
	const nextPhone =
		req.body.phone !== undefined ? String(req.body.phone || '').trim() : user.phone || '';
	const disable2fa = Boolean(req.body.disable_2fa);

	if (!allowedTiers.includes(tier)) {
		return res.status(400).json({ error: 'Cấp bậc thành viên không hợp lệ.' });
	}
	if (!allowedRoles.includes(role)) {
		return res.status(400).json({ error: 'Vai trò tài khoản không hợp lệ.' });
	}
	if (!nextFullName || nextFullName.length < 2) {
		return res.status(400).json({ error: 'Họ tên thành viên không được để trống.' });
	}
	if (!nextEmail || !nextEmail.includes('@')) {
		return res.status(400).json({ error: 'Địa chỉ Email không hợp lệ.' });
	}
	if (nextEmail !== String(user.email || '').toLowerCase()) {
		const dupEmail = get('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?', [
			nextEmail,
			userId,
		]);
		if (dupEmail) {
			return res.status(409).json({ error: `Email ${nextEmail} đã được gán cho tài khoản khác.` });
		}
	}
	if (userId === req.user.id && (!isActive || role !== 'admin')) {
		return res.status(400).json({ error: 'Không thể tự khóa hoặc hạ quyền tài khoản Admin đang đăng nhập.' });
	}

	const nextTierLocked =
		req.body.tier_locked !== undefined ? (req.body.tier_locked ? 1 : 0) : Number(user.tier_locked || 0);
	const revokeSession = (!isActive && user.is_active) || role !== user.role;
	run(
		`UPDATE users
		 SET tier = ?, tier_locked = ?, role = ?, is_active = ?, full_name = ?, email = ?, phone = ?,
		     totp_enabled = CASE WHEN ? = 1 THEN 0 ELSE totp_enabled END,
		     twofa_method = CASE WHEN ? = 1 THEN 'none' ELSE twofa_method END,
		     totp_secret = CASE WHEN ? = 1 THEN '' ELSE totp_secret END,
		     token_version = CASE WHEN ? = 1 THEN COALESCE(token_version, 1) + 1 ELSE COALESCE(token_version, 1) END,
		     failed_login_attempts = CASE WHEN ? = 1 THEN 0 ELSE failed_login_attempts END,
		     locked_until = CASE WHEN ? = 1 THEN '' ELSE locked_until END
		 WHERE id = ?`,
		[
			tier,
			nextTierLocked,
			role,
			isActive,
			nextFullName,
			nextEmail,
			nextPhone,
			disable2fa ? 1 : 0,
			disable2fa ? 1 : 0,
			disable2fa ? 1 : 0,
			revokeSession ? 1 : 0,
			isActive,
			isActive,
			userId,
		],
	);
	const changeNotes = [];
	if (nextEmail !== user.email) changeNotes.push(`email ${user.email} → ${nextEmail}`);
	if (nextPhone !== (user.phone || '')) changeNotes.push(`SĐT → ${nextPhone || '(trống)'}`);
	if (disable2fa) changeNotes.push('tắt 2FA khẩn cấp');
	recordAuditLog({
		actorId: req.user.id,
		actorUsername: req.user.username,
		action: disable2fa
			? 'user_disable_2fa'
			: !isActive && user.is_active
			? 'user_lock'
			: isActive && !user.is_active
			? 'user_unlock'
			: 'user_update',
		targetType: 'user',
		targetId: String(userId),
		summary: `Cập nhật @${user.username}: cấp ${tier}, vai trò ${role}, ${
			isActive ? 'Hoạt động' : 'Đã khóa'
		}${changeNotes.length > 0 ? ` (${changeNotes.join(', ')})` : ''}`,
		detail: {
			old_tier: user.tier,
			new_tier: tier,
			old_email: user.email,
			new_email: nextEmail,
			old_phone: user.phone || '',
			new_phone: nextPhone,
			disable_2fa: disable2fa,
		},
		ip: getClientIp(req),
	});
	return res.json({
		user: sanitizeUser(get('SELECT * FROM users WHERE id = ?', [userId]), { includeAdminMeta: true }),
		message: disable2fa
			? `Đã tắt bảo mật 2FA khẩn cấp cho @${user.username}.`
			: `Đã cập nhật hồ sơ thành viên @${user.username}!`,
	});
});

// Immutable Audit Logs & Database/Security Health Monitor
router.get('/audit-logs', (req, res) => {
	return res.json(
		listAuditLogs({
			page: req.query.page,
			limit: req.query.limit,
			action: req.query.action,
			q: req.query.q,
		}),
	);
});

router.get('/system-health', (_req, res) => {
	const mem = process.memoryUsage();
	return res.json({
		db: getDbHealthStats(),
		runtime: {
			node_version: process.version,
			uptime_sec: Math.round(process.uptime()),
			rss_mb: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
			heap_used_mb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
		},
	});
});

router.get('/deposits', (_req, res) => {
	const deposits = all(
		`SELECT d.*, u.username, u.full_name
		 FROM deposits d JOIN users u ON u.id = d.user_id
		 ORDER BY CASE WHEN d.status = 'pending' THEN 0 ELSE 1 END, d.id DESC
		 LIMIT 150`,
	);
	return res.json({ deposits });
});

router.post('/deposits/:id/approve', (req, res) => {
	try {
		const id = Number(req.params.id);
		const result = approvePendingDeposit({
			depositId: id,
			adminUserId: req.user.id,
			sourceLabel: 'Admin duyệt VietQR',
		});
		recordAuditLog({
			actorId: req.user.id,
			actorUsername: req.user.username,
			action: 'deposit_approve',
			targetType: 'deposit',
			targetId: String(id),
			summary: `Duyệt phiếu nạp #${id} (+${result.totalCredit.toLocaleString('vi-VN')} đ) cho @${
				result.user?.username || 'khách'
			}`,
			detail: { total_credit: result.totalCredit, user_id: result.user?.id },
			ip: getClientIp(req),
		});
		return res.json({
			deposit: result.deposit,
			message: `Đã duyệt phiếu nạp #${id} (+${result.totalCredit.toLocaleString('vi-VN')} đ) cho @${
				result.user?.username || 'khách'
			}!`,
		});
	} catch (err) {
		return res.status(err.status || 500).json({ error: err.message });
	}
});

router.post('/deposits/:id/reject', (req, res) => {
	try {
		const id = Number(req.params.id);
		const note = String(req.body.note || 'Chưa nhận được giao dịch chuyển khoản');
		rejectPendingDeposit({
			depositId: id,
			adminUserId: req.user.id,
			note,
		});
		recordAuditLog({
			actorId: req.user.id,
			actorUsername: req.user.username,
			action: 'deposit_reject',
			targetType: 'deposit',
			targetId: String(id),
			summary: `Từ chối phiếu nạp #${id} (${note})`,
			ip: getClientIp(req),
		});
		return res.json({ message: `Đã từ chối phiếu nạp #${id}.` });
	} catch (err) {
		return res.status(err.status || 500).json({ error: err.message });
	}
});

// 6. Announcements & Home Promo Management
router.get('/announcements', (_req, res) => {
	return res.json({
		announcements: all('SELECT * FROM announcements ORDER BY is_pinned DESC, id DESC'),
	});
});

router.post('/announcements', (req, res) => {
	const title = String(req.body.title || '').trim();
	const content = String(req.body.content || '').trim();
	const level = String(req.body.level || 'primary');
	const category = String(req.body.category || 'promo').trim().toLowerCase();
	const badgeText = String(req.body.badge_text || '').trim();
	const promoCode = String(req.body.promo_code || '').trim().toUpperCase();
	const ctaLabel = String(req.body.cta_label || '').trim();
	const ctaUrl = String(req.body.cta_url || '').trim();
	const expiresAt = String(req.body.expires_at || '').trim();
	const isPinned = req.body.is_pinned === false || req.body.is_pinned === 0 ? 0 : 1;
	const showPopup = req.body.show_popup === false || req.body.show_popup === 0 ? 0 : 1;
	const showOnHome = req.body.show_on_home === false || req.body.show_on_home === 0 ? 0 : 1;
	const isActive = req.body.is_active === false || req.body.is_active === 0 ? 0 : 1;
	if (!title || !content) return res.status(400).json({ error: 'Nhập tiêu đề và nội dung thông báo.' });
	const r = run(
		`INSERT INTO announcements
		 (title, content, level, category, badge_text, promo_code, cta_label, cta_url,
		  is_pinned, show_popup, show_on_home, is_active, expires_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
		[
			title,
			content,
			level,
			category,
			badgeText,
			promoCode,
			ctaLabel,
			ctaUrl,
			isPinned,
			showPopup,
			showOnHome,
			isActive,
			expiresAt,
		],
	);
	const created = get('SELECT * FROM announcements WHERE id = ?', [r.lastInsertRowid]);
	recordAuditLog({
		adminUser: req.user,
		action: 'announcement_create',
		targetType: 'announcement',
		targetId: created.id,
		summary: `Đăng thông báo "${title}" (Popup: ${showPopup ? 'Bật' : 'Tắt'}, Trang chủ: ${showOnHome ? 'Bật' : 'Tắt'})`,
		ipAddress: getClientIp(req),
	});
	return res.status(201).json({ announcement: created });
});

router.put('/announcements/:id', (req, res) => {
	const id = Number(req.params.id);
	const existing = get('SELECT * FROM announcements WHERE id = ?', [id]);
	if (!existing) return res.status(404).json({ error: 'Không tìm thấy thông báo.' });

	const title = req.body.title !== undefined ? String(req.body.title).trim() : existing.title;
	const content = req.body.content !== undefined ? String(req.body.content).trim() : existing.content;
	if (!title || !content) return res.status(400).json({ error: 'Tiêu đề và nội dung không được để trống.' });

	const level = req.body.level !== undefined ? String(req.body.level) : existing.level;
	const category =
		req.body.category !== undefined
			? String(req.body.category).trim().toLowerCase()
			: existing.category || 'promo';
	const badgeText = req.body.badge_text !== undefined ? String(req.body.badge_text).trim() : existing.badge_text || '';
	const promoCode =
		req.body.promo_code !== undefined
			? String(req.body.promo_code).trim().toUpperCase()
			: existing.promo_code || '';
	const ctaLabel = req.body.cta_label !== undefined ? String(req.body.cta_label).trim() : existing.cta_label || '';
	const ctaUrl = req.body.cta_url !== undefined ? String(req.body.cta_url).trim() : existing.cta_url || '';
	const expiresAt = req.body.expires_at !== undefined ? String(req.body.expires_at).trim() : existing.expires_at || '';
	const isPinned =
		req.body.is_pinned !== undefined ? (req.body.is_pinned ? 1 : 0) : Number(existing.is_pinned || 0);
	const showPopup =
		req.body.show_popup !== undefined ? (req.body.show_popup ? 1 : 0) : Number(existing.show_popup ?? 1);
	const showOnHome =
		req.body.show_on_home !== undefined ? (req.body.show_on_home ? 1 : 0) : Number(existing.show_on_home ?? 1);
	const isActive =
		req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : Number(existing.is_active ?? 1);

	run(
		`UPDATE announcements
		 SET title = ?, content = ?, level = ?, category = ?, badge_text = ?, promo_code = ?,
		     cta_label = ?, cta_url = ?, is_pinned = ?, show_popup = ?, show_on_home = ?,
		     is_active = ?, expires_at = ?, updated_at = datetime('now')
		 WHERE id = ?`,
		[
			title,
			content,
			level,
			category,
			badgeText,
			promoCode,
			ctaLabel,
			ctaUrl,
			isPinned,
			showPopup,
			showOnHome,
			isActive,
			expiresAt,
			id,
		],
	);
	const updated = get('SELECT * FROM announcements WHERE id = ?', [id]);
	recordAuditLog({
		adminUser: req.user,
		action: 'announcement_update',
		targetType: 'announcement',
		targetId: id,
		summary: `Cập nhật thông báo #${id} "${title}" (Active: ${isActive}, Popup: ${showPopup}, Home: ${showOnHome})`,
		ipAddress: getClientIp(req),
	});
	return res.json({ announcement: updated, message: 'Đã cập nhật thông báo!' });
});

router.delete('/announcements/:id', (req, res) => {
	const id = Number(req.params.id);
	run('DELETE FROM announcements WHERE id = ?', [id]);
	recordAuditLog({
		adminUser: req.user,
		action: 'announcement_delete',
		targetType: 'announcement',
		targetId: id,
		summary: `Xóa thông báo #${id}`,
		ipAddress: getClientIp(req),
	});
	return res.json({ message: 'Đã xóa thông báo.' });
});

// 7. Digital Resources Store, Hybrid Inventory & External Resource API Providers
router.get('/resources/providers', (_req, res) => {
	const rows = all(
		`SELECT p.*,
		        (SELECT COUNT(*) FROM resource_products rp WHERE rp.api_provider_id = p.id) AS linked_products
		 FROM resource_api_providers p
		 ORDER BY p.id ASC`,
	);
	return res.json({ providers: rows.map(sanitizeProviderForAdmin) });
});

router.post('/resources/providers', (req, res) => {
	try {
		const provider = saveResourceProvider({ body: req.body });
		recordAuditLog({
			actorId: req.user.id,
			actorUsername: req.user.username,
			action: 'resource_provider_create',
			targetType: 'resource_provider',
			targetId: String(provider.id),
			summary: `Thêm nguồn API Tài Nguyên "${provider.name}" (${provider.adapter_type})`,
			ip: getClientIp(req),
		});
		return res.status(201).json({ provider, message: `Đã thêm nguồn API "${provider.name}"!` });
	} catch (err) {
		return res.status(err.status || 400).json({ error: err.message });
	}
});

router.put('/resources/providers/:id', (req, res) => {
	try {
		const provider = saveResourceProvider({ id: Number(req.params.id), body: req.body });
		recordAuditLog({
			actorId: req.user.id,
			actorUsername: req.user.username,
			action: 'resource_provider_update',
			targetType: 'resource_provider',
			targetId: String(provider.id),
			summary: `Cập nhật nguồn API Tài Nguyên "${provider.name}"`,
			ip: getClientIp(req),
		});
		return res.json({ provider, message: `Đã cập nhật nguồn API "${provider.name}"!` });
	} catch (err) {
		return res.status(err.status || 400).json({ error: err.message });
	}
});

router.delete('/resources/providers/:id', (req, res) => {
	const id = Number(req.params.id);
	const existing = get('SELECT * FROM resource_api_providers WHERE id = ?', [id]);
	if (!existing) return res.status(404).json({ error: 'Không tìm thấy nguồn API tài nguyên.' });

	execTransaction(() => {
		run(
			`UPDATE resource_products
			 SET api_provider_id = NULL, remote_stock = 0,
			     source_mode = CASE WHEN source_mode = 'api_only' THEN 'local_only' ELSE source_mode END,
			     updated_at = datetime('now')
			 WHERE api_provider_id = ?`,
			[id],
			{ skipSave: true },
		);
		run('DELETE FROM resource_api_providers WHERE id = ?', [id], { skipSave: true });
	});
	recordAuditLog({
		actorId: req.user.id,
		actorUsername: req.user.username,
		action: 'resource_provider_delete',
		targetType: 'resource_provider',
		targetId: String(id),
		summary: `Xóa nguồn API Tài Nguyên "${existing.name}"`,
		ip: getClientIp(req),
	});
	return res.json({ message: `Đã xóa nguồn API "${existing.name}" và ngắt liên kết các sản phẩm gắn nguồn này.` });
});

router.post('/resources/providers/:id/sync', async (req, res) => {
	try {
		const result = await syncResourceProvider(Number(req.params.id));
		return res.json({
			...result,
			message: `Đồng bộ thành công! Quét ${result.remote_catalog_count} SP từ nguồn & cập nhật tồn kho ${result.linked_updated} SP liên kết.`,
		});
	} catch (err) {
		return res.status(err.status || 400).json({ error: err.message || 'Không thể kết nối tới API nguồn.' });
	}
});

router.post('/resources/providers/sync-all', async (_req, res) => {
	try {
		const result = await syncAllActiveResourceProviders();
		return res.json({
			...result,
			message: `Đã đồng bộ xong ${result.synced}/${result.checked} nguồn API tài nguyên đang hoạt động!`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

router.post('/resources/clear-demo', (req, res) => {
	try {
		const result = clearDemoResourceData({ adminUser: req.user, ipAddress: getClientIp(req) });
		return res.json(result);
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

router.get('/resources/products', (_req, res) => {
	const activeProvMap = getActiveProviderMap();
	const allProvMap = new Map();
	all('SELECT id, name, is_active FROM resource_api_providers').forEach((rp) => {
		allProvMap.set(Number(rp.id), rp);
	});
	const rows = all(
		`SELECT p.*,
		        (SELECT COUNT(*) FROM resource_stock_items s WHERE s.product_id = p.id AND s.status = 'available') AS available_stock,
		        (SELECT COUNT(*) FROM resource_stock_items s WHERE s.product_id = p.id AND s.status = 'sold') AS sold_stock,
		        (SELECT COALESCE(SUM(o.total_price), 0) FROM resource_orders o WHERE o.product_id = p.id AND o.status = 'completed') AS total_revenue,
		        (SELECT COALESCE(SUM(o.total_cost), 0) FROM resource_orders o WHERE o.product_id = p.id AND o.status = 'completed') AS total_cost
		 FROM resource_products p
		 ORDER BY p.sort_order ASC, p.id DESC`,
	);
	const products = rows.map((p) => {
		const info = computeProductStockInfo(p, activeProvMap);
		const linkedProv = p.api_provider_id ? allProvMap.get(Number(p.api_provider_id)) : null;
		return {
			...p,
			source_mode: info.source_mode,
			local_stock: info.local_stock,
			api_stock: info.api_stock,
			effective_stock: info.effective_stock,
			provider_name: linkedProv ? linkedProv.name : '',
			provider_is_active: linkedProv ? Boolean(linkedProv.is_active) : false,
			auto_sync_price: Boolean(p.auto_sync_price),
			is_demo_seed: Boolean(p.is_demo_seed),
		};
	});
	const demoSeedCount = products.filter((p) => p.is_demo_seed).length;
	return res.json({ products, demo_seed_count: demoSeedCount });
});

router.post('/resources/products', (req, res) => {
	try {
		const {
			group_slug,
			category,
			name,
			description,
			country,
			warranty,
			format_hint,
			delivery_type,
			source_mode,
			api_provider_id,
			remote_product_id,
			remote_stock,
			remote_cost_price,
			auto_sync_price,
			api_markup_percent,
			customer_input_label,
			customer_input_placeholder,
			cost_price,
			duration_days,
			price,
			original_price,
			badge,
			is_active,
			service_status,
			status_note,
		} = req.body;
		if (!category || !name) {
			return res.status(400).json({ error: 'Vui lòng nhập danh mục và tên sản phẩm tài nguyên.' });
		}
		const safePrice = Number.isFinite(Number(price)) ? Math.max(0, Math.round(Number(price))) : 0;
		const safeCost = Number.isFinite(Number(cost_price)) ? Math.max(0, Math.round(Number(cost_price))) : 0;
		const safeDuration = Number.isFinite(Number(duration_days))
			? Math.max(0, Math.round(Number(duration_days)))
			: 0;
		const safeOriginal = Number.isFinite(Number(original_price))
			? Math.max(0, Math.round(Number(original_price)))
			: 0;
		const safeOpStatus = ['active', 'slow', 'maintenance'].includes(String(service_status))
			? String(service_status)
			: 'active';
		const safeDelivery = String(delivery_type) === 'manual_fulfill' ? 'manual_fulfill' : 'instant_stock';
		const safeSourceMode =
			safeDelivery === 'manual_fulfill'
				? 'local_only'
				: VALID_SOURCE_MODES.includes(String(source_mode))
				? String(source_mode)
				: 'local_only';
		const safeApiProviderId =
			safeSourceMode !== 'local_only' && Number(api_provider_id) > 0 ? Number(api_provider_id) : null;
		const safeRemoteId = safeSourceMode !== 'local_only' ? String(remote_product_id || '').trim() : '';
		const safeRemoteStock = Number.isFinite(Number(remote_stock))
			? Math.max(0, Math.round(Number(remote_stock)))
			: 0;
		const safeRemoteCost = Number.isFinite(Number(remote_cost_price))
			? Math.max(0, Math.round(Number(remote_cost_price)))
			: 0;
		const safeAutoPrice = auto_sync_price ? 1 : 0;
		const safeMarkup = Number.isFinite(Number(api_markup_percent))
			? Math.max(0, Number(api_markup_percent))
			: 30;
		const safeGroupSlug =
			String(group_slug || 'marketing')
				.trim()
				.toLowerCase()
				.replace(/[^a-z0-9_-]/g, '') || 'marketing';

		const r = run(
			`INSERT INTO resource_products
			 (group_slug, category, name, description, country, warranty, format_hint, delivery_type,
			  source_mode, api_provider_id, remote_product_id, remote_stock, remote_cost_price, auto_sync_price, api_markup_percent,
			  customer_input_label, customer_input_placeholder, cost_price, duration_days,
			  price, original_price, badge, is_active, service_status, status_note)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			[
				safeGroupSlug,
				String(category).trim(),
				String(name).trim(),
				String(description || '').trim(),
				String(country || 'VN').trim(),
				String(warranty || 'Bảo hành đăng nhập lần đầu 24h').trim(),
				String(format_hint || (safeDelivery === 'manual_fulfill' ? 'Nâng cấp trực tiếp' : 'UID|PASS|2FA|MAIL')).trim(),
				safeDelivery,
				safeSourceMode,
				safeApiProviderId,
				safeRemoteId,
				safeRemoteStock,
				safeRemoteCost,
				safeAutoPrice,
				safeMarkup,
				String(customer_input_label || (safeDelivery === 'manual_fulfill' ? 'Nhập Email / Tài khoản cần xử lý' : '')).trim(),
				String(customer_input_placeholder || '').trim(),
				safeCost,
				safeDuration,
				safePrice,
				safeOriginal,
				String(badge || '').trim(),
				is_active === false ? 0 : 1,
				safeOpStatus,
				String(status_note || '').trim(),
			],
		);
		return res
			.status(201)
			.json({ product: get('SELECT * FROM resource_products WHERE id = ?', [r.lastInsertRowid]) });
	} catch (err) {
		return res.status(400).json({ error: err.message });
	}
});

router.put('/resources/products/:id', (req, res) => {
	const id = Number(req.params.id);
	const existing = get('SELECT * FROM resource_products WHERE id = ?', [id]);
	if (!existing) return res.status(404).json({ error: 'Không tìm thấy sản phẩm tài nguyên.' });

	const nextResOpStatus =
		req.body.service_status !== undefined &&
		['active', 'slow', 'maintenance'].includes(String(req.body.service_status))
			? String(req.body.service_status)
			: existing.service_status || 'active';
	const nextResNote =
		req.body.status_note !== undefined
			? String(req.body.status_note).trim()
			: existing.status_note || '';
	const nextDelivery =
		req.body.delivery_type !== undefined
			? String(req.body.delivery_type) === 'manual_fulfill'
				? 'manual_fulfill'
				: 'instant_stock'
			: existing.delivery_type || 'instant_stock';
	const nextSourceMode =
		nextDelivery === 'manual_fulfill'
			? 'local_only'
			: req.body.source_mode !== undefined && VALID_SOURCE_MODES.includes(String(req.body.source_mode))
			? String(req.body.source_mode)
			: existing.source_mode || 'local_only';
	const nextApiProviderId =
		req.body.api_provider_id !== undefined
			? Number(req.body.api_provider_id) > 0
				? Number(req.body.api_provider_id)
				: null
			: existing.api_provider_id || null;
	const nextRemoteId =
		req.body.remote_product_id !== undefined
			? String(req.body.remote_product_id || '').trim()
			: existing.remote_product_id || '';
	const nextRemoteStock =
		req.body.remote_stock !== undefined && Number.isFinite(Number(req.body.remote_stock))
			? Math.max(0, Math.round(Number(req.body.remote_stock)))
			: Number(existing.remote_stock || 0);
	const nextRemoteCost =
		req.body.remote_cost_price !== undefined && Number.isFinite(Number(req.body.remote_cost_price))
			? Math.max(0, Math.round(Number(req.body.remote_cost_price)))
			: Number(existing.remote_cost_price || 0);
	const nextAutoPrice =
		req.body.auto_sync_price !== undefined
			? req.body.auto_sync_price
				? 1
				: 0
			: Number(existing.auto_sync_price || 0);
	const nextMarkup =
		req.body.api_markup_percent !== undefined && Number.isFinite(Number(req.body.api_markup_percent))
			? Math.max(0, Number(req.body.api_markup_percent))
			: Number(existing.api_markup_percent || 30);
	const nextGroupSlug =
		req.body.group_slug !== undefined
			? String(req.body.group_slug)
					.trim()
					.toLowerCase()
					.replace(/[^a-z0-9_-]/g, '') || 'marketing'
			: existing.group_slug || 'marketing';

	run(
		`UPDATE resource_products
		 SET group_slug = ?, category = ?, name = ?, description = ?, country = ?, warranty = ?, format_hint = ?,
		     delivery_type = ?, source_mode = ?, api_provider_id = ?, remote_product_id = ?,
		     remote_stock = ?, remote_cost_price = ?, auto_sync_price = ?, api_markup_percent = ?,
		     customer_input_label = ?, customer_input_placeholder = ?, cost_price = ?, duration_days = ?,
		     price = ?, original_price = ?, badge = ?, is_active = ?, service_status = ?, status_note = ?, updated_at = datetime('now')
		 WHERE id = ?`,
		[
			nextGroupSlug,
			req.body.category ?? existing.category,
			req.body.name ?? existing.name,
			req.body.description ?? existing.description,
			req.body.country ?? existing.country,
			req.body.warranty ?? existing.warranty,
			req.body.format_hint ?? existing.format_hint,
			nextDelivery,
			nextSourceMode,
			nextSourceMode === 'local_only' ? null : nextApiProviderId,
			nextSourceMode === 'local_only' ? '' : nextRemoteId,
			nextRemoteStock,
			nextRemoteCost,
			nextAutoPrice,
			nextMarkup,
			req.body.customer_input_label !== undefined
				? String(req.body.customer_input_label).trim()
				: existing.customer_input_label || '',
			req.body.customer_input_placeholder !== undefined
				? String(req.body.customer_input_placeholder).trim()
				: existing.customer_input_placeholder || '',
			req.body.cost_price !== undefined && Number.isFinite(Number(req.body.cost_price))
				? Math.max(0, Math.round(Number(req.body.cost_price)))
				: Number(existing.cost_price || 0),
			req.body.duration_days !== undefined && Number.isFinite(Number(req.body.duration_days))
				? Math.max(0, Math.round(Number(req.body.duration_days)))
				: Number(existing.duration_days || 0),
			req.body.price !== undefined && Number.isFinite(Number(req.body.price))
				? Math.max(0, Math.round(Number(req.body.price)))
				: existing.price,
			req.body.original_price !== undefined && Number.isFinite(Number(req.body.original_price))
				? Math.max(0, Math.round(Number(req.body.original_price)))
				: existing.original_price,
			req.body.badge ?? existing.badge,
			req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active,
			nextResOpStatus,
			nextResNote,
			id,
		],
	);
	return res.json({ product: get('SELECT * FROM resource_products WHERE id = ?', [id]) });
});

router.delete('/resources/products/:id', (req, res) => {
	const id = Number(req.params.id);
	const existing = get('SELECT * FROM resource_products WHERE id = ?', [id]);
	if (!existing) return res.status(404).json({ error: 'Không tìm thấy sản phẩm.' });

	const orderRef = get('SELECT COUNT(*) AS count FROM resource_orders WHERE product_id = ?', [id]);
	if (orderRef && orderRef.count > 0) {
		run("UPDATE resource_products SET is_active = 0, updated_at = datetime('now') WHERE id = ?", [
			id,
		]);
		return res.json({
			archived: true,
			message: 'Sản phẩm đã có khách mua nên hệ thống tự động ẩn thay vì xóa vĩnh viễn.',
		});
	}

	execTransaction(() => {
		run('DELETE FROM resource_stock_items WHERE product_id = ?', [id], { skipSave: true });
		run('DELETE FROM resource_products WHERE id = ?', [id], { skipSave: true });
	});
	return res.json({ archived: false, message: 'Đã xóa sản phẩm và tồn kho kèm theo!' });
});

router.get('/resources/products/:id/stock', (req, res) => {
	const productId = Number(req.params.id);
	const product = get('SELECT * FROM resource_products WHERE id = ?', [productId]);
	if (!product) return res.status(404).json({ error: 'Không tìm thấy sản phẩm.' });

	const items = all(
		`SELECT id, content, status, order_id, created_at, sold_at
		 FROM resource_stock_items
		 WHERE product_id = ?
		 ORDER BY CASE WHEN status = 'available' THEN 0 ELSE 1 END, id DESC
		 LIMIT 300`,
		[productId],
	);
	return res.json({ product, items });
});

router.post('/resources/products/:id/stock', (req, res) => {
	try {
		const productId = Number(req.params.id);
		const product = get('SELECT * FROM resource_products WHERE id = ?', [productId]);
		if (!product) return res.status(404).json({ error: 'Không tìm thấy sản phẩm.' });

		const rawLines = Array.isArray(req.body.lines)
			? req.body.lines
			: String(req.body.content || '').split('\n');
		const cleaned = rawLines.map((l) => String(l || '').trim()).filter(Boolean);
		if (cleaned.length === 0) {
			return res.status(400).json({ error: 'Vui lòng dán ít nhất 1 dòng tài nguyên để nhập kho.' });
		}

		const dedupe = req.body.dedupe !== false;
		const existingSet = new Set(
			dedupe
				? all('SELECT content FROM resource_stock_items WHERE product_id = ?', [productId]).map(
						(r) => r.content,
				  )
				: [],
		);

		let added = 0;
		let skipped = 0;
		execTransaction(() => {
			cleaned.forEach((line) => {
				if (dedupe && existingSet.has(line)) {
					skipped += 1;
					return;
				}
				existingSet.add(line);
				run(
					`INSERT INTO resource_stock_items (product_id, content, status) VALUES (?, ?, 'available')`,
					[productId, line],
					{ skipSave: true },
				);
				added += 1;
			});
		});

		return res.status(201).json({
			added,
			skipped,
			message: `Đã nhập kho thành công ${added} dòng tài nguyên${skipped > 0 ? ` (bỏ qua ${skipped} dòng trùng)` : ''}!`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

router.delete('/resources/stock/:itemId', (req, res) => {
	const itemId = Number(req.params.itemId);
	const item = get('SELECT * FROM resource_stock_items WHERE id = ?', [itemId]);
	if (!item) return res.status(404).json({ error: 'Không tìm thấy dòng tồn kho.' });
	if (item.status === 'sold') {
		return res.status(400).json({ error: 'Không thể xóa dòng tài nguyên đã giao cho khách.' });
	}
	run('DELETE FROM resource_stock_items WHERE id = ?', [itemId]);
	return res.json({ message: 'Đã xóa dòng tồn kho.' });
});

router.delete('/resources/products/:id/stock-available', (req, res) => {
	const productId = Number(req.params.id);
	run(`DELETE FROM resource_stock_items WHERE product_id = ? AND status = 'available'`, [
		productId,
	]);
	return res.json({ message: 'Đã dọn sạch toàn bộ tồn kho chưa bán của sản phẩm này.' });
});

router.get('/resources/orders', (_req, res) => {
	const orders = all(
		`SELECT o.*, u.username, u.full_name, rp.name AS api_provider_name
		 FROM resource_orders o
		 JOIN users u ON u.id = o.user_id
		 LEFT JOIN resource_api_providers rp ON rp.id = o.api_provider_id
		 ORDER BY CASE WHEN o.status IN ('pending', 'processing') THEN 0 ELSE 1 END, o.id DESC
		 LIMIT 250`,
	);
	return res.json({ orders });
});

// Fulfill / Complete / Refund Manual Upgrade Digital Orders (Netflix, Canva Pro, ChatGPT, Proxy renewal...)
router.post('/resources/orders/:id/fulfill', (req, res) => {
	try {
		const id = Number(req.params.id);
		const action = String(req.body.action || 'complete').toLowerCase();
		const fulfillmentData = String(req.body.fulfillment_data || '').trim();
		const adminNote = String(req.body.admin_note || '').trim();

		const order = get('SELECT * FROM resource_orders WHERE id = ?', [id]);
		if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn mua tài nguyên.' });

		if (action === 'refund') {
			if (order.status === 'refunded') {
				return res.status(400).json({ error: 'Đơn này đã được hoàn tiền trước đó rồi.' });
			}
			const refundAmt = Math.max(0, Math.round(Number(order.total_price || 0)));
			execTransaction(() => {
				if (refundAmt > 0) {
					applyWalletDelta({
						userId: order.user_id,
						type: 'refund',
						delta: refundAmt,
						spentDelta: -refundAmt,
						description: `Hoàn tiền hủy đơn tài nguyên ${order.order_code}${
							adminNote ? ` (${adminNote})` : ''
						}`,
						refId: `RES-REF-${order.id}`,
						inTransaction: true,
					});
				}
				run(
					`UPDATE resource_orders
					 SET status = 'refunded', admin_note = ?, updated_at = datetime('now')
					 WHERE id = ?`,
					[adminNote || 'Đã hủy & hoàn tiền 100% về ví khách', id],
					{ skipSave: true },
				);
			});
			recordAuditLog({
				actorId: req.user.id,
				actorUsername: req.user.username,
				action: 'resource_order_refund',
				targetType: 'resource_order',
				targetId: String(id),
				summary: `Hoàn tiền ${refundAmt.toLocaleString('vi-VN')} đ đơn tài nguyên ${order.order_code}`,
				ip: getClientIp(req),
			});
			return res.json({
				order: get('SELECT * FROM resource_orders WHERE id = ?', [id]),
				message: `Đã hủy đơn ${order.order_code} và hoàn ${refundAmt.toLocaleString('vi-VN')} đ vào ví khách!`,
			});
		}

		if (action === 'processing') {
			run(
				`UPDATE resource_orders
				 SET status = 'processing', admin_note = ?, updated_at = datetime('now')
				 WHERE id = ?`,
				[adminNote || 'Đang xử lý nâng cấp', id],
			);
			return res.json({
				order: get('SELECT * FROM resource_orders WHERE id = ?', [id]),
				message: `Đã chuyển đơn ${order.order_code} sang Đang xử lý.`,
			});
		}

		const durationDays = Number(order.duration_days || 0);
		const expiresAt =
			order.expires_at ||
			(durationDays > 0
				? new Date(Date.now() + durationDays * 86400000).toISOString().slice(0, 19).replace('T', ' ')
				: '');
		run(
			`UPDATE resource_orders
			 SET status = 'completed', fulfillment_data = ?, admin_note = ?, expires_at = ?, updated_at = datetime('now')
			 WHERE id = ?`,
			[
				fulfillmentData || order.fulfillment_data || 'Đã kích hoạt / bàn giao thành công.',
				adminNote || order.admin_note || '',
				expiresAt,
				id,
			],
		);
		recordAuditLog({
			actorId: req.user.id,
			actorUsername: req.user.username,
			action: 'resource_order_complete',
			targetType: 'resource_order',
			targetId: String(id),
			summary: `Hoàn thành & bàn giao đơn tài nguyên ${order.order_code}`,
			ip: getClientIp(req),
		});
		return res.json({
			order: get('SELECT * FROM resource_orders WHERE id = ?', [id]),
			message: `Đã hoàn thành và bàn giao kết quả đơn ${order.order_code} cho khách!`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

// ==================== DYNAMIC CATALOG GROUPS (SMM PLATFORMS & STORE VERTICALS) ====================
router.get('/catalog-groups', (req, res) => {
	const scope = String(req.query.scope || '').trim().toLowerCase();
	const rows =
		scope === 'smm' || scope === 'resource'
			? all('SELECT * FROM catalog_groups WHERE scope = ? ORDER BY sort_order ASC, id ASC', [scope])
			: all('SELECT * FROM catalog_groups ORDER BY scope ASC, sort_order ASC, id ASC');
	return res.json({
		groups: rows.map((g) => ({ ...g, is_active: !!g.is_active })),
	});
});

router.post('/catalog-groups', (req, res) => {
	try {
		const scope = String(req.body.scope || 'resource').toLowerCase() === 'smm' ? 'smm' : 'resource';
		const name = String(req.body.name || '').trim();
		const rawSlug = String(req.body.slug || name)
			.normalize('NFD')
			.replace(/[\u0300-\u036f]/g, '')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '_')
			.replace(/^_+|_+$/g, '')
			.slice(0, 32);
		if (!name || !rawSlug) {
			return res.status(400).json({ error: 'Vui lòng nhập tên nhóm ngành / nền tảng hợp lệ.' });
		}
		const icon = String(req.body.icon || (scope === 'smm' ? 'Public' : 'Category')).trim();
		const color = String(req.body.color || 'primary').trim();
		const accentHex = String(req.body.accent_hex || '#0e7490').trim();
		const description = String(req.body.description || '').trim();
		const sortOrder = Number.isFinite(Number(req.body.sort_order)) ? Number(req.body.sort_order) : 50;

		const r = run(
			`INSERT INTO catalog_groups (scope, slug, name, icon, color, accent_hex, description, sort_order, is_active)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
			[scope, rawSlug, name, icon, color, accentHex, description, sortOrder],
		);
		const created = get('SELECT * FROM catalog_groups WHERE id = ?', [r.lastInsertRowid]);
		return res.status(201).json({
			group: { ...created, is_active: !!created.is_active },
			message: `Đã thêm "${name}" vào hệ thống (mã: ${rawSlug})!`,
		});
	} catch (err) {
		return res.status(400).json({ error: err.message });
	}
});

router.put('/catalog-groups/:id', (req, res) => {
	const id = Number(req.params.id);
	const existing = get('SELECT * FROM catalog_groups WHERE id = ?', [id]);
	if (!existing) return res.status(404).json({ error: 'Không tìm thấy nhóm ngành / nền tảng.' });

	run(
		`UPDATE catalog_groups
		 SET name = ?, icon = ?, color = ?, accent_hex = ?, description = ?, sort_order = ?, is_active = ?
		 WHERE id = ?`,
		[
			req.body.name !== undefined ? String(req.body.name).trim() : existing.name,
			req.body.icon !== undefined ? String(req.body.icon).trim() : existing.icon,
			req.body.color !== undefined ? String(req.body.color).trim() : existing.color,
			req.body.accent_hex !== undefined ? String(req.body.accent_hex).trim() : existing.accent_hex,
			req.body.description !== undefined ? String(req.body.description).trim() : existing.description,
			req.body.sort_order !== undefined && Number.isFinite(Number(req.body.sort_order))
				? Number(req.body.sort_order)
				: existing.sort_order,
			req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active,
			id,
		],
	);
	const updated = get('SELECT * FROM catalog_groups WHERE id = ?', [id]);
	return res.json({
		group: { ...updated, is_active: !!updated.is_active },
		message: `Đã cập nhật "${updated.name}"!`,
	});
});

router.delete('/catalog-groups/:id', (req, res) => {
	const id = Number(req.params.id);
	const existing = get('SELECT * FROM catalog_groups WHERE id = ?', [id]);
	if (!existing) return res.status(404).json({ error: 'Không tìm thấy nhóm ngành / nền tảng.' });

	const inUse =
		existing.scope === 'smm'
			? get('SELECT COUNT(*) AS cnt FROM services WHERE platform = ?', [existing.slug])?.cnt
			: get('SELECT COUNT(*) AS cnt FROM resource_products WHERE group_slug = ?', [existing.slug])?.cnt;
	if (Number(inUse || 0) > 0) {
		run('UPDATE catalog_groups SET is_active = 0 WHERE id = ?', [id]);
		return res.json({
			archived: true,
			message: `Nhóm đang chứa ${inUse} sản phẩm/dịch vụ nên đã chuyển sang tạm ẩn thay vì xóa.`,
		});
	}
	run('DELETE FROM catalog_groups WHERE id = ?', [id]);
	return res.json({ archived: false, message: `Đã xóa "${existing.name}" thành công!` });
});

// ==================== 1-CLICK UTF-8 EXCEL CSV REPORT EXPORT (ADMIN ONLY) ====================
function csvCell(val) {
	const str = String(val ?? '');
	if (/[",\r\n]/.test(str)) {
		return `"${str.replace(/"/g, '""')}"`;
	}
	return str;
}

router.get('/export/csv', (req, res) => {
	const type = String(req.query.type || 'orders').toLowerCase();
	let headers = [];
	let rows = [];

	if (type === 'users') {
		headers = ['ID', 'Username', 'Họ tên', 'Email', 'SĐT', 'Vai trò', 'Cấp bậc', 'Số dư (VNĐ)', 'Tổng nạp', 'Tổng tiêu', 'Trạng thái', 'Ngày tạo'];
		rows = all('SELECT * FROM users ORDER BY id DESC LIMIT 10000').map((u) => [
			u.id,
			u.username,
			u.full_name,
			u.email,
			u.phone,
			u.role,
			u.tier,
			Math.round(Number(u.balance || 0)),
			Math.round(Number(u.total_deposited || 0)),
			Math.round(Number(u.total_spent || 0)),
			u.is_active ? 'Hoạt động' : 'Đã khóa',
			u.created_at,
		]);
	} else if (type === 'deposits') {
		headers = ['ID', 'Username', 'Số tiền (VNĐ)', 'Thưởng KM', 'Phương thức', 'Ngân hàng', 'Nội dung CK', 'Mã GD ngoài', 'Trạng thái', 'Thời gian'];
		rows = all(
			`SELECT d.*, u.username FROM deposits d JOIN users u ON u.id = d.user_id ORDER BY d.id DESC LIMIT 10000`,
		).map((d) => [
			d.id,
			d.username,
			Math.round(Number(d.amount || 0)),
			Math.round(Number(d.bonus || 0)),
			d.method,
			d.bank_name,
			d.transfer_code,
			d.external_tx_id || '',
			d.status,
			d.created_at,
		]);
	} else if (type === 'resource_orders') {
		headers = ['Mã đơn', 'Username', 'Sản phẩm', 'Danh mục', 'Kiểu giao', 'SL', 'Doanh thu', 'Giá vốn', 'Lãi ròng', 'Trạng thái', 'Hết hạn', 'Thời gian'];
		rows = all(
			`SELECT o.*, u.username FROM resource_orders o JOIN users u ON u.id = o.user_id ORDER BY o.id DESC LIMIT 10000`,
		).map((o) => [
			o.order_code,
			o.username,
			o.product_name,
			o.category,
			o.delivery_type || 'instant_stock',
			o.quantity,
			Math.round(Number(o.total_price || 0)),
			Math.round(Number(o.total_cost || 0)),
			Math.round(Number(o.total_price || 0) - Number(o.total_cost || 0)),
			o.status,
			o.expires_at || '',
			o.created_at,
		]);
	} else if (type === 'audit_logs') {
		headers = ['ID', 'Người thực hiện', 'Hành động', 'Đối tượng', 'Tóm tắt', 'IP', 'Thời gian'];
		rows = all('SELECT * FROM admin_audit_logs ORDER BY id DESC LIMIT 10000').map((l) => [
			l.id,
			l.actor_username,
			l.action,
			`${l.target_type}#${l.target_id}`,
			l.summary,
			l.ip,
			l.created_at,
		]);
	} else {
		headers = ['Mã đơn', 'Username', 'Nền tảng', 'Dịch vụ', 'Link', 'Số lượng', 'Còn lại', 'Doanh thu', 'Giá vốn', 'Lãi ròng', 'Nguồn API', 'Trạng thái', 'Thời gian'];
		rows = all(
			`SELECT o.*, u.username FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.id DESC LIMIT 10000`,
		).map((o) => [
			o.id,
			o.username,
			o.platform,
			o.service_name,
			o.link,
			o.quantity,
			o.remains,
			Math.round(Number(o.charge || 0)),
			Math.round(Number(o.provider_cost || 0)),
			Math.round(Number(o.charge || 0) - Number(o.provider_cost || 0)),
			o.provider_name || '',
			o.status,
			o.created_at,
		]);
	}

	recordAuditLog({
		actorId: req.user.id,
		actorUsername: req.user.username,
		action: 'export_csv',
		targetType: 'report',
		targetId: type,
		summary: `Xuất báo cáo Excel CSV (${type}, ${rows.length} dòng)`,
		ip: getClientIp(req),
	});

	const csvLines = [headers.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))];
	const csvContent = `\uFEFF${csvLines.join('\r\n')}`;
	const stamp = new Date().toISOString().slice(0, 10);
	res.setHeader('Content-Type', 'text/csv; charset=utf-8');
	res.setHeader('Content-Disposition', `attachment; filename="s88-${type}-${stamp}.csv"`);
	return res.send(csvContent);
});

// ==================== PHASE 2 COMPETITIVE ADMIN ROUTES ====================

// Gói A: Net Profit Analytics & Provider Reliability Scorecard
router.get('/analytics/profit', (req, res) => {
	const days = Number(req.query.days || 14);
	return res.json({ analytics: getProfitAnalytics(days) });
});

router.post('/service-updates', (req, res) => {
	const serviceName = String(req.body.service_name || '').trim();
	const note = String(req.body.note || '').trim();
	if (!serviceName || !note) {
		return res.status(400).json({ error: 'Vui lòng nhập tên dịch vụ và nội dung cập nhật.' });
	}
	recordServiceChange({
		serviceId: req.body.service_id || null,
		providerServiceId: req.body.provider_service_id || '',
		serviceName,
		platform: req.body.platform || 'other',
		changeType: req.body.change_type || 'info',
		oldValue: req.body.old_value || '',
		newValue: req.body.new_value || '',
		note,
	});
	return res.status(201).json({ message: 'Đã đăng bản tin cập nhật dịch vụ!' });
});

// Gói B: VIP Monthly Subscriptions Management
router.get('/subscriptions', (_req, res) => {
	const subscriptions = all(
		`SELECT s.*, u.username, u.full_name
		 FROM vip_subscriptions s
		 JOIN users u ON u.id = s.user_id
		 ORDER BY s.id DESC
		 LIMIT 200`,
	);
	return res.json({ subscriptions });
});

router.patch('/subscriptions/:id', (req, res) => {
	const id = Number(req.params.id);
	const sub = get('SELECT * FROM vip_subscriptions WHERE id = ?', [id]);
	if (!sub) return res.status(404).json({ error: 'Không tìm thấy gói VIP.' });

	const allowed = ['active', 'paused', 'expired', 'canceled'];
	const nextStatus =
		req.body.status && allowed.includes(req.body.status) ? req.body.status : sub.status;
	const nextPosts =
		req.body.posts_delivered !== undefined
			? Math.max(0, Math.round(Number(req.body.posts_delivered)))
			: sub.posts_delivered;
	const nextNote = req.body.note !== undefined ? String(req.body.note).trim() : sub.note;

	run(
		`UPDATE vip_subscriptions
		 SET status = ?, posts_delivered = ?, note = ?, updated_at = datetime('now')
		 WHERE id = ?`,
		[nextStatus, nextPosts, nextNote, id],
	);
	return res.json({
		subscription: get('SELECT * FROM vip_subscriptions WHERE id = ?', [id]),
		message: `Đã cập nhật gói VIP #${id}!`,
	});
});

// Gói C: 1-Click Digital Resource Warranty Claims Resolution (Replace from stock OR Refund)
router.get('/resource-warranties', (_req, res) => {
	const claims = all(
		`SELECT c.*, u.username, u.full_name,
		        si.source_type AS item_source_type, si.remote_order_id AS item_remote_order_id,
		        rp.name AS item_provider_name,
		        (SELECT COUNT(*) FROM resource_stock_items s WHERE s.product_id = c.product_id AND s.status = 'available') AS available_stock
		 FROM resource_warranty_claims c
		 JOIN users u ON u.id = c.user_id
		 LEFT JOIN resource_stock_items si ON si.id = c.stock_item_id
		 LEFT JOIN resource_api_providers rp ON rp.id = si.provider_id
		 ORDER BY CASE WHEN c.status = 'pending' THEN 0 ELSE 1 END, c.id DESC
		 LIMIT 200`,
	);
	return res.json({ claims });
});

router.post('/resource-warranties/:id/resolve', (req, res) => {
	try {
		const id = Number(req.params.id);
		const action = String(req.body.action || '').toLowerCase(); // 'replace' | 'refund' | 'reject'
		const adminNote = String(req.body.admin_note || '').trim();

		const claim = get('SELECT * FROM resource_warranty_claims WHERE id = ?', [id]);
		if (!claim) return res.status(404).json({ error: 'Không tìm thấy yêu cầu bảo hành.' });
		if (claim.status !== 'pending') {
			return res.status(400).json({ error: 'Yêu cầu bảo hành này đã được xử lý trước đó.' });
		}

		if (action === 'replace') {
			const result = execTransaction(() => {
				const freshStock = get(
					`SELECT id, content FROM resource_stock_items
					 WHERE product_id = ? AND status = 'available'
					 ORDER BY id ASC LIMIT 1`,
					[claim.product_id],
				);
				if (!freshStock) {
					throw Object.assign(
						new Error(
							'Sản phẩm này hiện đã hết tồn kho để đổi mới. Hãy nhập thêm kho hoặc chọn Hoàn tiền ví!',
						),
						{ status: 400 },
					);
				}
				run(
					`UPDATE resource_stock_items SET status = 'sold', order_id = ?, sold_at = datetime('now') WHERE id = ?`,
					[claim.order_id, freshStock.id],
					{ skipSave: true },
				);
				run(
					`UPDATE resource_warranty_claims
					 SET status = 'replaced', replacement_stock_id = ?, replacement_content = ?,
					     admin_note = ?, updated_at = datetime('now')
					 WHERE id = ?`,
					[freshStock.id, freshStock.content, adminNote || 'Đã đổi tự động 1 dòng mới từ kho', id],
					{ skipSave: true },
				);
				return freshStock;
			});

			return res.json({
				claim: get('SELECT * FROM resource_warranty_claims WHERE id = ?', [id]),
				replacement_content: result.content,
				message: `Đã tự động xuất 1 dòng mới từ kho đổi bảo hành cho yêu cầu #${id}!`,
			});
		}

		if (action === 'refund') {
			const order = get('SELECT unit_price FROM resource_orders WHERE id = ?', [claim.order_id]);
			const refundAmt = Math.max(0, Math.round(Number(req.body.refund_amount || order?.unit_price || 0)));
			execTransaction(() => {
				if (refundAmt > 0) {
					applyWalletDelta({
						userId: claim.user_id,
						type: 'refund',
						delta: refundAmt,
						spentDelta: -refundAmt,
						description: `Hoàn tiền bảo hành tài nguyên đơn ${claim.order_code} (Yêu cầu #${id})`,
						refId: `RES-WAR-${id}`,
						inTransaction: true,
					});
				}
				run(
					`UPDATE resource_warranty_claims
					 SET status = 'refunded', refund_amount = ?, admin_note = ?, updated_at = datetime('now')
					 WHERE id = ?`,
					[refundAmt, adminNote || 'Đã hoàn tiền vào ví khách', id],
					{ skipSave: true },
				);
			});
			return res.json({
				claim: get('SELECT * FROM resource_warranty_claims WHERE id = ?', [id]),
				message: `Đã hoàn ${refundAmt.toLocaleString('vi-VN')} đ vào ví khách cho yêu cầu #${id}!`,
			});
		}

		if (action === 'reject') {
			run(
				`UPDATE resource_warranty_claims
				 SET status = 'rejected', admin_note = ?, updated_at = datetime('now')
				 WHERE id = ?`,
				[adminNote || 'Không đủ điều kiện bảo hành', id],
			);
			return res.json({
				claim: get('SELECT * FROM resource_warranty_claims WHERE id = ?', [id]),
				message: `Đã từ chối yêu cầu bảo hành #${id}.`,
			});
		}

		return res.status(400).json({ error: 'Hành động xử lý không hợp lệ (replace / refund / reject).' });
	} catch (err) {
		return res.status(err.status || 500).json({ error: err.message });
	}
});

// Gói D: White-Label Child Panel Reseller Requests Management
router.get('/child-panels', (_req, res) => {
	const panels = all(
		`SELECT c.*, u.username, u.full_name
		 FROM child_panel_requests c
		 JOIN users u ON u.id = c.user_id
		 ORDER BY CASE WHEN c.status = 'pending' THEN 0 ELSE 1 END, c.id DESC
		 LIMIT 100`,
	);
	return res.json({ panels });
});

router.patch('/child-panels/:id', (req, res) => {
	try {
		const id = Number(req.params.id);
		const panel = get('SELECT * FROM child_panel_requests WHERE id = ?', [id]);
		if (!panel) return res.status(404).json({ error: 'Không tìm thấy yêu cầu Web Con.' });

		const allowed = ['pending', 'active', 'suspended', 'rejected'];
		const nextStatus =
			req.body.status && allowed.includes(req.body.status) ? req.body.status : panel.status;
		const adminNote = req.body.admin_note !== undefined ? String(req.body.admin_note).trim() : panel.admin_note;

		execTransaction(() => {
			if (nextStatus === 'rejected' && panel.status === 'pending' && Number(panel.monthly_price) > 0) {
				applyWalletDelta({
					userId: panel.user_id,
					type: 'refund',
					delta: Number(panel.monthly_price),
					spentDelta: -Number(panel.monthly_price),
					description: `Hoàn phí thuê Web Con ${panel.domain} (từ chối yêu cầu #${id})`,
					refId: `CP-REF-${id}`,
					inTransaction: true,
				});
			}
			run(
				`UPDATE child_panel_requests
				 SET status = ?, admin_note = ?, updated_at = datetime('now')
				 WHERE id = ?`,
				[nextStatus, adminNote, id],
				{ skipSave: true },
			);
		});

		return res.json({
			panel: get('SELECT * FROM child_panel_requests WHERE id = ?', [id]),
			message: `Đã cập nhật trạng thái Web Con ${panel.domain} → ${nextStatus.toUpperCase()}!`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

// ==================== SMART GROWTH COMBOS & FREE TRIAL 0đ ADMIN ====================
router.get('/combos', (_req, res) => {
	const rows = all('SELECT * FROM service_combos ORDER BY sort_order ASC, id DESC');
	const combos = rows.map((r) => hydrateCombo(r, 'member'));
	const recentOrders = all(
		`SELECT co.*, u.username
		 FROM combo_orders co
		 JOIN users u ON u.id = co.user_id
		 ORDER BY co.id DESC LIMIT 50`,
	);
	return res.json({ combos, recent_orders: recentOrders });
});

router.post('/combos', (req, res) => {
	try {
		const name = String(req.body.name || '').trim();
		const platform = String(req.body.platform || 'tiktok').trim().toLowerCase();
		const badge = String(req.body.badge || '').trim();
		const description = String(req.body.description || '').trim();
		const comboPrice = Math.max(1000, Math.round(Number(req.body.combo_price || 0)));
		const rawItems = Array.isArray(req.body.items) ? req.body.items : [];

		if (!name) return res.status(400).json({ error: 'Vui lòng nhập tên gói Combo.' });
		const cleanItems = rawItems
			.map((it) => ({
				service_id: Number(it.service_id),
				quantity: Math.max(1, Math.round(Number(it.quantity || 100))),
			}))
			.filter((it) => Number.isInteger(it.service_id) && it.service_id > 0);

		if (cleanItems.length === 0) {
			return res.status(400).json({ error: 'Combo phải chứa ít nhất 1 dịch vụ thành phần.' });
		}

		const originalPrice = cleanItems.reduce((sum, it) => {
			const s = get('SELECT sell_rate FROM services WHERE id = ?', [it.service_id]);
			return sum + Math.round(((s?.sell_rate || 0) * it.quantity) / 1000);
		}, 0);

		const r = run(
			`INSERT INTO service_combos (platform, name, badge, description, items_json, original_price, combo_price, is_active, sort_order)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			[
				platform,
				name,
				badge,
				description,
				JSON.stringify(cleanItems),
				originalPrice,
				comboPrice,
				req.body.is_active === false ? 0 : 1,
				Number(req.body.sort_order || 0),
			],
		);
		const created = get('SELECT * FROM service_combos WHERE id = ?', [r.lastInsertRowid]);
		return res.status(201).json({
			combo: hydrateCombo(created, 'member'),
			message: `Đã tạo gói Combo "${name}" thành công!`,
		});
	} catch (err) {
		return res.status(400).json({ error: err.message });
	}
});

router.put('/combos/:id', (req, res) => {
	try {
		const id = Number(req.params.id);
		const existing = get('SELECT * FROM service_combos WHERE id = ?', [id]);
		if (!existing) return res.status(404).json({ error: 'Không tìm thấy gói Combo.' });

		let itemsJson = existing.items_json;
		let originalPrice = Number(existing.original_price || 0);
		if (Array.isArray(req.body.items)) {
			const cleanItems = req.body.items
				.map((it) => ({
					service_id: Number(it.service_id),
					quantity: Math.max(1, Math.round(Number(it.quantity || 100))),
				}))
				.filter((it) => Number.isInteger(it.service_id) && it.service_id > 0);
			if (cleanItems.length === 0) {
				return res.status(400).json({ error: 'Combo phải có ít nhất 1 dịch vụ.' });
			}
			itemsJson = JSON.stringify(cleanItems);
			originalPrice = cleanItems.reduce((sum, it) => {
				const s = get('SELECT sell_rate FROM services WHERE id = ?', [it.service_id]);
				return sum + Math.round(((s?.sell_rate || 0) * it.quantity) / 1000);
			}, 0);
		}

		run(
			`UPDATE service_combos
			 SET platform = ?, name = ?, badge = ?, description = ?, items_json = ?,
			     original_price = ?, combo_price = ?, is_active = ?, updated_at = datetime('now')
			 WHERE id = ?`,
			[
				req.body.platform !== undefined ? String(req.body.platform).toLowerCase() : existing.platform,
				req.body.name !== undefined ? String(req.body.name).trim() : existing.name,
				req.body.badge !== undefined ? String(req.body.badge).trim() : existing.badge,
				req.body.description !== undefined ? String(req.body.description).trim() : existing.description,
				itemsJson,
				originalPrice,
				req.body.combo_price !== undefined
					? Math.max(1000, Math.round(Number(req.body.combo_price)))
					: existing.combo_price,
				req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active,
				id,
			],
		);
		const updated = get('SELECT * FROM service_combos WHERE id = ?', [id]);
		return res.json({
			combo: hydrateCombo(updated, 'member'),
			message: `Đã cập nhật gói Combo "${updated.name}"!`,
		});
	} catch (err) {
		return res.status(400).json({ error: err.message });
	}
});

router.delete('/combos/:id', (req, res) => {
	const id = Number(req.params.id);
	run('DELETE FROM service_combos WHERE id = ?', [id]);
	return res.json({ message: 'Đã xóa gói Combo.' });
});

router.get('/free-trial', (_req, res) => {
	const s = getAllSettings();
	const claims = all(
		`SELECT c.*, u.username, u.full_name
		 FROM free_trial_claims c
		 JOIN users u ON u.id = c.user_id
		 ORDER BY c.id DESC LIMIT 100`,
	);
	return res.json({
		config: {
			enabled: s.free_trial_enabled === '1',
			service_id: Number(s.free_trial_service_id || 1),
			quantity: Number(s.free_trial_quantity || 100),
			max_per_ip: Number(s.free_trial_max_per_ip || 2),
			title: s.free_trial_title || 'Quà Tặng Dùng Thử Miễn Phí 0đ',
			note: s.free_trial_note || '',
		},
		claims,
	});
});

router.put('/free-trial', (req, res) => {
	const b = req.body || {};
	execTransaction(() => {
		if (b.enabled !== undefined) setSetting('free_trial_enabled', b.enabled ? '1' : '0', { skipSave: true });
		if (b.service_id !== undefined && Number(b.service_id) > 0) {
			setSetting('free_trial_service_id', String(Number(b.service_id)), { skipSave: true });
		}
		if (b.quantity !== undefined && Number(b.quantity) > 0) {
			setSetting('free_trial_quantity', String(Math.round(Number(b.quantity))), { skipSave: true });
		}
		if (b.max_per_ip !== undefined && Number(b.max_per_ip) > 0) {
			setSetting('free_trial_max_per_ip', String(Math.round(Number(b.max_per_ip))), { skipSave: true });
		}
		if (b.title !== undefined) setSetting('free_trial_title', String(b.title).trim(), { skipSave: true });
		if (b.note !== undefined) setSetting('free_trial_note', String(b.note).trim(), { skipSave: true });
	});
	return res.json({ message: 'Đã lưu cấu hình Gói Dùng thử Miễn phí 0đ!' });
});

// ==================== DATABASE AUTO-BACKUP & TELEGRAM EXPORT ====================
router.get('/backups', (_req, res) => {
	return res.json({ backup: backupService.getBackupStatus() });
});

router.put('/backups/config', (req, res) => {
	const backup = backupService.updateBackupConfig(req.body || {});
	return res.json({ backup, message: 'Đã lưu cấu hình Tự động sao lưu dữ liệu (Auto-Backup)!' });
});

router.post('/backups/run', async (req, res) => {
	try {
		const sendTg = req.body?.send_telegram !== undefined ? Boolean(req.body.send_telegram) : null;
		const result = await backupService.createBackup({ sendTelegram: sendTg, reason: 'manual' });
		return res.json({
			result,
			backup: backupService.getBackupStatus(),
			message: result.telegram_sent
				? `Đã tạo bản sao lưu ${result.file_name} và gửi thẳng về Telegram Admin!`
				: `Đã tạo bản sao lưu ${result.file_name} thành công!${result.telegram_note ? ` (${result.telegram_note})` : ''}`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message || 'Lỗi tạo bản sao lưu.' });
	}
});

router.get('/backups/download/:fileName', (req, res) => {
	const fullPath = backupService.resolveBackupPath(req.params.fileName);
	if (!fullPath) {
		return res.status(404).json({ error: 'Không tìm thấy file sao lưu hợp lệ.' });
	}
	return res.download(fullPath);
});

// ==================== EMAIL SMTP / RESEND / BREVO OTP CONFIG ====================
router.get('/mail-config', (_req, res) => {
	return res.json({ mail: mailService.getSafeMailConfigForAdmin() });
});

router.put('/mail-config', (req, res) => {
	const mail = mailService.updateMailConfig(req.body || {});
	return res.json({ mail, message: 'Đã lưu cấu hình gửi Email OTP tự động!' });
});

router.post('/mail-config/test', async (req, res) => {
	try {
		const to = String(req.body?.to || req.user?.email || '').trim();
		if (!to || !to.includes('@')) {
			return res.status(400).json({ error: 'Vui lòng nhập địa chỉ Email nhận thư kiểm thử.' });
		}
		const result = await mailService.sendPasswordResetOtpEmail({
			to,
			username: req.user?.username || 'admin',
			otp: '888888',
		});
		if (!result.sent) {
			return res.status(400).json({ error: result.reason || 'Chưa bật cấu hình Email.' });
		}
		return res.json({
			ok: true,
			via: result.via,
			message: `Đã gửi email thử nghiệm thành công tới ${to} qua ${String(result.via || '').toUpperCase()}!`,
		});
	} catch (err) {
		return res.status(400).json({ error: `Gửi email thất bại: ${err.message}` });
	}
});

// ==================== ADMIN 1-CLICK CUSTOMER PASSWORD RESET ====================
router.post('/users/:id/reset-password', (req, res) => {
	const userId = Number(req.params.id);
	const newPassword = String(req.body?.new_password || '').trim();
	if (newPassword.length < 6) {
		return res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
	}
	const user = get('SELECT id, username FROM users WHERE id = ?', [userId]);
	if (!user) {
		return res.status(404).json({ error: 'Không tìm thấy thành viên.' });
	}
	const hash = bcrypt.hashSync(newPassword, 10);
	run(
		`UPDATE users
		 SET password_hash = ?, token_version = COALESCE(token_version, 1) + 1,
		     failed_login_attempts = 0, locked_until = ''
		 WHERE id = ?`,
		[hash, user.id],
	);
	run('UPDATE password_reset_otps SET used = 1 WHERE user_id = ? AND used = 0', [user.id]);
	recordAuditLog({
		actorId: req.user.id,
		actorUsername: req.user.username,
		action: 'admin_reset_password',
		targetType: 'user',
		targetId: String(user.id),
		summary: `Đặt lại mật khẩu & hủy phiên cũ của @${user.username}`,
		ip: getClientIp(req),
	});
	return res.json({
		message: `Đã đặt lại mật khẩu mới (và đăng xuất mọi phiên cũ) cho tài khoản @${user.username} thành công!`,
	});
});

// ==================== MONTHLY LEADERBOARD (ĐUA TOP THÁNG ĐA HẠNG MỤC - ADMIN PROFIT GUARD) ====================
router.get('/leaderboard', (req, res) => {
	const monthKey = String(req.query.month || '').trim();
	const category = String(req.query.category || 'smm').trim().toLowerCase();
	const board = leaderboardService.computeMonthlyLeaderboard({
		monthKey,
		category,
		includeAdminData: true,
		limit: 50,
	});
	return res.json(board);
});

router.put('/leaderboard/config', (req, res) => {
	try {
		const config = leaderboardService.saveLeaderboardConfig(req.body || {});
		recordAuditLog({
			actorId: req.user.id,
			actorUsername: req.user.username,
			action: 'leaderboard_config',
			targetType: 'leaderboard',
			targetId: String(req.body?.category || 'all'),
			summary: `Cập nhật cấu hình Đua Top Tháng (${req.body?.category || 'tất cả'}, bật: ${config.enabled ? 'Có' : 'Tắt'})`,
			ip: getClientIp(req),
		});
		return res.json({
			config,
			message: 'Đã lưu cấu hình giải thưởng & quà tặng Đua Top Tháng thành công!',
		});
	} catch (err) {
		return res.status(400).json({ error: err.message });
	}
});

router.post('/leaderboard/award', async (req, res) => {
	try {
		const monthKey = String(req.body?.month_key || '').trim();
		const category = String(req.body?.category || 'smm').trim().toLowerCase();
		const userId =
			req.body?.user_id !== undefined && req.body?.user_id !== null
				? Number(req.body.user_id)
				: null;
		const result = leaderboardService.awardLeaderboardWinners({
			monthKey,
			category,
			userId,
			adminUser: req.user,
			ipAddress: getClientIp(req),
		});

		const lines = result.awarded.map(
			(w) =>
				`• Top #${w.rank} (@${w.username}): +${w.reward_amount.toLocaleString('vi-VN')} đ${
					w.gift_item ? ` + 🎁 ${w.gift_item}` : ''
				}`,
		);
		telegramService.sendTelegramMessage(
			`🏆 <b>ĐÃ TRAO THƯỞNG ${result.category_label.toUpperCase()} - THÁNG ${result.month_key}</b>\n${lines.join('\n')}\n💰 Tổng ví đã cộng: <b>${result.total_paid.toLocaleString(
				'vi-VN',
			)} đ</b>`,
		);

		return res.json({
			...result,
			message: `Đã trao thưởng ${result.category_label} cho ${result.awarded.length} khách hàng (Tổng +${result.total_paid.toLocaleString('vi-VN')} đ vào ví S88)!`,
		});
	} catch (err) {
		return res.status(err.status || 400).json({ error: err.message });
	}
});

router.post('/leaderboard/clear-demo', (req, res) => {
	try {
		const resClean = leaderboardService.clearDemoSampleData({
			adminUser: req.user,
			ipAddress: getClientIp(req),
		});
		return res.json(resClean);
	} catch (err) {
		return res.status(400).json({ error: err.message });
	}
});

router.post('/leaderboard/exclude-user', (req, res) => {
	const userId = Number(req.body?.user_id);
	const excluded = req.body?.excluded ? 1 : 0;
	const user = get('SELECT id, username FROM users WHERE id = ?', [userId]);
	if (!user) return res.status(404).json({ error: 'Không tìm thấy thành viên.' });
	run('UPDATE users SET leaderboard_excluded = ? WHERE id = ?', [excluded, user.id]);
	recordAuditLog({
		actorId: req.user.id,
		actorUsername: req.user.username,
		action: 'leaderboard_exclude',
		targetType: 'user',
		targetId: String(user.id),
		summary: excluded
			? `Loại @${user.username} khỏi BXH Đua Top Tháng`
			: `Khôi phục @${user.username} vào BXH Đua Top Tháng`,
		ip: getClientIp(req),
	});
	return res.json({
		message: excluded
			? `Đã loại @${user.username} khỏi Bảng xếp hạng Đua Top!`
			: `Đã khôi phục @${user.username} vào Bảng xếp hạng Đua Top!`,
	});
});

router.post('/leaderboard/broadcast', async (req, res) => {
	try {
		const monthKey = String(req.body?.month_key || '').trim();
		const category = String(req.body?.category || 'smm').trim().toLowerCase();
		const board = leaderboardService.computeMonthlyLeaderboard({
			monthKey,
			category,
			includeAdminData: false,
			limit: 5,
		});
		const fmtVal = (v) =>
			board.category_meta.unit === 'đơn'
				? `${Number(v).toLocaleString('vi-VN')} đơn`
				: `${Number(v).toLocaleString('vi-VN')} đ`;

		const topLines =
			board.rankings.length > 0
				? board.rankings
						.map(
							(r) =>
								`${r.rank === 1 ? '🥇' : r.rank === 2 ? '🥈' : r.rank === 3 ? '🥉' : '🎖️'} <b>Top ${r.rank}</b> - <code>${r.display_name}</code>: <b>${fmtVal(r.metric_value)}</b>${r.qualified ? ' ✅' : ''}`,
						)
						.join('\n')
				: 'Đường đua tháng mới vừa khởi động - Ai sẽ là Quán Quân đầu tiên?';

		const prizeLines = board.category_meta.tiers
			.slice(0, 3)
			.map(
				(t) =>
					`• ${t.badge}: <b>+${t.reward.toLocaleString('vi-VN')} đ</b>${
						t.gift_item ? ` + 🎁 <b>${t.gift_item}</b>` : ''
					} (mốc ≥ ${fmtVal(t.min_spend)})`,
			)
			.join('\n');

		const sent = await telegramService.broadcastPromoToChannel({
			badge: `🏆 ${board.category_meta.label.toUpperCase()} - ${board.month_key}`,
			title: board.config.title,
			content: `📊 Bảng xếp hạng tạm tính:\n${topLines}\n\n🎁 Cơ cấu tiền thưởng & quà tặng:\n${prizeLines}`,
		});
		if (!sent?.ok) {
			return res.status(400).json({ error: sent?.error || 'Chưa cấu hình Kênh Telegram khách hàng.' });
		}
		return res.json({
			message: `Đã đăng BXH ${board.category_meta.label} Tháng ${board.month_key} lên Kênh Telegram khách hàng!`,
		});
	} catch (err) {
		return res.status(400).json({ error: err.message });
	}
});

// ==================== PARTNER AFFILIATE WITHDRAWALS & REWARD QUEST ====================
router.get('/affiliate-rewards', (_req, res) => {
	const settings = getAllSettings();
	const config = getAffiliateRewardConfig(settings);

	const withdrawals = all(
		`SELECT w.*, u.username, u.full_name, u.affiliate_balance, u.last_login_ip,
		        (SELECT COUNT(*) FROM users f WHERE f.referred_by = u.id AND COALESCE(f.total_deposited, 0) > 0) AS active_f1,
		        (SELECT COALESCE(SUM(COALESCE(f.total_deposited, 0)), 0) FROM users f WHERE f.referred_by = u.id) AS total_f1_deposited,
		        (SELECT COALESCE(SUM(COALESCE(f.total_spent, 0)), 0) FROM users f WHERE f.referred_by = u.id) AS total_f1_spent
		 FROM affiliate_withdrawals w
		 LEFT JOIN users u ON u.id = w.user_id
		 ORDER BY CASE WHEN w.status = 'pending' THEN 0 ELSE 1 END, w.id DESC
		 LIMIT 120`,
	);

	const gifts = all(
		'SELECT * FROM reward_gifts ORDER BY sort_order ASC, points_cost ASC, id ASC',
	).map((g) => ({
		...g,
		points_cost: Number(g.points_cost || 0),
		stock_remaining: Number(g.stock_remaining || 0),
		is_active: Boolean(g.is_active),
	}));

	const redemptions = all(
		`SELECT r.*, u.username, u.full_name,
		        (SELECT COALESCE(SUM(COALESCE(f.total_spent, 0)), 0) FROM users f WHERE f.referred_by = u.id) AS total_f1_spent
		 FROM reward_redemptions r
		 LEFT JOIN users u ON u.id = r.user_id
		 ORDER BY CASE WHEN r.status = 'pending' THEN 0 WHEN r.status = 'shipping' THEN 1 ELSE 2 END, r.id DESC
		 LIMIT 120`,
	);

	const pendingWithdrawals = withdrawals.filter(
		(w) => w.type === 'bank_withdraw' && w.status === 'pending',
	).length;
	const pendingRedemptions = redemptions.filter((r) => r.status === 'pending').length;

	return res.json({
		config,
		withdrawals,
		gifts,
		redemptions,
		summary: {
			pending_withdrawals: pendingWithdrawals,
			pending_redemptions: pendingRedemptions,
		},
	});
});

router.put('/affiliate-rewards/config', (req, res) => {
	const b = req.body || {};
	execTransaction(() => {
		if (b.withdraw_enabled !== undefined) {
			setSetting('affiliate_withdraw_enabled', b.withdraw_enabled ? '1' : '0', { skipSave: true });
		}
		if (b.withdraw_min !== undefined) {
			setSetting('affiliate_withdraw_min', String(Math.max(10000, Math.round(Number(b.withdraw_min || 100000)))), { skipSave: true });
		}
		if (b.withdraw_fee_percent !== undefined) {
			setSetting('affiliate_withdraw_fee_percent', String(Math.max(0, Math.min(50, Number(b.withdraw_fee_percent ?? 10)))), { skipSave: true });
		}
		if (b.withdraw_min_f1 !== undefined) {
			setSetting('affiliate_withdraw_min_f1', String(Math.max(0, Math.round(Number(b.withdraw_min_f1 ?? 2)))), { skipSave: true });
		}
		if (b.wallet_transfer_min !== undefined) {
			setSetting('affiliate_wallet_transfer_min', String(Math.max(1000, Math.round(Number(b.wallet_transfer_min || 10000)))), { skipSave: true });
		}
		if (b.wallet_bonus_percent !== undefined) {
			setSetting('affiliate_wallet_bonus_percent', String(Math.max(0, Math.min(30, Number(b.wallet_bonus_percent ?? 2)))), { skipSave: true });
		}
		if (b.min_f1_deposit !== undefined) {
			setSetting('affiliate_min_f1_deposit', String(Math.max(0, Math.round(Number(b.min_f1_deposit ?? 100000)))), { skipSave: true });
		}
		if (b.max_combined_percent !== undefined) {
			setSetting('affiliate_max_combined_percent', String(Math.max(0, Math.min(40, Number(b.max_combined_percent ?? 15)))), { skipSave: true });
		}
		if (b.block_same_ip !== undefined) {
			setSetting('affiliate_block_same_ip', b.block_same_ip ? '1' : '0', { skipSave: true });
		}
		if (b.f1_first_deposit_bonus_percent !== undefined) {
			setSetting('affiliate_f1_first_deposit_bonus_percent', String(Math.max(0, Math.min(30, Number(b.f1_first_deposit_bonus_percent ?? 5)))), { skipSave: true });
		}
		if (b.f1_first_deposit_bonus_max !== undefined) {
			setSetting('affiliate_f1_first_deposit_bonus_max', String(Math.max(0, Math.round(Number(b.f1_first_deposit_bonus_max ?? 200000)))), { skipSave: true });
		}
		if (Array.isArray(b.f1_missions) && b.f1_missions.length > 0) {
			const cleanF1 = b.f1_missions
				.map((m, idx) => ({
					key: String(m?.key || `f1_${idx + 1}`).trim(),
					label: String(m?.label || `${Number(m?.target || 0)} F1 nạp`).trim().slice(0, 40),
					target: Math.max(1, Math.round(Number(m?.target || 0))),
					points: Math.max(1, Math.round(Number(m?.points || 0))),
				}))
				.filter((m) => m.target > 0 && m.points > 0)
				.sort((a, c) => a.target - c.target);
			if (cleanF1.length > 0) {
				setSetting('reward_f1_missions_json', JSON.stringify(cleanF1), { skipSave: true });
			}
		}
		if (Array.isArray(b.spend_missions) && b.spend_missions.length > 0) {
			const cleanSp = b.spend_missions
				.map((m, idx) => ({
					key: String(m?.key || `sp_${idx + 1}`).trim(),
					label: String(m?.label || `Mốc ${idx + 1}`).trim().slice(0, 40),
					target: Math.max(10000, Math.round(Number(m?.target || 0))),
					points: Math.max(1, Math.round(Number(m?.points || 0))),
				}))
				.filter((m) => m.target > 0 && m.points > 0)
				.sort((a, c) => a.target - c.target);
			if (cleanSp.length > 0) {
				setSetting('reward_spend_missions_json', JSON.stringify(cleanSp), { skipSave: true });
			}
		}
		if (b.rewards_enabled !== undefined) {
			setSetting('affiliate_rewards_enabled', b.rewards_enabled ? '1' : '0', { skipSave: true });
		}
		if (b.quest_title !== undefined) {
			setSetting('reward_quest_title', String(b.quest_title || '').trim(), { skipSave: true });
		}
		if (b.quest_subtitle !== undefined) {
			setSetting('reward_quest_subtitle', String(b.quest_subtitle || '').trim(), { skipSave: true });
		}
		if (b.quest_banner_url !== undefined) {
			setSetting('reward_quest_banner_url', String(b.quest_banner_url || '').trim(), { skipSave: true });
		}
		if (b.quest_end_date !== undefined) {
			setSetting('reward_quest_end_date', String(b.quest_end_date || '').trim(), { skipSave: true });
		}
		if (b.vnd_per_point !== undefined) {
			setSetting('reward_vnd_per_point', String(Math.max(10000, Math.round(Number(b.vnd_per_point || 100000)))), { skipSave: true });
		}
	});
	recordAuditLog({
		req,
		action: 'affiliate.config_update',
		targetType: 'settings',
		targetId: 'affiliate_rewards',
		summary: 'Cập nhật cấu hình Rút hoa hồng & Kho quà Tích điểm',
	});
	return res.json({
		config: getAffiliateRewardConfig(),
		message: 'Đã lưu cấu hình Rút hoa hồng & Quà tặng đối tác.',
	});
});

router.post('/affiliate-rewards/withdrawals/:id/resolve', (req, res) => {
	const id = Number(req.params.id);
	const action = String(req.body.action || '').trim();
	const adminNote = String(req.body.admin_note || '').trim().slice(0, 250);

	if (!['approve', 'reject'].includes(action)) {
		return res.status(400).json({ error: 'Hành động không hợp lệ.' });
	}

	let row = null;
	try {
		execTransaction(() => {
			row = get('SELECT * FROM affiliate_withdrawals WHERE id = ?', [id]);
			if (!row) {
				const err = new Error('Không tìm thấy lệnh rút hoa hồng.');
				err.status = 404;
				throw err;
			}
			if (row.type !== 'bank_withdraw' || row.status !== 'pending') {
				const err = new Error('Lệnh này đã được xử lý trước đó.');
				err.status = 400;
				throw err;
			}
			if (action === 'approve') {
				run(
					"UPDATE affiliate_withdrawals SET status = 'approved', admin_note = ?, processed_at = datetime('now'), updated_at = datetime('now') WHERE id = ?",
					[adminNote, id],
					{ skipSave: true },
				);
			} else {
				run(
					"UPDATE affiliate_withdrawals SET status = 'rejected', admin_note = ?, processed_at = datetime('now'), updated_at = datetime('now') WHERE id = ?",
					[adminNote, id],
					{ skipSave: true },
				);
				run(
					'UPDATE users SET affiliate_balance = COALESCE(affiliate_balance, 0) + ? WHERE id = ?',
					[Number(row.gross_amount || 0), row.user_id],
					{ skipSave: true },
				);
			}
		});
	} catch (err) {
		return res.status(err.status || 400).json({ error: err.message });
	}

	recordAuditLog({
		req,
		action: `affiliate.withdraw_${action}`,
		targetType: 'affiliate_withdrawal',
		targetId: id,
		summary: `${action === 'approve' ? 'Duyệt' : 'Từ chối & hoàn ví HH'} lệnh rút ${row.code} (${Number(row.net_amount || 0).toLocaleString('vi-VN')} đ)`,
	});

	return res.json({
		message:
			action === 'approve'
				? `Đã xác nhận chuyển khoản lệnh ${row.code}.`
				: `Đã từ chối lệnh ${row.code} và hoàn lại số dư về Ví Hoa hồng.`,
	});
});

router.post('/affiliate-rewards/gifts', (req, res) => {
	const name = String(req.body.name || '').trim();
	const description = String(req.body.description || '').trim();
	const badgeText = String(req.body.badge_text || '').trim();
	const pointsCost = Math.max(10, Math.round(Number(req.body.points_cost || 100)));
	const stockRemaining = Math.max(0, Math.round(Number(req.body.stock_remaining ?? 10)));
	const imageUrl = String(req.body.image_url || '').trim();
	const sortOrder = Math.round(Number(req.body.sort_order || 99));
	const isActive = req.body.is_active === false ? 0 : 1;

	const giftType = req.body.gift_type === 'wallet_credit' ? 'wallet_credit' : 'physical';
	const walletCreditAmount =
		giftType === 'wallet_credit'
			? Math.max(0, Math.round(Number(req.body.wallet_credit_amount || 0)))
			: 0;

	if (!name) return res.status(400).json({ error: 'Vui lòng nhập tên phần quà.' });
	const slug = `${name
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/đ/g, 'd')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/(^-|-$)/g, '')}-${Date.now().toString().slice(-4)}`;

	const info = run(
		`INSERT INTO reward_gifts (slug, name, description, badge_text, points_cost, stock_remaining, image_url, sort_order, is_active, gift_type, wallet_credit_amount)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		[
			slug,
			name,
			description,
			badgeText,
			pointsCost,
			stockRemaining,
			imageUrl,
			sortOrder,
			isActive,
			giftType,
			walletCreditAmount,
		],
	);
	return res.json({
		gift: get('SELECT * FROM reward_gifts WHERE id = ?', [info.lastInsertRowid]),
		message: `Đã thêm quà "${name}" vào Kho Quà Đối tác.`,
	});
});

router.put('/affiliate-rewards/gifts/:id', (req, res) => {
	const id = Number(req.params.id);
	const existing = get('SELECT * FROM reward_gifts WHERE id = ?', [id]);
	if (!existing) return res.status(404).json({ error: 'Không tìm thấy phần quà.' });

	const name = req.body.name !== undefined ? String(req.body.name).trim() : existing.name;
	const description =
		req.body.description !== undefined ? String(req.body.description).trim() : existing.description;
	const badgeText =
		req.body.badge_text !== undefined ? String(req.body.badge_text).trim() : existing.badge_text;
	const pointsCost =
		req.body.points_cost !== undefined
			? Math.max(10, Math.round(Number(req.body.points_cost || 100)))
			: Number(existing.points_cost);
	const stockRemaining =
		req.body.stock_remaining !== undefined
			? Math.max(0, Math.round(Number(req.body.stock_remaining || 0)))
			: Number(existing.stock_remaining);
	const imageUrl =
		req.body.image_url !== undefined ? String(req.body.image_url).trim() : existing.image_url;
	const sortOrder =
		req.body.sort_order !== undefined
			? Math.round(Number(req.body.sort_order || 0))
			: Number(existing.sort_order);
	const isActive =
		req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : Number(existing.is_active);
	const giftType =
		req.body.gift_type !== undefined
			? req.body.gift_type === 'wallet_credit'
				? 'wallet_credit'
				: 'physical'
			: existing.gift_type || 'physical';
	const walletCreditAmount =
		giftType === 'wallet_credit'
			? req.body.wallet_credit_amount !== undefined
				? Math.max(0, Math.round(Number(req.body.wallet_credit_amount || 0)))
				: Number(existing.wallet_credit_amount || 0)
			: 0;

	if (!name) return res.status(400).json({ error: 'Tên quà không được để trống.' });
	run(
		`UPDATE reward_gifts
		 SET name = ?, description = ?, badge_text = ?, points_cost = ?, stock_remaining = ?,
		     image_url = ?, sort_order = ?, is_active = ?, gift_type = ?, wallet_credit_amount = ?,
		     updated_at = datetime('now')
		 WHERE id = ?`,
		[
			name,
			description,
			badgeText,
			pointsCost,
			stockRemaining,
			imageUrl,
			sortOrder,
			isActive,
			giftType,
			walletCreditAmount,
			id,
		],
	);
	return res.json({
		gift: get('SELECT * FROM reward_gifts WHERE id = ?', [id]),
		message: `Đã cập nhật quà "${name}".`,
	});
});

router.delete('/affiliate-rewards/gifts/:id', (req, res) => {
	const id = Number(req.params.id);
	run('DELETE FROM reward_gifts WHERE id = ?', [id]);
	return res.json({ message: 'Đã xóa phần quà khỏi danh sách.' });
});

router.post('/affiliate-rewards/redemptions/:id/status', (req, res) => {
	const id = Number(req.params.id);
	const status = String(req.body.status || '').trim();
	const trackingCode = String(req.body.tracking_code || '').trim().slice(0, 80);
	const adminNote = String(req.body.admin_note || '').trim().slice(0, 250);

	if (!['pending', 'shipping', 'delivered', 'rejected'].includes(status)) {
		return res.status(400).json({ error: 'Trạng thái giao quà không hợp lệ.' });
	}

	let row = null;
	try {
		execTransaction(() => {
			row = get('SELECT * FROM reward_redemptions WHERE id = ?', [id]);
			if (!row) {
				const err = new Error('Không tìm thấy yêu cầu đổi quà.');
				err.status = 404;
				throw err;
			}
			const prevStatus = row.status;
			run(
				`UPDATE reward_redemptions
				 SET status = ?, tracking_code = ?, admin_note = ?, updated_at = datetime('now')
				 WHERE id = ?`,
				[status, trackingCode, adminNote, id],
				{ skipSave: true },
			);
			// Refund points and restore gift stock if moving into rejected from active status
			if (status === 'rejected' && prevStatus !== 'rejected') {
				run(
					'UPDATE users SET reward_points_spent = MAX(0, COALESCE(reward_points_spent, 0) - ?) WHERE id = ?',
					[Number(row.points_cost || 0), row.user_id],
					{ skipSave: true },
				);
				run(
					'UPDATE reward_gifts SET stock_remaining = stock_remaining + 1, updated_at = datetime(\'now\') WHERE id = ?',
					[row.gift_id],
					{ skipSave: true },
				);
			}
		});
	} catch (err) {
		return res.status(err.status || 400).json({ error: err.message });
	}

	recordAuditLog({
		req,
		action: `rewards.redemption_${status}`,
		targetType: 'reward_redemption',
		targetId: id,
		summary: `Cập nhật đổi quà ${row.code} (${row.gift_name}) -> ${status}`,
	});
	return res.json({
		message:
			status === 'rejected'
				? `Đã từ chối ${row.code}, hoàn lại ${row.points_cost} Điểm và cộng lại 1 suất quà.`
				: `Đã cập nhật trạng thái đơn quà ${row.code}.`,
	});
});

router.post('/affiliate-rewards/adjust-user', (req, res) => {
	const username = String(req.body.username || '').trim().toLowerCase();
	const balanceDelta = Math.round(Number(req.body.affiliate_balance_delta || 0));
	const pointsDelta = Math.round(Number(req.body.reward_points_delta || 0));
	const reason = String(req.body.reason || 'Điều chỉnh thủ công từ Admin').trim().slice(0, 200);

	if (!username) {
		return res.status(400).json({ error: 'Vui lòng nhập tên tài khoản (username).' });
	}
	if (!balanceDelta && !pointsDelta) {
		return res.status(400).json({ error: 'Nhập số tiền Ví Hoa hồng hoặc Điểm S88 cần cộng/trừ.' });
	}

	const user = get(
		'SELECT id, username, affiliate_balance, reward_points_bonus FROM users WHERE LOWER(username) = ?',
		[username],
	);
	if (!user) {
		return res.status(404).json({ error: `Không tìm thấy tài khoản @${username}.` });
	}

	const nextAffBal = Math.max(0, Number(user.affiliate_balance || 0) + balanceDelta);
	const nextBonusPts = Math.max(0, Number(user.reward_points_bonus || 0) + pointsDelta);
	run(
		'UPDATE users SET affiliate_balance = ?, reward_points_bonus = ? WHERE id = ?',
		[nextAffBal, nextBonusPts, user.id],
	);

	recordAuditLog({
		req,
		action: 'affiliate.adjust_user',
		targetType: 'user',
		targetId: user.id,
		summary: `Điều chỉnh @${user.username}: Ví HH ${balanceDelta >= 0 ? '+' : ''}${balanceDelta.toLocaleString('vi-VN')} đ, Điểm thưởng ${pointsDelta >= 0 ? '+' : ''}${pointsDelta} (${reason})`,
	});

	return res.json({
		user: {
			id: user.id,
			username: user.username,
			affiliate_balance: nextAffBal,
			reward_points_bonus: nextBonusPts,
		},
		message: `Đã cập nhật cho @${user.username}: Ví Hoa hồng = ${nextAffBal.toLocaleString('vi-VN')} đ, Điểm thưởng cộng thêm = ${nextBonusPts}.`,
	});
});

// Semi-annual VIP Tier Review preview / manual run (Shopee-style 01/01 & 01/07)
router.post('/tiers/run-review', (req, res) => {
	try {
		const dryRun = req.body.dry_run !== false;
		const force = Boolean(req.body.force);
		const result = runSemiAnnualTierReview({
			force,
			dryRun,
			adminUser: req.user,
		});
		return res.json({
			...result,
			message: dryRun
				? `Xem trước: ${result.kept_count} giữ hạng, ${result.locked_count} khóa vĩnh viễn, ${result.downgraded_count} dự kiến hạ 1 bậc.`
				: `Đã chạy xét hạng 6 tháng: Hạ 1 bậc ${result.downgraded_count} tài khoản, giữ ${result.kept_count}.`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

// Env Integration Status (masked booleans only — never exposes secret values)
router.get('/env-status', (_req, res) => {
	return res.json({ env: getEnvIntegrationStatus() });
});

module.exports = router;
