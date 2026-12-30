const express = require('express');
const crypto = require('crypto');
const { all, get, run, execTransaction, getAllSettings } = require('../db');
const { requireAuth, sanitizeUser } = require('../middleware/auth');
const { applyWalletDelta } = require('../services/walletService');
const { validateOrderVoucher, redeemWalletGiftcode } = require('../services/voucherService');
const {
	getReferrerAffiliateProgress,
	getAffiliateRewardConfig,
	computeUserRewardStats,
} = require('../services/affiliateService');
const telegramService = require('../services/telegramService');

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
			message: `Áp dụng mã ${result.code} thành công - giảm ${result.discountAmount.toLocaleString(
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

// Affiliate / Referral Dashboard + Reward Quest for logged-in customer
router.get('/affiliate', requireAuth, (req, res) => {
	const settings = getAllSettings();
	const cfg = getAffiliateRewardConfig(settings);
	const userRow = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
	const referredUsers = all(
		`SELECT id, username, full_name, total_deposited, total_spent, created_at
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
	const withdrawals = all(
		`SELECT id, code, type, gross_amount, fee_percent, fee_amount, bonus_amount, net_amount,
		        bank_name, bank_account_no, bank_account_name, note, status, admin_note,
		        processed_at, created_at
		 FROM affiliate_withdrawals
		 WHERE user_id = ?
		 ORDER BY id DESC LIMIT 50`,
		[req.user.id],
	);
	const redemptions = all(
		`SELECT id, code, gift_id, gift_name, points_cost, receiver_name, receiver_phone,
		        shipping_address, customer_note, status, tracking_code, admin_note,
		        created_at, updated_at
		 FROM reward_redemptions
		 WHERE user_id = ?
		 ORDER BY id DESC LIMIT 50`,
		[req.user.id],
	);

	const progress = getReferrerAffiliateProgress(req.user.id);
	const rewards = computeUserRewardStats(req.user.id, progress, userRow, settings);

	return res.json({
		affiliate: {
			enabled: settings.affiliate_enabled === '1',
			commission_percent: progress.current_level.percent,
			max_commission_percent: progress.levels[progress.levels.length - 1]?.percent || 15,
			referral_code: req.user.username,
			referred_count: referredUsers.length,
			active_referred_count: progress.active_refs,
			active_spent_refs: progress.active_spent_refs,
			total_f1_deposited: progress.total_f1_deposited,
			total_f1_spent: progress.total_f1_spent,
			current_level: progress.current_level,
			next_level: progress.next_level,
			levels: progress.levels,
			affiliate_balance: Number(userRow?.affiliate_balance || 0),
			total_earned: Number(userRow?.affiliate_earned || 0),
			withdraw_config: {
				enabled: cfg.withdraw_enabled,
				min_amount: cfg.withdraw_min,
				fee_percent: cfg.withdraw_fee_percent,
				min_f1: cfg.withdraw_min_f1,
				wallet_transfer_min: cfg.wallet_transfer_min,
				wallet_bonus_percent: cfg.wallet_bonus_percent,
				min_f1_deposit: cfg.min_f1_deposit,
				max_combined_percent: cfg.max_combined_percent,
				block_same_ip: cfg.block_same_ip,
				f1_min_spend_ratio_percent: 20,
			},
			f1_welcome_bonus: {
				percent: cfg.f1_first_deposit_bonus_percent,
				max_amount: cfg.f1_first_deposit_bonus_max,
			},
			has_pending_withdraw: withdrawals.some(
				(w) => w.type === 'bank_withdraw' && w.status === 'pending',
			),
			saved_bank: {
				bank_name: userRow?.aff_saved_bank_name || '',
				bank_account_no: userRow?.aff_saved_bank_account_no || '',
				bank_account_name: userRow?.aff_saved_bank_account_name || '',
			},
			withdrawals,
			rewards: {
				...rewards,
				redemptions,
			},
			referred_users: referredUsers,
			commissions,
		},
	});
});

