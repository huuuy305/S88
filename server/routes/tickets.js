const express = require('express');
const { all, get, run, execTransaction } = require('../db');
const { requireAuth } = require('../middleware/auth');
const telegramService = require('../services/telegramService');

const router = express.Router();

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

router.post('/', requireAuth, (req, res) => {
	try {
		const category = String(req.body.category || 'warranty').trim();
		const subject = String(req.body.subject || '').trim();
		const message = String(req.body.message || '').trim();
		const rawOrderId = req.body.order_id ? Number(req.body.order_id) : null;
		const orderId = Number.isInteger(rawOrderId) && rawOrderId > 0 ? rawOrderId : null;

		if (!subject || !message) {
			return res.status(400).json({ error: 'Vui lòng nhập tiêu đề và nội dung cần hỗ trợ.' });
		}

		const ticketId = execTransaction(() => {
			const tRes = run(
				`INSERT INTO tickets (user_id, order_id, category, subject, status)
				 VALUES (?, ?, ?, ?, 'open')`,
				[req.user.id, orderId, category, subject],
				{ skipSave: true },
			);
			run(
				`INSERT INTO ticket_messages (ticket_id, sender_id, sender_role, message)
				 VALUES (?, ?, ?, ?)`,
				[tRes.lastInsertRowid, req.user.id, req.user.role, message],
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
	);

	return res.json({ ticket, messages });
});

router.post('/:id/reply', requireAuth, (req, res) => {
	try {
		const ticketId = Number(req.params.id);
		const message = String(req.body.message || '').trim();
		if (!message) {
			return res.status(400).json({ error: 'Vui lòng nhập nội dung phản hồi.' });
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
		execTransaction(() => {
			run(
				`INSERT INTO ticket_messages (ticket_id, sender_id, sender_role, message)
				 VALUES (?, ?, ?, ?)`,
				[ticketId, req.user.id, req.user.role, message],
				{ skipSave: true },
			);
			run(`UPDATE tickets SET status = ?, updated_at = datetime('now') WHERE id = ?`, [
				nextStatus,
				ticketId,
			], { skipSave: true });
		});

		const messages = all(
			`SELECT m.*, u.username, u.full_name
			 FROM ticket_messages m JOIN users u ON u.id = m.sender_id
			 WHERE m.ticket_id = ? ORDER BY m.id ASC`,
			[ticketId],
		);
		const updatedTicket = get('SELECT * FROM tickets WHERE id = ?', [ticketId]);

		return res.json({ ticket: updatedTicket, messages });
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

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
	return res.json({ ticket: get('SELECT * FROM tickets WHERE id = ?', [ticketId]) });
});

module.exports = router;
