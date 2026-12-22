const { get, run, execTransaction } = require('../db');
const { applyWalletDelta } = require('./walletService');

function normalizeCode(code) {
	return String(code || '')
		.trim()
		.toUpperCase();
}

function assertVoucherUsable(voucher, userId) {
	if (!voucher || !voucher.is_active) {
		throw Object.assign(new Error('Mã giảm giá / Giftcode không tồn tại hoặc đã tạm tắt.'), {
			status: 404,
		});
	}
	if (voucher.expires_at && String(voucher.expires_at).trim() !== '') {
		const exp = new Date(voucher.expires_at);
		if (!Number.isNaN(exp.getTime()) && exp.getTime() < Date.now()) {
			throw Object.assign(new Error('Mã khuyến mãi này đã hết hạn sử dụng.'), { status: 400 });
		}
	}
	if (voucher.assigned_user_id && Number(voucher.assigned_user_id) !== Number(userId)) {
		throw Object.assign(
			new Error('Mã khuyến mãi này là quà tặng độc quyền dành riêng cho tài khoản khác.'),
			{ status: 403 },
		);
	}
	if (Number(voucher.max_uses) > 0 && Number(voucher.used_count) >= Number(voucher.max_uses)) {
		throw Object.assign(new Error('Mã khuyến mãi này đã hết lượt sử dụng.'), { status: 400 });
	}
	const alreadyUsed = get(
		'SELECT id FROM voucher_redemptions WHERE voucher_id = ? AND user_id = ? LIMIT 1',
		[voucher.id, Number(userId)],
	);
	if (alreadyUsed) {
		throw Object.assign(new Error('Tài khoản của bạn đã sử dụng mã này trước đó rồi.'), {
			status: 400,
		});
	}
}

/**
 * Validate an order discount voucher (`order_percent` or `order_fixed`) and compute exact discount.
 */
function validateOrderVoucher({ code, userId, subtotal }) {
	const clean = normalizeCode(code);
	if (!clean) return null;

	const voucher = get('SELECT * FROM vouchers WHERE UPPER(code) = ?', [clean]);
	assertVoucherUsable(voucher, userId);

	if (voucher.type === 'wallet_gift') {
		throw Object.assign(
			new Error('Đây là Giftcode cộng tiền ví! Hãy nhập mã này ở trang Nạp tiền VietQR.'),
			{ status: 400 },
		);
	}

	const orderAmount = Math.max(0, Number(subtotal || 0));
	if (Number(voucher.min_order) > 0 && orderAmount < Number(voucher.min_order)) {
		throw Object.assign(
			new Error(
				`Mã ${clean} áp dụng cho đơn tối thiểu ${Number(voucher.min_order).toLocaleString(
					'vi-VN',
				)} đ.`,
			),
			{ status: 400 },
		);
	}

	let discount = 0;
	if (voucher.type === 'order_percent') {
		discount = Math.round((orderAmount * Number(voucher.value || 0)) / 100);
		if (Number(voucher.max_discount) > 0) {
			discount = Math.min(discount, Math.round(Number(voucher.max_discount)));
		}
	} else {
		discount = Math.round(Number(voucher.value || 0));
	}
	discount = Math.max(0, Math.min(Math.max(0, orderAmount - 1), discount));

	return {
		voucher,
		code: voucher.code,
		discountAmount: discount,
		finalCharge: Math.max(1, orderAmount - discount),
	};
}

/**
 * Record voucher usage inside an active order transaction.
 */
function recordOrderVoucherUsage({ voucherId, userId, orderId, amountSaved }) {
	run('UPDATE vouchers SET used_count = used_count + 1 WHERE id = ?', [voucherId], {
		skipSave: true,
	});
	run(
		`INSERT INTO voucher_redemptions (voucher_id, user_id, order_id, amount_saved)
		 VALUES (?, ?, ?, ?)`,
		[voucherId, userId, orderId, Math.round(Number(amountSaved || 0))],
		{ skipSave: true },
	);
}

/**
 * Redeem a wallet giftcode (`type === 'wallet_gift'`) and immediately credit balance via unified wallet ledger.
 */
function redeemWalletGiftcode({ code, userId }) {
	const clean = normalizeCode(code);
	if (!clean) {
		throw Object.assign(new Error('Vui lòng nhập mã Giftcode.'), { status: 400 });
	}

	return execTransaction(() => {
		const voucher = get('SELECT * FROM vouchers WHERE UPPER(code) = ?', [clean]);
		assertVoucherUsable(voucher, userId);

		if (voucher.type !== 'wallet_gift') {
			throw Object.assign(
				new Error('Mã này là mã giảm giá đơn hàng MXH - hãy áp dụng tại trang Tạo đơn mới!'),
				{ status: 400 },
			);
		}

		const giftAmount = Math.max(1, Math.round(Number(voucher.value || 0)));
		const ledger = applyWalletDelta({
			userId,
			type: 'giftcode',
			delta: giftAmount,
			description: `Nhận thưởng Giftcode ${voucher.code}${voucher.note ? ` (${voucher.note})` : ''}`,
			refId: `GIFT-${voucher.code}`,
			inTransaction: true,
		});

		run('UPDATE vouchers SET used_count = used_count + 1 WHERE id = ?', [voucher.id], {
			skipSave: true,
		});
		run(
			`INSERT INTO voucher_redemptions (voucher_id, user_id, order_id, amount_saved)
			 VALUES (?, ?, NULL, ?)`,
			[voucher.id, userId, giftAmount],
			{ skipSave: true },
		);

		return {
			code: voucher.code,
			amount: giftAmount,
			balanceAfter: ledger.balanceAfter,
		};
	});
}

module.exports = {
	validateOrderVoucher,
	recordOrderVoucherUsage,
	redeemWalletGiftcode,
};
