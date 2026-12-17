const { getAllSettings } = require('../db');

function escapeHtml(text) {
	return String(text || '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');
}

function fmtVnd(n) {
	return `${Math.round(Number(n || 0)).toLocaleString('vi-VN')} đ`;
}

/**
 * Low-level Telegram Bot API sender (fire-and-forget safe, 10s timeout).
 */
async function sendTelegramMessage(htmlText, overrides = {}) {
	const s = getAllSettings();
	const token = String(overrides.botToken ?? s.telegram_bot_token ?? '').trim();
	const chatId = String(overrides.chatId ?? s.telegram_chat_id ?? '').trim();

	if (!token || !chatId) {
		return { sent: false, reason: 'Chưa cấu hình Telegram Bot Token hoặc Chat ID.' };
	}

	const url = `https://api.telegram.org/bot${token}/sendMessage`;
	const res = await fetch(url, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			chat_id: chatId,
			text: htmlText,
			parse_mode: 'HTML',
			disable_web_page_preview: true,
		}),
		signal:
			typeof AbortSignal !== 'undefined' && AbortSignal.timeout
				? AbortSignal.timeout(10000)
				: undefined,
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok || !data.ok) {
		throw new Error(data.description || `Telegram HTTP ${res.status}`);
	}
	return { sent: true, message_id: data.result?.message_id };
}

function fireSafe(settingToggleKey, htmlText) {
	try {
		const s = getAllSettings();
		if (!s.telegram_bot_token || !s.telegram_chat_id) return;
		if (settingToggleKey && s[settingToggleKey] !== '1') return;
		sendTelegramMessage(htmlText).catch(() => {});
	} catch (_err) {
		// never crash core request flow on Telegram errors
	}
}

function notifyDeposit({ username, amount, bonus = 0, source = 'VietQR', transferCode = '' }) {
	const text = [
		`💰 <b>NẠP TIỀN THÀNH CÔNG — S88 Social Media</b>`,
		`• Khách hàng: <b>@${escapeHtml(username)}</b>`,
		`• Số tiền: <b>+${fmtVnd(amount)}</b>${bonus > 0 ? ` (+${fmtVnd(bonus)} thưởng)` : ''}`,
		`• Nguồn: ${escapeHtml(source)}`,
		transferCode ? `• Nội dung CK: <code>${escapeHtml(transferCode)}</code>` : '',
	]
		.filter(Boolean)
		.join('\n');
	fireSafe('telegram_notify_deposit', text);
}

function notifyNewOrder({
	orderId,
	username,
	serviceName,
	quantity,
	charge,
	providerName,
	failoverUsed = false,
	dripRuns = 0,
}) {
	const text = [
		`🚀 <b>ĐƠN HÀNG MỚI #${orderId}</b>`,
		`• Khách: <b>@${escapeHtml(username)}</b>`,
		`• Gói: ${escapeHtml(serviceName)}`,
		`• Số lượng: <b>${Number(quantity).toLocaleString('vi-VN')}</b>${
			dripRuns > 1 ? ` (Drip-Feed ${dripRuns} lần)` : ''
		}`,
		`• Thanh toán: <b>${fmtVnd(charge)}</b>`,
		`• Nguồn API: ${escapeHtml(providerName)}${failoverUsed ? ' ⚡ <i>(Đã Auto-Failover)</i>' : ''}`,
	].join('\n');
	fireSafe('telegram_notify_order', text);
}

function notifyTicket({ ticketId, username, subject, orderId }) {
	const text = [
		`🎫 <b>PHIẾU HỖ TRỢ MỚI #${ticketId}</b>`,
		`• Khách: <b>@${escapeHtml(username)}</b>${orderId ? ` • Đơn #${orderId}` : ''}`,
		`• Tiêu đề: ${escapeHtml(subject)}`,
	].join('\n');
	fireSafe('telegram_notify_ticket', text);
}

function notifySystemAlert(title, detail) {
	const text = `⚠️ <b>${escapeHtml(title)}</b>\n${escapeHtml(detail)}`;
	fireSafe('telegram_notify_error', text);
}

module.exports = {
	sendTelegramMessage,
	notifyDeposit,
	notifyNewOrder,
	notifyTicket,
	notifySystemAlert,
};
