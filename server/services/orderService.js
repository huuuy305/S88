const { get, all, run, execTransaction, getSetting } = require('../db');
const {
	getEffectiveRate,
	computeOrderCharge,
	computeProviderCost,
	computePartialRefund,
	toVndCost,
} = require('./pricingEngine');
const { applyWalletDelta } = require('./walletService');
const { validateOrderVoucher, recordOrderVoucherUsage } = require('./voucherService');
const telegramService = require('./telegramService');
const baostarClient = require('./baostarClient');
const providerWatchdog = require('./providerWatchdog');

const INSUFFICIENT_FUNDS_REGEX =
	/not enough funds|insufficient.*balance|insufficient.*funds|no balance|low balance|không đủ tiền|không đủ số dư|hết tiền|hết số dư/i;

function isInsufficientFundsError(message = '') {
	return INSUFFICIENT_FUNDS_REGEX.test(String(message || ''));
}

function getAwaitingFundingSummary() {
	return all(
		`SELECT
			o.provider_id,
			COALESCE(p.name, o.provider_name, 'Nguồn API') AS provider_name,
			COALESCE(p.api_url, '') AS api_url,
			COALESCE(p.currency, 'VND') AS currency,
			COALESCE(p.exchange_rate, 25800) AS exchange_rate,
			COALESCE(p.last_balance, 0) AS last_balance,
			COALESCE(p.last_balance_currency, p.currency, 'VND') AS last_balance_currency,
			COALESCE(p.mode, 'demo') AS mode,
			COUNT(o.id) AS order_count,
			SUM(o.charge) AS total_charge,
			SUM(o.provider_cost) AS total_cost,
			MIN(o.created_at) AS oldest_created_at
		 FROM orders o
		 LEFT JOIN api_providers p ON p.id = o.provider_id
		 WHERE o.awaiting_funding = 1 AND o.status = 'Pending'
		 GROUP BY o.provider_id
		 ORDER BY order_count DESC, o.provider_id ASC`,
	).map((r) => ({
		provider_id: Number(r.provider_id || 1),
		provider_name: r.provider_name,
		api_url: r.api_url,
		site_url: String(r.api_url || '').replace(/\/api\/v\d+\/?$/i, ''),
		currency: r.currency,
		exchange_rate: Number(r.exchange_rate || 25800),
		last_balance: Number(r.last_balance || 0),
		last_balance_currency: r.last_balance_currency,
		mode: r.mode,
		order_count: Number(r.order_count || 0),
		total_charge: Math.round(Number(r.total_charge || 0)),
		total_cost: Math.round(Number(r.total_cost || 0)),
		oldest_created_at: r.oldest_created_at,
	}));
}

