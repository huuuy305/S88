const { get, run, getAllSettings } = require('../db');
const { applyWalletDelta } = require('./walletService');

const DEFAULT_AFFILIATE_LEVELS = [
	{
		level: 1,
		key: 'starter',
		name: 'Khởi đầu',
		percent: 3,
		min_active_refs: 0,
		min_f1_deposited: 0,
		badge_color: 'secondary',
	},
	{
		level: 2,
		key: 'connector',
		name: 'Kết nối',
		percent: 5,
		min_active_refs: 3,
		min_f1_deposited: 2000000,
		badge_color: 'info',
	},
	{
		level: 3,
		key: 'partner',
		name: 'Cộng tác',
		percent: 7,
		min_active_refs: 10,
		min_f1_deposited: 10000000,
		badge_color: 'primary',
	},
	{
		level: 4,
		key: 'ambassador',
		name: 'Đại sứ',
		percent: 9,
		min_active_refs: 25,
		min_f1_deposited: 35000000,
		badge_color: 'warning',
	},
	{
		level: 5,
		key: 'diamond',
		name: 'Kim Cương',
		percent: 12,
		min_active_refs: 60,
		min_f1_deposited: 100000000,
		badge_color: 'danger',
	},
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

function getReferrerAffiliateProgress(userId) {
	const levels = getAffiliateLevels();
	const agg = get(
		`SELECT
			COUNT(*) AS total_refs,
			SUM(CASE WHEN COALESCE(total_deposited, 0) > 0 THEN 1 ELSE 0 END) AS active_refs,
			COALESCE(SUM(COALESCE(total_deposited, 0)), 0) AS total_f1_deposited
		 FROM users
		 WHERE referred_by = ?`,
		[Number(userId)],
	);

	const totalRefs = Number(agg?.total_refs || 0);
	const activeRefs = Number(agg?.active_refs || 0);
	const totalF1Deposited = Number(agg?.total_f1_deposited || 0);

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
		total_f1_deposited: totalF1Deposited,
	};
}

/**
 * Automatically awards level-based affiliate referral commission to the user's referrer
 * whenever an invited friend completes an approved deposit.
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

	applyWalletDelta({
		userId: referrer.id,
		type: 'affiliate',
		delta: commission,
		description: `Hoa hồng Level ${progress.current_level.level} (${pct}%) từ @${depositor.username} nạp ${amount.toLocaleString(
			'vi-VN',
		)} đ`,
		refId: depositId ? `AFF-DEP-${depositId}` : `AFF-${Date.now().toString().slice(-6)}`,
		inTransaction,
	});

	run(
		'UPDATE users SET affiliate_earned = COALESCE(affiliate_earned, 0) + ? WHERE id = ?',
		[commission, referrer.id],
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
	getAffiliateLevels,
	getReferrerAffiliateProgress,
	creditReferralCommission,
};
