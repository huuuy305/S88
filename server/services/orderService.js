const { get, all, run, execTransaction } = require('../db');
const { getEffectiveRate } = require('../middleware/auth');
const baostarClient = require('./baostarClient');

function resolveProviderForService(providerId) {
	if (providerId) {
		const p = get('SELECT * FROM api_providers WHERE id = ?', [Number(providerId)]);
		if (p) return p;
	}
	return get('SELECT * FROM api_providers ORDER BY id ASC LIMIT 1');
}

/**
 * Place a single SMM order for a user, automatically routing to the exact
 * external API provider assigned to the service (or demo mode if provider is demo/no key),
 * with atomic balance deduction and automatic refund on provider rejection.
 */
async function placeOrder({
	userId,
	serviceId,
	providerServiceId,
	link,
	quantity,
	comments = '',
	note = '',
}) {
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
				`Số lượng phải nằm trong khoảng từ ${service.min_qty.toLocaleString(
					'vi-VN',
				)} đến ${service.max_qty.toLocaleString('vi-VN')}.`,
			),
			{ status: 400 },
		);
	}

	const user = get('SELECT * FROM users WHERE id = ? AND is_active = 1', [userId]);
	if (!user) {
		throw Object.assign(new Error('Tài khoản không hợp lệ.'), { status: 401 });
	}

	const provider = resolveProviderForService(service.provider_id);
	const mode =
		provider && provider.is_active && provider.mode === 'live' && provider.api_key ? 'live' : 'demo';
	const providerId = provider ? provider.id : 1;
	const providerName = provider ? provider.name : 'Nội bộ / Demo';
	const remoteServiceId = service.remote_service_id || service.provider_service_id;

	const unitRate = getEffectiveRate(service.sell_rate, user.tier);
	const charge = Math.max(1, Math.round((unitRate * qty) / 1000));
	const providerCost = Math.round((Number(service.provider_rate) * qty) / 1000);

	if (Number(user.balance) < charge) {
		throw Object.assign(
			new Error(
				`Số dư không đủ. Cần ${charge.toLocaleString('vi-VN')} đ, hiện có ${Math.floor(
					user.balance,
				).toLocaleString('vi-VN')} đ.`,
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
				user_id, service_id, provider_id, provider_name, provider_service_id, provider_order_id,
				platform, service_name, link, quantity, comments, note, unit_rate, provider_cost, charge,
				start_count, remains, status, refill_available, mode
			) VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'Pending', ?, ?)`,
			[
				userId,
				service.id,
				providerId,
				providerName,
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

	// Step 2: Dispatch to exact assigned external SMM V2 provider (Live) or simulate Demo dispatch
	if (mode === 'live' && provider) {
		try {
			const providerRes = await baostarClient.createOrder(provider.api_url, provider.api_key, {
				service: remoteServiceId,
				link: cleanLink,
				quantity: qty,
				comments,
			});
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
					[`Lỗi nguồn ${providerName}: ${providerErr.message}`, createdOrderId],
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
						`Hoàn tiền tự động đơn #${createdOrderId} do lỗi kết nối nguồn ${providerName}`,
						`REFUND-${createdOrderId}`,
					],
					{ skipSave: true },
				);
			});
			throw Object.assign(
				new Error(`Không thể đặt đơn lên nguồn ${providerName}: ${providerErr.message}`),
				{ status: 502 },
			);
		}
	} else {
		const fakeProviderId = `P${providerId}-DEMO-${100000 + createdOrderId}`;
		const fakeStartCount = Math.floor(50 + Math.random() * 450);
		run(
			`UPDATE orders SET provider_order_id = ?, start_count = ?, status = 'In progress', updated_at = datetime('now') WHERE id = ?`,
			[fakeProviderId, fakeStartCount, createdOrderId],
		);
	}

	return get('SELECT * FROM orders WHERE id = ?', [createdOrderId]);
}

/**
 * Sync status for one or multiple orders grouped by their respective API provider.
 */
