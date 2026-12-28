const { all, get, run, getAllSettings } = require('../db');

const DEFAULT_AFFILIATE_LEVELS = [
	{
		level: 1,
		key: 'starter',
		name: 'Khởi đầu',
		percent: 5,
		min_active_refs: 0,
		min_f1_deposited: 0,
		badge_color: 'secondary',
	},
	{
		level: 2,
		key: 'connector',
		name: 'Kết nối',
		percent: 8,
		min_active_refs: 2,
		min_f1_deposited: 1000000,
		badge_color: 'info',
	},
	{
		level: 3,
		key: 'partner',
		name: 'Cộng tác',
		percent: 10,
		min_active_refs: 5,
		min_f1_deposited: 5000000,
		badge_color: 'primary',
	},
	{
		level: 4,
		key: 'ambassador',
		name: 'Đại sứ',
		percent: 12,
		min_active_refs: 15,
		min_f1_deposited: 20000000,
		badge_color: 'warning',
	},
	{
		level: 5,
		key: 'diamond',
		name: 'Kim Cương',
		percent: 15,
		min_active_refs: 30,
		min_f1_deposited: 50000000,
		badge_color: 'danger',
	},
];

const F1_COUNT_MISSIONS = [
	{ key: 'f1_2', label: '2 F1 nạp', target: 2, points: 40 },
	{ key: 'f1_5', label: '5 F1 nạp', target: 5, points: 100 },
	{ key: 'f1_15', label: '15 F1 nạp', target: 15, points: 260 },
	{ key: 'f1_30', label: '30 F1 nạp', target: 30, points: 600 },
];

const F1_SPEND_MISSIONS = [
	{ key: 'sp_3m', label: '3 triệu', target: 3000000, points: 100 },
	{ key: 'sp_10m', label: '10 triệu', target: 10000000, points: 250 },
	{ key: 'sp_30m', label: '30 triệu', target: 30000000, points: 600 },
	{ key: 'sp_100m', label: '100 triệu', target: 100000000, points: 1500 },
	{ key: 'sp_250m', label: '250 triệu', target: 250000000, points: 2500 },
];

function getAffiliateLevels() {
	const settings = getAllSettings();
	if (settings.affiliate_levels_json) {
		try {
			const parsed = JSON.parse(settings.affiliate_levels_json);
			if (Array.isArray(parsed) && parsed.length >= 2) {
				return parsed
					.map((lv, idx) => ({
						level: Number(lv.level || idx + 1),
						key: String(lv.key || `lv${idx + 1}`),
						name: String(lv.name || `Cấp ${idx + 1}`),
						percent: Math.max(0, Math.min(40, Number(lv.percent || 0))),
						min_active_refs: Math.max(0, Math.round(Number(lv.min_active_refs || 0))),
						min_f1_deposited: Math.max(0, Math.round(Number(lv.min_f1_deposited || 0))),
						badge_color: String(lv.badge_color || 'primary'),
					}))
					.sort((a, b) => a.level - b.level);
			}
		} catch (_err) {
			// fallback to default
		}
	}
	return DEFAULT_AFFILIATE_LEVELS;
}

function getAffiliateRewardConfig(settings = null) {
	const s = settings || getAllSettings();
	return {
		withdraw_enabled: s.affiliate_withdraw_enabled !== '0',
		withdraw_min: Math.max(10000, Number(s.affiliate_withdraw_min || 100000)),
		withdraw_fee_percent: Math.max(0, Math.min(50, Number(s.affiliate_withdraw_fee_percent ?? 10))),
		withdraw_min_f1: Math.max(0, Math.round(Number(s.affiliate_withdraw_min_f1 ?? 2))),
		wallet_transfer_min: Math.max(1000, Number(s.affiliate_wallet_transfer_min || 10000)),
		wallet_bonus_percent: Math.max(0, Math.min(30, Number(s.affiliate_wallet_bonus_percent ?? 5))),
		rewards_enabled: s.affiliate_rewards_enabled !== '0',
		quest_title: s.reward_quest_title || 'Giới thiệu tích điểm - Đổi quà S88',
		quest_subtitle:
			s.reward_quest_subtitle ||
			'Hoàn thành nhiệm vụ mời bạn bè & doanh số F1 để tích lũy Điểm S88 và đổi bộ quà tặng công nghệ độc quyền.',
		quest_end_date: s.reward_quest_end_date || '2027-01-31T23:59:59+07:00',
		vnd_per_point: Math.max(10000, Number(s.reward_vnd_per_point || 100000)),
	};
}

function getReferrerAffiliateProgress(userId) {
	const levels = getAffiliateLevels();
	const agg = get(
		`SELECT
			COUNT(*) AS total_refs,
			SUM(CASE WHEN COALESCE(total_deposited, 0) > 0 THEN 1 ELSE 0 END) AS active_refs,
			SUM(CASE WHEN COALESCE(total_spent, 0) > 0 THEN 1 ELSE 0 END) AS active_spent_refs,
			COALESCE(SUM(COALESCE(total_deposited, 0)), 0) AS total_f1_deposited,
			COALESCE(SUM(COALESCE(total_spent, 0)), 0) AS total_f1_spent
		 FROM users
		 WHERE referred_by = ?`,
		[Number(userId)],
	);

	const totalRefs = Number(agg?.total_refs || 0);
	const activeRefs = Number(agg?.active_refs || 0);
	const activeSpentRefs = Number(agg?.active_spent_refs || 0);
	const totalF1Deposited = Number(agg?.total_f1_deposited || 0);
	const totalF1Spent = Number(agg?.total_f1_spent || 0);

	// User unlocks a level when reaching EITHER min_active_refs OR min_f1_deposited
	let currentLevel = levels[0];
	for (let i = 0; i < levels.length; i += 1) {
		const lv = levels[i];
		const okRefs = activeRefs >= lv.min_active_refs;
		const okVol = totalF1Deposited >= lv.min_f1_deposited;
		if (lv.level === 1 || okRefs || okVol) {
			currentLevel = lv;
		}
	}

	const nextLevel = levels.find((l) => l.level > currentLevel.level) || null;
	return {
		levels,
		current_level: currentLevel,
		next_level: nextLevel,
		total_refs: totalRefs,
		active_refs: activeRefs,
		active_spent_refs: activeSpentRefs,
		total_f1_deposited: totalF1Deposited,
		total_f1_spent: totalF1Spent,
	};
}

