const { all, get, run, getAllSettings } = require('../db');
const { applyWalletDelta } = require('./walletService');
const { getTierConfigMap } = require('./pricingEngine');

function normalizeIpForCheck(raw) {
	const clean = String(raw || '').trim().replace(/^::ffff:/i, '');
	if (!clean || clean === '127.0.0.1' || clean === '::1') return '';
	return clean;
}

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
		min_active_refs: 3,
		min_f1_deposited: 2000000,
		badge_color: 'info',
	},
	{
		level: 3,
		key: 'partner',
		name: 'Cộng tác',
		percent: 10,
		min_active_refs: 8,
		min_f1_deposited: 10000000,
		badge_color: 'primary',
	},
	{
		level: 4,
		key: 'ambassador',
		name: 'Đại sứ',
		percent: 12,
		min_active_refs: 20,
		min_f1_deposited: 50000000,
		badge_color: 'warning',
	},
	{
		level: 5,
		key: 'diamond',
		name: 'Kim Cương',
		percent: 15,
		min_active_refs: 40,
		min_f1_deposited: 150000000,
		badge_color: 'danger',
	},
];

const DEFAULT_F1_COUNT_MISSIONS = [
	{ key: 'f1_2', label: '2 F1 nạp', target: 2, points: 40 },
	{ key: 'f1_5', label: '5 F1 nạp', target: 5, points: 100 },
	{ key: 'f1_15', label: '15 F1 nạp', target: 15, points: 260 },
	{ key: 'f1_30', label: '30 F1 nạp', target: 30, points: 600 },
];

const DEFAULT_F1_SPEND_MISSIONS = [
	{ key: 'sp_3m', label: '3 triệu', target: 3000000, points: 100 },
	{ key: 'sp_10m', label: '10 triệu', target: 10000000, points: 250 },
	{ key: 'sp_30m', label: '30 triệu', target: 30000000, points: 600 },
	{ key: 'sp_100m', label: '100 triệu', target: 100000000, points: 1500 },
	{ key: 'sp_250m', label: '250 triệu', target: 250000000, points: 2500 },
];

const F1_COUNT_MISSIONS = DEFAULT_F1_COUNT_MISSIONS;
const F1_SPEND_MISSIONS = DEFAULT_F1_SPEND_MISSIONS;

function normalizeMissionList(raw, fallback, prefix) {
	if (!raw) return fallback;
	try {
		const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
		if (!Array.isArray(parsed) || parsed.length === 0) return fallback;
		const cleaned = parsed
			.map((m, idx) => ({
				key: String(m?.key || `${prefix}_${idx + 1}`).trim(),
				label: String(m?.label || `Mốc ${idx + 1}`).trim().slice(0, 40),
				target: Math.max(1, Math.round(Number(m?.target || 0))),
				points: Math.max(1, Math.round(Number(m?.points || 0))),
			}))
			.filter((m) => m.label && m.target > 0 && m.points > 0)
			.sort((a, b) => a.target - b.target);
		return cleaned.length > 0 ? cleaned : fallback;
	} catch (_err) {
		return fallback;
	}
}

function getRewardMissions(settings = null) {
	const s = settings || getAllSettings();
	return {
		f1_missions: normalizeMissionList(
			s.reward_f1_missions_json,
			DEFAULT_F1_COUNT_MISSIONS,
			'f1',
		),
		spend_missions: normalizeMissionList(
			s.reward_spend_missions_json,
			DEFAULT_F1_SPEND_MISSIONS,
			'sp',
		),
	};
}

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
	const missions = getRewardMissions(s);
	return {
		withdraw_enabled: s.affiliate_withdraw_enabled !== '0',
		withdraw_min: Math.max(10000, Number(s.affiliate_withdraw_min || 100000)),
		withdraw_fee_percent: Math.max(0, Math.min(50, Number(s.affiliate_withdraw_fee_percent ?? 10))),
		withdraw_min_f1: Math.max(0, Math.round(Number(s.affiliate_withdraw_min_f1 ?? 2))),
		wallet_transfer_min: Math.max(1000, Number(s.affiliate_wallet_transfer_min || 10000)),
		wallet_bonus_percent: Math.max(0, Math.min(30, Number(s.affiliate_wallet_bonus_percent ?? 2))),
		min_f1_deposit: Math.max(0, Math.round(Number(s.affiliate_min_f1_deposit ?? 100000))),
		max_combined_percent: Math.max(
			0,
			Math.min(40, Number(s.affiliate_max_combined_percent ?? 15)),
		),
		block_same_ip: s.affiliate_block_same_ip !== '0',
		f1_first_deposit_bonus_percent: Math.max(
			0,
			Math.min(30, Number(s.affiliate_f1_first_deposit_bonus_percent ?? 5)),
		),
		f1_first_deposit_bonus_max: Math.max(
			0,
			Math.round(Number(s.affiliate_f1_first_deposit_bonus_max ?? 200000)),
		),
		rewards_enabled: s.affiliate_rewards_enabled !== '0',
		quest_title: s.reward_quest_title || 'Đặc Quyền Đối Tác S88',
		quest_subtitle:
			s.reward_quest_subtitle ||
			'Tích điểm tự động từ doanh số chi tiêu của F1 — Đổi công nghệ VIP, quà thương hiệu S88 hoặc cộng thẳng Ví S88 không trừ tiền hoa hồng.',
		quest_banner_url: String(
			s.reward_quest_banner_url || '/assets/s88/rewards/quest-hero-banner.jpg',
		).trim(),
		quest_end_date: String(s.reward_quest_end_date || '').trim(),
		vnd_per_point: Math.max(10000, Number(s.reward_vnd_per_point || 100000)),
		f1_missions: missions.f1_missions,
		spend_missions: missions.spend_missions,
	};
}