async function syncOrders(ordersList) {
	if (!ordersList || ordersList.length === 0) return [];
	const updatedIds = [];

	const liveByProvider = {};
	const demoOrders = [];

	ordersList.forEach((o) => {
		if (o.mode === 'live' && o.provider_order_id) {
			const pid = Number(o.provider_id || 1);
			if (!liveByProvider[pid]) liveByProvider[pid] = [];
			liveByProvider[pid].push(o);
		} else {
			demoOrders.push(o);
		}
	});

	// Multi-provider live sync
	const providerIds = Object.keys(liveByProvider);
	for (let i = 0; i < providerIds.length; i += 1) {
		const pid = Number(providerIds[i]);
		const provider = resolveProviderForService(pid);
		if (!provider || !provider.api_key) continue;

		const groupOrders = liveByProvider[pid];
		const extIds = groupOrders.map((o) => o.provider_order_id);
		try {
			// eslint-disable-next-line no-await-in-loop
			const map =
				extIds.length === 1
					? {
							[extIds[0]]: await baostarClient.getOrderStatus(
								provider.api_url,
								provider.api_key,
								extIds[0],
							),
					  }
					: await baostarClient.getMultipleOrderStatus(
							provider.api_url,
							provider.api_key,
							extIds,
					  );

			groupOrders.forEach((order) => {
				const res = map[order.provider_order_id] || map[String(order.provider_order_id)];
				if (!res || res.error) return;
				const newStatus = String(res.status || order.status);
				const startCount = Number.isFinite(Number(res.start_count))
					? Number(res.start_count)
					: order.start_count;
				const remains = Number.isFinite(Number(res.remains))
					? Math.max(0, Math.min(Number(order.quantity), Number(res.remains)))
					: order.remains;

				const normalizedNext = newStatus.toLowerCase();
				const alreadyRefunded = ['canceled', 'cancelled', 'partial'].includes(
					String(order.status || '').toLowerCase(),
				);
				const shouldFullRefund =
					!alreadyRefunded && (normalizedNext === 'canceled' || normalizedNext === 'cancelled');
				const shouldPartialRefund = !alreadyRefunded && normalizedNext === 'partial' && remains > 0;

				execTransaction(() => {
					run(
						`UPDATE orders SET status = ?, start_count = ?, remains = ?, updated_at = datetime('now') WHERE id = ?`,
						[
							normalizedNext === 'cancelled' ? 'Canceled' : newStatus,
							startCount,
							remains,
							order.id,
						],
						{ skipSave: true },
					);

					if (shouldFullRefund || shouldPartialRefund) {
						const refundAmount = shouldFullRefund
							? Number(order.charge)
							: Math.round((Number(order.charge) * remains) / Math.max(1, Number(order.quantity)));
						if (refundAmount > 0) {
							const freshUser = get('SELECT * FROM users WHERE id = ?', [order.user_id]);
							if (freshUser) {
								const balanceBefore = Number(freshUser.balance);
								const balanceAfter = balanceBefore + refundAmount;
								run(
									'UPDATE users SET balance = ?, total_spent = MAX(0, total_spent - ?) WHERE id = ?',
									[balanceAfter, refundAmount, order.user_id],
									{ skipSave: true },
								);
								run(
									`INSERT INTO transactions (user_id, type, amount, balance_before, balance_after, description, ref_id)
									 VALUES (?, 'refund', ?, ?, ?, ?, ?)`,
									[
										order.user_id,
										refundAmount,
										balanceBefore,
										balanceAfter,
										shouldFullRefund
											? `Hoàn tiền tự động đơn #${order.id} (nguồn hủy đơn)`
											: `Hoàn 1 phần tự động đơn #${order.id} (thiếu ${remains}/${order.quantity})`,
										`SYNC-REFUND-${order.id}`,
									],
									{ skipSave: true },
								);
							}
						}
					}
				});
				updatedIds.push(order.id);
			});
		} catch (err) {
			// Continue syncing other providers even if one provider temporarily fails
		}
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
 * Request warranty refill on the exact external provider of this order.
 */
async function requestOrderRefill(order) {
	if (!order.refill_available) {
		throw Object.assign(new Error('Gói dịch vụ này không hỗ trợ nút bảo hành (Refill).'), { status: 400 });
	}
	if (!['Completed', 'Partial'].includes(order.status)) {
		throw Object.assign(new Error('Chỉ có thể yêu cầu bảo hành khi đơn hàng đã hoàn thành.'), { status: 400 });
	}

	const provider = resolveProviderForService(order.provider_id);
	if (order.mode === 'live' && provider && provider.api_key && order.provider_order_id) {
		const res = await baostarClient.requestRefill(
			provider.api_url,
			provider.api_key,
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
	resolveProviderForService,
	placeOrder,
	syncOrders,
	requestOrderRefill,
};
