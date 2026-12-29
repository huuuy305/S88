const { all, get, run, execTransaction, getAllSettings, setSetting } = require('../db');
const { applyWalletDelta } = require('./walletService');
const { recordAuditLog } = require('./auditService');

const VN_OFFSET_MS = 7 * 3600 * 1000;
const VALID_CATEGORIES = ['smm', 'resource', 'ai'];

function resolveCategoryKey(raw) {
	const k = String(raw || '').trim().toLowerCase();
	if (k === 'spend') return 'smm';
	if (k === 'referral') return 'resource';
	if (k === 'orders' || k === 'premium') return 'ai';
	return VALID_CATEGORIES.includes(k) ? k : 'smm';
}

const DEFAULT_CATEGORIES = {
	smm: {
		key: 'smm',
		label: 'Top Dịch Vụ MXH',
		short_label: 'Dịch vụ MXH',
		unit: 'đ',
		description: 'Tổng chi tiêu đơn Dịch vụ MXH & Gói VIP hoàn thành thực tế trong tháng',
		tiers: [
			{
				rank_from: 1,
				rank_to: 1,
				reward: 300000,
				gift_item: 'Voucher giảm 10% Dịch vụ MXH',
				min_spend: 5000000,
				badge: '👑 Quán Quân MXH',
				bonus_note: 'Cộng 300.000đ ví S88 + Voucher giảm 10% MXH',
			},
			{
				rank_from: 2,
				rank_to: 2,
				reward: 150000,
				gift_item: 'Voucher giảm 8% Dịch vụ MXH',
				min_spend: 3000000,
				badge: '🥈 Á Quân MXH',
				bonus_note: 'Cộng 150.000đ ví S88 + Voucher giảm 8% MXH',
			},
			{
				rank_from: 3,
				rank_to: 3,
				reward: 80000,
				gift_item: 'Voucher giảm 5% Dịch vụ MXH',
				min_spend: 1500000,
				badge: '🥉 Hạng Ba MXH',
				bonus_note: 'Cộng 80.000đ ví S88 + Voucher giảm 5% MXH',
			},
			{
				rank_from: 4,
				rank_to: 5,
				reward: 30000,
				gift_item: 'Huy hiệu Top 5 MXH',
				min_spend: 700000,
				badge: '🎖️ Top 5 MXH',
				bonus_note: 'Cộng 30.000đ ví S88 khuyến khích',
			},
		],
	},
	resource: {
		key: 'resource',
		label: 'Top Kho Tài Nguyên MMO',
		short_label: 'Kho Tài Nguyên',
		unit: 'đ',
		description: 'Tổng chi tiêu mua Via, Clone, BM, Proxy & Email hoàn thành thực tế trong tháng',
		tiers: [
			{
				rank_from: 1,
				rank_to: 1,
				reward: 250000,
				gift_item: 'Tặng 10 Proxy IPv4 Tĩnh 30 ngày',
				min_spend: 4000000,
				badge: '🏆 Vua Tài Nguyên',
				bonus_note: 'Cộng 250.000đ ví S88 + 10 Proxy IPv4 Tĩnh 30 ngày',
			},
			{
				rank_from: 2,
				rank_to: 2,
				reward: 120000,
				gift_item: 'Tặng 5 Proxy IPv4 Tĩnh 30 ngày',
				min_spend: 2000000,
				badge: '🥈 Á Quân Tài Nguyên',
				bonus_note: 'Cộng 120.000đ ví S88 + 5 Proxy IPv4 Tĩnh 30 ngày',
			},
			{
				rank_from: 3,
				rank_to: 3,
				reward: 60000,
				gift_item: 'Tặng 3 Proxy IPv4 Tĩnh 30 ngày',
				min_spend: 1000000,
				badge: '🥉 Hạng Ba Tài Nguyên',
				bonus_note: 'Cộng 60.000đ ví S88 + 3 Proxy IPv4 30 ngày',
			},
			{
				rank_from: 4,
				rank_to: 5,
				reward: 25000,
				gift_item: 'Huy hiệu Top 5 Tài Nguyên',
				min_spend: 500000,
				badge: '🎖️ Top 5 Tài Nguyên',
				bonus_note: 'Cộng 25.000đ ví S88 khuyến khích',
			},
		],
	},
	ai: {
		key: 'ai',
		label: 'Top Phần Mềm & AI Bản Quyền',
		short_label: 'Phần mềm & AI',
		unit: 'đ',
		description: 'Tổng chi tiêu mua & gia hạn Tài khoản AI, Thiết kế, Giải trí, Key bản quyền (ChatGPT, Claude, Gemini, Canva, Netflix...) trong tháng',
		tiers: [
			{
				rank_from: 1,
				rank_to: 1,
				reward: 200000,
				gift_item: 'Tặng 1 tháng ChatGPT Plus / Claude Pro',
				min_spend: 3000000,
				badge: '👑 Quán Quân AI & PM',
				bonus_note: 'Cộng 200.000đ ví S88 + 1 tháng ChatGPT Plus hoặc Claude Pro',
			},
			{
				rank_from: 2,
				rank_to: 2,
				reward: 100000,
				gift_item: 'Tặng Canva Pro 3 tháng chính chủ',
				min_spend: 1500000,
				badge: '🥈 Á Quân AI & PM',
				bonus_note: 'Cộng 100.000đ ví S88 + Canva Pro 3 tháng',
			},
			{
				rank_from: 3,
				rank_to: 3,
				reward: 50000,
				gift_item: 'Tặng YouTube Premium 1 tháng',
				min_spend: 800000,
				badge: '🥉 Hạng Ba AI & PM',
				bonus_note: 'Cộng 50.000đ ví S88 + YouTube Premium 1 tháng',
			},
			{
				rank_from: 4,
				rank_to: 5,
				reward: 25000,
				gift_item: 'Voucher giảm 5% Phần mềm & AI',
				min_spend: 400000,
				badge: '🎖️ Top 5 AI & PM',
				bonus_note: 'Cộng 25.000đ ví S88 khuyến khích',
			},
		],
	},
};