function getReferrerAffiliateProgress(userId) {
	const cfg = getAffiliateRewardConfig();
	const levels = getAffiliateLevels();
	const agg = get(
		`SELECT
			COUNT(*) AS total_refs,
			SUM(CASE WHEN COALESCE(total_deposited, 0) >= ? THEN 1 ELSE 0 END) AS active_refs,
			SUM(CASE WHEN COALESCE(total_deposited, 0) > 0 THEN 1 ELSE 0 END) AS any_deposit_refs,
			SUM(CASE WHEN COALESCE(total_spent, 0) > 0 THEN 1 ELSE 0 END) AS active_spent_refs,
			COALESCE(SUM(COALESCE(total_deposited, 0)), 0) AS total_f1_deposited,
			COALESCE(SUM(COALESCE(total_spent, 0)), 0) AS total_f1_spent
		 FROM users
		 WHERE referred_by = ?`,
		[cfg.min_f1_deposit, Number(userId)],
	);

	const totalRefs = Number(agg?.total_refs || 0);
	const activeRefs = Number(agg?.active_refs || 0);
	const anyDepositRefs = Number(agg?.any_deposit_refs || 0);
	const activeSpentRefs = Number(agg?.active_spent_refs || 0);
	const totalF1Deposited = Number(agg?.total_f1_deposited || 0);
	const totalF1Spent = Number(agg?.total_f1_spent || 0);

	// Anti-loss rule: User unlocks a level ONLY when reaching BOTH min_active_refs (qualifying F1 >= min_f1_deposit) AND min_f1_deposited
	let currentLevel = levels[0];
	for (let i = 0; i < levels.length; i += 1) {
		const lv = levels[i];
		const okRefs = activeRefs >= lv.min_active_refs;
		const okVol = totalF1Deposited >= lv.min_f1_deposited;
		if (lv.level === 1 || (okRefs && okVol)) {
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
		any_deposit_refs: anyDepositRefs,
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

	const f1Missions = cfg.f1_missions.map((m) => ({
		...m,
		completed: prog.active_refs >= m.target,
	}));
	const spendMissions = cfg.spend_missions.map((m) => ({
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
	const endMs = cfg.quest_end_date ? new Date(cfg.quest_end_date).getTime() : NaN;
	const isEnded = Number.isFinite(endMs) && Date.now() > endMs;

	const gifts = all(
		`SELECT * FROM reward_gifts WHERE is_active = 1 ORDER BY sort_order ASC, points_cost ASC, id ASC`,
	).map((g) => ({
		...g,
		gift_type: g.gift_type === 'wallet_credit' ? 'wallet_credit' : 'physical',
		wallet_credit_amount: Number(g.wallet_credit_amount || 0),
		points_cost: Number(g.points_cost || 0),
		stock_remaining: Number(g.stock_remaining || 0),
		is_active: Boolean(g.is_active),
	}));

	return {
		enabled: cfg.rewards_enabled,
		is_ended: isEnded,
		title: cfg.quest_title,
		subtitle: cfg.quest_subtitle,
		banner_url: cfg.quest_banner_url,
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

	const cfg = getAffiliateRewardConfig(settings);
	const depositor = get(
		'SELECT id, username, tier, referred_by, last_login_ip FROM users WHERE id = ?',
		[Number(depositorUserId)],
	);
	if (!depositor || !depositor.referred_by || Number(depositor.referred_by) === Number(depositor.id)) {
		return null;
	}

	const referrer = get(
		'SELECT id, username, is_active, last_login_ip FROM users WHERE id = ? AND is_active = 1',
		[Number(depositor.referred_by)],
	);
	if (!referrer) return null;

	// Anti-fraud: block same-IP self-referral commissions immediately at payout time
	if (cfg.block_same_ip) {
		const f1Ip = normalizeIpForCheck(depositor.last_login_ip);
		const refIp = normalizeIpForCheck(referrer.last_login_ip);
		if (f1Ip && refIp && f1Ip === refIp) {
			return { blocked: true, reason: 'same_ip', referrerId: referrer.id };
		}
	}

	const progress = getReferrerAffiliateProgress(referrer.id);
	const rawPct = Math.max(0, Math.min(40, Number(progress.current_level.percent || 0)));

	// Anti-stacking margin guard: cap (F1 VIP discount % + Affiliate commission %) <= max_combined_percent
	const tierMap = getTierConfigMap();
	const f1DiscountPct = Number((tierMap[depositor.tier] || tierMap.member)?.discountPercent || 0);
	const pct =
		cfg.max_combined_percent > 0
			? Math.max(0, Math.min(rawPct, cfg.max_combined_percent - f1DiscountPct))
			: rawPct;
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

/**
 * Two-sided Affiliate Incentive: check whether a newly referred F1 user is eligible
 * for the first-deposit welcome bonus (+5% by default, capped at 200,000 đ).
 */
function getF1WelcomeBonusStatus(userRow, settings = null) {
	const s = settings || getAllSettings();
	const cfg = getAffiliateRewardConfig(s);
	const enabled = s.affiliate_enabled === '1' || s.affiliate_enabled === 'true';
	const referredBy = userRow?.referred_by ? Number(userRow.referred_by) : null;

	let referrerUsername = '';
	if (referredBy) {
		const refRow = get('SELECT username FROM users WHERE id = ?', [referredBy]);
		referrerUsername = refRow?.username || '';
	}

	const eligible = Boolean(
		enabled &&
			cfg.f1_first_deposit_bonus_percent > 0 &&
			referredBy &&
			referredBy !== Number(userRow?.id) &&
			Number(userRow?.f1_welcome_bonus_claimed || 0) === 0 &&
			Number(userRow?.total_deposited || 0) === 0,
	);

	return {
		eligible,
		percent: cfg.f1_first_deposit_bonus_percent,
		max_amount: cfg.f1_first_deposit_bonus_max,
		referrer_username: referrerUsername,
	};
}

/**
 * MUST be called BEFORE applyWalletDelta updates users.total_deposited on the user's first deposit!
 */
function computeF1WelcomeBonus(userRow, depositAmount = 0, settings = null) {
	const amount = Math.round(Number(depositAmount || 0));
	if (amount <= 0) return null;
	const status = getF1WelcomeBonusStatus(userRow, settings);
	if (!status.eligible) return null;
	const raw = Math.round((amount * status.percent) / 100);
	const bonusAmount = status.max_amount > 0 ? Math.min(raw, status.max_amount) : raw;
	if (bonusAmount <= 0) return null;
	return {
		bonusAmount,
		percent: status.percent,
		referrerUsername: status.referrer_username,
	};
}

function applyF1WelcomeBonus({
	userId,
	depositId = null,
	preparedBonus = null,
	inTransaction = true,
}) {
	if (!preparedBonus || Number(preparedBonus.bonusAmount || 0) <= 0) return null;
	run('UPDATE users SET f1_welcome_bonus_claimed = 1 WHERE id = ?', [Number(userId)], {
		skipSave: inTransaction,
	});
	const ledger = applyWalletDelta({
		userId: Number(userId),
		type: 'affiliate',
		delta: preparedBonus.bonusAmount,
		countAsDepositAmount: 0,
		description: `Thưởng +${preparedBonus.percent}% nạp lần đầu qua mã giới thiệu${
			preparedBonus.referrerUsername ? ` (@${preparedBonus.referrerUsername})` : ''
		}`,
		refId: `F1-WELCOME-${depositId || Date.now()}`,
		inTransaction,
	});
	return {
		...preparedBonus,
		balanceAfter: ledger.balanceAfter,
	};
}

module.exports = {
	DEFAULT_AFFILIATE_LEVELS,
	DEFAULT_F1_COUNT_MISSIONS,
	DEFAULT_F1_SPEND_MISSIONS,
	F1_COUNT_MISSIONS,
	F1_SPEND_MISSIONS,
	getAffiliateLevels,
	getRewardMissions,
	getAffiliateRewardConfig,
	getReferrerAffiliateProgress,
	computeUserRewardStats,
	getF1WelcomeBonusStatus,
	computeF1WelcomeBonus,
	applyF1WelcomeBonus,
	creditReferralCommission,
};
