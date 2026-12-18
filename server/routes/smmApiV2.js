const express = require('express');
const { all, get, run, execTransaction } = require('../db');
const { getEffectiveRate, getTierConfigMap } = require('../middleware/auth');
const { placeOrder, syncOrders, requestOrderRefill, requestOrderCancel } = require('../services/orderService');
const { applyWalletDelta } = require('../services/walletService');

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
				service: s.id,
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
				(Number.isInteger(numericSvcId) && numericSvcId > 0
					? get('SELECT * FROM services WHERE id = ? AND is_active = 1', [numericSvcId])
					: null) ||
				get('SELECT * FROM services WHERE provider_service_id = ? AND is_active = 1', [svcParam]);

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

		if (action === 'cancel') {
			const rawList = String(payload.orders || payload.order || '');
			const ids = rawList
				.split(',')
				.map((x) => Number(x.trim()))
				.filter((n) => Number.isInteger(n) && n > 0)
				.slice(0, 50);
			if (ids.length === 0) {
				return res.status(400).json({ error: 'Incorrect order ID' });
			}
			const results = [];
			for (let i = 0; i < ids.length; i += 1) {
				const oid = ids[i];
				const order = get('SELECT * FROM orders WHERE id = ? AND user_id = ?', [oid, user.id]);
				if (!order) {
					results.push({ order: oid, cancel: { error: 'Incorrect order ID' } });
				} else {
					try {
						// eslint-disable-next-line no-await-in-loop
						await requestOrderCancel(order);
						results.push({ order: oid, cancel: 1 });
					} catch (cancelErr) {
						results.push({ order: oid, cancel: { error: cancelErr.message } });
					}
				}
			}
			return res.json(results);
		}

		// ==================== DIGITAL RESOURCE STORE API (TOOL / RESELLER) ====================
		if (action === 'resource_products') {
			const rows = all(
				`SELECT p.id, p.category, p.name, p.country, p.warranty, p.format_hint, p.price,
				        (SELECT COUNT(*) FROM resource_stock_items s WHERE s.product_id = p.id AND s.status = 'available') AS stock
				 FROM resource_products p
				 WHERE p.is_active = 1
				 ORDER BY p.sort_order ASC, p.id ASC`,
			);
			return res.json(
				rows.map((p) => ({
					product_id: p.id,
					category: p.category,
					name: p.name,
					country: p.country,
					warranty: p.warranty,
					format: p.format_hint,
					price: getEffectiveRate(p.price, user.tier),
					stock: Number(p.stock || 0),
					currency: 'VND',
				})),
			);
		}

		if (action === 'buy_resource') {
			const productId = Number(payload.product_id);
			const quantity = Number(payload.quantity || 1);
			if (!Number.isInteger(productId) || productId <= 0) {
				return res.status(400).json({ error: 'Invalid product_id' });
			}
			if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 500) {
				return res.status(400).json({ error: 'Quantity must be between 1 and 500' });
			}
			const product = get('SELECT * FROM resource_products WHERE id = ? AND is_active = 1', [
				productId,
			]);
			if (!product) return res.status(404).json({ error: 'Product not found' });

			const tierMap = getTierConfigMap();
			const discountPercent = (tierMap[user.tier] || tierMap.member).discountPercent;
			const unitPrice = getEffectiveRate(product.price, user.tier);
			const totalPrice = unitPrice * quantity;

			const purchase = execTransaction(() => {
				const stockRows = all(
					`SELECT id, content FROM resource_stock_items
					 WHERE product_id = ? AND status = 'available'
					 ORDER BY id ASC LIMIT ?`,
					[productId, quantity],
				);
				if (stockRows.length < quantity) {
					throw Object.assign(
						new Error(`Not enough stock (available: ${stockRows.length})`),
						{ status: 400 },
					);
				}
				const orderCode = `RESAPI-${Date.now().toString().slice(-6)}-${Math.floor(
					100 + Math.random() * 899,
				)}`;
				applyWalletDelta({
					userId: user.id,
					type: 'resource',
					delta: -totalPrice,
					spentDelta: totalPrice,
					description: `API V2 mua tài nguyên ${orderCode} - ${product.name} (SL: ${quantity})`,
					refId: orderCode,
					inTransaction: true,
				});
				const orderRes = run(
					`INSERT INTO resource_orders (order_code, user_id, product_id, product_name, category, quantity, unit_price, total_price, discount_percent, status)
					 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed')`,
					[
						orderCode,
						user.id,
						product.id,
						product.name,
						product.category,
						quantity,
						unitPrice,
						totalPrice,
						discountPercent,
					],
					{ skipSave: true },
				);
				const orderId = orderRes.lastInsertRowid;
				stockRows.forEach((row) => {
					run(
						`UPDATE resource_stock_items SET status = 'sold', order_id = ?, sold_at = datetime('now') WHERE id = ?`,
						[orderId, row.id],
						{ skipSave: true },
					);
				});
				run(
					`UPDATE resource_products SET sold_count = sold_count + ?, updated_at = datetime('now') WHERE id = ?`,
					[quantity, product.id],
					{ skipSave: true },
				);
				return { orderCode, orderId, items: stockRows.map((r) => r.content) };
			});

			return res.json({
				ok: true,
				order_id: purchase.orderId,
				order_code: purchase.orderCode,
				product_id: product.id,
				quantity,
				unit_price: unitPrice,
				total_price: totalPrice,
				currency: 'VND',
				items: purchase.items,
			});
		}

		if (action === 'resource_order') {
			const orderCode = String(payload.order_code || '').trim();
			const order = get('SELECT * FROM resource_orders WHERE order_code = ? AND user_id = ?', [
				orderCode,
				user.id,
			]);
			if (!order) return res.status(404).json({ error: 'Resource order not found' });
			const items = all(
				'SELECT content FROM resource_stock_items WHERE order_id = ? ORDER BY id ASC',
				[order.id],
			).map((r) => r.content);
			return res.json({
				order_code: order.order_code,
				product_name: order.product_name,
				quantity: order.quantity,
				total_price: order.total_price,
				status: order.status,
				items,
			});
		}

		return res.status(400).json({ error: 'Incorrect request action' });
	} catch (err) {
		return res.status(err.status || 400).json({ error: err.message });
	}
}

router.post('/', handleApiV2);
router.get('/', handleApiV2);

module.exports = router;