function getCurrentVnMonthKey() {
	const vn = new Date(Date.now() + VN_OFFSET_MS);
	return vn.toISOString().slice(0, 7);
}

function getPreviousVnMonthKeys(count = 3) {
	const vn = new Date(Date.now() + VN_OFFSET_MS);
	const y = vn.getUTCFullYear();
	const m = vn.getUTCMonth();
	const list = [];
	for (let i = 0; i < count; i += 1) {
		const d = new Date(Date.UTC(y, m - i, 1));
		list.push(d.toISOString().slice(0, 7));
	}
	return list;
}

function parseMonthRangeUtc(monthKey) {
	const clean = /^\d{4}-\d{2}$/.test(String(monthKey || ''))
		? String(monthKey)
		: getCurrentVnMonthKey();
	const [yearStr, monStr] = clean.split('-');
	const year = Number(yearStr);
	const mon = Number(monStr);
	const startUtcMs = Date.UTC(year, mon - 1, 1, 0, 0, 0) - VN_OFFSET_MS;
	const endUtcMs = Date.UTC(year, mon, 1, 0, 0, 0) - VN_OFFSET_MS;
	const fmt = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
	return {
		monthKey: clean,
		startUtc: fmt(startUtcMs),
		endUtc: fmt(endUtcMs),
		endUtcIso: new Date(endUtcMs).toISOString(),
		remainingSeconds: Math.max(0, Math.floor((endUtcMs - Date.now()) / 1000)),
		isCurrentMonth: clean === getCurrentVnMonthKey(),
	};
}

function normalizeTiers(raw, fallback) {
	const base = Array.isArray(fallback) ? fallback : DEFAULT_CATEGORIES.smm.tiers;
	if (!raw) return base;
	try {
		const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
		if (!Array.isArray(arr) || arr.length === 0) return base;
		return arr
			.map((t, idx) => ({
				rank_from: Math.max(1, Math.round(Number(t.rank_from || idx + 1))),
				rank_to: Math.max(
					Math.max(1, Math.round(Number(t.rank_from || idx + 1))),
					Math.round(Number(t.rank_to || t.rank_from || idx + 1)),
				),
				reward: Math.max(0, Math.round(Number(t.reward || 0))),
				gift_item: String(t.gift_item || '').trim(),
				min_spend: Math.max(0, Math.round(Number(t.min_spend || 0))),
				badge: String(t.badge || `Top ${idx + 1}`).trim(),
				bonus_note: String(t.bonus_note || '').trim(),
			}))
			.sort((a, b) => a.rank_from - b.rank_from);
	} catch {
		return base;
	}
}

function parseCategoriesMap(raw) {
	let parsed = {};
	try {
		parsed = typeof raw === 'string' ? JSON.parse(raw) : raw || {};
	} catch {
		parsed = {};
	}
	const out = {};
	VALID_CATEGORIES.forEach((key) => {
		const def = DEFAULT_CATEGORIES[key];
		const cur = parsed[key] || {};
		out[key] = {
			key,
			label: String(cur.label || def.label).trim(),
			short_label: String(cur.short_label || def.short_label).trim(),
			unit: def.unit,
			description: String(cur.description || def.description).trim(),
			tiers: normalizeTiers(cur.tiers, def.tiers),
		};
	});
	return out;
}

