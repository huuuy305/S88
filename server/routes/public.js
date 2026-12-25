const express = require('express');
const { all, get, getAllSettings, hasActiveLiveProvider } = require('../db');
const { optionalAuth, getEffectiveRate, getTierConfigMap } = require('../middleware/auth');
const { getServiceHealthMap, getDefaultHealth } = require('../services/healthMetricsService');
const { getEffectiveDepositBonus } = require('../services/walletService');
const { getAffiliateLevels } = require('../services/affiliateService');
const { getActiveProviderMap, computeProductStockInfo } = require('../services/resourceFulfillmentService');

const router = express.Router();

router.get('/public/overview', (_req, res) => {
	const settings = getAllSettings();
	const serviceCount = get('SELECT COUNT(*) AS count FROM services WHERE is_active = 1')?.count || 0;
	const activeResProviders = getActiveProviderMap();
	const activeResRows = all(
		`SELECT p.*,
		        (SELECT COUNT(*) FROM resource_stock_items s WHERE s.product_id = p.id AND s.status = 'available') AS local_stock
		 FROM resource_products p WHERE p.is_active = 1`,
	);
	const resourceProductCount = activeResRows.length;
	const resourceStockCount = activeResRows.reduce(
		(sum, p) => sum + computeProductStockInfo(p, activeResProviders).effective_stock,
		0,
	);
	const orderCount = get('SELECT COUNT(*) AS count FROM orders')?.count || 0;
	const resourceOrderCount = get('SELECT COUNT(*) AS count FROM resource_orders')?.count || 0;
	const userCount = get('SELECT COUNT(*) AS count FROM users')?.count || 0;
	const announcements = all(
		`SELECT id, title, content, level, category, badge_text, promo_code, cta_label, cta_url,
		        is_pinned, show_popup, show_on_home, is_active, expires_at, created_at, updated_at
		 FROM announcements
		 WHERE is_active = 1
		   AND (expires_at IS NULL OR expires_at = '' OR datetime(REPLACE(expires_at, 'T', ' ')) > datetime('now'))
		 ORDER BY is_pinned DESC, id DESC LIMIT 12`,
	);
	const promoBonus = getEffectiveDepositBonus(settings);
	const platforms = all(
		`SELECT platform, COUNT(*) AS service_count, MIN(sell_rate) AS min_rate
		 FROM services WHERE is_active = 1 GROUP BY platform ORDER BY service_count DESC`,
	);
	const smmGroups = all(
		`SELECT id, slug, name, icon, color, accent_hex, description, sort_order
		 FROM catalog_groups WHERE scope = 'smm' AND is_active = 1 ORDER BY sort_order ASC, id ASC`,
	);
	const resourceGroups = all(
		`SELECT g.id, g.slug, g.name, g.icon, g.color, g.accent_hex, g.description, g.sort_order,
		        (SELECT COUNT(*) FROM resource_products p WHERE p.group_slug = g.slug AND p.is_active = 1) AS product_count
		 FROM catalog_groups g
		 WHERE g.scope = 'resource' AND g.is_active = 1
		 ORDER BY g.sort_order ASC, g.id ASC`,
	);

	return res.json({
		site: {
			name: settings.site_name || 'S88 Social Media',
			domain: settings.site_domain || '',
			tagline:
				settings.site_tagline ||
				'Hệ sinh thái tăng tương tác Mạng Xã Hội & Kho Tài Nguyên Số tự động',
			hero_badge:
				settings.hero_badge ||
				'S88 Social Media • 6+ Năm Vận Hành Uy Tín • Phiên Bản Nâng Cấp Mới',
			hero_title: settings.hero_title || 'Nền tảng Tăng Tương Tác cùng',
			hero_highlight: settings.hero_highlight || 'S88 Social Media',
			hero_description:
				settings.hero_description ||
				'Hơn 6 năm đồng hành cùng chủ shop, creator và đại lý tại S88 Social Media - nâng cấp hoàn toàn hạ tầng thế hệ mới, xử lý tự động siêu tốc và bảo hành minh bạch.',
			hero_image: settings.hero_image || '',
			brand_season: settings.brand_season || 'default',
			landing_years_exp: settings.landing_years_exp || '6+ Năm',
			terms_content: settings.terms_content || '',
			footer_text:
				settings.footer_text ||
				'S88 Social Media - Hơn 6 năm vận hành Dịch vụ MXH & Kho Tài Nguyên Số tự động.',
			order_notice:
				settings.order_notice ||
				'Bài viết, video hoặc tài khoản cần bật chế độ Công khai (Public) trước khi đặt đơn.\nKhông đặt trùng nhiều đơn cho cùng 1 link khi đơn trước chưa hoàn thành.\nKhông đổi Username / khóa riêng tư link trong suốt quá trình chạy và bảo hành.',
			deposit_notice:
				settings.deposit_notice ||
				'Nhập chính xác nội dung chuyển khoản để được cộng tiền nhanh nhất.\nSau khi chuyển khoản, bấm nút xác nhận để Admin duyệt tức thì.\nNếu quá 10 phút chưa thấy cộng tiền, gửi phiếu hỗ trợ kèm ảnh biên lai.',
			provider_mode: hasActiveLiveProvider() ? 'live' : 'demo',
			support_zalo: settings.support_zalo || '',
			support_telegram: settings.support_telegram || '',
			support_facebook: settings.support_facebook || '',
			support_hotline: settings.support_hotline || '0988 888 888',
			support_hours: settings.support_hours || '08:00 - 24:00 hằng ngày',
		},
		stats: {
			services: serviceCount,
			resource_products: resourceProductCount,
			resource_stock: resourceStockCount,
			orders: orderCount + resourceOrderCount + 12480,
			users: userCount + 1850,
			uptime: '99.9%',
		},
		modules: {
			resources: settings.module_resources !== '0',
			combos: settings.module_combos !== '0',
			vip: settings.module_vip !== '0',
			tools: settings.module_tools !== '0',
			updates: settings.module_updates !== '0',
			checkin: settings.checkin_enabled === '1',
			leaderboard: settings.module_leaderboard !== '0',
			usdt: settings.usdt_enabled === '1',
			show_demo_login: settings.show_demo_login !== '0',
		},
		tiers: Object.values(getTierConfigMap()),
		affiliate_levels: getAffiliateLevels(),
		child_panel_price_monthly: Number(settings.child_panel_price_monthly || 299000),
		platforms,
		catalog_groups: {
			smm: smmGroups,
			resource: resourceGroups,
		},
		promo_bonus: promoBonus,
		announcements,
	});
});

