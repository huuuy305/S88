const { all, get, run, execTransaction, getAllSettings, setSetting } = require('../db');
const { getTierConfigMap } = require('./pricingEngine');
const { recordAuditLog } = require('./auditService');

const VN_OFFSET_MS = 7 * 3600 * 1000;
const TIER_ORDER = ['member', 'ctv', 'agency', 'npp'];

function fmtSqlUtc(ms) {
	return new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
}

function getCurrentReviewCycle(nowMs = Date.now()) {
	const vn = new Date(nowMs + VN_OFFSET_MS);
	const y = vn.getUTCFullYear();
	const m = vn.getUTCMonth() + 1; // 1..12
	const isH1 = m <= 6;

	const startUtcMs = isH1
		? Date.UTC(y, 0, 1, 0, 0, 0) - VN_OFFSET_MS
		: Date.UTC(y, 6, 1, 0, 0, 0) - VN_OFFSET_MS;
	const endUtcMs = isH1
		? Date.UTC(y, 6, 1, 0, 0, 0) - VN_OFFSET_MS
		: Date.UTC(y + 1, 0, 1, 0, 0, 0) - VN_OFFSET_MS;

	const prevStartUtcMs = isH1
		? Date.UTC(y - 1, 6, 1, 0, 0, 0) - VN_OFFSET_MS
		: Date.UTC(y, 0, 1, 0, 0, 0) - VN_OFFSET_MS;
	const prevEndUtcMs = startUtcMs;

	const cycleKey = `${y}-${isH1 ? 'H1' : 'H2'}`;
	const prevCycleKey = isH1 ? `${y - 1}-H2` : `${y}-H1`;
	const label = isH1 ? `01/01/${y} - 30/06/${y}` : `01/07/${y} - 31/12/${y}`;
	const endDateLabel = isH1 ? `30/06/${y}` : `31/12/${y}`;
	const nextResetLabel = isH1 ? `01/07/${y}` : `01/01/${y + 1}`;
	const daysRemaining = Math.max(0, Math.ceil((endUtcMs - nowMs) / 86400000));

	return {
		cycleKey,
		label,
		endDateLabel,
		nextResetLabel,
		startUtc: fmtSqlUtc(startUtcMs),
		endUtc: fmtSqlUtc(endUtcMs),
		daysRemaining,
		prevCycleKey,
		prevStartUtc: fmtSqlUtc(prevStartUtcMs),
		prevEndUtc: fmtSqlUtc(prevEndUtcMs),
	};
}

function getTierReviewConfig(settings = null) {
	const s = settings || getAllSettings();
	return {
		enabled: s.tier_review_enabled === '1',
		keep_ratio_percent: Math.max(5, Math.min(100, Number(s.tier_review_keep_ratio_percent ?? 20))),
		last_cycle: String(s.tier_review_last_cycle || ''),
	};
}

function getUserCycleActivity(userId, startUtc, endUtc) {
	const dep = get(
		`SELECT COALESCE(SUM(amount), 0) AS total
		 FROM deposits
		 WHERE user_id = ? AND status = 'approved' AND created_at >= ? AND created_at < ?`,
		[Number(userId), startUtc, endUtc],
	);
	const smm = get(
		`SELECT COALESCE(SUM(
			CASE
				WHEN status = 'Completed' THEN charge
				WHEN status = 'Partial' AND quantity > 0
					THEN ROUND(charge * MAX(0, quantity - remains) * 1.0 / quantity)
				ELSE 0
			END
		), 0) AS total
		 FROM orders
		 WHERE user_id = ? AND status IN ('Completed', 'Partial')
		   AND COALESCE(awaiting_funding, 0) = 0
		   AND created_at >= ? AND created_at < ?`,
		[Number(userId), startUtc, endUtc],
	);
	const resOrd = get(
		`SELECT COALESCE(SUM(total_price), 0) AS total
		 FROM resource_orders
		 WHERE user_id = ? AND status = 'completed' AND created_at >= ? AND created_at < ?`,
		[Number(userId), startUtc, endUtc],
	);
	const vipOrd = get(
		`SELECT COALESCE(SUM(total_charge), 0) AS total
		 FROM vip_subscriptions
		 WHERE user_id = ? AND status IN ('active', 'completed') AND created_at >= ? AND created_at < ?`,
		[Number(userId), startUtc, endUtc],
	);

	const cycleDeposits = Math.round(Number(dep?.total || 0));
	const cycleSpend = Math.round(
		Number(smm?.total || 0) + Number(resOrd?.total || 0) + Number(vipOrd?.total || 0),
	);
	return {
		cycle_deposits: cycleDeposits,
		cycle_spend: cycleSpend,
		cycle_activity: Math.max(cycleDeposits, cycleSpend),
	};
}

