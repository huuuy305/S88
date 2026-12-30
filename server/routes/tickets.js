const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const { all, get, run, execTransaction } = require('../db');
const { requireAuth } = require('../middleware/auth');
const telegramService = require('../services/telegramService');
const supportAiService = require('../services/supportAiService');

const router = express.Router();

const UPLOAD_DIR = path.join(__dirname, '..', 'data', 'uploads', 'tickets');
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB max per file
const MAX_ATTACHMENTS_PER_MSG = 4;

const ALLOWED_EXT_MAP = {
	jpg: { mime: 'image/jpeg', is_image: true },
	jpeg: { mime: 'image/jpeg', is_image: true },
	png: { mime: 'image/png', is_image: true },
	webp: { mime: 'image/webp', is_image: true },
	gif: { mime: 'image/gif', is_image: true },
	pdf: { mime: 'application/pdf', is_image: false },
	txt: { mime: 'text/plain; charset=utf-8', is_image: false },
	csv: { mime: 'text/csv; charset=utf-8', is_image: false },
	xlsx: {
		mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
		is_image: false,
	},
	xls: { mime: 'application/vnd.ms-excel', is_image: false },
	doc: { mime: 'application/msword', is_image: false },
	docx: {
		mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
		is_image: false,
	},
	zip: { mime: 'application/zip', is_image: false },
};

const STORED_NAME_RE = /^tk_[a-f0-9]{24}\.(jpg|jpeg|png|webp|gif|pdf|txt|csv|xlsx|xls|doc|docx|zip)$/;

function ensureUploadDir() {
	if (!fs.existsSync(UPLOAD_DIR)) {
		fs.mkdirSync(UPLOAD_DIR, { recursive: true });
	}
}

function parseAttachments(raw) {
	if (!raw) return [];
	if (Array.isArray(raw)) return raw;
	try {
		const parsed = JSON.parse(String(raw));
		return Array.isArray(parsed) ? parsed : [];
	} catch (_) {
		return [];
	}
}

