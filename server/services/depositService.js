const { get, run, execTransaction } = require('../db');
const { applyWalletDelta } = require('./walletService');
const {
	creditReferralCommission,
	computeF1WelcomeBonus,
	applyF1WelcomeBonus,
} = require('./affiliateService');
const telegramService = require('./telegramService');

/**
 * Shared atomic deposit approval used by both Admin Web Panel and Telegram `/duyet <id>`.
 */
function approvePendingDeposit({
	depositId,
	adminUserId = null,
	sourceLabel = 'Admin duyệt VietQR',
	notifyTelegram = true,
}) {
	const id = Number(depositId);
	const dep = get('SELECT * FROM deposits WHERE id = ?', [id]);
	if (!dep) {
		throw Object.assign(new Error(`Không tìm thấy phiếu nạp #${id}.`), { status: 404 });
	}
	if (dep.status !== 'pending') {
		throw Object.assign(
			new Error(`Phiếu nạp #${id} đã ở trạng thái "${dep.status}", không thể duyệt lại.`),
			{ status: 400 },
		);
	}

	let depUser = null;
	let totalCredit = 0;
	let balanceAfter = 0;
	let f1WelcomeBonus = null;

	execTransaction(() => {
		const preUser = get(
			'SELECT id, referred_by, total_deposited, f1_welcome_bonus_claimed FROM users WHERE id = ?',
			[dep.user_id],
		);
		const preparedF1Bonus = computeF1WelcomeBonus(preUser, Number(dep.amount));

		totalCredit = Number(dep.amount) + Number(dep.bonus || 0);
		run(
			`UPDATE deposits SET status = 'approved', approved_by = ?, updated_at = datetime('now') WHERE id = ?`,
			[adminUserId, id],
			{ skipSave: true },
		);
		const ledger = applyWalletDelta({
			userId: dep.user_id,
			type: 'deposit',
			delta: totalCredit,
			countAsDepositAmount: Number(dep.amount),
			description: `Duyệt nạp ${
				dep.method === 'usdt' ? 'USDT' : dep.method === 'momo' ? 'Ví MoMo' : dep.bank_name || 'VietQR'
			} #${dep.id} (${dep.transfer_code})`,
			refId: `DEP-${dep.id}`,
			inTransaction: true,
		});
		balanceAfter = ledger.balanceAfter;
		if (preparedF1Bonus) {
			f1WelcomeBonus = applyF1WelcomeBonus({
				userId: dep.user_id,
				depositId: dep.id,
				preparedBonus: preparedF1Bonus,
				inTransaction: true,
			});
			if (f1WelcomeBonus) {
				totalCredit += f1WelcomeBonus.bonusAmount;
				balanceAfter = f1WelcomeBonus.balanceAfter;
			}
		}
		creditReferralCommission({
			depositorUserId: dep.user_id,
			depositId: dep.id,
			depositAmount: Number(dep.amount),
			inTransaction: true,
		});
		depUser = get('SELECT id, username, full_name FROM users WHERE id = ?', [dep.user_id]);
	});

	if (notifyTelegram && depUser) {
		telegramService.notifyDeposit({
			username: depUser.username,
			amount: Number(dep.amount),
			bonus: Number(dep.bonus || 0),
			source: sourceLabel,
			transferCode: dep.transfer_code,
		});
	}

	return {
		deposit: get('SELECT * FROM deposits WHERE id = ?', [id]),
		user: depUser,
		totalCredit,
		balanceAfter,
	};
}

function rejectPendingDeposit({ depositId, adminUserId = null, note = 'Chưa nhận được giao dịch chuyển khoản' }) {
	const id = Number(depositId);
	const dep = get('SELECT * FROM deposits WHERE id = ?', [id]);
	if (!dep) {
		throw Object.assign(new Error(`Không tìm thấy phiếu nạp #${id}.`), { status: 404 });
	}
	if (dep.status !== 'pending') {
		throw Object.assign(new Error(`Phiếu nạp #${id} đã được xử lý trước đó.`), { status: 400 });
	}

	run(
		`UPDATE deposits SET status = 'rejected', note = ?, approved_by = ?, updated_at = datetime('now') WHERE id = ?`,
		[String(note || 'Chưa nhận được giao dịch chuyển khoản'), adminUserId, id],
	);
	return {
		deposit: get('SELECT * FROM deposits WHERE id = ?', [id]),
	};
}

module.exports = {
	approvePendingDeposit,
	rejectPendingDeposit,
};
