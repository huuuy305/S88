const express = require('express');
const { get, run, execTransaction, getAllSettings } = require('../db');
const { applyWalletDelta } = require('../services/walletService');
const { creditReferralCommission } = require('../services/affiliateService');
const telegramService = require('../services/telegramService');

const router = express.Router();

/**
 * Extract SePay / Casso / Generic webhook authentication token from headers or query.
 */
function extractWebhookToken(req) {
	const authHeader = String(req.headers.authorization || '').trim();
	if (/^apikey\s+/i.test(authHeader)) return authHeader.replace(/^apikey\s+/i, '').trim();
	if (/^bearer\s+/i.test(authHeader)) return authHeader.replace(/^bearer\s+/i, '').trim();
	if (req.headers['secure-token']) return String(req.headers['secure-token']).trim();
	if (req.headers['x-webhook-secret']) return String(req.headers['x-webhook-secret']).trim();
	if (req.query.secret) return String(req.query.secret).trim();
	return '';
}

/**
 * Normalize SePay, Casso (array payload), or Generic bank webhook payload into an array of transactions.
 */
function parseIncomingBankTransactions(body) {
	if (!body || typeof body !== 'object') return [];

	// Casso v2 format: { error: 0, data: [ { id, tid, description, amount, bankName } ] }
	if (Array.isArray(body.data)) {
		return body.data
			.filter((t) => Number(t.amount) > 0)
			.map((t) => ({
				txId: String(t.tid || t.id || `CASSO-${Date.now()}`),
				amount: Math.round(Number(t.amount)),
				content: String(t.description || t.content || ''),
				bankName: String(t.bankName || t.subAccId || 'Casso Bank'),
				source: 'Casso Webhook',
			}));
	}

	// SePay standard format: { id, gateway, transferType: 'in', transferAmount, content, referenceCode }
	if (body.transferAmount !== undefined || body.gateway !== undefined) {
		if (body.transferType && String(body.transferType).toLowerCase() !== 'in') {
			return [];
		}
		const amt = Math.round(Number(body.transferAmount || 0));
		if (amt <= 0) return [];
		return [
			{
				txId: String(body.referenceCode || body.id || `SEPAY-${Date.now()}`),
				amount: amt,
				content: String(body.content || body.description || ''),
				bankName: String(body.gateway || 'SePay Bank'),
				source: 'SePay Webhook',
			},
		];
	}

	// Generic format: { tx_id, amount, content, bank_name }
	const genericAmt = Math.round(Number(body.amount || 0));
	if (genericAmt > 0) {
		return [
			{
				txId: String(body.tx_id || body.id || `BANK-${Date.now()}`),
				amount: genericAmt,
				content: String(body.content || body.description || ''),
				bankName: String(body.bank_name || 'Bank Webhook'),
				source: 'Bank Webhook',
			},
		];
	}

	return [];
}

/**
 * Match transfer content against `${deposit_prefix} <USERNAME>` (resilient to bank noise/punctuation).
 */
function findUserByTransferContent(content, prefix) {
	const cleanPrefix = String(prefix || 'S88')
		.trim()
		.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const text = String(content || '');
	const regex = new RegExp(`(?:^|[^a-z0-9])${cleanPrefix}[\\s._-]*([a-z0-9_]{3,24})(?:$|[^a-z0-9_])`, 'i');
	const match = text.match(regex);
	if (!match || !match[1]) return null;
	const candidateUsername = match[1].toLowerCase();
	return get('SELECT * FROM users WHERE LOWER(username) = ? AND is_active = 1', [candidateUsername]);
}

/**
 * Core processor shared by live webhook endpoint & Admin simulation tester.
 */
