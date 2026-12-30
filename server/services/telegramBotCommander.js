const { all, get, run, getAllSettings } = require('../db');
const baostarClient = require('./baostarClient');
const { toVndCost } = require('./pricingEngine');
const telegramService = require('./telegramService');
const backupService = require('./backupService');
const { getAwaitingFundingSummary } = require('./orderService');
const { approvePendingDeposit, rejectPendingDeposit } = require('./depositService');

/**
 * Interactive On-Demand Admin Telegram Commander for @S88_Notify_Bot.
 * Strictly ignores every sender except the configured Admin `telegram_chat_id`!
 * Commands:
 *   /sodu     - Live balance of all active API providers (only fetched when Admin asks)
 *   /baocao   - Today & overall revenue, estimated profit, active orders, pending deposits
 *   /thieuvon - List orders currently awaiting provider funding
 *   /backup   - Create & send a fresh SQLite backup file immediately
 *   /help     - Show available Admin commands
 */
const state = {
	timer: null,
	polling: false,
	lastUpdateId: 0,
	commandsRegisteredToken: '',
};

function fmtVnd(n) {
	return `${Math.round(Number(n || 0)).toLocaleString('vi-VN')} đ`;
}

function escapeHtml(text) {
	return String(text || '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');
}

async function registerBotCommands(token) {
	if (!token || state.commandsRegisteredToken === token) return;
	try {
		await fetch(`https://api.telegram.org/bot${token}/setMyCommands`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				commands: [
					{ command: 'duyet', description: 'Xem hoặc duyệt nhanh phiếu nạp (/duyet <id>)' },
					{ command: 'traloi', description: 'Trả lời nhanh phiếu hỗ trợ (/traloi <id> <nội dung>)' },
					{ command: 'sodu', description: 'Xem số dư tất cả nguồn API ngay lúc này' },
					{ command: 'baocao', description: 'Báo cáo doanh thu, lãi & đơn hàng' },
					{ command: 'thieuvon', description: 'Kiểm tra đơn đang chờ nạp vốn nguồn' },
					{ command: 'backup', description: 'Sao lưu & gửi file s88.sqlite ngay' },
					{ command: 'help', description: 'Xem danh sách lệnh quản trị S88' },
				],
			}),
			signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined,
		});
		state.commandsRegisteredToken = token;
	} catch (_err) {
		// non-fatal
	}
}

async function handleBalanceCommand() {
	const providers = all('SELECT * FROM api_providers WHERE is_active = 1 ORDER BY id ASC');
	if (providers.length === 0) {
		return 'Chưa có nguồn API nào đang bật.';
	}

	const lines = ['💳 <b>SỐ DƯ CÁC NGUỒN API (KIỂM TRA TRỰC TIẾP)</b>'];
	for (let i = 0; i < providers.length; i += 1) {
		const p = providers[i];
		if (p.mode !== 'live' || !p.api_key) {
			lines.push(`• <b>${escapeHtml(p.name)}</b>: Chế độ Demo (chưa gắn key Live)`);
			continue;
		}
		try {
			// eslint-disable-next-line no-await-in-loop
			const bal = await baostarClient.getBalance(p.api_url, p.api_key);
			const rawVal = Number(bal.balance || 0);
			const cur = bal.currency || p.currency || 'USD';
			const vnd = toVndCost(rawVal, cur, p.exchange_rate);
			const icon = vnd <= 0 ? '🔴' : vnd < 50000 ? '🟡' : '🟢';
			lines.push(
				`${icon} <b>${escapeHtml(p.name)}</b>: <b>${rawVal.toLocaleString('vi-VN')} ${escapeHtml(
					cur,
				)}</b> (~${fmtVnd(vnd)})`,
			);
		} catch (err) {
			lines.push(`⚠️ <b>${escapeHtml(p.name)}</b>: Lỗi kết nối (${escapeHtml(String(err.message).slice(0, 60))})`);
		}
	}
	lines.push(`\n<i>Cập nhật lúc ${new Date().toLocaleTimeString('vi-VN')}</i>`);
	return lines.join('\n');
}

