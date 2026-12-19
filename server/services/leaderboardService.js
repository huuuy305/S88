const { all, get, run, execTransaction, getAllSettings, setSetting } = require('../db');
const { applyWalletDelta } = require('./walletService');
const { recordAuditLog } = require('./auditService');

const VN_OFFSET_MS = 7 * 3600 * 1000;

const DEFAULT_PRIZE_TIERS = [
	{
		rank_from: 1,
		rank_to: 1,
		reward: 300000,
		min_spend: 5000000,
		badge: '🥇 Quán Quân Tháng',
		bonus_note: 'Cộng 300.000đ ví S88 + Huy hiệu Quán Quân',
	},
	{
		rank_from: 2,
		rank_to: 2,
		reward: 150000,
		min_spend: 3000000,
		badge: '🥈 Á Quân Tháng',
		bonus_note: 'Cộng 150.000đ ví S88 + Huy hiệu Á Quân',
	},
	{
		rank_from: 3,
		rank_to: 3,
		reward: 80000,
		min_spend: 1500000,
		badge: '🥉 Hạng Ba Tháng',
		bonus_note: 'Cộng 80.000đ ví S88 + Huy hiệu Top 3',
	},
	{
		rank_from: 4,
		rank_to: 5,
		reward: 30000,
		min_spend: 700000,
		badge: '🎖️ Top 5 Xuất Sắc',
		bonus_note: 'Cộng 30.000đ ví S88 khuyến khích',
	},
];

function getCurrentVnMonthKey() {
	const vn = new Date(Date.now() + VN_OFFSET_MS);
	return vn.toISOString().slice(0, 7); // YYYY-MM
}