function getUserTierRetentionStatus(userRow, settings = null) {
	if (!userRow) return null;
	const s = settings || getAllSettings();
	const cfg = getTierReviewConfig(s);
	const cycle = getCurrentReviewCycle();
	const tierMap = getTierConfigMap();
	const tierKey = TIER_ORDER.includes(userRow.tier) ? userRow.tier : 'member';
	const tierIdx = TIER_ORDER.indexOf(tierKey);
	const tierInfo = tierMap[tierKey] || tierMap.member;
	const isLocked = Boolean(userRow.tier_locked) || userRow.role === 'admin';

	if (tierIdx <= 0) {
		const act = getUserCycleActivity(userRow.id, cycle.startUtc, cycle.endUtc);
		return {
			enabled: cfg.enabled,
			keep_ratio_percent: cfg.keep_ratio_percent,
			cycle_key: cycle.cycleKey,
			cycle_label: cycle.label,
			end_date_label: cycle.endDateLabel,
			next_reset_label: cycle.nextResetLabel,
			days_remaining: cycle.daysRemaining,
			is_locked: isLocked,
			required_amount: 0,
			cycle_deposits: act.cycle_deposits,
			cycle_spend: act.cycle_spend,
			cycle_activity: act.cycle_activity,
			remaining_amount: 0,
			progress_percent: 100,
			qualified: true,
			next_lower_tier_label: '',
		};
	}

	const requiredAmount = Math.round((Number(tierInfo.minDeposit || 0) * cfg.keep_ratio_percent) / 100);
	const act = getUserCycleActivity(userRow.id, cycle.startUtc, cycle.endUtc);
	const qualified = isLocked || requiredAmount <= 0 || act.cycle_activity >= requiredAmount;
	const lowerKey = TIER_ORDER[tierIdx - 1];
	const lowerLabel = (tierMap[lowerKey] || tierMap.member).label;

	return {
		enabled: cfg.enabled,
		keep_ratio_percent: cfg.keep_ratio_percent,
		cycle_key: cycle.cycleKey,
		cycle_label: cycle.label,
		end_date_label: cycle.endDateLabel,
		next_reset_label: cycle.nextResetLabel,
		days_remaining: cycle.daysRemaining,
		is_locked: isLocked,
		required_amount: requiredAmount,
		cycle_deposits: act.cycle_deposits,
		cycle_spend: act.cycle_spend,
		cycle_activity: act.cycle_activity,
		remaining_amount: Math.max(0, requiredAmount - act.cycle_activity),
		progress_percent:
			requiredAmount > 0
				? Math.min(100, Math.round((act.cycle_activity / requiredAmount) * 100))
				: 100,
		qualified,
		next_lower_tier_label: lowerLabel,
	};
}

/**
 * Evaluate semi-annual VIP tier review (Shopee-style 01/01 & 01/07).
 * Downgrades non-locked users by AT MOST 1 tier per cycle if 6-month activity < keep_ratio% of minDeposit.
 */
