const fs = require('fs');
const path = require('path');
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

	const payload = {
		chat_id: chatId,
		text: htmlText,
		parse_mode: 'HTML',
		disable_web_page_preview: true,
	};
	if (overrides.replyMarkup) {
		payload.reply_markup = overrides.replyMarkup;
	}

	const url = `https://api.telegram.org/bot${token}/sendMessage`;
	const res = await fetch(url, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(payload),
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

/**
 * Send a local file (e.g. SQLite backup) directly to Admin Telegram chat via sendDocument.
 */
async function sendTelegramDocument(filePath, caption = '', overrides = {}) {
	const s = getAllSettings();
	const token = String(overrides.botToken ?? s.telegram_bot_token ?? '').trim();
	const chatId = String(overrides.chatId ?? s.telegram_chat_id ?? '').trim();

	if (!token || !chatId) {
		return { sent: false, reason: 'Chưa cấu hình Telegram Bot Token hoặc Chat ID.' };
	}
	if (!fs.existsSync(filePath)) {
		throw new Error('Không tìm thấy file đính kèm để gửi Telegram.');
	}

	const fileBuffer = fs.readFileSync(filePath);
	const fileName = path.basename(filePath);
	const form = new FormData();
	form.append('chat_id', chatId);
	if (caption) {
		form.append('caption', caption);
		form.append('parse_mode', 'HTML');
	}
	form.append('document', new Blob([fileBuffer], { type: 'application/octet-stream' }), fileName);

	const url = `https://api.telegram.org/bot${token}/sendDocument`;
	const res = await fetch(url, {
		method: 'POST',
		body: form,
		signal:
			typeof AbortSignal !== 'undefined' && AbortSignal.timeout
				? AbortSignal.timeout(30000)
				: undefined,
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok || !data.ok) {
		throw new Error(data.description || `Telegram upload HTTP ${res.status}`);
	}
	return { sent: true, message_id: data.result?.message_id, file_name: fileName };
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
		`💰 <b>NẠP TIỀN THÀNH CÔNG - S88 Social Media</b>`,
		`• Khách hàng: <b>@${escapeHtml(username)}</b>`,
		`• Số tiền: <b>+${fmtVnd(amount)}</b>${bonus > 0 ? ` (+${fmtVnd(bonus)} thưởng)` : ''}`,
		`• Nguồn: ${escapeHtml(source)}`,
		transferCode ? `• Nội dung CK: <code>${escapeHtml(transferCode)}</code>` : '',
	]
		.filter(Boolean)
		.join('\n');
	fireSafe('telegram_notify_deposit', text);
}

function notifyPendingDeposit({
	depositId,
	username,
	amount,
	bonus = 0,
	bankName = 'Vietcombank',
	transferCode = '',
	note = '',
}) {
	const text = [
		`⏳ <b>PHIẾU NẠP CHỜ DUYỆT #${depositId} - S88 Social Media</b>`,
		`• Khách hàng: <b>@${escapeHtml(username)}</b>`,
		`• Số tiền: <b>${fmtVnd(amount)}</b>${bonus > 0 ? ` (+${fmtVnd(bonus)} KM)` : ''}`,
		`• Ngân hàng: ${escapeHtml(bankName)}`,
		transferCode ? `• Nội dung CK: <code>${escapeHtml(transferCode)}</code>` : '',
		note ? `• Ghi chú khách: <i>${escapeHtml(note)}</i>` : '',
		`👉 Kiểm tra tiền vào tài khoản rồi gõ <code>/duyet ${depositId}</code> (hoặc <code>/tuchoi ${depositId}</code>) ngay tại đây!`,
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

function notifyManualResourceOrder({
	orderCode,
	username,
	productName,
	quantity,
	totalPrice,
	customerInput,
	durationDays = 0,
}) {
	const text = [
		`🛍️ <b>ĐƠN NÂNG CẤP / CẤP THỦ CÔNG MỚI ${escapeHtml(orderCode)}</b>`,
		`• Khách hàng: <b>@${escapeHtml(username)}</b>`,
		`• Sản phẩm: <b>${escapeHtml(productName)}</b> (SL: ${quantity}${
			durationDays > 0 ? ` • ${durationDays} ngày` : ''
		})`,
		`• Đã thanh toán: <b>${fmtVnd(totalPrice)}</b>`,
		customerInput ? `• Thông tin khách nhập: <code>${escapeHtml(customerInput)}</code>` : '',
		`👉 Mở <b>Admin → Kho Tài Nguyên Số → Đơn bán</b> để xử lý &amp; bấm Hoàn thành giao kết quả cho khách!`,
	]
		.filter(Boolean)
		.join('\n');
	fireSafe('telegram_notify_order', text);
}

function notifyTicket({ ticketId, username, subject, orderId }) {
	const text = [
		`🎫 <b>PHIẾU HỖ TRỢ MỚI #${ticketId}</b>`,
		`• Khách: <b>@${escapeHtml(username)}</b>${orderId ? ` • Đơn #${orderId}` : ''}`,
		`• Tiêu đề: ${escapeHtml(subject)}`,
		`👉 Trả lời nhanh tại đây: <code>/traloi ${ticketId} &lt;nội dung&gt;</code>`,
	].join('\n');
	fireSafe('telegram_notify_ticket', text);
}

function notifyStaffHandoff({ ticketId, username, subject, orderId, preview }) {
	const text = [
		`🛎️ <b>KHÁCH CẦN NHÂN VIÊN TRỰC TIẾP - PHÒNG #${ticketId}</b>`,
		`• Khách hàng: <b>@${escapeHtml(username)}</b>${orderId ? ` • Đơn #${orderId}` : ''}`,
		`• Chủ đề: ${escapeHtml(subject)}`,
		preview ? `• Nội dung: <i>${escapeHtml(String(preview).slice(0, 260))}</i>` : '',
		`👉 Vào <b>Admin → Hỗ Trợ &amp; Bảo Hành</b> để chat trực tiếp thay AI, hoặc gõ <code>/traloi ${ticketId} &lt;nội dung&gt;</code> ngay tại đây!`,
	]
		.filter(Boolean)
		.join('\n');
	fireSafe('telegram_notify_ticket', text);
}

function notifyTicketCustomerMessage({ ticketId, username, subject, preview, hasAttachments = false }) {
	const text = [
		`💬 <b>TIN NHẮN MỚI TỪ KHÁCH - PHÒNG #${ticketId}</b>`,
		`• Khách hàng: <b>@${escapeHtml(username)}</b>`,
		subject ? `• Chủ đề: ${escapeHtml(subject)}` : '',
		preview ? `• Nội dung: <i>${escapeHtml(String(preview).slice(0, 220))}</i>` : '',
		hasAttachments ? '📎 <i>Khách có gửi kèm ảnh/file đính kèm.</i>' : '',
		`👉 Trả lời nhanh: <code>/traloi ${ticketId} &lt;nội dung&gt;</code>`,
	]
		.filter(Boolean)
		.join('\n');
	fireSafe('telegram_notify_ticket', text);
}

function notifySystemAlert(title, detail) {
	const text = `⚠️ <b>${escapeHtml(title)}</b>\n${escapeHtml(detail)}`;
	fireSafe('telegram_notify_error', text);
}

function notifyFundingNeeded({
	orderId,
	username,
	serviceName,
	quantity,
	charge,
	providerCost,
	providerName,
	providerUrl,
	pendingCountForProvider = 1,
	totalRequiredCost = 0,
	errorMessage = '',
}) {
	const siteBase = String(providerUrl || '').replace(/\/api\/v\d+\/?$/i, '');
	const text = [
		`💰🚨 <b>CẦN NẠP VỐN NGUỒN API - ĐƠN #${orderId} ĐANG CHỜ!</b>`,
		`• Web nguồn thiếu tiền: <b>${escapeHtml(providerName)}</b>`,
		siteBase ? `• Trang nạp tiền: ${escapeHtml(siteBase)}` : '',
		`• Khách đặt: <b>@${escapeHtml(username)}</b> - ${escapeHtml(serviceName)} (SL: ${Number(
			quantity || 0,
		).toLocaleString('vi-VN')})`,
		`• Khách đã trả bạn: <b>${fmtVnd(charge)}</b> • Vốn đơn này: <b>~${fmtVnd(providerCost)}</b>`,
		`• Tổng đang chờ tại nguồn này: <b>${pendingCountForProvider} đơn (~${fmtVnd(
			totalRequiredCost || providerCost,
		)} vốn)</b>`,
		errorMessage ? `• Báo lỗi từ nguồn: <code>${escapeHtml(errorMessage.slice(0, 140))}</code>` : '',
		`👉 <i>Khách vẫn thấy đơn bình thường (Pending). Bạn chỉ cần vào nạp tiền cho nguồn này, S88 sẽ <b>TỰ ĐỘNG đẩy chạy tiếp</b> ngay sau khi thấy đủ số dư!</i>`,
	]
		.filter(Boolean)
		.join('\n');
	fireSafe('telegram_notify_error', text);
}

function notifyFundingResumed({ providerName, dispatchedCount, remainingCount = 0 }) {
	const text = [
		`✅🚀 <b>ĐÃ TỰ ĐỘNG ĐẨY CHẠY TIẾP ĐƠN CHỜ NẠP VỐN!</b>`,
		`• Web nguồn: <b>${escapeHtml(providerName)}</b>`,
		`• Đã đẩy chạy thành công: <b>${dispatchedCount} đơn</b>`,
		remainingCount > 0 ? `• Còn chờ nạp thêm: <b>${remainingCount} đơn</b>` : '• Hàng đợi nguồn này đã trống 100%!',
	].join('\n');
	fireSafe('telegram_notify_order', text);
}

function notifyMarginAlert({ providerName, action, items = [] }) {
	if (!items || items.length === 0) return;
	const lines = items.slice(0, 6).map((it) => {
		if (action === 'pause') {
			return `• <b>#${it.id} ${escapeHtml(it.name)}</b>: Vốn ${fmtVnd(it.oldCost)} → <b>${fmtVnd(
				it.newCost,
			)}</b> (Giá bán ${fmtVnd(it.oldSell)}) → <b>Đã tự khóa 🔴 Bảo trì</b>`;
		}
		return `• <b>#${it.id} ${escapeHtml(it.name)}</b>: Vốn ${fmtVnd(it.oldCost)} → <b>${fmtVnd(
			it.newCost,
		)}</b> | Giá bán tự nâng ${fmtVnd(it.oldSell)} → <b>${fmtVnd(it.newSell)}</b>`;
	});
	const text = [
		`🛡️💰 <b>AUTO-MARGIN GUARD - CHỐNG BÁN LỖ (${escapeHtml(providerName)})</b>`,
		`Phát hiện <b>${items.length} dịch vụ</b> bị nguồn tăng giá gốc chạm ngưỡng lỗ:`,
		...lines,
		items.length > 6 ? `… và ${items.length - 6} gói khác.` : '',
	]
		.filter(Boolean)
		.join('\n');
	fireSafe('telegram_notify_error', text);
}

function notifyResourceApiLowBalance({
	providerName,
	productName,
	apiQty,
	estimatedCost = 0,
	username,
	reason = '',
}) {
	const text = [
		`🚨 <b>NGUỒN API TÀI NGUYÊN THIẾU SỐ DƯ - CẦN NẠP NGAY!</b>`,
		`• Nguồn API: <b>${escapeHtml(providerName)}</b>`,
		`• Sản phẩm: ${escapeHtml(productName)}`,
		`• Khách đang đặt: <b>@${escapeHtml(username)}</b> (cần bù API: <b>${apiQty}</b>)`,
		estimatedCost > 0 ? `• Ước tính cần: <b>~${fmtVnd(estimatedCost)}</b>` : '',
		reason ? `• Phản hồi nguồn: <code>${escapeHtml(String(reason).slice(0, 180))}</code>` : '',
		`👉 <i>Hệ thống đã bảo toàn tồn kho nhà & chưa trừ tiền khách. Vui lòng nạp thêm số dư tại nguồn!</i>`,
	]
		.filter(Boolean)
		.join('\n');
	sendTelegramMessage(text).catch(() => {});
}

function notifyPasswordResetFallback({ username, email, otp, ip }) {
	const text = [
		`🔑 <b>YÊU CẦU LẤY LẠI MẬT KHẨU (Chưa bật Email SMTP)</b>`,
		`• Tài khoản: <b>@${escapeHtml(username)}</b> (${escapeHtml(email)})`,
		`• Mã OTP 6 số (hiệu lực 10 phút): <code>${escapeHtml(otp)}</code>`,
		ip ? `• IP yêu cầu: <code>${escapeHtml(ip)}</code>` : '',
		`👉 <i>Cấu hình Gmail App Password / Resend trong Admin Studio để hệ thống tự gửi mail thẳng cho khách!</i>`,
	]
		.filter(Boolean)
		.join('\n');
	sendTelegramMessage(text).catch(() => {});
}

/**
 * Broadcast 100% White-Label customer promotions, vouchers, or system announcements
 * to the public Customer Telegram Channel/Group using the SAME single Bot Token.
 */
async function sendPromoBroadcast({
	title = '',
	content = '',
	badge = 'ƯU ĐÃI S88',
	promoCode = '',
	ctaUrl = '',
	buttonText = '🚀 Truy cập S88 Social Media ngay',
	chatIdOverride = '',
} = {}) {
	const s = getAllSettings();
	const targetChat = String(chatIdOverride || s.telegram_promo_chat_id || '').trim();
	if (!targetChat) {
		throw new Error(
			'Chưa nhập ID / Username Kênh Telegram Khuyến mãi khách hàng (vd: @s88_khuyenmai hoặc -100xxxxxxxxxx).',
		);
	}
	const brand = s.site_name || 'S88 Social Media';
	const lines = [
		`🔥 <b>[${escapeHtml(badge)}] ${escapeHtml(title)}</b>`,
		'',
		escapeHtml(content),
	];
	if (promoCode) {
		lines.push('', `🎁 <b>Mã giảm giá (chạm để copy):</b> <code>${escapeHtml(promoCode)}</code>`);
	}
	lines.push('', `✨ <i>${escapeHtml(brand)} - Hệ thống tăng tương tác MXH &amp; Tài nguyên số tự động</i>`);

	const cleanUrl = String(ctaUrl || s.telegram_promo_cta_url || '').trim();
	const replyMarkup = /^https?:\/\//i.test(cleanUrl)
		? { inline_keyboard: [[{ text: buttonText, url: cleanUrl }]] }
		: undefined;

	return sendTelegramMessage(lines.join('\n'), {
		chatId: targetChat,
		replyMarkup,
	});
}

function notifyAffiliateWithdrawal({
	code,
	username,
	grossAmount,
	feeAmount,
	netAmount,
	bankName,
	bankAccountNo,
	bankAccountName,
	activeF1 = 0,
	totalF1Deposited = 0,
	totalF1Spent = 0,
	fraudFlags = '',
}) {
	const lines = [
		`💸 <b>YÊU CẦU RÚT HOA HỒNG ${escapeHtml(code)}</b>`,
		`• Đối tác: <b>@${escapeHtml(username)}</b>`,
		`• Trừ Ví HH: <b>${fmtVnd(grossAmount)}</b> | Phí 10%: ${fmtVnd(feeAmount)}`,
		`• Thực chuyển: <b>${fmtVnd(netAmount)}</b>`,
		`• Ngân hàng: ${escapeHtml(bankName)} - <code>${escapeHtml(bankAccountNo)}</code>`,
		`• Chủ TK: <b>${escapeHtml(bankAccountName)}</b>`,
		`• Chỉ số F1: <b>${activeF1} F1</b> | Nạp: ${fmtVnd(totalF1Deposited)} | Tiêu thật: ${fmtVnd(totalF1Spent)}`,
	];
	if (fraudFlags) {
		lines.push(`⚠️ <b>Cảnh báo kiểm tra:</b> <i>${escapeHtml(fraudFlags)}</i>`);
	}
	lines.push('👉 Mở <b>Admin → Thành viên → Rút HH &amp; Quà Đối tác</b> để đối soát và duyệt!');
	fireSafe('telegram_notify_deposit', lines.join('\n'));
}

function notifyRewardRedemption({
	code,
	username,
	giftName,
	pointsCost,
	receiverName,
	receiverPhone,
	shippingAddress,
	totalF1Spent = 0,
}) {
	const text = [
		`🎁 <b>YÊU CẦU ĐỔI QUÀ MỚI ${escapeHtml(code)}</b>`,
		`• Đối tác: <b>@${escapeHtml(username)}</b>`,
		`• Quà đổi: <b>${escapeHtml(giftName)}</b> (-${Number(pointsCost).toLocaleString('vi-VN')} Điểm)`,
		`• Doanh số F1 tiêu thật: <b>${fmtVnd(totalF1Spent)}</b>`,
		`• Người nhận: ${escapeHtml(receiverName)} - <code>${escapeHtml(receiverPhone)}</code>`,
		`• Địa chỉ: ${escapeHtml(shippingAddress)}`,
		'👉 Mở <b>Admin → Thành viên → Rút HH &amp; Quà Đối tác</b> để xử lý giao hàng!',
	].join('\n');
	fireSafe('telegram_notify_deposit', text);
}

module.exports = {
	sendTelegramMessage,
	sendTelegramDocument,
	sendPromoBroadcast,
	notifyDeposit,
	notifyPendingDeposit,
	notifyAffiliateWithdrawal,
	notifyRewardRedemption,
	notifyNewOrder,
	notifyManualResourceOrder,
	notifyTicket,
	notifyStaffHandoff,
	notifyTicketCustomerMessage,
	notifySystemAlert,
	notifyFundingNeeded,
	notifyFundingResumed,
	notifyResourceApiLowBalance,
	notifyMarginAlert,
	notifyPasswordResetFallback,
};