// Save or update user's payout bank account details (reused automatically on withdrawals)
router.put('/affiliate/saved-bank', requireAuth, (req, res) => {
	const bankName = String(req.body.bank_name || '').trim().slice(0, 60);
	const bankAccountNo = String(req.body.bank_account_no || '').trim().replace(/\s+/g, '').slice(0, 32);
	const bankAccountName = String(req.body.bank_account_name || '').trim().toUpperCase().slice(0, 80);

	if (!bankName || bankAccountNo.length < 5 || bankAccountName.length < 3) {
		return res.status(400).json({
			error: 'Vui lòng nhập đầy đủ Tên ngân hàng, Số tài khoản (≥ 5 số) và Tên chủ tài khoản.',
		});
	}

	run(
		`UPDATE users
		 SET aff_saved_bank_name = ?,
		     aff_saved_bank_account_no = ?,
		     aff_saved_bank_account_name = ?
		 WHERE id = ?`,
		[bankName, bankAccountNo, bankAccountName, req.user.id],
	);

	return res.json({
		saved_bank: {
			bank_name: bankName,
			bank_account_no: bankAccountNo,
			bank_account_name: bankAccountName,
		},
		message: `Đã lưu tài khoản nhận tiền ${bankName} - ${bankAccountNo}.`,
	});
});

// Clear user's saved payout bank details
router.delete('/affiliate/saved-bank', requireAuth, (req, res) => {
	run(
		`UPDATE users
		 SET aff_saved_bank_name = '',
		     aff_saved_bank_account_no = '',
		     aff_saved_bank_account_name = ''
		 WHERE id = ?`,
		[req.user.id],
	);
	return res.json({
		saved_bank: { bank_name: '', bank_account_no: '', bank_account_name: '' },
		message: 'Đã xóa thông tin tài khoản nhận tiền đã lưu.',
	});
});

