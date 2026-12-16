const { get, all, run, execTransaction, getAllSettings } = require('../db');
const { getEffectiveRate } = require('../middleware/auth');
const baostarClient = require('./baostarClient');

/**
 * Place a single SMM order for a user, handling atomic balance deduction,
 * calling Baostar API V2 in live mode (or simulating in demo mode),
 * and automatically refunding if provider rejects the order.
 */
async function placeOrder({ userId, serviceId, providerServiceId, link, quantity, comments = '', note = '' }) {
	const qty = Number(quantity);
	if (!Number.isInteger(qty) || qty <= 0) {
		throw Object.assign(new Error('Số lượng phải là số nguyên dương.'), { status: 400 });
	}
	const cleanLink = String(link || '').trim();
	if (!cleanLink || cleanLink.length < 4) {
		throw Object.assign(new Error('Vui lòng nhập đường dẫn (Link) hoặc UID hợp lệ.'), { status: 400 });
	}

	const service = serviceId
		? get('SELECT * FROM services WHERE id = ? AND is_active = 1', [Number(serviceId)])
		: get('SELECT * FROM services WHERE provider_service_id = ? AND is_active = 1', [
				String(providerServiceId),
		  ]);

	if (!service) {
		throw Object.assign(new Error('Dịch vụ không tồn tại hoặc đang tạm bảo trì.'), { status: 404 });
	}

	if (qty < service.min_qty || qty > service.max_qty) {
		throw Object.assign(
			new Error(
				`Số lượng phải nằm trong khoảng từ ${service.min_qty.toLocaleString('vi-VN')} đến ${service.max_qty.toLocaleString('vi-VN')}.`,
			),
			{ status: 400 },
		);
	}

	const user = get('SELECT * FROM users WHERE id = ? AND is_active = 1', [userId]);
	if (!user) {
		throw Object.assign(new Error('Tài khoản không hợp lệ.'), { status: 401 });
	}

	const settings = getAllSettings();
	const mode = settings.provider_mode === 'live' && settings.provider_api_key ? 'live' : 'demo';

	const unitRate = getEffectiveRate(service.sell_rate, user.tier);
	const charge = Math.max(1, Math.round((unitRate * qty) / 1000));
	const providerCost = Math.round((Number(service.provider_rate) * qty) / 1000);

	if (Number(user.balance) < charge) {
		throw Object.assign(
			new Error(
				`Số dư không đủ. Cần ${charge.toLocaleString('vi-VN')} đ, hiện có ${Math.floor(user.balance).toLocaleString('vi-VN')} đ.`,
			),
			{ status: 400 },
		);
	}

	// Step 1: Atomically deduct balance & create Pending order
	const createdOrderId = execTransaction(() => {
		const freshUser = get('SELECT * FROM users WHERE id = ?', [userId]);
		if (Number(freshUser.balance) < charge) {
			throw Object.assign(new Error('Số dư không đủ để tạo đơn.'), { status: 400 });
		}
		const balanceBefore = Number(freshUser.balance);
		const balanceAfter = balanceBefore - charge;

		run('UPDATE users SET balance = ?, total_spent = total_spent + ? WHERE id = ?', [balanceAfter, charge, userId], {
			skipSave: true,
		});

		const orderRes = run(
			`INSERT INTO orders (
				user_id, service_id, provider_service_id, provider_order_id, platform, service_name,
				link, quantity, comments, note, unit_rate, provider_cost, charge,
				start_count, remains, status, refill_available, mode
			) VALUES (?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'Pending', ?, ?)`,
			[
				userId,
				service.id,
				service.provider_service_id,
				service.platform,
				service.name,
				cleanLink,
				qty,
				String(comments || '').trim(),
				String(note || '').trim(),
				unitRate,
				providerCost,
				charge,
				qty,
				service.refill ? 1 : 0,
				mode,
			],
			{ skipSave: true },
		);

		run(
			`INSERT INTO transactions (user_id, type, amount, balance_before, balance_after, description, ref_id)
			 VALUES (?, 'order', ?, ?, ?, ?, ?)`,
			[
				userId,
				-charge,
				balanceBefore,
				balanceAfter,
				`Đặt đơn #${orderRes.lastInsertRowid} - ${service.name} (SL: ${qty.toLocaleString('vi-VN')})`,
				`ORD-${orderRes.lastInsertRowid}`,
			],
			{ skipSave: true },
		);

		return orderRes.lastInsertRowid;
	});

	// Step 2: Dispatch to Baostar API V2 (Live) or simulate Demo dispatch
	if (mode === 'live') {
		try {
			const providerRes = await baostarClient.createOrder(
				settings.provider_api_url,
				settings.provider_api_key,
				{
					service: service.provider_service_id,
					link: cleanLink,
					quantity: qty,
					comments,
				},
			);
			const providerOrderId = String(providerRes.order || '');
			run(
				`UPDATE orders SET provider_order_id = ?, status = 'Processing', updated_at = datetime('now') WHERE id = ?`,
				[providerOrderId, createdOrderId],
			);
		} catch (providerErr) {
			// Automatically refund user on provider error
			execTransaction(() => {
				const freshUser = get('SELECT * FROM users WHERE id = ?', [userId]);
				const balanceBefore = Number(freshUser.balance);
				const balanceAfter = balanceBefore + charge;
				run(
					'UPDATE users SET balance = ?, total_spent = MAX(0, total_spent - ?) WHERE id = ?',
					[balanceAfter, charge, userId],
					{ skipSave: true },
				);
				run(
					`UPDATE orders SET status = 'Canceled', note = ?, updated_at = datetime('now') WHERE id = ?`,
					[`Lỗi nguồn API: ${providerErr.message}`, createdOrderId],
					{ skipSave: true },
				);
				run(
					`INSERT INTO transactions (user_id, type, amount, balance_before, balance_after, description, ref_id)
					 VALUES (?, 'refund', ?, ?, ?, ?, ?)`,
					[
						userId,
						charge,
						balanceBefore,
						balanceAfter,
						`Hoàn tiền tự động đơn #${createdOrderId} do lỗi kết nối nhà cung cấp`,
						`REFUND-${createdOrderId}`,
					],
					{ skipSave: true },
				);
			});
			throw Object.assign(new Error(`Không thể đặt đơn lên API nguồn: ${providerErr.message}`), { status: 502 });
		}
	} else {
		const fakeProviderId = `DEMO-${100000 + createdOrderId}`;
		const fakeStartCount = Math.floor(50 + Math.random() * 450);
		run(
			`UPDATE orders SET provider_order_id = ?, start_count = ?, status = 'In progress', updated_at = datetime('now') WHERE id = ?`,
			[fakeProviderId, fakeStartCount, createdOrderId],
		);
	}

	return get('SELECT * FROM orders WHERE id = ?', [createdOrderId]);
}

