const express = require('express');
const { all, get, run, getAllSettings } = require('../db');
const { requireAuth, sanitizeUser } = require('../middleware/auth');
const { validateOrderVoucher, redeemWalletGiftcode } = require('../services/voucherService');
const { getReferrerAffiliateProgress } = require('../services/affiliateService');

const router = express.Router();

// Preview discount of an order voucher before submitting order
router.post('/vouchers/preview', requireAuth, (req, res) => {
	try {
		const code = String(req.body.code || '').trim();
		const subtotal = Number(req.body.subtotal || 0);
		if (!code) {
			return res.status(400).json({ error: 'Vui lòng nhập mã giảm giá.' });
		}
		const result = validateOrderVoucher({
			code,
			userId: req.user.id,
			subtotal,
		});
		return res.json({
			code: result.code,
			type: result.voucher.type,
			value: Number(result.voucher.value),
			discount_amount: result.discountAmount,
			final_charge: result.finalCharge,
			note: result.voucher.note || '',
			message: `Áp dụng mã ${result.code} thành công — giảm ${result.discountAmount.toLocaleString(
				'vi-VN',
			)} đ!`,
		});
	} catch (err) {
		return res.status(err.status || 400).json({ error: err.message });
	}
});

// Redeem a Wallet Giftcode directly to customer balance
router.post('/vouchers/redeem-gift', requireAuth, (req, res) => {
	try {
		const code = String(req.body.code || '').trim();
		const result = redeemWalletGiftcode({ code, userId: req.user.id });
		const updatedUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
		return res.json({
			...result,
			user: sanitizeUser(updatedUser),
			message: `Nhập Giftcode ${result.code} thành công! Đã cộng +${result.amount.toLocaleString(
				'vi-VN',
			)} đ vào ví của bạn.`,
		});
	} catch (err) {
		return res.status(err.status || 400).json({ error: err.message });
	}
});

// Affiliate / Referral Dashboard for logged-in customer
router.get('/affiliate', requireAuth, (req, res) => {
	const settings = getAllSettings();
	const referredUsers = all(
		`SELECT id, username, full_name, total_deposited, created_at
		 FROM users
		 WHERE referred_by = ?
		 ORDER BY id DESC LIMIT 100`,
		[req.user.id],
	);
	const commissions = all(
		`SELECT c.*, u.username AS referred_username
		 FROM affiliate_commissions c
		 JOIN users u ON u.id = c.referred_user_id
		 WHERE c.referrer_id = ?
		 ORDER BY c.id DESC LIMIT 100`,
		[req.user.id],
	);
	const totalEarned = Number(req.user.affiliate_earned || 0);
	const progress = getReferrerAffiliateProgress(req.user.id);

	return res.json({
		affiliate: {
			enabled: settings.affiliate_enabled === '1',
			commission_percent: progress.current_level.percent,
			max_commission_percent: progress.levels[progress.levels.length - 1]?.percent || 12,
			referral_code: req.user.username,
			referred_count: referredUsers.length,
			active_referred_count: progress.active_refs,
			total_f1_deposited: progress.total_f1_deposited,
			current_level: progress.current_level,
			next_level: progress.next_level,
			levels: progress.levels,
			total_earned: totalEarned,
			referred_users: referredUsers,
			commissions,
		},
	});
});

// Favorite / Pinned SMM Servers
router.get('/favorites', requireAuth, (req, res) => {
	const rows = all('SELECT service_id FROM user_favorite_services WHERE user_id = ?', [req.user.id]);
	return res.json({ service_ids: rows.map((r) => Number(r.service_id)) });
});

router.post('/favorites/:serviceId/toggle', requireAuth, (req, res) => {
	const serviceId = Number(req.params.serviceId);
	if (!Number.isInteger(serviceId) || serviceId <= 0) {
		return res.status(400).json({ error: 'ID dịch vụ không hợp lệ.' });
	}
	const exists = get(
		'SELECT service_id FROM user_favorite_services WHERE user_id = ? AND service_id = ?',
		[req.user.id, serviceId],
	);
	if (exists) {
		run('DELETE FROM user_favorite_services WHERE user_id = ? AND service_id = ?', [
			req.user.id,
			serviceId,
		]);
		return res.json({ service_id: serviceId, is_favorite: false });
	}
	run('INSERT OR IGNORE INTO user_favorite_services (user_id, service_id) VALUES (?, ?)', [
		req.user.id,
		serviceId,
	]);
	return res.json({ service_id: serviceId, is_favorite: true });
});

module.exports = router;