function getLeaderboardConfig() {
	const s = getAllSettings();
	const categories = parseCategoriesMap(s.leaderboard_categories_json);
	return {
		enabled: s.module_leaderboard !== '0',
		title: s.leaderboard_title || 'Đua Top Tháng S88 — Thưởng Tiền Mặt & Quà Tặng',
		subtitle:
			s.leaderboard_subtitle ||
			'Đua Top vinh danh theo từng mảng dịch vụ: Dịch vụ MXH, Kho Tài Nguyên MMO và Phần mềm & AI Bản quyền. Chỉ tính đơn hoàn thành thật, thưởng cộng ví S88 đầu tháng sau.',
		exclude_demo: s.leaderboard_exclude_demo === '1',
		categories,
		tiers: categories.smm.tiers,
	};
}

function saveLeaderboardConfig({ enabled, title, subtitle, exclude_demo, category, tiers, categories }) {
	const current = getLeaderboardConfig();
	execTransaction(() => {
		if (enabled !== undefined) {
			setSetting('module_leaderboard', enabled ? '1' : '0', { skipSave: true });
		}
		if (title !== undefined && String(title).trim()) {
			setSetting('leaderboard_title', String(title).trim(), { skipSave: true });
		}
		if (subtitle !== undefined) {
			setSetting('leaderboard_subtitle', String(subtitle).trim(), { skipSave: true });
		}
		if (exclude_demo !== undefined) {
			setSetting('leaderboard_exclude_demo', exclude_demo ? '1' : '0', { skipSave: true });
		}

		const nextCategories = { ...current.categories };
		if (categories && typeof categories === 'object') {
			VALID_CATEGORIES.forEach((k) => {
				if (categories[k]) {
					nextCategories[k] = {
						...nextCategories[k],
						...categories[k],
						key: k,
						unit: DEFAULT_CATEGORIES[k].unit,
						tiers: normalizeTiers(categories[k].tiers, nextCategories[k].tiers),
					};
				}
			});
		} else if (Array.isArray(tiers) && tiers.length > 0) {
			const targetCat = resolveCategoryKey(category);
			nextCategories[targetCat] = {
				...nextCategories[targetCat],
				tiers: normalizeTiers(tiers, nextCategories[targetCat].tiers),
			};
		}

		setSetting('leaderboard_categories_json', JSON.stringify(nextCategories), { skipSave: true });
		setSetting('leaderboard_rules_json', JSON.stringify(nextCategories.smm.tiers), { skipSave: true });
	});
	return getLeaderboardConfig();
}

function findPrizeForRank(rank, tiers) {
	return tiers.find((t) => rank >= t.rank_from && rank <= t.rank_to) || null;
}

function maskUsername(username) {
	const u = String(username || '').trim();
	if (u.length <= 2) return `${u[0] || '*'}***`;
	if (u.length <= 4) return `${u.slice(0, 1)}***${u.slice(-1)}`;
	return `${u.slice(0, 2)}***${u.slice(-2)}`;
}

function countDemoSampleUsers() {
	return Number(get("SELECT COUNT(*) AS c FROM users WHERE email LIKE '%@demo.s88.vn'")?.c || 0);
}

function clearDemoSampleData({ adminUser, ipAddress = '' }) {
	const demoUsers = all("SELECT id, username FROM users WHERE email LIKE '%@demo.s88.vn'");
	if (demoUsers.length === 0) {
		return { deleted_users: 0, message: 'Không có tài khoản test mẫu nào trong hệ thống.' };
	}
	const ids = demoUsers.map((u) => u.id);
	const placeholders = ids.map(() => '?').join(',');

	execTransaction(() => {
		run(`DELETE FROM leaderboard_payouts WHERE user_id IN (${placeholders})`, ids, { skipSave: true });
		run(`DELETE FROM orders WHERE user_id IN (${placeholders})`, ids, { skipSave: true });
		run(`DELETE FROM resource_orders WHERE user_id IN (${placeholders})`, ids, { skipSave: true });
		run(`DELETE FROM deposits WHERE user_id IN (${placeholders})`, ids, { skipSave: true });
		run(`DELETE FROM transactions WHERE user_id IN (${placeholders})`, ids, { skipSave: true });
		run(`DELETE FROM users WHERE id IN (${placeholders})`, ids, { skipSave: true });
	});

	recordAuditLog({
		actorId: adminUser?.id || null,
		actorUsername: adminUser?.username || 'admin',
		action: 'leaderboard_clear_demo',
		targetType: 'leaderboard',
		targetId: 'demo_cleanup',
		summary: `Đã dọn sạch ${ids.length} tài khoản test mẫu BXH (@demo.s88.vn) trước khi chạy thật`,
		ip: ipAddress,
	});

	return {
		deleted_users: ids.length,
		message: `Đã dọn sạch ${ids.length} tài khoản test mẫu Đua Top - hệ thống sẵn sàng chạy dữ liệu khách thật 100%!`,
	};
}

