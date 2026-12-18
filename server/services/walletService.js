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

/**
 * Parse & normalize multi-bank / MoMo payment channels from settings.
 * Automatically falls back to the legacy single bank_* settings when payment_channels_json is empty.
 */
function getPaymentChannels(settings = {}) {
	const raw = String(settings.payment_channels_json || '').trim();
	let parsed = null;
	if (raw) {
		try {
			const arr = JSON.parse(raw);
			if (Array.isArray(arr) && arr.length > 0) {
				parsed = arr;
			}
		} catch (_err) {
			parsed = null;
		}
	}

	if (!parsed) {
		const fallbackNo = String(settings.bank_account_no || '').trim();
		return [
			{
				id: 'ch_primary',
				type: 'bank',
				bank_id: String(settings.bank_id || 'VCB').trim().toUpperCase(),
				bank_name: String(settings.bank_name || 'Vietcombank').trim(),
				account_no: fallbackNo,
				account_name: String(settings.bank_account_name || '').trim(),
				note: '',
				qr_image_url: '',
				is_active: true,
			},
		];
	}

	return parsed
		.map((ch, idx) => {
			const type = String(ch.type || '').toLowerCase() === 'momo' ? 'momo' : 'bank';
			const bankId =
				type === 'momo'
					? 'MOMO'
					: String(ch.bank_id || 'VCB')
							.trim()
							.toUpperCase();
			return {
				id: String(ch.id || `ch_${idx + 1}`).trim(),
				type,
				bank_id: bankId,
				bank_name: String(
					ch.bank_name || (type === 'momo' ? 'Ví MoMo' : bankId),
				).trim(),
				account_no: String(ch.account_no || '').trim(),
				account_name: String(ch.account_name || '').trim(),
				note: String(ch.note || '').trim(),
				qr_image_url: String(ch.qr_image_url || '').trim(),
				is_active: ch.is_active !== false && ch.is_active !== 0,
			};
		})
		.filter((ch) => ch.bank_id);
}

/**
 * Only channels that are enabled AND have an account/phone number are shown to customers.
 * Unconfigured or disabled backup banks / MoMo stay completely hidden!
 */
function getVisiblePaymentChannels(settings = {}) {
	return getPaymentChannels(settings).filter((ch) => ch.is_active && ch.account_no !== '');
}

module.exports = {
	applyWalletDelta,
	getEffectiveDepositBonus,
	getPaymentChannels,
	getVisiblePaymentChannels,
};