function handleStatsCommand() {
	const todayOrders = get(
		`SELECT COUNT(*) AS cnt, COALESCE(SUM(charge), 0) AS rev, COALESCE(SUM(charge - provider_cost), 0) AS prof
		 FROM orders WHERE date(created_at, '+7 hours') = date('now', '+7 hours') AND status != 'Canceled'`,
	);
	const totalOrders = get(
		`SELECT COUNT(*) AS cnt, COALESCE(SUM(charge), 0) AS rev, COALESCE(SUM(charge - provider_cost), 0) AS prof
		 FROM orders WHERE status != 'Canceled'`,
	);
	const activeOrders =
		get("SELECT COUNT(*) AS cnt FROM orders WHERE status IN ('Pending', 'Processing', 'In progress')")?.cnt || 0;
	const awaitingCount =
		get("SELECT COUNT(*) AS cnt FROM orders WHERE awaiting_funding = 1 AND status = 'Pending'")?.cnt || 0;
	const pendingDeposits = get("SELECT COUNT(*) AS cnt FROM deposits WHERE status = 'pending'")?.cnt || 0;
	const openTickets = get("SELECT COUNT(*) AS cnt FROM tickets WHERE status != 'closed'")?.cnt || 0;
	const userCount = get('SELECT COUNT(*) AS cnt FROM users')?.cnt || 0;

	return [
		'📊 <b>BÁO CÁO NHANH S88 SOCIAL MEDIA</b>',
		`• Hôm nay: <b>${todayOrders?.cnt || 0} đơn</b> • DT: <b>${fmtVnd(todayOrders?.rev)}</b> • Lãi ước tính: <b>${fmtVnd(
			todayOrders?.prof,
		)}</b>`,
		`• Tổng lũy kế: <b>${totalOrders?.cnt || 0} đơn</b> • DT: <b>${fmtVnd(totalOrders?.rev)}</b> • Lãi: <b>${fmtVnd(
			totalOrders?.prof,
		)}</b>`,
		`• Đơn đang chạy: <b>${activeOrders}</b>${awaitingCount > 0 ? ` (🚨 ${awaitingCount} chờ nạp vốn)` : ''}`,
		`• Cần xử lý: <b>${pendingDeposits}</b> nạp chờ duyệt • <b>${openTickets}</b> ticket mở`,
		`• Tổng thành viên: <b>${userCount}</b>`,
	].join('\n');
}

function handleFundingQueueCommand() {
	const groups = getAwaitingFundingSummary();
	if (groups.length === 0) {
		return '✅ <b>Tuyệt vời!</b> Hiện không có đơn hàng nào bị giữ chờ nạp vốn nguồn API.';
	}
	const lines = ['🚨 <b>ĐƠN ĐANG CHỜ NẠP VỐN NGUỒN API</b>'];
	groups.forEach((g) => {
		lines.push(
			`• <b>${escapeHtml(g.provider_name)}</b>: <b>${g.order_count} đơn</b> - cần nạp ~<b>${fmtVnd(
				g.total_cost,
			)}</b> (khách đã trả ${fmtVnd(g.total_charge)})`,
		);
	});
	lines.push('\n👉 Nạp xong vào web nguồn, S88 sẽ <b>tự đẩy chạy tiếp</b> ngay lập tức!');
	return lines.join('\n');
}

function handlePendingDepositsList() {
	const rows = all(
		`SELECT d.id, d.amount, d.bonus, d.bank_name, d.transfer_code, d.created_at, u.username
		 FROM deposits d
		 JOIN users u ON u.id = d.user_id
		 WHERE d.status = 'pending'
		 ORDER BY d.id ASC
		 LIMIT 15`,
	);
	if (rows.length === 0) {
		return '✅ <b>Hiện không có phiếu nạp nào đang chờ duyệt.</b>';
	}
	const lines = [`⏳ <b>PHIẾU NẠP ĐANG CHỜ DUYỆT (${rows.length})</b>`];
	rows.forEach((d) => {
		const bonusTxt = Number(d.bonus || 0) > 0 ? ` (+${fmtVnd(d.bonus)} KM)` : '';
		lines.push(
			`• <b>#${d.id}</b> - <b>@${escapeHtml(d.username)}</b>: <b>${fmtVnd(
				d.amount,
			)}</b>${bonusTxt} | ND: <code>${escapeHtml(d.transfer_code)}</code>`,
		);
	});
	lines.push('\n👉 Gõ <code>/duyet &lt;mã_phiếu&gt;</code> để cộng tiền ngay, hoặc <code>/tuchoi &lt;mã_phiếu&gt;</code>.');
	return lines.join('\n');
}