function processBankTransaction(tx) {
	const settings = getAllSettings();
	const prefix = (settings.deposit_prefix || 'S88').trim().toUpperCase();
	const minAmount = Number(settings.deposit_min_amount || 20000);
	const bonusPercent = Number(settings.deposit_bonus_percent || 0);

	// 1. Idempotency check (never credit same bank transaction twice)
	if (tx.txId) {
		const dup = get('SELECT id FROM deposits WHERE external_tx_id = ?', [tx.txId]);
		if (dup) {
			return { ok: true, status: 'duplicate', txId: tx.txId, depositId: dup.id };
		}
	}

	if (tx.amount < minAmount) {
		return { ok: false, status: 'below_min', txId: tx.txId, reason: 'Dưới mức nạp tối thiểu' };
	}

	// 2. Identify customer by transfer content
	const user = findUserByTransferContent(tx.content, prefix);
	if (!user) {
		return {
			ok: false,
			status: 'unmatched',
			txId: tx.txId,
			reason: `Không tìm thấy cú pháp "${prefix} <username>" trong nội dung: ${tx.content}`,
		};
	}

	const bonus = Math.round((tx.amount * bonusPercent) / 100);
	const totalCredit = tx.amount + bonus;
	const transferCode = `${prefix} ${user.username.toUpperCase()}`;

	// 3. Atomic credit + affiliate referral payout
	const result = execTransaction(() => {
		const depRes = run(
			`INSERT INTO deposits (user_id, amount, bonus, method, bank_name, transfer_code, external_tx_id, status, note)
			 VALUES (?, ?, ?, 'webhook', ?, ?, ?, 'approved', ?)`,
			[
				user.id,
				tx.amount,
				bonus,
				tx.bankName || settings.bank_name || 'Bank',
				transferCode,
				tx.txId,
				`Tự động duyệt qua ${tx.source} (Ref: ${tx.txId})`,
			],
			{ skipSave: true },
		);
		const depositId = depRes.lastInsertRowid;

		const ledger = applyWalletDelta({
			userId: user.id,
			type: 'deposit',
			delta: totalCredit,
			countAsDepositAmount: tx.amount,
			description: `Nạp tự động ${tx.source} #${depositId} (${tx.txId})${
				bonus > 0 ? ` + thưởng ${bonus.toLocaleString('vi-VN')} đ` : ''
			}`,
			refId: `WH-${depositId}`,
			inTransaction: true,
		});

		const aff = creditReferralCommission({
			depositorUserId: user.id,
			depositId,
			depositAmount: tx.amount,
			inTransaction: true,
		});

		return { depositId, balanceAfter: ledger.balanceAfter, affiliate: aff };
	});

	// 4. Real-time Telegram Alert to Admin
	telegramService.notifyDeposit({
		username: user.username,
		amount: tx.amount,
		bonus,
		source: `${tx.source} (${tx.bankName})`,
		transferCode: `${transferCode} • ${tx.txId}`,
	});

	return {
		ok: true,
		status: 'credited',
		txId: tx.txId,
		username: user.username,
		amount: tx.amount,
		bonus,
		depositId: result.depositId,
		balanceAfter: result.balanceAfter,
		affiliate: result.affiliate,
	};
}

// Public Bank Webhook Receiver (SePay / Casso / Generic)
router.post('/bank', (req, res) => {
	try {
		const settings = getAllSettings();
		if (settings.webhook_enabled !== '1') {
			return res.status(503).json({ success: false, error: 'Webhook nạp tự động đang tạm tắt.' });
		}

		const expectedSecret = String(settings.webhook_secret || '').trim();
		const providedSecret = extractWebhookToken(req);
		if (!expectedSecret || providedSecret !== expectedSecret) {
			return res.status(401).json({ success: false, error: 'Invalid webhook secret / API key.' });
		}

		const transactions = parseIncomingBankTransactions(req.body);
		if (transactions.length === 0) {
			return res.json({ success: true, processed: 0, results: [] });
		}

		const results = transactions.map(processBankTransaction);
		return res.json({
			success: true,
			processed: results.filter((r) => r.status === 'credited').length,
			results,
		});
	} catch (err) {
		return res.status(500).json({ success: false, error: err.message });
	}
});

module.exports = router;
module.exports.processBankTransaction = processBankTransaction;
