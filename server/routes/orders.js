const express = require('express');
const { all, get } = require('../db');
const { requireAuth, sanitizeUser } = require('../middleware/auth');
const {
	placeOrder,
	syncOrders,
	requestOrderRefill,
	requestOrderCancel,
	sanitizeOrderForCustomer,
} = require('../services/orderService');
const { orderLimiter } = require('../middleware/rateLimit');

const router = express.Router();

router.get('/', requireAuth, (req, res) => {
	const status = String(req.query.status || '').trim();
	const platform = String(req.query.platform || '').trim().toLowerCase();
	const search = String(req.query.q || '').trim().toLowerCase();

	const clauses = ['user_id = ?'];
	const params = [req.user.id];

	if (status && status !== 'all') {
		clauses.push('LOWER(status) = LOWER(?)');
		params.push(status);
	}
	if (platform && platform !== 'all') {
		clauses.push('platform = ?');
		params.push(platform);
	}
	if (search) {
		clauses.push('(CAST(id AS TEXT) LIKE ? OR LOWER(link) LIKE ? OR LOWER(service_name) LIKE ?)');
		const like = `%${search}%`;
		params.push(like, like, like);
	}

	const orders = all(
		`SELECT * FROM orders WHERE ${clauses.join(' AND ')} ORDER BY id DESC LIMIT 200`,
		params,
	).map(sanitizeOrderForCustomer);
	const counts = all(
		'SELECT status, COUNT(*) AS count FROM orders WHERE user_id = ? GROUP BY status',
		[req.user.id],
	);

	return res.json({ orders, counts });
});

router.post('/', requireAuth, orderLimiter, async (req, res) => {
	try {
		const {
			service_id,
			provider_service_id,
			link,
			quantity,
			comments,
			note,
			voucher_code,
			drip_runs,
			drip_interval,
		} = req.body;
		const order = await placeOrder({
			userId: req.user.id,
			serviceId: service_id,
			providerServiceId: provider_service_id,
			link,
			quantity,
			comments,
			note,
			voucherCode: voucher_code,
			dripRuns: drip_runs,
			dripInterval: drip_interval,
		});
		const updatedUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
		return res.status(201).json({
			order: sanitizeOrderForCustomer(order),
			user: sanitizeUser(updatedUser),
			message: `Tạo đơn hàng #${order.id} thành công!`,
		});
	} catch (err) {
		return res.status(err.status || 500).json({ error: err.message || 'Lỗi tạo đơn hàng.' });
	}
});

router.post('/mass', requireAuth, orderLimiter, async (req, res) => {
	try {
		const lines = Array.isArray(req.body.items) ? req.body.items : [];
		if (lines.length === 0) {
			return res.status(400).json({ error: 'Vui lòng nhập ít nhất 1 dòng đơn hàng.' });
		}
		if (lines.length > 50) {
			return res.status(400).json({ error: 'Tối đa 50 đơn hàng trong một lần đặt hàng loạt.' });
		}

		const results = [];
		let successCount = 0;
		for (let i = 0; i < lines.length; i += 1) {
			const item = lines[i];
			try {
				// eslint-disable-next-line no-await-in-loop
				const order = await placeOrder({
					userId: req.user.id,
					serviceId: item.service_id,
					providerServiceId: item.provider_service_id,
					link: item.link,
					quantity: item.quantity,
					note: item.note || 'Mass order',
				});
				successCount += 1;
				results.push({ line: i + 1, ok: true, order_id: order.id, charge: order.charge });
			} catch (err) {
				results.push({ line: i + 1, ok: false, error: err.message });
			}
		}

		const updatedUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
		return res.json({
			success_count: successCount,
			failed_count: lines.length - successCount,
			results,
			user: sanitizeUser(updatedUser),
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

router.post('/:id/sync', requireAuth, async (req, res) => {
	try {
		const order = get('SELECT * FROM orders WHERE id = ? AND user_id = ?', [
			Number(req.params.id),
			req.user.id,
		]);
		if (!order) {
			return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
		}
		const [updated] = await syncOrders([order]);
		return res.json({ order: sanitizeOrderForCustomer(updated || order) });
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

router.post('/sync-mine', requireAuth, async (req, res) => {
	try {
		const activeOrders = all(
			`SELECT * FROM orders
			 WHERE user_id = ? AND status NOT IN ('Completed', 'Canceled', 'Partial')
			 ORDER BY id DESC LIMIT 100`,
			[req.user.id],
		);
		const updated = await syncOrders(activeOrders);
		return res.json({ updated_count: updated.length });
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

router.post('/:id/refill', requireAuth, async (req, res) => {
	try {
		const order = get('SELECT * FROM orders WHERE id = ? AND user_id = ?', [
			Number(req.params.id),
			req.user.id,
		]);
		if (!order) {
			return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
		}
		const refillResult = await requestOrderRefill(order);
		const refreshed = get('SELECT * FROM orders WHERE id = ?', [order.id]);
		return res.json({
			order: sanitizeOrderForCustomer(refreshed),
			refill: refillResult,
			message: 'Đã gửi yêu cầu bảo hành (Refill) thành công!',
		});
	} catch (err) {
		return res.status(err.status || 500).json({ error: err.message });
	}
});

router.post('/:id/cancel', requireAuth, async (req, res) => {
	try {
		const order = get('SELECT * FROM orders WHERE id = ? AND user_id = ?', [
			Number(req.params.id),
			req.user.id,
		]);
		if (!order) {
			return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });
		}
		const cancelResult = await requestOrderCancel(order);
		const refreshed = get('SELECT * FROM orders WHERE id = ?', [order.id]);
		const updatedUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
		return res.json({
			order: sanitizeOrderForCustomer(refreshed),
			user: sanitizeUser(updatedUser),
			canceled_immediately: cancelResult.canceled_immediately,
			message: cancelResult.message,
		});
	} catch (err) {
		return res.status(err.status || 400).json({ error: err.message });
	}
});

module.exports = router;