function handleHelpCommand() {
	return [
		'🤖 <b>TRỢ LÝ QUẢN TRỊ S88 SOCIAL MEDIA</b>',
		'Gõ hoặc bấm các lệnh bên dưới khi bạn cần kiểm tra:',
		'• /duyet - Xem phiếu nạp chờ duyệt (hoặc <code>/duyet 12</code> để duyệt nhanh)',
		'• /tuchoi 12 - Từ chối phiếu nạp #12 nếu chưa nhận được tiền',
		'• /sodu - Kiểm tra số dư trực tiếp các nguồn API',
		'• /baocao - Xem doanh thu, lợi nhuận & đơn hôm nay',
		'• /thieuvon - Xem đơn khách đang chờ nạp vốn nguồn',
		'• /traloi &lt;id&gt; &lt;nội dung&gt; - Trả lời trực tiếp phòng hỗ trợ thay AI',
		'• /backup - Tạo & gửi ngay file sao lưu <code>s88.sqlite</code>',
		'• /help - Hiện lại hướng dẫn này',
		'\n<i>Mọi cảnh báo số dư định kỳ đã tắt - bot chỉ chủ động báo khi có phiếu nạp, đơn mới, nguồn thiếu vốn lúc khách mua, chống bán lỗ hoặc backup hằng ngày.</i>',
	].join('\n');
}