function sanitizeOrderForCustomer(order) {
	if (!order) return order;
	return {
		id: order.id,
		user_id: order.user_id,
		service_id: order.service_id,
		provider_service_id: String(order.service_id || order.id),
		platform: order.platform,
		service_name: order.service_name,
		link: order.link,
		quantity: order.quantity,
		comments: order.comments || '',
		note: order.note || '',
		unit_rate: order.unit_rate,
		charge: order.charge,
		voucher_code: order.voucher_code || '',
		discount_amount: Number(order.discount_amount || 0),
		drip_runs: Number(order.drip_runs || 0),
		drip_interval: Number(order.drip_interval || 0),
		start_count: Number(order.start_count || 0),
		remains: Number(order.remains || 0),
		status: order.status,
		refill_available: Boolean(order.refill_available),
		cancel_available: Boolean(order.cancel_available),
		cancel_requested: Boolean(order.cancel_requested),
		refill_id: order.refill_id || '',
		refill_status: order.refill_status || '',
		created_at: order.created_at,
		updated_at: order.updated_at,
	};
}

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

	const numericFallbackId = Number(providerServiceId);
	const service = serviceId
		? get('SELECT * FROM services WHERE id = ? AND is_active = 1', [Number(serviceId)])
		: (Number.isInteger(numericFallbackId) && numericFallbackId > 0
				? get('SELECT * FROM services WHERE id = ? AND is_active = 1', [numericFallbackId])
				: null) ||
		  get('SELECT * FROM services WHERE provider_service_id = ? AND is_active = 1', [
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
				start_count, remains, status, refill_available, cancel_available, mode
			) VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 'Pending', ?, ?, ?)`,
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
				service.cancel ? 1 : 0,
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
				const fundingQueueEnabled = getSetting('funding_queue_enabled', '1') === '1';
				if (fundingQueueEnabled && isInsufficientFundsError(primaryErr.message)) {
					// Zero-Loss Upstream Funding Queue:
					// Hold order safely as Pending (customer sees smooth checkout!),
					// alert Admin privately with exact provider & capital needed,
					// and automatically resume once Admin tops up the provider wallet!
					const cleanErr = String(primaryErr.message || 'Nguồn API không đủ số dư').slice(0, 220);
					run(
						`UPDATE orders
						 SET status = 'Pending', awaiting_funding = 1, funding_error = ?,
						     dispatch_attempts = dispatch_attempts + 1, updated_at = datetime('now')
						 WHERE id = ?`,
						[cleanErr, createdOrderId],
					);
					run(
						`UPDATE api_providers
						 SET last_health_error = ?, updated_at = datetime('now')
						 WHERE id = ?`,
						[`Thiếu vốn chạy đơn #${createdOrderId}: ${cleanErr}`, provider.id],
					);
					const provAgg = get(
						`SELECT COUNT(*) AS cnt, COALESCE(SUM(provider_cost), 0) AS total_cost
						 FROM orders WHERE provider_id = ? AND awaiting_funding = 1 AND status = 'Pending'`,
						[provider.id],
					);
					telegramService.notifyFundingNeeded({
						orderId: createdOrderId,
						username: user.username,
						serviceName: service.name,
						quantity: totalQty,
						charge,
						providerCost,
						providerName: provider.name,
						providerUrl: provider.api_url,
						pendingCountForProvider: Number(provAgg?.cnt || 1),
						totalRequiredCost: Math.round(Number(provAgg?.total_cost || providerCost)),
						errorMessage: cleanErr,
					});
					return get('SELECT * FROM orders WHERE id = ?', [createdOrderId]);
				}

				// Automatically refund user via unified ledger when no provider accepted the order
				execTransaction(() => {
					run(
						`UPDATE orders SET status = 'Canceled', note = ?, updated_at = datetime('now') WHERE id = ?`,
						['Server tạm bận — hệ thống S88 đã tự động hoàn tiền 100%.', createdOrderId],
						{ skipSave: true },
					);
					applyWalletDelta({
						userId,
						type: 'refund',
						delta: charge,
						spentDelta: -charge,
						description: `Hoàn tiền tự động 100% đơn #${createdOrderId} (Server tạm bận)`,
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
					new Error(
						'Server này hiện đang tạm bận hoặc liên kết chưa hợp lệ. Hệ thống đã hoàn tiền 100% về ví - vui lòng kiểm tra lại link hoặc chọn Server khác!',
					),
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
		if (Number(o.awaiting_funding) === 1) return;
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
				const alreadyRefunded =
					Boolean(order.refunded_on_cancel) ||
					['canceled', 'cancelled', 'partial'].includes(
						String(order.status || '').toLowerCase(),
					);
				const shouldFullRefund =
					!alreadyRefunded && (normalizedNext === 'canceled' || normalizedNext === 'cancelled');
				const shouldPartialRefund = !alreadyRefunded && normalizedNext === 'partial' && remains > 0;

				execTransaction(() => {
					run(
						`UPDATE orders
						 SET status = ?, start_count = ?, remains = ?,
						     refunded_on_cancel = CASE WHEN ? = 1 THEN 1 ELSE refunded_on_cancel END,
						     updated_at = datetime('now')
						 WHERE id = ?`,
						[
							normalizedNext === 'cancelled' ? 'Canceled' : newStatus,
							startCount,
							remains,
							shouldFullRefund || shouldPartialRefund ? 1 : 0,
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
		try {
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
		} catch (refillErr) {
			telegramService.notifySystemAlert(
				`Lỗi yêu cầu Refill đơn #${order.id}`,
				`Nguồn "${provider.name}": ${refillErr.message}`,
			);
			throw Object.assign(
				new Error(
					'Không thể gửi yêu cầu bảo hành lúc này (đơn chưa đủ điều kiện hoặc server đang bận). Vui lòng thử lại sau hoặc gửi Phiếu hỗ trợ!',
				),
				{ status: 400 },
			);
		}
	}

	const demoRefillId = `RF-${Date.now().toString().slice(-6)}`;
	run(
		`UPDATE orders SET refill_id = ?, refill_status = 'Completed', updated_at = datetime('now') WHERE id = ?`,
		[demoRefillId, order.id],
	);
	return { refill: demoRefillId, status: 'Completed' };
}

/**
 * Request 1-click Order Cancellation:
 * - If order is still locally queued (awaiting_funding = 1) or in Demo mode, cancels immediately & refunds 100%.
 * - If already dispatched to a Live upstream provider, sends `action=cancel` and marks cancel_requested = 1;
 *   when upstream confirms Canceled during sync, syncOrders refunds 100% automatically (double-refund guarded).
 */
async function requestOrderCancel(order) {
	const service = get('SELECT cancel FROM services WHERE id = ?', [Number(order.service_id)]);
	const canCancel = Boolean(order.cancel_available || service?.cancel);
	if (!canCancel) {
		throw Object.assign(new Error('Gói dịch vụ này không hỗ trợ yêu cầu hủy đơn.'), { status: 400 });
	}
	if (['Completed', 'Canceled', 'Partial'].includes(order.status)) {
		throw Object.assign(new Error('Đơn hàng đã kết thúc, không thể yêu cầu hủy.'), { status: 400 });
	}
	if (Number(order.cancel_requested) === 1) {
		throw Object.assign(
			new Error('Đơn hàng này đã gửi yêu cầu hủy trước đó - hệ thống đang xử lý.'),
			{ status: 400 },
		);
	}

	const isLocallyHeld =
		Number(order.awaiting_funding) === 1 || order.mode !== 'live' || !order.provider_order_id;

	if (isLocallyHeld) {
		execTransaction(() => {
			run(
				`UPDATE orders
				 SET status = 'Canceled', cancel_requested = 1, awaiting_funding = 0,
				     refunded_on_cancel = 1, remains = quantity,
				     note = CASE WHEN note != '' THEN note || ' | Khách hủy đơn' ELSE 'Khách hủy đơn - đã hoàn tiền 100%' END,
				     updated_at = datetime('now')
				 WHERE id = ?`,
				[order.id],
				{ skipSave: true },
			);
			if (!order.refunded_on_cancel && Number(order.charge || 0) > 0) {
				applyWalletDelta({
					userId: order.user_id,
					type: 'refund',
					delta: Number(order.charge),
					spentDelta: -Number(order.charge),
					description: `Hoàn tiền 100% do hủy đơn #${order.id}`,
					refId: `CANCEL-${order.id}`,
					inTransaction: true,
				});
			}
		});
		return {
			canceled_immediately: true,
			status: 'Canceled',
			message: `Đã hủy đơn #${order.id} và hoàn lại ${Math.round(Number(order.charge || 0)).toLocaleString(
				'vi-VN',
			)} đ về ví của bạn!`,
		};
	}

	const provider = resolveProviderForService(order.provider_id);
	if (!provider || !provider.api_key) {
		throw Object.assign(new Error('Không thể gửi yêu cầu hủy lúc này. Vui lòng mở Phiếu hỗ trợ!'), {
			status: 400,
		});
	}

	try {
		await baostarClient.cancelOrder(provider.api_url, provider.api_key, order.provider_order_id);
		run(
			`UPDATE orders
			 SET cancel_requested = 1,
			     note = CASE WHEN note != '' THEN note || ' | Đang chờ hủy' ELSE 'Đã gửi yêu cầu hủy đơn' END,
			     updated_at = datetime('now')
			 WHERE id = ?`,
			[order.id],
		);
		telegramService.notifySystemAlert(
			`Khách yêu cầu hủy đơn #${order.id}`,
			`Đã gửi lệnh action=cancel tới nguồn "${provider.name}" (Ext #${order.provider_order_id}). Hệ thống sẽ tự hoàn tiền ngay khi nguồn xác nhận Canceled.`,
		);
		return {
			canceled_immediately: false,
			status: order.status,
			message: `Đã gửi yêu cầu hủy đơn #${order.id}! Tiền sẽ tự động hoàn về ví ngay khi máy chủ xác nhận hủy.`,
		};
	} catch (cancelErr) {
		telegramService.notifySystemAlert(
			`Từ chối hủy đơn #${order.id}`,
			`Nguồn "${provider.name}" báo: ${cancelErr.message}`,
		);
		throw Object.assign(
			new Error(
				'Đơn hàng này đã bắt đầu chạy nên máy chủ không thể hủy ngay. Nếu cần hỗ trợ thêm, vui lòng gửi Phiếu hỗ trợ!',
			),
			{ status: 400 },
		);
	}
}

/**
 * Retry dispatching a single held order (awaiting_funding = 1),
 * optionally redirecting it to another provider / remote service ID.
 */
async function retryAwaitingOrder(orderId, { overrideProviderId = null, overrideRemoteServiceId = '' } = {}) {
	const order = get('SELECT * FROM orders WHERE id = ?', [Number(orderId)]);
	if (!order) {
		throw Object.assign(new Error('Không tìm thấy đơn hàng.'), { status: 404 });
	}
	if (['Completed', 'Canceled', 'Partial'].includes(order.status)) {
		throw Object.assign(new Error('Đơn hàng đã kết thúc, không thể đẩy chạy lại.'), { status: 400 });
	}

	const service = get('SELECT * FROM services WHERE id = ?', [Number(order.service_id)]);
	const targetProviderId = overrideProviderId ? Number(overrideProviderId) : Number(order.provider_id || 1);
	const provider = resolveProviderForService(targetProviderId);
	if (!provider) {
		throw Object.assign(new Error('Không tìm thấy nguồn API để đẩy đơn.'), { status: 404 });
	}

	const remoteServiceId =
		String(overrideRemoteServiceId || '').trim() ||
		(service && Number(service.provider_id) === provider.id
			? String(service.remote_service_id || service.provider_service_id)
			: service && Number(service.backup_provider_id) === provider.id && service.backup_remote_service_id
			? String(service.backup_remote_service_id)
			: String(order.provider_service_id));

	const isLive = Boolean(provider.is_active && provider.mode === 'live' && provider.api_key);
	const useDrip = Number(order.drip_runs || 0) > 1 && Number(order.drip_interval || 0) > 0;
	const perRunQty = useDrip ? Math.max(1, Math.round(Number(order.quantity) / Number(order.drip_runs))) : Number(order.quantity);

	if (isLive) {
		try {
			const providerRes = await baostarClient.createOrder(provider.api_url, provider.api_key, {
				service: remoteServiceId,
				link: order.link,
				quantity: perRunQty,
				comments: order.comments || '',
				runs: useDrip ? Number(order.drip_runs) : undefined,
				interval: useDrip ? Number(order.drip_interval) : undefined,
			});
			const providerOrderId = String(providerRes.order || '');
			run(
				`UPDATE orders
				 SET provider_id = ?, provider_name = ?, provider_order_id = ?, mode = 'live',
				     awaiting_funding = 0, funding_error = '', status = 'Processing',
				     dispatch_attempts = dispatch_attempts + 1, updated_at = datetime('now')
				 WHERE id = ?`,
				[provider.id, provider.name, providerOrderId, order.id],
			);
			run(
				`UPDATE api_providers SET last_health_error = '', updated_at = datetime('now') WHERE id = ?`,
				[provider.id],
			);
			return {
				ok: true,
				mode: 'live',
				order: get('SELECT * FROM orders WHERE id = ?', [order.id]),
				message: `Đã đẩy đơn #${order.id} sang "${provider.name}" thành công (Mã nguồn: #${providerOrderId})!`,
			};
		} catch (err) {
			const errMsg = String(err.message || 'Lỗi đẩy đơn lại').slice(0, 220);
			run(
				`UPDATE orders
				 SET funding_error = ?, dispatch_attempts = dispatch_attempts + 1, updated_at = datetime('now')
				 WHERE id = ?`,
				[errMsg, order.id],
			);
			return {
				ok: false,
				insufficientFunds: isInsufficientFundsError(errMsg),
				error: errMsg,
				order: get('SELECT * FROM orders WHERE id = ?', [order.id]),
			};
		}
	}

	// Demo provider dispatch (lets Admin verify resume flow immediately before plugging live keys)
	const fakeProviderId = `P${provider.id}-DEMO-${100000 + order.id}`;
	const fakeStartCount = Math.floor(50 + Math.random() * 450);
	run(
		`UPDATE orders
		 SET provider_id = ?, provider_name = ?, provider_order_id = ?, mode = 'demo',
		     start_count = ?, awaiting_funding = 0, funding_error = '', status = 'In progress',
		     dispatch_attempts = dispatch_attempts + 1, updated_at = datetime('now')
		 WHERE id = ?`,
		[provider.id, provider.name, fakeProviderId, fakeStartCount, order.id],
	);
	run(
		`UPDATE api_providers SET last_health_error = '', updated_at = datetime('now') WHERE id = ?`,
		[provider.id],
	);
	return {
		ok: true,
		mode: 'demo',
		order: get('SELECT * FROM orders WHERE id = ?', [order.id]),
		message: `Đã đẩy tiếp đơn #${order.id} sang "${provider.name}" (${fakeProviderId}) thành công!`,
	};
}

/**
 * Automatically inspect providers that have awaiting_funding orders:
 * - For LIVE providers: check real balance first; if funded (or forceDispatch = true), dispatch queued orders FIFO!
 * - For Demo providers: only dispatch when explicitly triggered with forceDispatch = true.
 */
async function processAwaitingFundingQueue({ providerId = null, forceDispatch = false } = {}) {
	const whereClause = providerId
		? "WHERE awaiting_funding = 1 AND status = 'Pending' AND provider_id = ?"
		: "WHERE awaiting_funding = 1 AND status = 'Pending'";
	const heldOrders = all(
		`SELECT * FROM orders ${whereClause} ORDER BY id ASC LIMIT 100`,
		providerId ? [Number(providerId)] : [],
	);
	if (heldOrders.length === 0) {
		return { checked: 0, dispatched: 0, failed: 0, remaining: 0, details: [] };
	}

	const byProvider = {};
	heldOrders.forEach((o) => {
		const pid = Number(o.provider_id || 1);
		if (!byProvider[pid]) byProvider[pid] = [];
		byProvider[pid].push(o);
	});

	let totalDispatched = 0;
	let totalFailed = 0;
	const details = [];

	for (const pidStr of Object.keys(byProvider)) {
		const pid = Number(pidStr);
		const provider = resolveProviderForService(pid);
		const queue = byProvider[pid];
		if (!provider) continue;

		const isLive = Boolean(provider.is_active && provider.mode === 'live' && provider.api_key);
		if (!isLive && !forceDispatch) {
			// Do not auto-clear simulated demo holds during background ticks unless Admin clicks Resume
			continue;
		}

		if (isLive) {
			try {
				const balRes = await baostarClient.getBalance(provider.api_url, provider.api_key);
				const balNum = Number(balRes.balance || 0);
				const balCur = balRes.currency || provider.currency || 'VND';
				run(
					`UPDATE api_providers SET last_balance = ?, last_balance_currency = ?, updated_at = datetime('now') WHERE id = ?`,
					[balNum, balCur, provider.id],
				);
				const balVnd = toVndCost(balNum, balCur, provider.exchange_rate);
				const minCostNeeded = Math.max(1, Number(queue[0].provider_cost || 0));
				if (!forceDispatch && balVnd < minCostNeeded) {
					details.push({
						provider_id: provider.id,
						provider_name: provider.name,
						skipped: true,
						reason: `Số dư hiện tại (~${balVnd.toLocaleString('vi-VN')} đ) chưa đủ vốn đơn kế tiếp (~${minCostNeeded.toLocaleString('vi-VN')} đ).`,
					});
					continue;
				}
			} catch (balErr) {
				if (!forceDispatch) {
					details.push({
						provider_id: provider.id,
						provider_name: provider.name,
						skipped: true,
						reason: balErr.message,
					});
					continue;
				}
			}
		}

		let provDispatched = 0;
		let provFailed = 0;
		for (const ord of queue) {
			// eslint-disable-next-line no-await-in-loop
			const r = await retryAwaitingOrder(ord.id);
			if (r.ok) {
				provDispatched += 1;
				totalDispatched += 1;
			} else {
				provFailed += 1;
				totalFailed += 1;
				if (r.insufficientFunds) {
					// Stop pushing further orders for this provider once balance runs out again
					break;
				}
			}
		}

		const remainingForProv =
			get(
				"SELECT COUNT(*) AS count FROM orders WHERE provider_id = ? AND awaiting_funding = 1 AND status = 'Pending'",
				[provider.id],
			)?.count || 0;

		if (provDispatched > 0) {
			telegramService.notifyFundingResumed({
				providerName: provider.name,
				dispatchedCount: provDispatched,
				remainingCount: Number(remainingForProv),
			});
		}

		details.push({
			provider_id: provider.id,
			provider_name: provider.name,
			dispatched: provDispatched,
			failed: provFailed,
			remaining: Number(remainingForProv),
		});
	}

	const totalRemaining =
		get("SELECT COUNT(*) AS count FROM orders WHERE awaiting_funding = 1 AND status = 'Pending'")?.count || 0;

	return {
		checked: heldOrders.length,
		dispatched: totalDispatched,
		failed: totalFailed,
		remaining: Number(totalRemaining),
		details,
	};
}

/**
 * Create a realistic demo held order (awaiting_funding = 1) so Admin can test
 * the entire "Low Upstream Balance -> Alert -> Top-Up -> Resume" workflow in 1 click.
 */
function simulateAwaitingFundingOrder({ providerId = null } = {}) {
	const demoUser = get("SELECT * FROM users WHERE username = 'demo'") || get('SELECT * FROM users ORDER BY id ASC LIMIT 1');
	if (!demoUser) {
		throw Object.assign(new Error('Không tìm thấy tài khoản mẫu để mô phỏng.'), { status: 400 });
	}
	const svc = providerId
		? get('SELECT * FROM services WHERE provider_id = ? AND is_active = 1 ORDER BY id ASC LIMIT 1', [Number(providerId)]) ||
		  get('SELECT * FROM services WHERE is_active = 1 ORDER BY id ASC LIMIT 1')
		: get("SELECT * FROM services WHERE provider_service_id = '209' AND is_active = 1") ||
		  get('SELECT * FROM services WHERE is_active = 1 ORDER BY id ASC LIMIT 1');
	if (!svc) {
		throw Object.assign(new Error('Chưa có dịch vụ nào để mô phỏng.'), { status: 400 });
	}

	const provider = resolveProviderForService(providerId || svc.provider_id);
	const qty = Math.max(Number(svc.min_qty || 100), 1000);
	const charge = computeOrderCharge(svc.sell_rate, qty);
	const providerCost = computeProviderCost(svc.provider_rate, qty);
	const errText = 'Not enough funds on balance (Mô phỏng thiếu vốn trên web nguồn)';

	const orderRes = run(
		`INSERT INTO orders (
			user_id, service_id, provider_id, provider_name, provider_service_id, provider_order_id,
			platform, service_name, link, quantity, comments, note, unit_rate, provider_cost, charge,
			voucher_code, discount_amount, drip_runs, drip_interval, failover_used,
			awaiting_funding, funding_error, dispatch_attempts,
			start_count, remains, status, refill_available, mode
		) VALUES (?, ?, ?, ?, ?, '', ?, ?, 'https://www.tiktok.com/@s88demo/video/7399999999', ?, '', 'Đơn mô phỏng chờ nạp vốn nguồn', ?, ?, ?, '', 0, 0, 0, 0, 1, ?, 1, 0, ?, 'Pending', ?, 'demo')`,
		[
			demoUser.id,
			svc.id,
			provider.id,
			provider.name,
			svc.provider_service_id,
			svc.platform,
			svc.name,
			qty,
			svc.sell_rate,
			providerCost,
			charge,
			errText,
			qty,
			svc.refill ? 1 : 0,
		],
	);
	const orderId = orderRes.lastInsertRowid;

	const provAgg = get(
		`SELECT COUNT(*) AS cnt, COALESCE(SUM(provider_cost), 0) AS total_cost
		 FROM orders WHERE provider_id = ? AND awaiting_funding = 1 AND status = 'Pending'`,
		[provider.id],
	);

	telegramService.notifyFundingNeeded({
		orderId,
		username: demoUser.username,
		serviceName: svc.name,
		quantity: qty,
		charge,
		providerCost,
		providerName: provider.name,
		providerUrl: provider.api_url,
		pendingCountForProvider: Number(provAgg?.cnt || 1),
		totalRequiredCost: Math.round(Number(provAgg?.total_cost || providerCost)),
		errorMessage: errText,
	});

	return get('SELECT * FROM orders WHERE id = ?', [orderId]);
}

module.exports = {
	sanitizeOrderForCustomer,
	resolveProviderForService,
	isInsufficientFundsError,
	getAwaitingFundingSummary,
	placeOrder,
	syncOrders,
	requestOrderRefill,
	requestOrderCancel,
	retryAwaitingOrder,
	processAwaitingFundingQueue,
	simulateAwaitingFundingOrder,
};