/**
 * Sync status for one or multiple orders from Baostar API (or simulate progress in demo mode).
 */
async function syncOrders(ordersList) {
	if (!ordersList || ordersList.length === 0) return [];
	const settings = getAllSettings();
	const updatedIds = [];

	const liveOrders = ordersList.filter((o) => o.mode === 'live' && o.provider_order_id);
	const demoOrders = ordersList.filter((o) => o.mode !== 'live');

	// Live sync via Baostar multi-status endpoint
	if (liveOrders.length > 0 && settings.provider_api_key) {
		const providerIds = liveOrders.map((o) => o.provider_order_id);
		const map =
			providerIds.length === 1
				? { [providerIds[0]]: await baostarClient.getOrderStatus(settings.provider_api_url, settings.provider_api_key, providerIds[0]) }
				: await baostarClient.getMultipleOrderStatus(settings.provider_api_url, settings.provider_api_key, providerIds);

		liveOrders.forEach((order) => {
			const res = map[order.provider_order_id] || map[String(order.provider_order_id)];
			if (!res || res.error) return;
			const newStatus = res.status || order.status;
			const startCount = Number.isFinite(Number(res.start_count)) ? Number(res.start_count) : order.start_count;
			const remains = Number.isFinite(Number(res.remains)) ? Math.max(0, Number(res.remains)) : order.remains;
			run(
				`UPDATE orders SET status = ?, start_count = ?, remains = ?, updated_at = datetime('now') WHERE id = ?`,
				[newStatus, startCount, remains, order.id],
			);
			updatedIds.push(order.id);
		});
	}

	// Demo mode realistic progression
	demoOrders.forEach((order) => {
		if (['Completed', 'Canceled', 'Partial'].includes(order.status)) return;
		let nextStatus = order.status;
		let nextRemains = order.remains;

		if (order.status === 'Pending') {
			nextStatus = 'Processing';
		} else if (order.status === 'Processing') {
			nextStatus = 'In progress';
			nextRemains = Math.max(0, Math.round(order.quantity * 0.45));
		} else if (order.status === 'In progress') {
			if (order.remains > Math.round(order.quantity * 0.25)) {
				nextRemains = Math.max(0, Math.round(order.remains * 0.35));
			} else {
				nextStatus = 'Completed';
				nextRemains = 0;
			}
		}

		run(
			`UPDATE orders SET status = ?, remains = ?, updated_at = datetime('now') WHERE id = ?`,
			[nextStatus, nextRemains, order.id],
		);
		updatedIds.push(order.id);
	});

	if (updatedIds.length === 0) return ordersList;
	const placeholders = updatedIds.map(() => '?').join(',');
	return all(`SELECT * FROM orders WHERE id IN (${placeholders})`, updatedIds);
}

/**
 * Request warranty refill for an eligible order.
 */
async function requestOrderRefill(order) {
	if (!order.refill_available) {
		throw Object.assign(new Error('Gói dịch vụ này không hỗ trợ nút bảo hành (Refill).'), { status: 400 });
	}
	if (!['Completed', 'Partial'].includes(order.status)) {
		throw Object.assign(new Error('Chỉ có thể yêu cầu bảo hành khi đơn hàng đã hoàn thành.'), { status: 400 });
	}

	const settings = getAllSettings();
	if (order.mode === 'live' && settings.provider_api_key && order.provider_order_id) {
		const res = await baostarClient.requestRefill(
			settings.provider_api_url,
			settings.provider_api_key,
			order.provider_order_id,
		);
		const refillId = String(res.refill || '');
		run(
			`UPDATE orders SET refill_id = ?, refill_status = 'Pending', updated_at = datetime('now') WHERE id = ?`,
			[refillId, order.id],
		);
		return { refill: refillId, status: 'Pending' };
	}

	const demoRefillId = `RF-${Date.now().toString().slice(-6)}`;
	run(
		`UPDATE orders SET refill_id = ?, refill_status = 'Completed', updated_at = datetime('now') WHERE id = ?`,
		[demoRefillId, order.id],
	);
	return { refill: demoRefillId, status: 'Completed' };
}

module.exports = {
	placeOrder,
	syncOrders,
	requestOrderRefill,
};