function runSemiAnnualTierReview({ force = false, dryRun = false, adminUser = null } = {}) {
	const settings = getAllSettings();
	const cfg = getTierReviewConfig(settings);
	const cycle = getCurrentReviewCycle();

	if (!dryRun && !force) {
		if (!cfg.enabled) {
			return { skipped: true, reason: 'Chế độ xét hạng 6 tháng đang tắt.', downgraded: [] };
		}
		if (cfg.last_cycle === cycle.cycleKey) {
			return { skipped: true, reason: `Kỳ ${cycle.cycleKey} đã xét hạng trước đó.`, downgraded: [] };
		}
	}

	const startUtc = dryRun ? cycle.startUtc : cycle.prevStartUtc;
	const endUtc = dryRun ? cycle.endUtc : cycle.prevEndUtc;
	const evaluatedLabel = dryRun ? cycle.label : `kỳ trước (${cycle.prevCycleKey})`;
	const tierMap = getTierConfigMap();

	const candidates = all(
		`SELECT id, username, full_name, tier, COALESCE(tier_locked, 0) AS tier_locked
		 FROM users
		 WHERE role = 'user' AND is_active = 1 AND tier != 'member'`,
	);

	const downgraded = [];
	const kept = [];
	const locked = [];

	candidates.forEach((u) => {
		const idx = TIER_ORDER.indexOf(u.tier);
		if (idx <= 0) return;
		if (Number(u.tier_locked) === 1) {
			locked.push({ id: u.id, username: u.username, tier: u.tier });
			return;
		}
		const curInfo = tierMap[u.tier] || tierMap.member;
		const reqAmt = Math.round((Number(curInfo.minDeposit || 0) * cfg.keep_ratio_percent) / 100);
		const act = getUserCycleActivity(u.id, startUtc, endUtc);
		if (act.cycle_activity >= reqAmt) {
			kept.push({
				id: u.id,
				username: u.username,
				tier: u.tier,
				activity: act.cycle_activity,
				required: reqAmt,
			});
		} else {
			const nextTier = TIER_ORDER[idx - 1];
			downgraded.push({
				id: u.id,
				username: u.username,
				from_tier: u.tier,
				to_tier: nextTier,
				from_label: curInfo.label,
				to_label: (tierMap[nextTier] || tierMap.member).label,
				activity: act.cycle_activity,
				required: reqAmt,
			});
		}
	});

	if (!dryRun) {
		execTransaction(() => {
			downgraded.forEach((d) => {
				run('UPDATE users SET tier = ? WHERE id = ?', [d.to_tier, d.id], { skipSave: true });
			});
			setSetting('tier_review_last_cycle', cycle.cycleKey, { skipSave: true });
		});

		recordAuditLog({
			actorId: adminUser?.id || null,
			actorUsername: adminUser?.username || 'system',
			action: 'tier_review_run',
			targetType: 'tiers',
			targetId: cycle.cycleKey,
			summary: `Xét hạng VIP 6 tháng (${evaluatedLabel}): Giữ ${kept.length}, Khóa ${locked.length}, Hạ 1 bậc ${downgraded.length} tài khoản`,
			detail: { downgraded_count: downgraded.length, kept_count: kept.length },
		});
	}

	return {
		dry_run: dryRun,
		cycle_key: cycle.cycleKey,
		evaluated_label: evaluatedLabel,
		keep_ratio_percent: cfg.keep_ratio_percent,
		kept_count: kept.length,
		locked_count: locked.length,
		downgraded_count: downgraded.length,
		downgraded,
	};
}

let reviewTimer = null;
function startTierReviewScheduler() {
	if (reviewTimer) return;
	const check = () => {
		try {
			runSemiAnnualTierReview({ force: false, dryRun: false });
		} catch (err) {
			console.error('[S88 TierReview] Scheduler error:', err.message);
		}
	};
	setTimeout(check, 8000).unref();
	reviewTimer = setInterval(check, 6 * 3600 * 1000);
	if (typeof reviewTimer.unref === 'function') reviewTimer.unref();
}

module.exports = {
	TIER_ORDER,
	getCurrentReviewCycle,
	getTierReviewConfig,
	getUserTierRetentionStatus,
	runSemiAnnualTierReview,
	startTierReviewScheduler,
};
