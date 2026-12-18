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

/**
 * Parse Admin datetime-local string (e.g. "2026-12-20T23:59") in Vietnam time (+07:00) if no TZ specified.
 */
function parsePromoDate(raw) {
	const s = String(raw || '').trim();
	if (!s) return null;
	const hasTz = /[zZ]|[+-]\d{2}:?\d{2}$/.test(s);
	const normalized = hasTz ? s : `${s.replace(' ', 'T')}+07:00`;
	const d = new Date(normalized);
	return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Evaluate scheduled deposit bonus promotion window (deposit_bonus_percent + optional start/end window).
 * Automatically drops to 0% before start or after expiry so Admin never forgets to turn off a promo!
 */
function getEffectiveDepositBonus(settings = {}, now = new Date()) {
	const configuredPercent = Math.max(0, Math.min(100, Number(settings.deposit_bonus_percent || 0)));
	const startRaw = String(settings.deposit_bonus_start || '').trim();
	const endRaw = String(settings.deposit_bonus_end || '').trim();
	const label = String(settings.deposit_bonus_label || '').trim();

	if (!Number.isFinite(configuredPercent) || configuredPercent <= 0) {
		return {
			configured_percent: 0,
			effective_percent: 0,
			status: 'off',
			start_at: startRaw,
			end_at: endRaw,
			label,
		};
	}

	const startDate = parsePromoDate(startRaw);
	const endDate = parsePromoDate(endRaw);
	const nowMs = now.getTime();

	if (startDate && nowMs < startDate.getTime()) {
		return {
			configured_percent: configuredPercent,
			effective_percent: 0,
			status: 'scheduled',
			start_at: startRaw,
			end_at: endRaw,
			label,
		};
	}

	if (endDate && nowMs > endDate.getTime()) {
		return {
			configured_percent: configuredPercent,
			effective_percent: 0,
			status: 'expired',
			start_at: startRaw,
			end_at: endRaw,
			label,
		};
	}

	return {
		configured_percent: configuredPercent,
		effective_percent: configuredPercent,
		status: 'active',
		start_at: startRaw,
		end_at: endRaw,
		label,
	};
}

module.exports = {
	applyWalletDelta,
	getEffectiveDepositBonus,
};
