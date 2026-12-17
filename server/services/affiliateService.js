const { get, run, getAllSettings } = require('../db');
const { applyWalletDelta } = require('./walletService');

/**
 * Automatically awards affiliate referral commission to the user's referrer
 * whenever an invited friend completes an approved deposit.
 * Safe to call inside an existing execTransaction (`inTransaction: true`).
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
	const pct = Math.max(0, Math.min(50, Number(settings.affiliate_percent || 0)));
	if (!enabled || pct <= 0) return null;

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

	const commission = Math.round((amount * pct) / 100);
	if (commission <= 0) return null;

	applyWalletDelta({
		userId: referrer.id,
		type: 'affiliate',
		delta: commission,
		description: `Hoa hồng giới thiệu ${pct}% từ @${depositor.username} nạp ${amount.toLocaleString(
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
		commissionPercent: pct,
		commissionAmount: commission,
	};
}

module.exports = {
	creditReferralCommission,
};