async function processIncomingCommand(text) {
	const raw = String(text || '').trim();
	const clean = raw.toLowerCase();
	if (!clean) return;

	if (clean === '/duyet' || clean === 'duyệt' || clean === 'duyet') {
		await telegramService.sendTelegramMessage(handlePendingDepositsList());
		return;
	}
	const approveMatch = raw.match(/^\/duyet(?:@\w+)?\s+#?(\d+)\b/i);
	if (approveMatch) {
		const depId = Number(approveMatch[1]);
		try {
			const res = approvePendingDeposit({
				depositId: depId,
				adminUserId: null,
				sourceLabel: 'Admin duyệt nhanh qua Telegram',
				notifyTelegram: false,
			});
			await telegramService.sendTelegramMessage(
				`✅ <b>Đã duyệt phiếu nạp #${depId} thành công!</b>\n• Khách: <b>@${escapeHtml(
					res.user?.username || '',
				)}</b>\n• Đã cộng: <b>+${fmtVnd(res.totalCredit)}</b>\n• Số dư mới của khách: <b>${fmtVnd(
					res.balanceAfter,
				)}</b>`,
			);
		} catch (err) {
			await telegramService.sendTelegramMessage(`⚠️ ${escapeHtml(err.message)}`);
		}
		return;
	}
	const rejectMatch = raw.match(/^\/tuchoi(?:@\w+)?\s+#?(\d+)(?:\s+(.+))?$/i);
	if (rejectMatch) {
		const depId = Number(rejectMatch[1]);
		const reason = (rejectMatch[2] || '').trim() || 'Chưa nhận được giao dịch chuyển khoản';
		try {
			rejectPendingDeposit({ depositId: depId, adminUserId: null, note: reason });
			await telegramService.sendTelegramMessage(
				`❌ <b>Đã từ chối phiếu nạp #${depId}</b>\n• Lý do: <i>${escapeHtml(reason)}</i>`,
			);
		} catch (err) {
			await telegramService.sendTelegramMessage(`⚠️ ${escapeHtml(err.message)}`);
		}
		return;
	}

	const replyMatch = raw.match(/^\/traloi(?:@\w+)?\s+#?(\d+)\s+([\s\S]+)$/i);
	if (replyMatch) {
		const ticketId = Number(replyMatch[1]);
		const replyBody = replyMatch[2].trim();
		const tk = get(
			`SELECT t.id, t.subject, u.username FROM tickets t JOIN users u ON u.id = t.user_id WHERE t.id = ?`,
			[ticketId],
		);
		if (!tk) {
			await telegramService.sendTelegramMessage(`⚠️ Không tìm thấy phòng hỗ trợ <b>#${ticketId}</b>.`);
			return;
		}
		const adminUser = get("SELECT id FROM users WHERE role = 'admin' ORDER BY id ASC LIMIT 1");
		const senderId = adminUser ? adminUser.id : 1;
		run(
			`INSERT INTO ticket_messages (ticket_id, sender_id, sender_role, message, attachments) VALUES (?, ?, 'admin', ?, '[]')`,
			[ticketId, senderId, replyBody],
		);
		run(`UPDATE tickets SET status = 'answered', mode = 'staff', updated_at = datetime('now') WHERE id = ?`, [
			ticketId,
		]);
		await telegramService.sendTelegramMessage(
			`✅ <b>Đã gửi phản hồi vào Phòng #${ticketId} (@${escapeHtml(tk.username)}) thay AI!</b>\n<i>${escapeHtml(
				replyBody.slice(0, 220),
			)}</i>`,
		);
		return;
	}

	if (clean.startsWith('/sodu') || clean.startsWith('/balance') || clean === 'số dư' || clean === 'so du') {
		const reply = await handleBalanceCommand();
		await telegramService.sendTelegramMessage(reply);
		return;
	}
	if (clean.startsWith('/baocao') || clean.startsWith('/stats') || clean === 'báo cáo' || clean === 'bao cao') {
		await telegramService.sendTelegramMessage(handleStatsCommand());
		return;
	}
	if (clean.startsWith('/thieuvon') || clean.startsWith('/queue') || clean === 'thiếu vốn' || clean === 'thieu von') {
		await telegramService.sendTelegramMessage(handleFundingQueueCommand());
		return;
	}
	if (clean.startsWith('/backup') || clean === 'sao lưu' || clean === 'sao luu') {
		const res = await backupService.createBackup({ sendTelegram: true, reason: 'manual' });
		if (!res.telegram_sent) {
			await telegramService.sendTelegramMessage(`⚠️ ${escapeHtml(res.telegram_note || 'Không gửi được file backup.')}`);
		}
		return;
	}
	if (clean.startsWith('/help') || clean.startsWith('/menu') || clean.startsWith('/start')) {
		await telegramService.sendTelegramMessage(handleHelpCommand());
	}
}

async function pollOnce() {
	if (state.polling) return;
	const s = getAllSettings();
	const token = String(s.telegram_bot_token || '').trim();
	const adminChatId = String(s.telegram_chat_id || '').trim();
	if (!token || !adminChatId) return;

	state.polling = true;
	try {
		await registerBotCommands(token);
		const offsetParam = state.lastUpdateId > 0 ? `&offset=${state.lastUpdateId + 1}` : '';
		const url = `https://api.telegram.org/bot${token}/getUpdates?timeout=0&limit=20&allowed_updates=["message"]${offsetParam}`;
		const res = await fetch(url, {
			signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined,
		});
		const data = await res.json().catch(() => ({}));
		if (!res.ok || !data.ok || !Array.isArray(data.result)) return;

		// On very first boot poll, skip old historical backlog so bot doesn't replay old /start messages
		const isInitialSync = state.lastUpdateId === 0;
		for (let i = 0; i < data.result.length; i += 1) {
			const upd = data.result[i];
			if (Number(upd.update_id) > state.lastUpdateId) {
				state.lastUpdateId = Number(upd.update_id);
			}
			if (isInitialSync) continue;

			const msg = upd.message;
			if (!msg || !msg.text || !msg.chat) continue;
			// Strictly respond ONLY to Admin's private chat_id (ignore strangers & promo channel posts)
			if (String(msg.chat.id) !== adminChatId) continue;

			try {
				// eslint-disable-next-line no-await-in-loop
				await processIncomingCommand(msg.text);
			} catch (_cmdErr) {
				// never crash polling loop on a single command failure
			}
		}
	} catch (_err) {
		// transient network/DNS error - retry on next poll tick
	} finally {
		state.polling = false;
	}
}

function stopTelegramCommander() {
	if (state.timer) {
		clearInterval(state.timer);
		state.timer = null;
	}
}

function startTelegramCommander() {
	stopTelegramCommander();
	// Initial offset sync after 2s, then poll every 5s for instant command replies
	setTimeout(() => pollOnce(), 2000).unref();
	state.timer = setInterval(() => pollOnce(), 5000);
	if (typeof state.timer.unref === 'function') {
		state.timer.unref();
	}
}

module.exports = {
	startTelegramCommander,
	stopTelegramCommander,
	handleBalanceCommand,
	handleStatsCommand,
	handleFundingQueueCommand,
	handleHelpCommand,
};