router.get('/catalog-groups', (_req, res) => {
	const smm = all(
		`SELECT id, slug, name, icon, color, accent_hex, description, sort_order
		 FROM catalog_groups WHERE scope = 'smm' AND is_active = 1 ORDER BY sort_order ASC, id ASC`,
	);
	const resource = all(
		`SELECT g.id, g.slug, g.name, g.icon, g.color, g.accent_hex, g.description, g.sort_order,
		        (SELECT COUNT(*) FROM resource_products p WHERE p.group_slug = g.slug AND p.is_active = 1) AS product_count
		 FROM catalog_groups g
		 WHERE g.scope = 'resource' AND g.is_active = 1
		 ORDER BY g.sort_order ASC, g.id ASC`,
	);
	return res.json({ smm, resource });
});

router.get('/services', optionalAuth, (req, res) => {
	const platform = String(req.query.platform || '').trim().toLowerCase();
	const search = String(req.query.q || '').trim().toLowerCase();
	const refillOnly = req.query.refill === '1' || req.query.refill === 'true';

	const clauses = ['is_active = 1'];
	const params = [];
	if (platform && platform !== 'all') {
		clauses.push('platform = ?');
		params.push(platform);
	}
	if (refillOnly) {
		clauses.push('refill = 1');
	}
	if (search) {
		clauses.push('(LOWER(name) LIKE ? OR LOWER(category) LIKE ? OR CAST(id AS TEXT) LIKE ?)');
		const like = `%${search}%`;
		params.push(like, like, like);
	}

	const rows = all(
		`SELECT id, platform, category, name, description, type,
		        sell_rate, min_qty, max_qty, refill, cancel, dripfeed, average_time,
		        service_status, status_note
		 FROM services
		 WHERE ${clauses.join(' AND ')}
		 ORDER BY sort_order ASC, id ASC`,
		params,
	);

	const favSet = new Set(
		req.user
			? all('SELECT service_id FROM user_favorite_services WHERE user_id = ?', [req.user.id]).map(
					(r) => Number(r.service_id),
			  )
			: [],
	);

	const userTier = req.user ? req.user.tier : 'member';
	const tierMap = getTierConfigMap();
	const discountPercent = (tierMap[userTier] || tierMap.member).discountPercent;
	const healthMap = getServiceHealthMap();

	const services = rows.map((s) => ({
		...s,
		provider_service_id: String(s.id),
		refill: !!s.refill,
		cancel: !!s.cancel,
		dripfeed: !!s.dripfeed,
		service_status: s.service_status || 'active',
		status_note: s.status_note || '',
		is_favorite: favSet.has(Number(s.id)),
		base_rate: Number(s.sell_rate),
		effective_rate: getEffectiveRate(s.sell_rate, userTier),
		discount_percent: discountPercent,
		health: healthMap[Number(s.id)] || getDefaultHealth(),
	}));

	return res.json({ services, tier: userTier, discount_percent: discountPercent });
});

router.get('/public/service-updates', (req, res) => {
	const type = String(req.query.type || '').trim();
	const platform = String(req.query.platform || '').trim().toLowerCase();
	const limit = Math.max(1, Math.min(200, Number(req.query.limit || 80)));

	const clauses = ['1=1'];
	const params = [];
	if (type && type !== 'all') {
		clauses.push('change_type = ?');
		params.push(type);
	}
	if (platform && platform !== 'all') {
		clauses.push('platform = ?');
		params.push(platform);
	}
	params.push(limit);

	const updates = all(
		`SELECT * FROM service_updates WHERE ${clauses.join(' AND ')} ORDER BY id DESC LIMIT ?`,
		params,
	).map((u) => ({
		...u,
		provider_service_id: u.service_id ? String(u.service_id) : '',
	}));
	return res.json({ updates });
});

module.exports = router;
