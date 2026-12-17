const { get, all, run, execTransaction } = require('../db');
const {
	getEffectiveRate,
	computeOrderCharge,
	computeProviderCost,
	computePartialRefund,
} = require('./pricingEngine');
const { applyWalletDelta } = require('./walletService');
const { validateOrderVoucher, recordOrderVoucherUsage } = require('./voucherService');
const telegramService = require('./telegramService');
const baostarClient = require('./baostarClient');
const providerWatchdog = require('./providerWatchdog');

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
	voucherCode = '',
	dripRuns = 0,
	dripInterval = 0,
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
		throw Object.assign(new Error('Dịch vụ không tồn tại hoặc đang tạm ẩn.'), { status: 404 });
	}
	if (service.service_status === 'maintenance') {
		throw Object.assign(
			new Error(
				service.status_note
					? `Server này đang bảo trì: ${service.status_note}. Vui lòng chọn Server ổn định khác!`
					: 'Server này hiện đang bảo trì tạm thời. Vui lòng chọn Server hoạt động tốt khác!',
			),
			{ status: 400 },
		);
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

	// Drip-Feed validation (runs x quantity per run, spaced by interval minutes)
	const parsedRuns = Number(dripRuns || 0);
	const parsedInterval = Number(dripInterval || 0);
	const useDrip = parsedRuns > 1;
	if (useDrip) {
		if (!service.dripfeed) {
			throw Object.assign(new Error('Gói dịch vụ này không hỗ trợ chế độ chạy nhỏ giọt (Drip-Feed).'), {
				status: 400,
			});
		}
		if (!Number.isInteger(parsedRuns) || parsedRuns < 2 || parsedRuns > 100) {
			throw Object.assign(new Error('Số lần chạy nhỏ giọt (Runs) phải từ 2 đến 100 lần.'), {
				status: 400,
			});
		}
		if (!Number.isInteger(parsedInterval) || parsedInterval < 5 || parsedInterval > 10080) {
			throw Object.assign(new Error('Khoảng cách giữa các lần chạy phải từ 5 đến 10.080 phút.'), {
				status: 400,
			});
		}
	}

	const user = get('SELECT * FROM users WHERE id = ? AND is_active = 1', [userId]);
	if (!user) {
		throw Object.assign(new Error('Tài khoản không hợp lệ.'), { status: 401 });
	}

	const provider = resolveProviderForService(service.provider_id);
	const mode =
		provider && provider.is_active && provider.mode === 'live' && provider.api_key ? 'live' : 'demo';
	let providerId = provider ? provider.id : 1;
	let providerName = provider ? provider.name : 'Nội bộ / Demo';
	const remoteServiceId = service.remote_service_id || service.provider_service_id;

	const totalQty = useDrip ? qty * parsedRuns : qty;
	const unitRate = getEffectiveRate(service.sell_rate, user.tier);
	const subtotalCharge = computeOrderCharge(unitRate, totalQty);
	const providerCost = computeProviderCost(service.provider_rate, totalQty);

	// Step 1: Atomically validate voucher, create order & deduct wallet via unified ledger
	const { createdOrderId, charge, discountAmount, appliedVoucherCode } = execTransaction(() => {
		let finalCharge = subtotalCharge;
		let discount = 0;
		let voucherObj = null;

		if (voucherCode && String(voucherCode).trim()) {
			const vResult = validateOrderVoucher({
				code: voucherCode,
				userId,
				subtotal: subtotalCharge,
			});
			if (vResult) {
				voucherObj = vResult.voucher;
				discount = vResult.discountAmount;
				finalCharge = vResult.finalCharge;
			}
		}

		const orderRes = run(
			`INSERT INTO orders (
				user_id, service_id, provider_id, provider_name, provider_service_id, provider_order_id,
				platform, service_name, link, quantity, comments, note, unit_rate, provider_cost, charge,
				voucher_code, discount_amount, drip_runs, drip_interval, failover_used,
				start_count, remains, status, refill_available, mode
			) VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 'Pending', ?, ?)`,
			[
				userId,
				service.id,
				providerId,
				providerName,
				service.provider_service_id,
				service.platform,
				service.name,
				cleanLink,
				totalQty,
				String(comments || '').trim(),
				String(note || '').trim(),
				unitRate,
				providerCost,
				finalCharge,
				voucherObj ? voucherObj.code : '',
				discount,
				useDrip ? parsedRuns : 0,
				useDrip ? parsedInterval : 0,
				totalQty,
				service.refill ? 1 : 0,
				mode,
			],
			{ skipSave: true },
		);

		if (voucherObj) {
			recordOrderVoucherUsage({
				voucherId: voucherObj.id,
				userId,
				orderId: orderRes.lastInsertRowid,
				amountSaved: discount,
			});
		}

		applyWalletDelta({
			userId,
			type: 'order',
			delta: -finalCharge,
			spentDelta: finalCharge,
			description: `Đặt đơn #${orderRes.lastInsertRowid} - ${service.name} (SL: ${totalQty.toLocaleString(
				'vi-VN',
			)}${voucherObj ? ` • Mã ${voucherObj.code}` : ''})`,
			refId: `ORD-${orderRes.lastInsertRowid}`,
			inTransaction: true,
		});

		return {
			createdOrderId: orderRes.lastInsertRowid,
			charge: finalCharge,
			discountAmount: discount,
			appliedVoucherCode: voucherObj ? voucherObj.code : '',
		};
	});

	// Step 2: Dispatch to Primary Provider (with automatic Backup Provider Failover if configured)
	let failoverUsed = false;
	if (mode === 'live' && provider) {
		try {
			const providerRes = await baostarClient.createOrder(provider.api_url, provider.api_key, {
				service: remoteServiceId,
				link: cleanLink,
				quantity: qty,
				comments,
				runs: useDrip ? parsedRuns : undefined,
				interval: useDrip ? parsedInterval : undefined,
			});
			const providerOrderId = String(providerRes.order || '');
			run(
				`UPDATE orders SET provider_order_id = ?, status = 'Processing', updated_at = datetime('now') WHERE id = ?`,
				[providerOrderId, createdOrderId],
			);
			providerWatchdog.recordServiceOrderSuccess(service.id);
		} catch (primaryErr) {
			// Auto-Failover to Backup Provider if assigned and active
			const backupProvider = service.backup_provider_id
				? resolveProviderForService(service.backup_provider_id)
				: null;
			const canFailover =
				backupProvider &&
				backupProvider.id !== provider.id &&
				backupProvider.is_active &&
				backupProvider.mode === 'live' &&
				backupProvider.api_key &&
				String(service.backup_remote_service_id || '').trim() !== '';

			let failoverSucceeded = false;
			if (canFailover) {
				try {
					const backupRes = await baostarClient.createOrder(
						backupProvider.api_url,
						backupProvider.api_key,
						{
							service: String(service.backup_remote_service_id).trim(),
							link: cleanLink,
							quantity: qty,
							comments,
							runs: useDrip ? parsedRuns : undefined,
							interval: useDrip ? parsedInterval : undefined,
						},
					);
					const backupOrderId = String(backupRes.order || '');
					const backupCost =
						Number(service.backup_provider_rate) > 0
							? computeProviderCost(service.backup_provider_rate, totalQty)
							: providerCost;
					providerId = backupProvider.id;
					providerName = backupProvider.name;
					failoverUsed = true;
					failoverSucceeded = true;
					run(
						`UPDATE orders
						 SET provider_id = ?, provider_name = ?, provider_order_id = ?, provider_cost = ?,
						     failover_used = 1, status = 'Processing',
						     note = CASE WHEN note != '' THEN note || ' | Auto-Failover' ELSE 'Auto-Failover từ nguồn chính' END,
						     updated_at = datetime('now')
						 WHERE id = ?`,
						[backupProvider.id, backupProvider.name, backupOrderId, backupCost, createdOrderId],
					);
					telegramService.notifySystemAlert(
						`Auto-Failover thành công (Đơn #${createdOrderId})`,
						`Nguồn chính "${provider.name}" lỗi (${primaryErr.message}) → Đã tự chuyển sang nguồn dự phòng "${backupProvider.name}"!`,
					);
				} catch (backupErr) {
					telegramService.notifySystemAlert(
						`Cả 2 nguồn API đều lỗi (Đơn #${createdOrderId})`,
						`Nguồn chính: ${primaryErr.message} | Dự phòng: ${backupErr.message}`,
					);
				}
			}

			if (!failoverSucceeded) {
				// Automatically refund user via unified ledger when no provider accepted the order
				execTransaction(() => {
					run(
						`UPDATE orders SET status = 'Canceled', note = ?, updated_at = datetime('now') WHERE id = ?`,
						[`Lỗi nguồn ${providerName}: ${primaryErr.message}`, createdOrderId],
						{ skipSave: true },
					);
					applyWalletDelta({
						userId,
						type: 'refund',
						delta: charge,
						spentDelta: -charge,
						description: `Hoàn tiền tự động đơn #${createdOrderId} do lỗi kết nối nguồn ${providerName}`,
						refId: `REFUND-${createdOrderId}`,
						inTransaction: true,
					});
				});
				telegramService.notifySystemAlert(
					`Lỗi đẩy đơn #${createdOrderId} (Đã tự hoàn tiền)`,
					`Nguồn "${providerName}" từ chối: ${primaryErr.message}`,
				);
				providerWatchdog.recordServiceOrderFailure({
					service,
					provider,
					errorMessage: primaryErr.message,
				});
				throw Object.assign(
					new Error(`Không thể đặt đơn lên nguồn ${providerName}: ${primaryErr.message}`),
					{ status: 502 },
				);
			}
		}
	} else {
		const fakeProviderId = `P${providerId}-DEMO-${100000 + createdOrderId}`;
		const fakeStartCount = Math.floor(50 + Math.random() * 450);
		run(
			`UPDATE orders SET provider_order_id = ?, start_count = ?, status = 'In progress', updated_at = datetime('now') WHERE id = ?`,
			[fakeProviderId, fakeStartCount, createdOrderId],
		);
	}

	telegramService.notifyNewOrder({
		orderId: createdOrderId,
		username: user.username,
		serviceName: service.name,
		quantity: totalQty,
		charge,
		providerName,
		failoverUsed,
		dripRuns: useDrip ? parsedRuns : 0,
	});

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
							: computePartialRefund(order.charge, remains, order.quantity);
						if (refundAmount > 0) {
							applyWalletDelta({
								userId: order.user_id,
								type: 'refund',
								delta: refundAmount,
								spentDelta: -refundAmount,
								description: shouldFullRefund
									? `Hoàn tiền tự động đơn #${order.id} (nguồn hủy đơn)`
									: `Hoàn 1 phần tự động đơn #${order.id} (thiếu ${remains}/${order.quantity})`,
								refId: `SYNC-REFUND-${order.id}`,
								inTransaction: true,
							});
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
