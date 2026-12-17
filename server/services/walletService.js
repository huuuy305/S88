const { get, run, execTransaction } = require('../db');
const { computeTierFromDeposited } = require('./pricingEngine');

/**
 * Unified Atomic Double-Entry Wallet Ledger Service.
 * Every balance change across the entire system (orders, deposits, resource purchases,
 * auto-refunds, partial refunds, admin adjustments) goes through this single function
 * to guarantee zero balance drift, exact audit logs, and automatic tier upgrades.
 */
function applyWalletDelta({
	userId,
	type,
	delta,
	description,
	refId = '',
	countAsDepositAmount = 0,
	spentDelta = 0,
	allowNegativeClamp = false,
	inTransaction = false,
}) {
	const numericDelta = Math.round(Number(delta || 0));
	if (!Number.isFinite(numericDelta) || numericDelta === 0) {
		throw Object.assign(new Error('Biến động số dư không hợp lệ.'), { status: 400 });
	}

	const execute = () => {
		const user = get('SELECT * FROM users WHERE id = ?', [Number(userId)]);
		if (!user) {
			throw Object.assign(new Error('Không tìm thấy tài khoản ví.'), { status: 404 });
		}

		const balanceBefore = Number(user.balance || 0);
		let balanceAfter = balanceBefore + numericDelta;

		if (balanceAfter < 0) {
			if (allowNegativeClamp) {
				balanceAfter = 0;
			} else {
				const needed = Math.abs(numericDelta);
				throw Object.assign(
					new Error(
						`Số dư không đủ. Cần ${needed.toLocaleString('vi-VN')} đ, hiện có ${Math.floor(
							balanceBefore,
						).toLocaleString('vi-VN')} đ.`,
					),
					{ status: 400 },
				);
			}
		}

		const nextDeposited =
			Number(user.total_deposited || 0) + Math.max(0, Math.round(Number(countAsDepositAmount || 0)));
		const nextSpent = Math.max(
			0,
			Number(user.total_spent || 0) + Math.round(Number(spentDelta || 0)),
		);
		const nextTier =
			countAsDepositAmount > 0 ? computeTierFromDeposited(nextDeposited, user.tier) : user.tier;

		run(
			'UPDATE users SET balance = ?, total_deposited = ?, total_spent = ?, tier = ? WHERE id = ?',
			[balanceAfter, nextDeposited, nextSpent, nextTier, user.id],
			{ skipSave: true },
		);

		run(
			`INSERT INTO transactions (user_id, type, amount, balance_before, balance_after, description, ref_id)
			 VALUES (?, ?, ?, ?, ?, ?, ?)`,
			[
				user.id,
				String(type || 'adjust'),
				balanceAfter - balanceBefore,
				balanceBefore,
				balanceAfter,
				String(description || 'Cập nhật số dư ví'),
				String(refId || ''),
			],
			{ skipSave: true },
		);

		return {
			balanceBefore,
			balanceAfter,
			tier: nextTier,
			totalDeposited: nextDeposited,
			totalSpent: nextSpent,
		};
	};

	return inTransaction ? execute() : execTransaction(execute);
}

module.exports = {
	applyWalletDelta,
};