/**
 * Computes Anti-Fraud Monthly Leaderboard for any of the 3 race categories:
 * - 'spend': Net completed spend (SMM Completed/Partial + Resource completed minus warranty refunds + VIP active/completed)
 * - 'orders': Qualifying completed orders count (only orders with net value >= min_order_value to block tiny-order spam!)
 * - 'referral': Approved F1 deposits in the month from referred users (excludes self-ref & small < 50k spam)
 */
function computeMonthlyLeaderboard({
	monthKey,
	category = 'smm',
	includeAdminData = false,
	viewerUserId = null,
	limit = 20,
} = {}) {
	const activeCat = resolveCategoryKey(category);
	const config = getLeaderboardConfig();
	const catConfig = config.categories[activeCat] || config.categories.smm;
	const tiers = catConfig.tiers;
	const minOrderVal = 5000;
	const recentMonths = getPreviousVnMonthKeys(3);
	const requestedKey = String(monthKey || '').trim();
	const effectiveMonthKey =
		!includeAdminData && requestedKey && !recentMonths.includes(requestedKey)
			? recentMonths[0]
			: monthKey;
	const range = parseMonthRangeUtc(effectiveMonthKey);

	// 1. Aggregate SMM net completed spend, cost, and qualifying order count (>= minOrderVal)
	const smmRows = all(
		`SELECT o.user_id,
		        COUNT(*) AS order_count,
		        SUM(
		            CASE
		                WHEN (CASE
		                    WHEN o.status = 'Completed' THEN o.charge
		                    WHEN o.status = 'Partial' AND o.quantity > 0
		                        THEN ROUND(o.charge * MAX(0, o.quantity - o.remains) * 1.0 / o.quantity)
		                    ELSE 0
		                END) >= ? THEN 1 ELSE 0
		            END
		        ) AS qualifying_orders,
		        SUM(
		            CASE
		                WHEN o.status = 'Completed' THEN o.charge
		                WHEN o.status = 'Partial' AND o.quantity > 0
		                    THEN ROUND(o.charge * MAX(0, o.quantity - o.remains) * 1.0 / o.quantity)
		                ELSE 0
		            END
		        ) AS net_spend,
		        SUM(
		            CASE
		                WHEN o.status = 'Completed' THEN o.provider_cost
		                WHEN o.status = 'Partial' AND o.quantity > 0
		                    THEN ROUND(o.provider_cost * MAX(0, o.quantity - o.remains) * 1.0 / o.quantity)
		                ELSE 0
		            END
		        ) AS net_cost
		 FROM orders o
		 WHERE o.status IN ('Completed', 'Partial')
		   AND COALESCE(o.awaiting_funding, 0) = 0
		   AND o.created_at >= ? AND o.created_at < ?
		 GROUP BY o.user_id`,
		[minOrderVal, range.startUtc, range.endUtc],
	);

	// 2A. Aggregate Kho Tài Nguyên Ads & Proxy completed spend (excludes Premium & AI)
	const resRows = all(
		`SELECT ro.user_id,
		        COUNT(*) AS order_count,
		        SUM(CASE WHEN ro.total_price >= ? THEN 1 ELSE 0 END) AS qualifying_orders,
		        SUM(
		            MAX(0, ro.total_price - COALESCE((
		                SELECT SUM(w.refund_amount) FROM resource_warranty_claims w
		                WHERE w.order_id = ro.id AND w.status = 'refunded'
		            ), 0))
		        ) AS net_spend,
		        SUM(COALESCE(ro.total_cost, 0)) AS net_cost
		 FROM resource_orders ro
		 LEFT JOIN resource_products rp ON rp.id = ro.product_id
		 WHERE ro.status = 'completed'
		   AND COALESCE(rp.group_slug, 'marketing') != 'premium'
		   AND ro.created_at >= ? AND ro.created_at < ?
		 GROUP BY ro.user_id`,
		[minOrderVal, range.startUtc, range.endUtc],
	);

	// 2B. Aggregate Dịch Vụ AI & Premium completed spend (group_slug = 'premium')
	const aiRows = all(
		`SELECT ro.user_id,
		        COUNT(*) AS order_count,
		        SUM(CASE WHEN ro.total_price >= ? THEN 1 ELSE 0 END) AS qualifying_orders,
		        SUM(
		            MAX(0, ro.total_price - COALESCE((
		                SELECT SUM(w.refund_amount) FROM resource_warranty_claims w
		                WHERE w.order_id = ro.id AND w.status = 'refunded'
		            ), 0))
		        ) AS net_spend,
		        SUM(COALESCE(ro.total_cost, 0)) AS net_cost
		 FROM resource_orders ro
		 LEFT JOIN resource_products rp ON rp.id = ro.product_id
		 WHERE ro.status = 'completed'
		   AND rp.group_slug = 'premium'
		   AND ro.created_at >= ? AND ro.created_at < ?
		 GROUP BY ro.user_id`,
		[minOrderVal, range.startUtc, range.endUtc],
	);

	// 3. Aggregate VIP monthly subscriptions
	const vipRows = all(
		`SELECT vs.user_id,
		        COUNT(*) AS order_count,
		        SUM(CASE WHEN vs.total_charge >= ? THEN 1 ELSE 0 END) AS qualifying_orders,
		        SUM(vs.total_charge) AS net_spend,
		        SUM(COALESCE(vs.provider_cost, 0)) AS net_cost
		 FROM vip_subscriptions vs
		 WHERE vs.status IN ('active', 'completed')
		   AND vs.created_at >= ? AND vs.created_at < ?
		 GROUP BY vs.user_id`,
		[minOrderVal, range.startUtc, range.endUtc],
	);

	// 4. Aggregate Referral F1 approved deposits (chống clone: chỉ tính nạp duyệt thực >= 50.000đ từ người khác)
	const refRows = all(
		`SELECT u.referred_by AS referrer_id,
		        COUNT(DISTINCT u.id) AS f1_count,
		        COUNT(d.id) AS deposit_count,
		        SUM(d.amount) AS f1_deposit_total
		 FROM deposits d
		 JOIN users u ON u.id = d.user_id
		 WHERE d.status = 'approved'
		   AND d.amount >= 50000
		   AND u.referred_by IS NOT NULL
		   AND u.referred_by != u.id
		   AND u.is_active = 1
		   AND d.created_at >= ? AND d.created_at < ?
		 GROUP BY u.referred_by`,
		[range.startUtc, range.endUtc],
	);

	const byUser = new Map();
	const ensureAcc = (uid) => {
		if (!byUser.has(uid)) {
			byUser.set(uid, {
				user_id: uid,
				net_spend: 0,
				net_cost: 0,
				smm_spend: 0,
				smm_cost: 0,
				smm_orders: 0,
				resource_spend: 0,
				resource_cost: 0,
				resource_orders: 0,
				ai_spend: 0,
				ai_cost: 0,
				ai_orders: 0,
				vip_spend: 0,
				vip_cost: 0,
				vip_orders: 0,
				completed_orders: 0,
				qualifying_orders: 0,
				f1_count: 0,
				f1_deposit_total: 0,
			});
		}
		return byUser.get(uid);
	};

	const mergeSpendRow = (row, bucketKey) => {
		const uid = Number(row.user_id);
		const spend = Math.max(0, Math.round(Number(row.net_spend || 0)));
		const cost = Math.max(0, Math.round(Number(row.net_cost || 0)));
		const cnt = Number(row.order_count || 0);
		const qCnt = Number(row.qualifying_orders || 0);
		if (spend <= 0 && cnt <= 0) return;
		const acc = ensureAcc(uid);
		acc.net_spend += spend;
		acc.net_cost += cost;
		acc.completed_orders += cnt;
		acc.qualifying_orders += qCnt;
		acc[`${bucketKey}_spend`] += spend;
		acc[`${bucketKey}_cost`] += cost;
		acc[`${bucketKey}_orders`] += cnt;
	};

	smmRows.forEach((r) => mergeSpendRow(r, 'smm'));
	resRows.forEach((r) => mergeSpendRow(r, 'resource'));
	aiRows.forEach((r) => mergeSpendRow(r, 'ai'));
	vipRows.forEach((r) => mergeSpendRow(r, 'vip'));
	refRows.forEach((r) => {
		const uid = Number(r.referrer_id);
		const total = Math.max(0, Math.round(Number(r.f1_deposit_total || 0)));
		if (total <= 0) return;
		const acc = ensureAcc(uid);
		acc.f1_count += Number(r.f1_count || 0);
		acc.f1_deposit_total += total;
	});

	const payoutRows = all(
		'SELECT * FROM leaderboard_payouts WHERE month_key = ? AND category = ? ORDER BY rank_pos ASC',
		[range.monthKey, activeCat],
	);
	const payoutMap = new Map();
	payoutRows.forEach((p) => payoutMap.set(Number(p.user_id), p));

	const eligibleUsers = all(
		`SELECT id, username, full_name, email, tier, role, is_active, COALESCE(leaderboard_excluded, 0) AS leaderboard_excluded
		 FROM users
		 WHERE role = 'user'`,
	);
	const userMap = new Map();
	eligibleUsers.forEach((u) => userMap.set(Number(u.id), u));

	const rankedRaw = [];
	const excludedList = [];

	byUser.forEach((stats, uid) => {
		const u = userMap.get(uid);
		if (!u || !u.is_active) return;
		if (config.exclude_demo && u.username === 'demo') return;

		const metricValue =
			activeCat === 'ai'
				? stats.ai_spend
				: activeCat === 'resource'
				? stats.resource_spend
				: stats.smm_spend + stats.vip_spend;

		if (metricValue <= 0) return;

		if (Number(u.leaderboard_excluded) === 1) {
			if (includeAdminData) {
				excludedList.push({
					user_id: uid,
					username: u.username,
					full_name: u.full_name,
					tier: u.tier,
					metric_value: metricValue,
					net_spend: stats.net_spend,
					net_cost: stats.net_cost,
					completed_orders: stats.completed_orders,
				});
			}
			return;
		}

		// Economic revenue/profit attribution for Profit Guard per race bucket
		const effectiveRevenue =
			activeCat === 'ai'
				? stats.ai_spend
				: activeCat === 'resource'
				? stats.resource_spend
				: stats.smm_spend + stats.vip_spend;
		const effectiveCost =
			activeCat === 'ai'
				? stats.ai_cost
				: activeCat === 'resource'
				? stats.resource_cost
				: stats.smm_cost + stats.vip_cost;

		rankedRaw.push({
			user_id: uid,
			username: u.username,
			full_name: u.full_name,
			is_demo_sample: String(u.email || '').endsWith('@demo.s88.vn'),
			tier: u.tier,
			...stats,
			metric_value: metricValue,
			effective_revenue: effectiveRevenue,
			effective_cost: effectiveCost,
			gross_profit: Math.max(0, effectiveRevenue - effectiveCost),
		});
	});

	rankedRaw.sort((a, b) => {
		if (b.metric_value !== a.metric_value) return b.metric_value - a.metric_value;
		if (b.net_spend !== a.net_spend) return b.net_spend - a.net_spend;
		return a.user_id - b.user_id;
	});

	const maxPrizeRank = tiers.reduce((m, t) => Math.max(m, t.rank_to), 0);

	let prizeZoneRevenue = 0;
	let prizeZoneCost = 0;
	let prizeZoneGrossProfit = 0;
	let qualifiedRewardBudget = 0;
	let alreadyAwardedTotal = 0;
	let qualifiedCount = 0;
	let pendingAwardCount = 0;

	const stepIncrement = 1000;

	const fullRankings = rankedRaw.map((entry, idx) => {
		const rank = idx + 1;
		const prizeTier = findPrizeForRank(rank, tiers);
		const payout = payoutMap.get(entry.user_id) || null;
		const minThreshold = prizeTier ? prizeTier.min_spend : 0;
		const projectedReward = prizeTier ? prizeTier.reward : 0;
		const giftItem = prizeTier ? prizeTier.gift_item || '' : '';
		const qualified = Boolean(prizeTier && entry.metric_value >= minThreshold);
		const shortfallToQualify = prizeTier ? Math.max(0, minThreshold - entry.metric_value) : 0;
		const prevEntry = idx > 0 ? rankedRaw[idx - 1] : null;
		const gapToAbove = prevEntry
			? Math.max(stepIncrement, prevEntry.metric_value - entry.metric_value + stepIncrement)
			: 0;

		if (prizeTier && rank <= maxPrizeRank) {
			prizeZoneRevenue += entry.effective_revenue;
			prizeZoneCost += entry.effective_cost;
			prizeZoneGrossProfit += entry.gross_profit;
			if (qualified) {
				qualifiedCount += 1;
				qualifiedRewardBudget += projectedReward;
				if (payout) {
					alreadyAwardedTotal += Number(payout.reward_amount || 0);
				} else {
					pendingAwardCount += 1;
				}
			}
		}

		const isSelf = viewerUserId && Number(viewerUserId) === entry.user_id;
		const baseItem = {
			rank,
			user_id: includeAdminData || isSelf ? entry.user_id : undefined,
			display_name: includeAdminData
				? `@${entry.username}`
				: isSelf
				? `@${entry.username} (Bạn)`
				: maskUsername(entry.username),
			username: includeAdminData ? entry.username : undefined,
			full_name: includeAdminData ? entry.full_name : undefined,
			is_demo_sample: includeAdminData ? entry.is_demo_sample : undefined,
			tier: entry.tier,
			is_me: Boolean(isSelf),
			metric_value: entry.metric_value,
			net_spend: entry.net_spend,
			smm_spend: entry.smm_spend,
			resource_spend: entry.resource_spend,
			vip_spend: entry.vip_spend,
			completed_orders: entry.completed_orders,
			qualifying_orders: entry.qualifying_orders,
			f1_count: entry.f1_count,
			f1_deposit_total: entry.f1_deposit_total,
			prize_badge: prizeTier?.badge || '',
			projected_reward: projectedReward,
			gift_item: giftItem,
			min_spend: minThreshold,
			qualified,
			shortfall_to_qualify: shortfallToQualify,
			gap_to_above: gapToAbove,
			awarded: Boolean(payout),
			awarded_amount: payout ? Number(payout.reward_amount) : 0,
			awarded_at: payout ? payout.awarded_at : null,
		};

		if (includeAdminData) {
			return {
				...baseItem,
				net_cost: entry.effective_cost,
				gross_profit: entry.gross_profit,
				reward_ratio_percent:
					entry.effective_revenue > 0
						? Number(((projectedReward / entry.effective_revenue) * 100).toFixed(1))
						: 0,
				net_profit_after_reward: entry.gross_profit - (qualified ? projectedReward : 0),
			};
		}
		return baseItem;
	});

	let myStatus = null;
	if (viewerUserId) {
		const found = fullRankings.find((r) => r.is_me);
		if (found) {
			myStatus = found;
		} else {
			const lowestPrizeTier = tiers[tiers.length - 1] || null;
			const cutoffEntry =
				maxPrizeRank > 0 && rankedRaw.length >= maxPrizeRank
					? rankedRaw[maxPrizeRank - 1]
					: null;
			myStatus = {
				rank: null,
				is_me: true,
				metric_value: 0,
				net_spend: 0,
				completed_orders: 0,
				qualifying_orders: 0,
				f1_count: 0,
				f1_deposit_total: 0,
				qualified: false,
				projected_reward: 0,
				gift_item: '',
				min_spend: lowestPrizeTier ? lowestPrizeTier.min_spend : 0,
				shortfall_to_qualify: lowestPrizeTier ? lowestPrizeTier.min_spend : 0,
				gap_to_top_prize_zone: cutoffEntry
					? cutoffEntry.metric_value + stepIncrement
					: lowestPrizeTier?.min_spend || 0,
			};
		}
	}

	const hallOfFame = all(
		`SELECT month_key, category, rank_pos, username, metric_value, net_spend, reward_amount, gift_item, reward_note, awarded_at
		 FROM leaderboard_payouts
		 ORDER BY month_key DESC, rank_pos ASC
		 LIMIT 18`,
	).map((w) => ({
		...w,
		display_name: includeAdminData ? `@${w.username}` : maskUsername(w.username),
		username: includeAdminData ? w.username : undefined,
	}));

	const result = {
		config,
		category: activeCat,
		category_meta: catConfig,
		categories_list: VALID_CATEGORIES.map((k) => ({
			key: k,
			label: config.categories[k].label,
			short_label: config.categories[k].short_label,
			unit: config.categories[k].unit,
			description: config.categories[k].description,
			top_reward: config.categories[k].tiers[0]?.reward || 0,
			top_gift: config.categories[k].tiers[0]?.gift_item || '',
		})),
		month_key: range.monthKey,
		is_current_month: range.isCurrentMonth,
		available_months: recentMonths,
		end_at_iso: range.endUtcIso,
		remaining_seconds: range.remainingSeconds,
		total_participants: fullRankings.length,
		rankings: fullRankings.slice(0, limit),
		my_status: myStatus,
		hall_of_fame: hallOfFame,
	};

	if (includeAdminData) {
		const netProfitAfterRewards = prizeZoneGrossProfit - qualifiedRewardBudget;
		const rewardToRevenuePercent =
			prizeZoneRevenue > 0
				? Number(((qualifiedRewardBudget / prizeZoneRevenue) * 100).toFixed(2))
				: 0;
		const isSafeMargin = netProfitAfterRewards >= 0 && rewardToRevenuePercent <= 10;

		result.profit_guard = {
			prize_zone_revenue: prizeZoneRevenue,
			prize_zone_cost: prizeZoneCost,
			prize_zone_gross_profit: prizeZoneGrossProfit,
			qualified_count: qualifiedCount,
			pending_award_count: pendingAwardCount,
			qualified_reward_budget: qualifiedRewardBudget,
			already_awarded_total: alreadyAwardedTotal,
			net_profit_after_rewards: netProfitAfterRewards,
			reward_to_revenue_percent: rewardToRevenuePercent,
			is_safe_margin: isSafeMargin,
		};
		result.excluded_users = excludedList;
		result.payouts_this_month = payoutRows;
		result.demo_sample_count = countDemoSampleUsers();
	}

	return result;
}