// Convert Affiliate Wallet -> Main S88 Wallet (0% fee + bonus %)
router.post('/affiliate/transfer-to-wallet', requireAuth, (req, res) => {
	const settings = getAllSettings();
	const cfg = getAffiliateRewardConfig(settings);
	const amount = Math.round(Number(req.body.amount || 0));

	if (!Number.isFinite(amount) || amount < cfg.wallet_transfer_min) {
		return res.status(400).json({
			error: `Số tiền chuyển tối thiểu là ${cfg.wallet_transfer_min.toLocaleString('vi-VN')} đ.`,
		});
	}

	const bonusAmount = Math.round((amount * cfg.wallet_bonus_percent) / 100);
	const netAmount = amount + bonusAmount;
	const code = `TRF-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

	try {
		execTransaction(() => {
			const freshUser = get('SELECT affiliate_balance FROM users WHERE id = ?', [req.user.id]);
			const avail = Number(freshUser?.affiliate_balance || 0);
			if (amount > avail) {
				const err = new Error('Số dư Ví Hoa hồng không đủ để thực hiện giao dịch này.');
				err.status = 400;
				throw err;
			}

			run(
				`UPDATE users
				 SET affiliate_balance = COALESCE(affiliate_balance, 0) - ?
				 WHERE id = ?`,
				[amount, req.user.id],
				{ skipSave: true },
			);

			applyWalletDelta({
				userId: req.user.id,
				type: 'affiliate',
				delta: netAmount,
				description: `Quy đổi Hoa hồng về Tài khoản chính (${amount.toLocaleString('vi-VN')} đ${
					bonusAmount > 0 ? ` + ${bonusAmount.toLocaleString('vi-VN')} đ thưởng` : ''
				})`,
				refId: code,
				inTransaction: true,
			});

			run(
				`INSERT INTO affiliate_withdrawals (
					code, user_id, type, gross_amount, fee_percent, fee_amount,
					bonus_amount, net_amount, status, processed_at
				 ) VALUES (?, ?, 'wallet_transfer', ?, 0, 0, ?, ?, 'approved', datetime('now'))`,
				[code, req.user.id, amount, bonusAmount, netAmount],
				{ skipSave: true },
			);
		});
	} catch (err) {
		return res.status(err.status || 400).json({ error: err.message });
	}

	const updatedUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
	return res.json({
		code,
		gross_amount: amount,
		bonus_amount: bonusAmount,
		net_amount: netAmount,
		user: sanitizeUser(updatedUser),
		message: `Đã quy đổi thành công +${netAmount.toLocaleString('vi-VN')} đ vào Tài khoản chính của bạn!`,
	});
});

// Request Bank Withdrawal from Affiliate Wallet (min 100k, 10% fee, silent Telegram alert)
router.post('/affiliate/withdraw', requireAuth, (req, res) => {
	const settings = getAllSettings();
	const cfg = getAffiliateRewardConfig(settings);

	if (!cfg.withdraw_enabled) {
		return res.status(400).json({
			error: 'Cổng rút hoa hồng về ngân hàng hiện đang tạm đóng. Bạn vẫn có thể quy đổi về Tài khoản chính miễn phí.',
		});
	}

	const amount = Math.round(Number(req.body.amount || 0));
	const bankName = String(req.body.bank_name || '').trim().slice(0, 80);
	const bankAccountNo = String(req.body.bank_account_no || '').trim().replace(/\s+/g, '').slice(0, 40);
	const bankAccountName = String(req.body.bank_account_name || '').trim().toUpperCase().slice(0, 80);
	const note = String(req.body.note || '').trim().slice(0, 200);
	const saveBank = req.body.save_bank !== false;

	if (!Number.isFinite(amount) || amount < cfg.withdraw_min) {
		return res.status(400).json({
			error: `Số tiền rút tối thiểu là ${cfg.withdraw_min.toLocaleString('vi-VN')} đ.`,
		});
	}
	if (!bankName || bankAccountNo.length < 6 || !bankAccountName) {
		return res.status(400).json({
			error: 'Vui lòng nhập đầy đủ Tên ngân hàng, Số tài khoản và Họ tên chủ tài khoản.',
		});
	}

	const pendingRow = get(
		"SELECT id FROM affiliate_withdrawals WHERE user_id = ? AND type = 'bank_withdraw' AND status = 'pending' LIMIT 1",
		[req.user.id],
	);
	if (pendingRow) {
		return res.status(429).json({
			error: 'Bạn đang có 1 yêu cầu rút hoa hồng đang đối soát. Vui lòng chờ hoàn tất trước khi tạo lệnh mới.',
		});
	}

	const progress = getReferrerAffiliateProgress(req.user.id);
	if (progress.active_refs < cfg.withdraw_min_f1) {
		return res.status(400).json({
			error: `Cần tối thiểu ${cfg.withdraw_min_f1} thành viên F1 đã phát sinh nạp tiền để mở tính năng rút về ngân hàng (hiện có ${progress.active_refs}/${cfg.withdraw_min_f1}).`,
		});
	}

	// Silent anti-fraud checks stored strictly for backend verification
	const fraudReasons = [];
	const myIp = String(req.user.last_login_ip || '').trim();
	if (myIp) {
		const sameIpF1 = get(
			'SELECT COUNT(*) AS count FROM users WHERE referred_by = ? AND last_login_ip = ? AND last_login_ip != ""',
			[req.user.id, myIp],
		);
		if (Number(sameIpF1?.count || 0) > 0) {
			fraudReasons.push(`Trùng IP đăng nhập với ${sameIpF1.count} F1`);
		}
	}
	if (progress.total_f1_deposited > 0 && progress.total_f1_spent < progress.total_f1_deposited * 0.2) {
		fraudReasons.push('F1 chi tiêu thực dưới 20% tổng nạp');
	}
	const fraudFlags = fraudReasons.join(' • ');

	const feePercent = cfg.withdraw_fee_percent;
	const feeAmount = Math.round((amount * feePercent) / 100);
	const netAmount = Math.max(0, amount - feeAmount);
	const code = `WD-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

	try {
		execTransaction(() => {
			const freshUser = get('SELECT affiliate_balance FROM users WHERE id = ?', [req.user.id]);
			const avail = Number(freshUser?.affiliate_balance || 0);
			if (amount > avail) {
				const err = new Error('Số dư Ví Hoa hồng không đủ để thực hiện lệnh rút này.');
				err.status = 400;
				throw err;
			}
			if (saveBank) {
				run(
					`UPDATE users
					 SET affiliate_balance = COALESCE(affiliate_balance, 0) - ?,
					     aff_saved_bank_name = ?,
					     aff_saved_bank_account_no = ?,
					     aff_saved_bank_account_name = ?
					 WHERE id = ?`,
					[amount, bankName, bankAccountNo, bankAccountName, req.user.id],
					{ skipSave: true },
				);
			} else {
				run(
					`UPDATE users
					 SET affiliate_balance = COALESCE(affiliate_balance, 0) - ?
					 WHERE id = ?`,
					[amount, req.user.id],
					{ skipSave: true },
				);
			}
			run(
				`INSERT INTO affiliate_withdrawals (
					code, user_id, type, gross_amount, fee_percent, fee_amount,
					bonus_amount, net_amount, bank_name, bank_account_no,
					bank_account_name, note, fraud_flags, status
				 ) VALUES (?, ?, 'bank_withdraw', ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, 'pending')`,
				[
					code,
					req.user.id,
					amount,
					feePercent,
					feeAmount,
					netAmount,
					bankName,
					bankAccountNo,
					bankAccountName,
					note,
					fraudFlags,
				],
				{ skipSave: true },
			);
		});
	} catch (err) {
		return res.status(err.status || 400).json({ error: err.message });
	}

	// Fire silent backend notification
	telegramService.notifyAffiliateWithdrawal({
		code,
		username: req.user.username,
		grossAmount: amount,
		feeAmount,
		netAmount,
		bankName,
		bankAccountNo,
		bankAccountName,
		activeF1: progress.active_refs,
		totalF1Deposited: progress.total_f1_deposited,
		totalF1Spent: progress.total_f1_spent,
		fraudFlags,
	});

	const updatedUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
	return res.json({
		code,
		gross_amount: amount,
		fee_percent: feePercent,
		fee_amount: feeAmount,
		net_amount: netAmount,
		user: sanitizeUser(updatedUser),
		message: `Yêu cầu rút hoa hồng (${code}) đã được tiếp nhận. Hệ thống đang đối soát và giải ngân về tài khoản ngân hàng trong 15 phút - 2 giờ làm việc.`,
	});
});

