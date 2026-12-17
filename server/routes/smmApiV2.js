const express = require('express');
const { all, get } = require('../db');
const { getEffectiveRate } = require('../middleware/auth');
const { placeOrder, syncOrders, requestOrderRefill } = require('../services/orderService');

const router = express.Router();

/**
 * Standard SMM Panel V2 Reseller API endpoint (100% compatible with smm.baostar.net/api/v2).
 * Supports both POST (JSON / urlencoded) and GET.
 */
async function handleApiV2(req, res) {
	const payload = req.method === 'GET' ? req.query : { ...req.query, ...req.body };
	const apiKey = String(payload.key || '').trim();
	const action = String(payload.action || '')
		.trim()
		.toLowerCase();

	if (!apiKey) {
		return res.status(401).json({ error: 'Invalid API key' });
	}
	const user = get('SELECT * FROM users WHERE api_key = ? AND is_active = 1', [apiKey]);
	if (!user) {
		return res.status(401).json({ error: 'Invalid API key' });
	}

	try {
		if (action === 'services') {
			const rows = all('SELECT * FROM services WHERE is_active = 1 ORDER BY sort_order ASC, id ASC');
			const list = rows.map((s) => ({
				service: Number(s.provider_service_id) || s.id,
				name: s.name,
				type: s.type || 'Default',
				category: s.category,
				rate: String(getEffectiveRate(s.sell_rate, user.tier)),
				min: String(s.min_qty),
				max: String(s.max_qty),
				refill: !!s.refill,
				cancel: !!s.cancel,
			}));
			return res.json(list);
		}

		if (action === 'balance') {
			return res.json({
				balance: String(Math.round(Number(user.balance))),
				currency: 'VND',
			});
		}

		if (action === 'add') {
			const svcParam = String(payload.service || '').trim();
			const numericSvcId = Number(svcParam);
			const svcRow =
				get('SELECT * FROM services WHERE provider_service_id = ? AND is_active = 1', [svcParam]) ||
				(Number.isInteger(numericSvcId) && numericSvcId > 0
					? get('SELECT * FROM services WHERE id = ? AND is_active = 1', [numericSvcId])
					: null);

			if (!svcRow) {
				return res.status(400).json({ error: 'Incorrect service ID' });
			}

			const order = await placeOrder({
				userId: user.id,
				serviceId: svcRow.id,
				link: payload.link,
				quantity: payload.quantity,
				comments: payload.comments || '',
				note: 'API V2 Order',
			});
			return res.json({ order: order.id });
		}

		if (action === 'status') {
			if (payload.orders) {
				const ids = String(payload.orders)
					.split(',')
					.map((x) => Number(x.trim()))
					.filter((n) => Number.isInteger(n) && n > 0)
					.slice(0, 100);
				const out = {};
				const rows = ids.length
					? all(
							`SELECT * FROM orders WHERE user_id = ? AND id IN (${ids.map(() => '?').join(',')})`,
							[user.id, ...ids],
					  )
					: [];
				const rowById = {};
				rows.forEach((r) => {
					rowById[r.id] = r;
				});
				ids.forEach((id) => {
					const o = rowById[id];
					if (!o) {
						out[id] = { error: 'Incorrect order ID' };
					} else {
						out[id] = {
							charge: String(o.charge),
							start_count: String(o.start_count),
							status: o.status,
							remains: String(o.remains),
							currency: 'VND',
						};
					}
				});
				return res.json(out);
			}

			const orderId = Number(payload.order);
			const order = get('SELECT * FROM orders WHERE id = ? AND user_id = ?', [orderId, user.id]);
			if (!order) {
				return res.status(404).json({ error: 'Incorrect order ID' });
			}
			const [synced] = await syncOrders([order]);
			const o = synced || order;
			return res.json({
				charge: String(o.charge),
				start_count: String(o.start_count),
				status: o.status,
				remains: String(o.remains),
				currency: 'VND',
			});
		}

		if (action === 'refill') {
			const orderId = Number(payload.order);
			const order = get('SELECT * FROM orders WHERE id = ? AND user_id = ?', [orderId, user.id]);
			if (!order) {
				return res.status(404).json({ error: 'Incorrect order ID' });
			}
			const result = await requestOrderRefill(order);
			return res.json({ refill: result.refill });
		}

		if (action === 'refill_status') {
			const refillId = String(payload.refill || '').trim();
			const order = get('SELECT * FROM orders WHERE refill_id = ? AND user_id = ?', [
				refillId,
				user.id,
			]);
			if (!order) {
				return res.status(404).json({ error: 'Incorrect refill ID' });
			}
			return res.json({ status: order.refill_status || 'Completed' });
		}

		return res.status(400).json({ error: 'Incorrect request action' });
	} catch (err) {
		return res.status(err.status || 400).json({ error: err.message });
	}
}

router.post('/', handleApiV2);
router.get('/', handleApiV2);

module.exports = router;