function getPreviousVnMonthKeys(count = 3) {
	const vn = new Date(Date.now() + VN_OFFSET_MS);
	const y = vn.getUTCFullYear();
	const m = vn.getUTCMonth(); // 0-based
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
	const mon = Number(monStr); // 1-12
	// Start of VN month: YYYY-MM-01 00:00:00+07:00 => UTC = minus 7 hours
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

function parsePrizeTiers(raw) {
	if (!raw) return DEFAULT_PRIZE_TIERS;
	try {
		const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
		if (!Array.isArray(arr) || arr.length === 0) return DEFAULT_PRIZE_TIERS;
		return arr
			.map((t, idx) => ({
				rank_from: Math.max(1, Math.round(Number(t.rank_from || idx + 1))),
				rank_to: Math.max(
					Math.max(1, Math.round(Number(t.rank_from || idx + 1))),
					Math.round(Number(t.rank_to || t.rank_from || idx + 1)),
				),
				reward: Math.max(0, Math.round(Number(t.reward || 0))),
				min_spend: Math.max(0, Math.round(Number(t.min_spend || 0))),
				badge: String(t.badge || `Top ${idx + 1}`).trim(),
				bonus_note: String(t.bonus_note || '').trim(),
			}))
			.sort((a, b) => a.rank_from - b.rank_from);
	} catch {
		return DEFAULT_PRIZE_TIERS;
	}
}

function getLeaderboardConfig() {
	const s = getAllSettings();
	return {
		enabled: s.module_leaderboard !== '0',
		title: s.leaderboard_title || 'Đua Top Chi Tiêu Tháng — Thưởng Nóng Về Ví S88',
		subtitle:
			s.leaderboard_subtitle ||
			'Chỉ tính đơn hàng hoàn thành thực tế trong tháng (loại trừ đơn hủy/hoàn). Quà tặng cộng trực tiếp vào ví S88 đầu tháng sau!',
		exclude_demo: s.leaderboard_exclude_demo === '1',
		tiers: parsePrizeTiers(s.leaderboard_rules_json),
	};
}

function saveLeaderboardConfig({ enabled, title, subtitle, exclude_demo, tiers }) {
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
		if (Array.isArray(tiers) && tiers.length > 0) {
			const clean = parsePrizeTiers(tiers);
			setSetting('leaderboard_rules_json', JSON.stringify(clean), { skipSave: true });
		}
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

/**
 * Computes exact anti-fraud Net Completed Spend & Real Wholesale Cost for every eligible user in a VN calendar month.
 * - SMM orders: ONLY 'Completed' & 'Partial' (delivered ratio = (qty - remains)/qty). Pending/Canceled/Awaiting Funding = 0!
 * - Resource orders: ONLY 'completed', minus any refunded warranty claims in that order!
 * - VIP monthly subscriptions: ONLY 'active' or 'completed' (canceled = 0)!
 * - Automatically excludes admin/support staff, locked accounts, and manually flagged leaderboard_excluded accounts.
 */
function computeMonthlyLeaderboard({ monthKey, includeAdminData = false, viewerUserId = null, limit = 20 } = {}) {
	const config = getLeaderboardConfig();
	const range = parseMonthRangeUtc(monthKey);

	// 1. Aggregate SMM net completed spend & cost
	const smmRows = all(
		`SELECT o.user_id,
		        COUNT(*) AS order_count,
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
		[range.startUtc, range.endUtc],
	);

	// 2. Aggregate Resource Store completed spend & cost (minus warranty refunds!)
	const resRows = all(
		`SELECT ro.user_id,
		        COUNT(*) AS order_count,
		        SUM(
		            MAX(0, ro.total_price - COALESCE((
		                SELECT SUM(w.refund_amount) FROM resource_warranty_claims w
		                WHERE w.order_id = ro.id AND w.status = 'refunded'
		            ), 0))
		        ) AS net_spend,
		        SUM(COALESCE(ro.total_cost, 0)) AS net_cost
		 FROM resource_orders ro
		 WHERE ro.status = 'completed'
		   AND ro.created_at >= ? AND ro.created_at < ?
		 GROUP BY ro.user_id`,
		[range.startUtc, range.endUtc],
	);

	// 3. Aggregate VIP monthly subscriptions (active / completed)
	const vipRows = all(
		`SELECT vs.user_id,
		        COUNT(*) AS order_count,
		        SUM(vs.total_charge) AS net_spend,
		        SUM(COALESCE(vs.provider_cost, 0)) AS net_cost
		 FROM vip_subscriptions vs
		 WHERE vs.status IN ('active', 'completed')
		   AND vs.created_at >= ? AND vs.created_at < ?
		 GROUP BY vs.user_id`,
		[range.startUtc, range.endUtc],
	);

	const byUser = new Map();
	const mergeRow = (row, bucketKey) => {
		const uid = Number(row.user_id);
		const spend = Math.max(0, Math.round(Number(row.net_spend || 0)));
		const cost = Math.max(0, Math.round(Number(row.net_cost || 0)));
		const cnt = Number(row.order_count || 0);
		if (spend <= 0 && cnt <= 0) return;
		if (!byUser.has(uid)) {
			byUser.set(uid, {
				user_id: uid,
				net_spend: 0,
				net_cost: 0,
				smm_spend: 0,
				resource_spend: 0,
				vip_spend: 0,
				completed_orders: 0,
			});
		}
		const acc = byUser.get(uid);
		acc.net_spend += spend;
		acc.net_cost += cost;
		acc.completed_orders += cnt;
		acc[bucketKey] += spend;
	};

	smmRows.forEach((r) => mergeRow(r, 'smm_spend'));
	resRows.forEach((r) => mergeRow(r, 'resource_spend'));
	vipRows.forEach((r) => mergeRow(r, 'vip_spend'));

	// Fetch existing payouts for this month
	const payoutRows = all('SELECT * FROM leaderboard_payouts WHERE month_key = ? ORDER BY rank_pos ASC', [
		range.monthKey,
	]);
	const payoutMap = new Map();
	payoutRows.forEach((p) => payoutMap.set(Number(p.user_id), p));

	// Hydrate user info & enforce anti-fraud eligibility
	const eligibleUsers = all(
		`SELECT id, username, full_name, tier, role, is_active, COALESCE(leaderboard_excluded, 0) AS leaderboard_excluded
		 FROM users
		 WHERE role = 'user'`,
	);
	const userMap = new Map();
	eligibleUsers.forEach((u) => userMap.set(Number(u.id), u));

	const rankedRaw = [];
	const excludedList = [];

	byUser.forEach((stats, uid) => {
		const u = userMap.get(uid);
		if (!u) return; // Admin/support excluded automatically
		if (!u.is_active) return; // Locked accounts excluded
		if (config.exclude_demo && u.username === 'demo') return;

		if (Number(u.leaderboard_excluded) === 1) {
			if (includeAdminData) {
				excludedList.push({
					user_id: uid,
					username: u.username,
					full_name: u.full_name,
					tier: u.tier,
					net_spend: stats.net_spend,
					net_cost: stats.net_cost,
					completed_orders: stats.completed_orders,
				});
			}
			return;
		}
		if (stats.net_spend <= 0) return;

		rankedRaw.push({
			user_id: uid,
			username: u.username,
			full_name: u.full_name,
			tier: u.tier,
			...stats,
			gross_profit: Math.max(0, stats.net_spend - stats.net_cost),
		});
	});

	// Deterministic sort: highest net_spend DESC, then highest completed_orders DESC, then user_id ASC
	rankedRaw.sort((a, b) => {
		if (b.net_spend !== a.net_spend) return b.net_spend - a.net_spend;
		if (b.completed_orders !== a.completed_orders) return b.completed_orders - a.completed_orders;
		return a.user_id - b.user_id;
	});

	const maxPrizeRank = config.tiers.reduce((m, t) => Math.max(m, t.rank_to), 0);

	// Profit Guard Totals (computed strictly across prize-zone ranks)
	let prizeZoneRevenue = 0;
	let prizeZoneCost = 0;
	let prizeZoneGrossProfit = 0;
	let qualifiedRewardBudget = 0;
	let alreadyAwardedTotal = 0;
	let qualifiedCount = 0;
	let pendingAwardCount = 0;

	const fullRankings = rankedRaw.map((entry, idx) => {
		const rank = idx + 1;
		const prizeTier = findPrizeForRank(rank, config.tiers);
		const payout = payoutMap.get(entry.user_id) || null;
		const minSpend = prizeTier ? prizeTier.min_spend : 0;
		const projectedReward = prizeTier ? prizeTier.reward : 0;
		const qualified = Boolean(prizeTier && entry.net_spend >= minSpend);
		const shortfallToQualify = prizeTier ? Math.max(0, minSpend - entry.net_spend) : 0;
		const prevEntry = idx > 0 ? rankedRaw[idx - 1] : null;
		const gapToAbove = prevEntry ? Math.max(1, prevEntry.net_spend - entry.net_spend + 1000) : 0;

		if (prizeTier && rank <= maxPrizeRank) {
			prizeZoneRevenue += entry.net_spend;
			prizeZoneCost += entry.net_cost;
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
			tier: entry.tier,
			is_me: Boolean(isSelf),
			net_spend: entry.net_spend,
			smm_spend: entry.smm_spend,
			resource_spend: entry.resource_spend,
			vip_spend: entry.vip_spend,
			completed_orders: entry.completed_orders,
			prize_badge: prizeTier?.badge || '',
			projected_reward: projectedReward,
			min_spend: minSpend,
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
				net_cost: entry.net_cost,
				gross_profit: entry.gross_profit,
				reward_ratio_percent:
					entry.net_spend > 0
						? Number(((projectedReward / entry.net_spend) * 100).toFixed(1))
						: 0,
				net_profit_after_reward: entry.gross_profit - (qualified ? projectedReward : 0),
			};
		}
		return baseItem;
	});

	// Viewer's own summary even if outside top N or 0 spend
	let myStatus = null;
	if (viewerUserId) {
		const found = fullRankings.find((r) => r.is_me);
		if (found) {
			myStatus = found;
		} else {
			const lowestPrizeTier = config.tiers[config.tiers.length - 1] || null;
			const cutoffEntry =
				maxPrizeRank > 0 && rankedRaw.length >= maxPrizeRank
					? rankedRaw[maxPrizeRank - 1]
					: null;
			myStatus = {
				rank: null,
				is_me: true,
				net_spend: 0,
				completed_orders: 0,
				qualified: false,
				projected_reward: 0,
				min_spend: lowestPrizeTier ? lowestPrizeTier.min_spend : 0,
				shortfall_to_qualify: lowestPrizeTier ? lowestPrizeTier.min_spend : 0,
				gap_to_top_prize_zone: cutoffEntry
					? cutoffEntry.net_spend + 1000
					: lowestPrizeTier?.min_spend || 0,
			};
		}
	}

	// Past months Hall of Fame (awarded winners)
	const hallOfFame = all(
		`SELECT month_key, rank_pos, username, net_spend, reward_amount, reward_note, awarded_at
		 FROM leaderboard_payouts
		 ORDER BY month_key DESC, rank_pos ASC
		 LIMIT 15`,
	).map((w) => ({
		...w,
		display_name: includeAdminData ? `@${w.username}` : maskUsername(w.username),
		username: includeAdminData ? w.username : undefined,
	}));

	const result = {
		config,
		month_key: range.monthKey,
		is_current_month: range.isCurrentMonth,
		available_months: getPreviousVnMonthKeys(4),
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
	}

	return result;
}

function awardLeaderboardWinners({ monthKey, userId = null, adminUser, ipAddress = '' }) {
	const board = computeMonthlyLeaderboard({
		monthKey,
		includeAdminData: true,
		limit: 50,
	});

	const targets = board.rankings.filter((r) => {
		if (r.awarded) return false;
		if (!r.qualified || r.projected_reward <= 0) return false;
		if (userId !== null && Number(r.user_id) !== Number(userId)) return false;
		return true;
	});

	if (targets.length === 0) {
		throw Object.assign(
			new Error(
				userId
					? 'Tài khoản này chưa đạt ngưỡng chi tiêu tối thiểu hoặc đã được trao thưởng tháng này rồi.'
					: `Không có khách hàng nào đủ mốc chi tiêu (chưa trao) trong tháng ${board.month_key}.`,
			),
			{ status: 400 },
		);
	}

	const awarded = [];
	execTransaction(() => {
		targets.forEach((t) => {
			// Double-check idempotency inside transaction
			const dup = get('SELECT id FROM leaderboard_payouts WHERE month_key = ? AND user_id = ?', [
				board.month_key,
				t.user_id,
			]);
			if (dup) return;

			const note = `Thưởng ${t.prize_badge || `Top #${t.rank}`} Đua Top Tháng ${board.month_key}`;
			applyWalletDelta({
				userId: t.user_id,
				type: 'promo',
				delta: t.projected_reward,
				description: note,
				refId: `TOP-${board.month_key}-R${t.rank}`,
				inTransaction: true,
			});

			run(
				`INSERT INTO leaderboard_payouts
				 (month_key, rank_pos, user_id, username, net_spend, net_cost, reward_amount, reward_note, status, awarded_by)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'awarded', ?)`,
				[
					board.month_key,
					t.rank,
					t.user_id,
					t.username,
					t.net_spend,
					t.net_cost || 0,
					t.projected_reward,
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
				badge: t.prize_badge,
			});
		});
	});

	if (awarded.length > 0) {
		const totalPaid = awarded.reduce((sum, x) => sum + x.reward_amount, 0);
		recordAuditLog({
			adminUser,
			action: 'leaderboard_award',
			targetType: 'leaderboard',
			targetId: board.month_key,
			summary: `Trao thưởng Đua Top Tháng ${board.month_key} cho ${awarded.length} tài khoản (Tổng: ${totalPaid.toLocaleString('vi-VN')} đ)`,
			details: { month_key: board.month_key, awarded },
			ipAddress,
		});
	}

	return {
		month_key: board.month_key,
		awarded,
		total_paid: awarded.reduce((sum, x) => sum + x.reward_amount, 0),
	};
}

module.exports = {
	DEFAULT_PRIZE_TIERS,
	getCurrentVnMonthKey,
	getLeaderboardConfig,
	saveLeaderboardConfig,
	computeMonthlyLeaderboard,
	awardLeaderboardWinners,
	maskUsername,
};