// Redeem a physical reward gift with Reward Quest points
router.post('/rewards/redeem', requireAuth, (req, res) => {
	const settings = getAllSettings();
	const cfg = getAffiliateRewardConfig(settings);
	if (!cfg.rewards_enabled) {
		return res.status(400).json({ error: 'Chương trình Đổi quà hiện đang tạm ngưng.' });
	}
	const questEndMs = cfg.quest_end_date ? new Date(cfg.quest_end_date).getTime() : NaN;
	if (Number.isFinite(questEndMs) && Date.now() > questEndMs) {
		return res.status(400).json({ error: 'Chương trình Đổi quà đợt này đã kết thúc.' });
	}

	const giftId = Number(req.body.gift_id || 0);
	const receiverName = String(req.body.receiver_name || '').trim().slice(0, 80);
	const receiverPhone = String(req.body.receiver_phone || '').trim().slice(0, 30);
	const shippingAddress = String(req.body.shipping_address || '').trim().slice(0, 300);
	const customerNote = String(req.body.customer_note || '').trim().slice(0, 200);

	if (!Number.isInteger(giftId) || giftId <= 0) {
		return res.status(400).json({ error: 'Phần quà không hợp lệ.' });
	}

	const preGift = get('SELECT * FROM reward_gifts WHERE id = ? AND is_active = 1', [giftId]);
	if (!preGift) {
		return res.status(404).json({ error: 'Phần quà không tồn tại hoặc đã tạm ẩn.' });
	}
	const isInstantWallet =
		preGift.gift_type === 'wallet_credit' && Number(preGift.wallet_credit_amount || 0) > 0;

	if (!isInstantWallet && (!receiverName || receiverPhone.length < 8 || shippingAddress.length < 8)) {
		return res.status(400).json({
			error: 'Vui lòng nhập đầy đủ Họ tên người nhận, Số điện thoại và Địa chỉ giao hàng chi tiết.',
		});
	}

	const code = `GIFT-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
	let redeemedGift = null;
	let progress = null;

	try {
		execTransaction(() => {
			const gift = get('SELECT * FROM reward_gifts WHERE id = ? AND is_active = 1', [giftId]);
			if (!gift) {
				const err = new Error('Phần quà không tồn tại hoặc đã tạm ẩn.');
				err.status = 404;
				throw err;
			}
			if (Number(gift.stock_remaining || 0) <= 0) {
				const err = new Error('Phần quà này hiện đã hết suất đổi.');
				err.status = 400;
				throw err;
			}

			const userRow = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
			progress = getReferrerAffiliateProgress(req.user.id);
			const rewardStats = computeUserRewardStats(req.user.id, progress, userRow, settings);
			const cost = Number(gift.points_cost || 0);

			if (rewardStats.points_available < cost) {
				const err = new Error(
					`Bạn cần ${cost.toLocaleString('vi-VN')} Điểm để đổi quà này (hiện có ${rewardStats.points_available.toLocaleString('vi-VN')} Điểm).`,
				);
				err.status = 400;
				throw err;
			}

			run(
				'UPDATE users SET reward_points_spent = COALESCE(reward_points_spent, 0) + ? WHERE id = ?',
				[cost, req.user.id],
				{ skipSave: true },
			);
			const stockRes = run(
				"UPDATE reward_gifts SET stock_remaining = stock_remaining - 1, updated_at = datetime('now') WHERE id = ? AND stock_remaining > 0",
				[gift.id],
				{ skipSave: true },
			);
			if (!stockRes || Number(stockRes.changes || 0) === 0) {
				const err = new Error('Phần quà này hiện đã hết suất đổi.');
				err.status = 400;
				throw err;
			}

			if (gift.gift_type === 'wallet_credit' && Number(gift.wallet_credit_amount || 0) > 0) {
				const creditAmt = Math.round(Number(gift.wallet_credit_amount));
				applyWalletDelta({
					userId: req.user.id,
					type: 'affiliate',
					delta: creditAmt,
					countAsDepositAmount: 0,
					description: `Đổi ${cost} Điểm S88 nhận ${gift.name}`,
					refId: code,
					inTransaction: true,
				});
				run(
					`INSERT INTO reward_redemptions (
						code, user_id, gift_id, gift_name, points_cost,
						receiver_name, receiver_phone, shipping_address, customer_note, status, tracking_code
					 ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Cộng tự động vào Tài khoản chính', ?, 'delivered', 'AUTO-WALLET')`,
					[
						code,
						req.user.id,
						gift.id,
						gift.name,
						cost,
						userRow.full_name || userRow.username,
						userRow.phone || '',
						customerNote,
					],
					{ skipSave: true },
				);
				redeemedGift = {
					id: gift.id,
					name: gift.name,
					points_cost: cost,
					gift_type: 'wallet_credit',
					wallet_credit_amount: creditAmt,
				};
			} else {
				run(
					`INSERT INTO reward_redemptions (
						code, user_id, gift_id, gift_name, points_cost,
						receiver_name, receiver_phone, shipping_address, customer_note, status
					 ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
					[
						code,
						req.user.id,
						gift.id,
						gift.name,
						cost,
						receiverName,
						receiverPhone,
						shippingAddress,
						customerNote,
					],
					{ skipSave: true },
				);
				redeemedGift = {
					id: gift.id,
					name: gift.name,
					points_cost: cost,
					gift_type: 'physical',
				};
			}
		});
	} catch (err) {
		return res.status(err.status || 400).json({ error: err.message });
	}

	if (redeemedGift.gift_type === 'wallet_credit') {
		const updatedUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
		return res.json({
			code,
			instant: true,
			gift: redeemedGift,
			user: sanitizeUser(updatedUser),
			message: `Đổi thưởng thành công! Đã cộng ngay +${redeemedGift.wallet_credit_amount.toLocaleString('vi-VN')} đ vào Tài khoản chính của bạn.`,
		});
	}

	telegramService.notifyRewardRedemption({
		code,
		username: req.user.username,
		giftName: redeemedGift.name,
		pointsCost: redeemedGift.points_cost,
		receiverName,
		receiverPhone,
		shippingAddress,
		totalF1Spent: progress?.total_f1_spent || 0,
	});

	return res.json({
		code,
		gift: redeemedGift,
		message: `Đã ghi nhận thông tin nhận quà (${code}). Bộ phận Quà tặng S88 sẽ xác minh địa chỉ và gửi mã vận đơn trong 1 - 3 ngày làm việc.`,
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