function awardLeaderboardWinners({
	monthKey,
	category = 'smm',
	userId = null,
	adminUser,
	ipAddress = '',
}) {
	const activeCat = resolveCategoryKey(category);
	const board = computeMonthlyLeaderboard({
		monthKey,
		category: activeCat,
		includeAdminData: true,
		limit: 50,
	});

	const targets = board.rankings.filter((r) => {
		if (r.awarded) return false;
		if (!r.qualified || (r.projected_reward <= 0 && !r.gift_item)) return false;
		if (userId !== null && Number(r.user_id) !== Number(userId)) return false;
		return true;
	});

	if (targets.length === 0) {
		throw Object.assign(
			new Error(
				userId
					? 'Tài khoản này chưa đạt mốc tối thiểu hoặc đã được trao thưởng ở hạng mục này rồi.'
					: `Không có khách hàng nào đủ mốc (chưa trao) ở hạng mục ${board.category_meta.label} tháng ${board.month_key}.`,
			),
			{ status: 400 },
		);
	}

	const awarded = [];
	execTransaction(() => {
		targets.forEach((t) => {
			const dup = get(
				'SELECT id FROM leaderboard_payouts WHERE month_key = ? AND category = ? AND user_id = ?',
				[board.month_key, activeCat, t.user_id],
			);
			if (dup) return;

			const note = `Thưởng ${t.prize_badge || `Top #${t.rank}`} (${board.category_meta.short_label}) Tháng ${board.month_key}${
				t.gift_item ? ` + ${t.gift_item}` : ''
			}`;

			if (t.projected_reward > 0) {
				applyWalletDelta({
					userId: t.user_id,
					type: 'promo',
					delta: t.projected_reward,
					description: note,
					refId: `TOP-${board.month_key}-${activeCat.toUpperCase()}-R${t.rank}`,
					inTransaction: true,
				});
			}

			run(
				`INSERT INTO leaderboard_payouts
				 (month_key, category, rank_pos, user_id, username, metric_value, net_spend, net_cost, reward_amount, gift_item, reward_note, status, awarded_by)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'awarded', ?)`,
				[
					board.month_key,
					activeCat,
					t.rank,
					t.user_id,
					t.username,
					t.metric_value,
					t.net_spend,
					t.net_cost || 0,
					t.projected_reward,
					t.gift_item || '',
					note,
					adminUser?.id || null,
				],
				{ skipSave: true },
			);

			awarded.push({
				rank: t.rank,
				user_id: t.user_id,
				username: t.username,
				reward_amount: t.projected_reward,
				gift_item: t.gift_item || '',
				badge: t.prize_badge,
			});
		});
	});

	if (awarded.length > 0) {
		const totalPaid = awarded.reduce((sum, x) => sum + x.reward_amount, 0);
		recordAuditLog({
			actorId: adminUser?.id || null,
			actorUsername: adminUser?.username || 'admin',
			action: 'leaderboard_award',
			targetType: 'leaderboard',
			targetId: `${board.month_key}:${activeCat}`,
			summary: `Trao thưởng ${board.category_meta.short_label} Tháng ${board.month_key} cho ${awarded.length} khách (Tổng ví: ${totalPaid.toLocaleString('vi-VN')} đ)`,
			detail: { month_key: board.month_key, category: activeCat, awarded },
			ip: ipAddress,
		});
	}

	return {
		month_key: board.month_key,
		category: activeCat,
		category_label: board.category_meta.label,
		awarded,
		total_paid: awarded.reduce((sum, x) => sum + x.reward_amount, 0),
	};
}

module.exports = {
	VALID_CATEGORIES,
	DEFAULT_CATEGORIES,
	getCurrentVnMonthKey,
	getLeaderboardConfig,
	saveLeaderboardConfig,
	computeMonthlyLeaderboard,
	awardLeaderboardWinners,
	clearDemoSampleData,
	maskUsername,
};