function sanitizeIncomingAttachments(rawList) {
	if (!Array.isArray(rawList)) return [];
	const out = [];
	for (let i = 0; i < rawList.length && out.length < MAX_ATTACHMENTS_PER_MSG; i += 1) {
		const item = rawList[i];
		if (!item || typeof item !== 'object') continue;
		const url = String(item.url || '').trim();
		const m = url.match(/^\/api\/tickets\/attachment\/(tk_[a-f0-9]{24}\.(jpg|jpeg|png|webp|gif|pdf|txt|csv|xlsx|xls|doc|docx|zip))$/);
		if (!m) continue;
		const ext = m[2].toLowerCase();
		const meta = ALLOWED_EXT_MAP[ext];
		if (!meta) continue;
		out.push({
			url,
			name: String(item.name || m[1]).replace(/[\\/\r\n<>"]/g, '_').slice(0, 120),
			mime: meta.mime,
			size: Math.max(0, Math.min(MAX_UPLOAD_BYTES, Number(item.size || 0))),
			is_image: meta.is_image,
		});
	}
	return out;
}

function mapMessageRow(m) {
	return {
		...m,
		attachments: parseAttachments(m.attachments),
	};
}

// 1. Safe file/image upload endpoint (max 5 MB, strict allowlist)
router.post('/upload', requireAuth, express.json({ limit: '8mb' }), (req, res) => {
	try {
		const originalName = String(req.body.fileName || '').trim();
		const rawData = String(req.body.dataBase64 || '').trim();
		if (!originalName || !rawData) {
			return res.status(400).json({ error: 'Thiếu dữ liệu file tải lên.' });
		}

		const extMatch = originalName.toLowerCase().match(/\.([a-z0-9]{2,5})$/);
		const ext = extMatch ? extMatch[1] : '';
		const meta = ALLOWED_EXT_MAP[ext];
		if (!meta) {
			return res.status(400).json({
				error: 'Định dạng không được hỗ trợ. Chỉ nhận ảnh (JPG, PNG, WEBP, GIF) hoặc file (PDF, TXT, CSV, XLSX, DOCX, ZIP).',
			});
		}

		const base64Clean = rawData.includes(',') ? rawData.split(',').pop() : rawData;
		const buffer = Buffer.from(base64Clean, 'base64');
		if (!buffer || buffer.length === 0) {
			return res.status(400).json({ error: 'File tải lên trống hoặc không hợp lệ.' });
		}
		if (buffer.length > MAX_UPLOAD_BYTES) {
			return res.status(413).json({
				error: 'Dung lượng file vượt quá giới hạn tối đa 5 MB.',
			});
		}

		ensureUploadDir();
		const storedName = `tk_${crypto.randomBytes(12).toString('hex')}.${ext}`;
		fs.writeFileSync(path.join(UPLOAD_DIR, storedName), buffer);

		const safeName = originalName.replace(/[\\/\r\n<>"]/g, '_').slice(0, 120);
		return res.status(201).json({
			attachment: {
				url: `/api/tickets/attachment/${storedName}`,
				name: safeName,
				mime: meta.mime,
				size: buffer.length,
				is_image: meta.is_image,
			},
		});
	} catch (err) {
		return res.status(500).json({ error: err.message || 'Lỗi tải file đính kèm.' });
	}
});

// 2. Serve stored ticket attachment safely
router.get('/attachment/:storedName', (req, res) => {
	const storedName = String(req.params.storedName || '').trim();
	const m = storedName.match(STORED_NAME_RE);
	if (!m) {
		return res.status(404).json({ error: 'Không tìm thấy file đính kèm.' });
	}
	const filePath = path.join(UPLOAD_DIR, storedName);
	if (!fs.existsSync(filePath)) {
		return res.status(404).json({ error: 'File đính kèm không tồn tại.' });
	}
	const ext = m[1].toLowerCase();
	const meta = ALLOWED_EXT_MAP[ext];
	res.setHeader('X-Content-Type-Options', 'nosniff');
	res.setHeader('Cache-Control', 'private, max-age=86400');
	res.setHeader('Content-Type', meta ? meta.mime : 'application/octet-stream');
	if (!meta || !meta.is_image) {
		res.setHeader('Content-Disposition', `attachment; filename="${storedName}"`);
	} else {
		res.setHeader('Content-Disposition', 'inline');
	}
	return res.sendFile(filePath);
});

// 3. AI Support Assistant endpoint
router.post('/ai-chat', requireAuth, async (req, res) => {
	try {
		const message = String(req.body.message || '').trim();
		if (!message) {
			return res.status(400).json({ error: 'Vui lòng nhập câu hỏi cần hỗ trợ.' });
		}
		if (message.length > 1500) {
			return res.status(400).json({ error: 'Nội dung câu hỏi quá dài (tối đa 1.500 ký tự).' });
		}
		const history = Array.isArray(req.body.history) ? req.body.history.slice(-8) : [];
		const result = await supportAiService.generateSupportReply({
			user: req.user,
			message,
			history,
		});
		return res.json(result);
	} catch (err) {
		return res.status(500).json({ error: err.message || 'Lỗi xử lý Trợ lý AI.' });
	}
});

// 4. 1-Click Live Staff Handoff from AI chat (notifies Admin via Telegram immediately)
router.post('/handoff', requireAuth, (req, res) => {
	try {
		const category = String(req.body.category || 'other').trim();
		const rawOrderId = req.body.order_id ? Number(req.body.order_id) : null;
		const orderId = Number.isInteger(rawOrderId) && rawOrderId > 0 ? rawOrderId : null;
		const summary = String(req.body.summary || '').trim();
		const history = Array.isArray(req.body.history) ? req.body.history.slice(-6) : [];
		const attachments = sanitizeIncomingAttachments(req.body.attachments);

		let subject = String(req.body.subject || '').trim();
		if (!subject) {
			const lastUser = [...history].reverse().find((h) => h && h.role === 'user' && h.text);
			subject = lastUser
				? `Hỗ trợ trực tiếp: ${String(lastUser.text).slice(0, 64)}`
				: 'Yêu cầu nhân viên hỗ trợ trực tiếp';
		}

		let openingMessage = summary;
		if (!openingMessage) {
			const userLines = history
				.filter((h) => h && h.role === 'user' && String(h.text || '').trim())
				.map((h) => `- ${String(h.text).trim().slice(0, 260)}`);
			openingMessage =
				userLines.length > 0
					? `Khách hàng yêu cầu nhân viên CSKH vào hỗ trợ trực tiếp (chuyển từ Trợ lý AI).\n\nTóm tắt câu hỏi:\n${userLines.join('\n')}`
					: 'Khách hàng yêu cầu nhân viên CSKH vào hỗ trợ trực tiếp.';
		}

		const ticketId = execTransaction(() => {
			const tRes = run(
				`INSERT INTO tickets (user_id, order_id, category, subject, status, mode)
				 VALUES (?, ?, ?, ?, 'open', 'waiting_staff')`,
				[req.user.id, orderId, category, subject],
				{ skipSave: true },
			);
			run(
				`INSERT INTO ticket_messages (ticket_id, sender_id, sender_role, message, attachments)
				 VALUES (?, ?, ?, ?, ?)`,
				[
					tRes.lastInsertRowid,
					req.user.id,
					req.user.role,
					openingMessage,
					JSON.stringify(attachments),
				],
				{ skipSave: true },
			);
			return tRes.lastInsertRowid;
		});

		const ticket = get(
			`SELECT t.*, u.username, u.full_name
			 FROM tickets t JOIN users u ON u.id = t.user_id
			 WHERE t.id = ?`,
			[ticketId],
		);
		const messages = all(
			`SELECT m.*, u.username, u.full_name
			 FROM ticket_messages m JOIN users u ON u.id = m.sender_id
			 WHERE m.ticket_id = ? ORDER BY m.id ASC`,
			[ticketId],
		).map(mapMessageRow);

		telegramService.notifyStaffHandoff({
			ticketId,
			username: req.user.username,
			subject,
			orderId,
			preview: summary || openingMessage,
		});

		return res.status(201).json({
			ticket,
			messages,
			message: `Đã tạo phòng hỗ trợ #${ticketId} và thông báo tới nhân viên S88!`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

// 5. List tickets
router.get('/', requireAuth, (req, res) => {
	const isStaff = ['admin', 'support'].includes(req.user.role) && req.query.all === '1';
	const tickets = isStaff
		? all(
				`SELECT t.*, u.username, u.full_name,
				        (SELECT COUNT(*) FROM ticket_messages m WHERE m.ticket_id = t.id) AS message_count
				 FROM tickets t
				 JOIN users u ON u.id = t.user_id
				 ORDER BY CASE WHEN t.status = 'open' THEN 0 WHEN t.status = 'answered' THEN 1 ELSE 2 END, t.updated_at DESC
				 LIMIT 150`,
		  )
		: all(
				`SELECT t.*,
				        (SELECT COUNT(*) FROM ticket_messages m WHERE m.ticket_id = t.id) AS message_count
				 FROM tickets t
				 WHERE t.user_id = ?
				 ORDER BY t.updated_at DESC
				 LIMIT 100`,
				[req.user.id],
		  );

	return res.json({ tickets });
});

// 6. Create ticket (supports attachments)
router.post('/', requireAuth, (req, res) => {
	try {
		const category = String(req.body.category || 'warranty').trim();
		const subject = String(req.body.subject || '').trim();
		const message = String(req.body.message || '').trim();
		const attachments = sanitizeIncomingAttachments(req.body.attachments);
		const rawOrderId = req.body.order_id ? Number(req.body.order_id) : null;
		const orderId = Number.isInteger(rawOrderId) && rawOrderId > 0 ? rawOrderId : null;

		if (!subject || (!message && attachments.length === 0)) {
			return res
				.status(400)
				.json({ error: 'Vui lòng nhập tiêu đề và nội dung (hoặc đính kèm file).' });
		}

		const ticketId = execTransaction(() => {
			const tRes = run(
				`INSERT INTO tickets (user_id, order_id, category, subject, status, mode)
				 VALUES (?, ?, ?, ?, 'open', 'staff')`,
				[req.user.id, orderId, category, subject],
				{ skipSave: true },
			);
			run(
				`INSERT INTO ticket_messages (ticket_id, sender_id, sender_role, message, attachments)
				 VALUES (?, ?, ?, ?, ?)`,
				[
					tRes.lastInsertRowid,
					req.user.id,
					req.user.role,
					message,
					JSON.stringify(attachments),
				],
				{ skipSave: true },
			);
			return tRes.lastInsertRowid;
		});

		const ticket = get('SELECT * FROM tickets WHERE id = ?', [ticketId]);
		telegramService.notifyTicket({
			ticketId,
			username: req.user.username,
			subject,
			orderId,
		});
		return res.status(201).json({ ticket, message: `Đã gửi phiếu hỗ trợ #${ticketId}!` });
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

// 7. Get single ticket & messages
router.get('/:id', requireAuth, (req, res) => {
	const ticketId = Number(req.params.id);
	const ticket = get(
		`SELECT t.*, u.username, u.full_name
		 FROM tickets t JOIN users u ON u.id = t.user_id
		 WHERE t.id = ?`,
		[ticketId],
	);
	if (!ticket) {
		return res.status(404).json({ error: 'Không tìm thấy phiếu hỗ trợ.' });
	}
	if (!['admin', 'support'].includes(req.user.role) && ticket.user_id !== req.user.id) {
		return res.status(403).json({ error: 'Bạn không có quyền xem phiếu này.' });
	}

	const messages = all(
		`SELECT m.*, u.username, u.full_name
		 FROM ticket_messages m
		 JOIN users u ON u.id = m.sender_id
		 WHERE m.ticket_id = ?
		 ORDER BY m.id ASC`,
		[ticketId],
	).map(mapMessageRow);

	return res.json({ ticket, messages });
});

// 8. Staff takeover room from AI
router.patch('/:id/takeover', requireAuth, (req, res) => {
	const isStaff = ['admin', 'support'].includes(req.user.role);
	if (!isStaff) {
		return res.status(403).json({ error: 'Chỉ nhân viên CSKH mới có quyền tiếp nhận phòng.' });
	}
	const ticketId = Number(req.params.id);
	const ticket = get('SELECT * FROM tickets WHERE id = ?', [ticketId]);
	if (!ticket) {
		return res.status(404).json({ error: 'Không tìm thấy phòng hỗ trợ.' });
	}
	const greeting = String(req.body?.message || '').trim();

	execTransaction(() => {
		run(
			`UPDATE tickets SET mode = 'staff', updated_at = datetime('now') WHERE id = ?`,
			[ticketId],
			{ skipSave: true },
		);
		if (greeting) {
			run(
				`INSERT INTO ticket_messages (ticket_id, sender_id, sender_role, message, attachments)
				 VALUES (?, ?, 'admin', ?, '[]')`,
				[ticketId, req.user.id, greeting],
				{ skipSave: true },
			);
			run(`UPDATE tickets SET status = 'answered' WHERE id = ?`, [ticketId], {
				skipSave: true,
			});
		}
	});

	const updatedTicket = get(
		`SELECT t.*, u.username, u.full_name
		 FROM tickets t JOIN users u ON u.id = t.user_id
		 WHERE t.id = ?`,
		[ticketId],
	);
	const messages = all(
		`SELECT m.*, u.username, u.full_name
		 FROM ticket_messages m JOIN users u ON u.id = m.sender_id
		 WHERE m.ticket_id = ? ORDER BY m.id ASC`,
		[ticketId],
	).map(mapMessageRow);

	return res.json({ ticket: updatedTicket, messages });
});

// 9. Reply to ticket (supports attachments + Telegram notification)
router.post('/:id/reply', requireAuth, (req, res) => {
	try {
		const ticketId = Number(req.params.id);
		const message = String(req.body.message || '').trim();
		const attachments = sanitizeIncomingAttachments(req.body.attachments);
		if (!message && attachments.length === 0) {
			return res.status(400).json({ error: 'Vui lòng nhập nội dung hoặc đính kèm file.' });
		}

		const ticket = get('SELECT * FROM tickets WHERE id = ?', [ticketId]);
		if (!ticket) {
			return res.status(404).json({ error: 'Không tìm thấy phiếu hỗ trợ.' });
		}
		const isStaff = ['admin', 'support'].includes(req.user.role);
		if (!isStaff && ticket.user_id !== req.user.id) {
			return res.status(403).json({ error: 'Không có quyền phản hồi phiếu này.' });
		}

		const nextStatus = isStaff ? 'answered' : 'open';
		const nextMode = isStaff ? 'staff' : ticket.mode || 'staff';
		execTransaction(() => {
			run(
				`INSERT INTO ticket_messages (ticket_id, sender_id, sender_role, message, attachments)
				 VALUES (?, ?, ?, ?, ?)`,
				[ticketId, req.user.id, req.user.role, message, JSON.stringify(attachments)],
				{ skipSave: true },
			);
			run(
				`UPDATE tickets SET status = ?, mode = ?, updated_at = datetime('now') WHERE id = ?`,
				[nextStatus, nextMode, ticketId],
				{ skipSave: true },
			);
		});

		if (!isStaff) {
			telegramService.notifyTicketCustomerMessage({
				ticketId,
				username: req.user.username,
				subject: ticket.subject,
				preview: message,
				hasAttachments: attachments.length > 0,
			});
		}

		const messages = all(
			`SELECT m.*, u.username, u.full_name
			 FROM ticket_messages m JOIN users u ON u.id = m.sender_id
			 WHERE m.ticket_id = ? ORDER BY m.id ASC`,
			[ticketId],
		).map(mapMessageRow);
		const updatedTicket = get(
			`SELECT t.*, u.username, u.full_name
			 FROM tickets t JOIN users u ON u.id = t.user_id
			 WHERE t.id = ?`,
			[ticketId],
		);

		return res.json({ ticket: updatedTicket, messages });
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

// 10. Close / reopen ticket
router.patch('/:id/status', requireAuth, (req, res) => {
	const ticketId = Number(req.params.id);
	const status = String(req.body.status || 'closed').trim().toLowerCase();
	const isStaff = ['admin', 'support'].includes(req.user.role);
	const allowed = isStaff ? ['open', 'answered', 'closed'] : ['open', 'closed'];
	if (!allowed.includes(status)) {
		return res.status(400).json({ error: 'Trạng thái phiếu hỗ trợ không hợp lệ.' });
	}
	const ticket = get('SELECT * FROM tickets WHERE id = ?', [ticketId]);
	if (!ticket) return res.status(404).json({ error: 'Không tìm thấy phiếu hỗ trợ.' });
	if (!isStaff && ticket.user_id !== req.user.id) {
		return res.status(403).json({ error: 'Không có quyền cập nhật.' });
	}
	run(`UPDATE tickets SET status = ?, updated_at = datetime('now') WHERE id = ?`, [
		status,
		ticketId,
	]);
	const updated = get(
		`SELECT t.*, u.username, u.full_name
		 FROM tickets t JOIN users u ON u.id = t.user_id
		 WHERE t.id = ?`,
		[ticketId],
	);
	return res.json({ ticket: updated });
});

module.exports = router;