function computeUserRewardStats(userId, progress = null, userRow = null, settings = null) {
	const s = settings || getAllSettings();
	const cfg = getAffiliateRewardConfig(s);
	const prog = progress || getReferrerAffiliateProgress(userId);
	const u =
		userRow ||
		get('SELECT id, reward_points_spent, reward_points_bonus FROM users WHERE id = ?', [
			Number(userId),
		]);

	const f1Missions = F1_COUNT_MISSIONS.map((m) => ({
		...m,
		completed: prog.active_refs >= m.target,
	}));
	const spendMissions = F1_SPEND_MISSIONS.map((m) => ({
		...m,
		completed: prog.total_f1_spent >= m.target,
	}));

	const missionF1Pts = f1Missions.reduce((acc, m) => (m.completed ? acc + m.points : acc), 0);
	const missionSpendPts = spendMissions.reduce(
		(acc, m) => (m.completed ? acc + m.points : acc),
		0,
	);
	const continuousSpendPts = Math.floor(prog.total_f1_spent / cfg.vnd_per_point);
	const bonusPts = Math.max(0, Number(u?.reward_points_bonus || 0));

	const pointsTotal = missionF1Pts + missionSpendPts + continuousSpendPts + bonusPts;
	const pointsSpent = Math.max(0, Number(u?.reward_points_spent || 0));
	const pointsAvailable = Math.max(0, pointsTotal - pointsSpent);

	const gifts = all(
		`SELECT * FROM reward_gifts WHERE is_active = 1 ORDER BY sort_order ASC, points_cost ASC, id ASC`,
	).map((g) => ({
		...g,
		points_cost: Number(g.points_cost || 0),
		stock_remaining: Number(g.stock_remaining || 0),
		is_active: Boolean(g.is_active),
	}));

	return {
		enabled: cfg.rewards_enabled,
		title: cfg.quest_title,
		subtitle: cfg.quest_subtitle,
		end_date: cfg.quest_end_date,
		vnd_per_point: cfg.vnd_per_point,
		points_total: pointsTotal,
		points_spent: pointsSpent,
		points_available: pointsAvailable,
		points_from_f1: missionF1Pts,
		points_from_spend_milestones: missionSpendPts,
		points_from_spend_continuous: continuousSpendPts,
		f1_missions: f1Missions,
		spend_missions: spendMissions,
		gifts,
	};
}

/**
 * Automatically awards level-based affiliate referral commission into the user's
 * dedicated AFFILIATE WALLET (`affiliate_balance`) whenever an invited friend completes
 * an approved deposit. Keeps main deposit wallet strictly separated from commissions.
 */
function creditReferralCommission({
	depositorUserId,
	depositId = null,
	depositAmount = 0,
	inTransaction = true,
}) {
	const amount = Math.round(Number(depositAmount || 0));
	if (amount <= 0) return null;

	const settings = getAllSettings();
	const enabled = settings.affiliate_enabled === '1' || settings.affiliate_enabled === 'true';
	if (!enabled) return null;

	const depositor = get('SELECT id, username, referred_by FROM users WHERE id = ?', [
		Number(depositorUserId),
	]);
	if (!depositor || !depositor.referred_by || Number(depositor.referred_by) === Number(depositor.id)) {
		return null;
	}

	const referrer = get('SELECT id, username, is_active FROM users WHERE id = ? AND is_active = 1', [
		Number(depositor.referred_by),
	]);
	if (!referrer) return null;

	const progress = getReferrerAffiliateProgress(referrer.id);
	const pct = Math.max(0, Math.min(40, Number(progress.current_level.percent || 0)));
	if (pct <= 0) return null;

	const commission = Math.round((amount * pct) / 100);
	if (commission <= 0) return null;

	run(
		`UPDATE users
		 SET affiliate_balance = COALESCE(affiliate_balance, 0) + ?,
		     affiliate_earned = COALESCE(affiliate_earned, 0) + ?
		 WHERE id = ?`,
		[commission, commission, referrer.id],
		{ skipSave: inTransaction },
	);

	run(
		`INSERT INTO affiliate_commissions (referrer_id, referred_user_id, deposit_id, deposit_amount, commission_percent, commission_amount)
		 VALUES (?, ?, ?, ?, ?, ?)`,
		[referrer.id, depositor.id, depositId, amount, pct, commission],
		{ skipSave: inTransaction },
	);

	return {
		referrerId: referrer.id,
		referrerUsername: referrer.username,
		level: progress.current_level.level,
		commissionPercent: pct,
		commissionAmount: commission,
	};
}

module.exports = {
	DEFAULT_AFFILIATE_LEVELS,
	F1_COUNT_MISSIONS,
	F1_SPEND_MISSIONS,
	getAffiliateLevels,
	getAffiliateRewardConfig,
	getReferrerAffiliateProgress,
	computeUserRewardStats,
	creditReferralCommission,
};
