const express = require('express');
const { all, get, run, execTransaction, getAllSettings } = require('../db');
const { optionalAuth, requireAuth, sanitizeUser, getEffectiveRate, getTierConfigMap } = require('../middleware/auth');
const { computeProviderCost } = require('../services/pricingEngine');
const { applyWalletDelta } = require('../services/walletService');
const telegramService = require('../services/telegramService');
const baostarClient = require('../services/baostarClient');
const { promoLimiter } = require('../middleware/rateLimit');

const router = express.Router();

function extractClientIp(req) {
	const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
	return xff || req.ip || req.socket?.remoteAddress || 'unknown';
}

function normalizeLinkForTrial(link) {
	return String(link || '')
		.trim()
		.toLowerCase()
		.replace(/^https?:\/\//, '')
		.replace(/^www\./, '')
		.replace(/\/+$/, '');
}

function hydrateCombo(row, userTier = 'member') {
	let rawItems = [];
	try {
		rawItems = JSON.parse(row.items_json || '[]');
	} catch (_e) {
		rawItems = [];
	}

	const items = [];
	let retailTotal = 0;
	let costTotal = 0;
	let hasMaintenance = false;

	rawItems.forEach((it) => {
		const svc = get(
			`SELECT id, provider_id, remote_service_id, provider_service_id, platform, name,
			        sell_rate, provider_rate, min_qty, max_qty, refill, is_active, service_status, status_note
			 FROM services WHERE id = ?`,
			[Number(it.service_id)],
		);
		if (!svc) return;
		const qty = Math.max(1, Math.round(Number(it.quantity || svc.min_qty || 100)));
		const itemRetail = Math.max(1, Math.round((Number(svc.sell_rate || 0) * qty) / 1000));
		const itemCost = computeProviderCost(svc.provider_rate || 0, qty);
		retailTotal += itemRetail;
		costTotal += itemCost;
		if (!svc.is_active || svc.service_status === 'maintenance') {
			hasMaintenance = true;
		}
		items.push({
			service_id: svc.id,
			provider_service_id: svc.provider_service_id,
			platform: svc.platform,
			service_name: svc.name,
			quantity: qty,
			retail_price: itemRetail,
			cost_price: itemCost,
			service_status: svc.service_status || 'active',
			status_note: svc.status_note || '',
			is_active: Boolean(svc.is_active),
		});
	});

	const originalPrice = Math.max(retailTotal, Math.round(Number(row.original_price || 0)));
	const baseComboPrice = Math.round(Number(row.combo_price || 0));
	const effectivePrice = getEffectiveRate(baseComboPrice, userTier);
	const savingAmount = Math.max(0, originalPrice - effectivePrice);
	const savingPercent = originalPrice > 0 ? Math.round((savingAmount / originalPrice) * 100) : 0;

	return {
		id: row.id,
		platform: row.platform,
		name: row.name,
		badge: row.badge || '',
		description: row.description || '',
		items,
		original_price: originalPrice,
		combo_price: baseComboPrice,
		effective_price: effectivePrice,
		estimated_cost: costTotal,
		estimated_profit: Math.max(0, baseComboPrice - costTotal),
		saving_amount: savingAmount,
		saving_percent: savingPercent,
		has_maintenance_item: hasMaintenance,
		is_active: Boolean(row.is_active),
		sold_count: Number(row.sold_count || 0),
		sort_order: Number(row.sort_order || 0),
		created_at: row.created_at,
	};
}

function resolveProvider(providerId) {
	if (providerId) {
		const p = get('SELECT * FROM api_providers WHERE id = ?', [Number(providerId)]);
		if (p) return p;
	}
	return get('SELECT * FROM api_providers ORDER BY id ASC LIMIT 1');
}

// ==================== 1. SMART GROWTH COMBOS (1-CLICK MULTI-SERVICE BUNDLES) ====================
router.get('/', optionalAuth, (req, res) => {
	const userTier = req.user ? req.user.tier : 'member';
	const rows = all('SELECT * FROM service_combos WHERE is_active = 1 ORDER BY sort_order ASC, id ASC');
	const combos = rows
		.map((r) => hydrateCombo(r, userTier))
		.filter((c) => c.items.length > 0)
		.map((c) => ({
			id: c.id,
			platform: c.platform,
			name: c.name,
			badge: c.badge,
			description: c.description,
			items: c.items.map((it) => ({
				service_id: it.service_id,
				provider_service_id: String(it.service_id),
				platform: it.platform,
				service_name: it.service_name,
				quantity: it.quantity,
				retail_price: it.retail_price,
				service_status: it.service_status,
				status_note: it.status_note,
				is_active: it.is_active,
			})),
			original_price: c.original_price,
			combo_price: c.combo_price,
			effective_price: c.effective_price,
			saving_amount: c.saving_amount,
			saving_percent: c.saving_percent,
			has_maintenance_item: c.has_maintenance_item,
			is_active: c.is_active,
			sold_count: c.sold_count,
			sort_order: c.sort_order,
			created_at: c.created_at,
		}));
	return res.json({ combos, tier: userTier });
});

router.get('/my-orders', requireAuth, (req, res) => {
	const rows = all('SELECT * FROM combo_orders WHERE user_id = ? ORDER BY id DESC LIMIT 100', [
		req.user.id,
	]);
	const orders = rows.map((r) => {
		let childIds = [];
		try {
			childIds = JSON.parse(r.child_order_ids || '[]');
		} catch (_e) {
			childIds = [];
		}
		return { ...r, child_order_ids: childIds };
	});
	return res.json({ orders });
});

router.post('/:id/order', requireAuth, async (req, res) => {
	try {
		const comboId = Number(req.params.id);
		const cleanLink = String(req.body.link || '').trim();
		const note = String(req.body.note || '').trim();

		if (!cleanLink || cleanLink.length < 4) {
			return res.status(400).json({ error: 'Vui lòng nhập đường dẫn Link bài viết / Video / Kênh hợp lệ.' });
		}

		const comboRow = get('SELECT * FROM service_combos WHERE id = ? AND is_active = 1', [comboId]);
		if (!comboRow) {
			return res.status(404).json({ error: 'Gói Combo không tồn tại hoặc đang tạm đóng.' });
		}

		const combo = hydrateCombo(comboRow, req.user.tier);
		if (combo.items.length === 0) {
			return res.status(400).json({ error: 'Combo chưa có dịch vụ thành phần hợp lệ.' });
		}
		if (combo.has_maintenance_item) {
			return res.status(400).json({
				error: 'Một dịch vụ thành phần trong Combo này đang tạm bảo trì. Vui lòng chọn Combo khác!',
			});
		}

		const tierMap = getTierConfigMap();
		const discountPercent = (tierMap[req.user.tier] || tierMap.member).discountPercent;
		const totalCharge = combo.effective_price;
		const totalRetail = combo.items.reduce((s, i) => s + i.retail_price, 0) || 1;

		// Build proportional charge allocation across child orders so profit analytics & refunds stay exact
		let allocatedSum = 0;
		const itemPlans = combo.items.map((item, idx) => {
			const svc = get('SELECT * FROM services WHERE id = ?', [item.service_id]);
			const isLast = idx === combo.items.length - 1;
			const share = isLast
				? Math.max(0, totalCharge - allocatedSum)
				: Math.round((totalCharge * item.retail_price) / totalRetail);
			allocatedSum += share;
			return { item, svc, share };
		});

		// Step 1: Atomically deduct bundle balance & create all child orders
		const txResult = execTransaction(() => {
			applyWalletDelta({
				userId: req.user.id,
				type: 'order',
				delta: -totalCharge,
				spentDelta: totalCharge,
				description: `Đặt Combo 1 chạm: ${combo.name} (${combo.items.length} dịch vụ)`,
				refId: `COMBO-${combo.id}`,
				inTransaction: true,
			});

			const childOrderIds = [];
			const createdChildren = [];

			itemPlans.forEach(({ item, svc, share }) => {
				const prov = resolveProvider(svc.provider_id);
				const mode =
					prov && prov.is_active && prov.mode === 'live' && prov.api_key ? 'live' : 'demo';
				const unitRate = item.quantity > 0 ? Math.round((share * 1000) / item.quantity) : 0;
				const ordRes = run(
					`INSERT INTO orders
					 (user_id, service_id, provider_id, provider_name, provider_service_id, platform, service_name,
					  link, quantity, comments, note, unit_rate, provider_cost, charge, start_count, remains,
					  status, refill_available, mode)
					 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
					[
						req.user.id,
						svc.id,
						prov ? prov.id : 1,
						prov ? prov.name : 'Nội bộ / Demo',
						svc.provider_service_id,
						svc.platform,
						svc.name,
						cleanLink,
						item.quantity,
						note ? `Combo: ${combo.name} · ${note}` : `Combo: ${combo.name}`,
						unitRate,
						item.cost_price,
						share,
						Math.floor(50 + Math.random() * 400),
						item.quantity,
						mode === 'live' ? 'Pending' : 'In progress',
						svc.refill ? 1 : 0,
						mode,
					],
					{ skipSave: true },
				);
				const childId = ordRes.lastInsertRowid;
				if (mode === 'demo') {
					run(`UPDATE orders SET provider_order_id = ? WHERE id = ?`, [`DEMO-CB-${childId}`, childId], {
						skipSave: true,
					});
				}
				childOrderIds.push(childId);
				createdChildren.push({ childId, svc, prov, mode, share, quantity: item.quantity });
			});

			const cbOrderRes = run(
				`INSERT INTO combo_orders (combo_id, combo_name, user_id, link, total_charge, discount_percent, child_order_ids, status, note)
				 VALUES (?, ?, ?, ?, ?, ?, ?, 'processing', ?)`,
				[
					combo.id,
					combo.name,
					req.user.id,
					cleanLink,
					totalCharge,
					discountPercent,
					JSON.stringify(childOrderIds),
					note,
				],
				{ skipSave: true },
			);

			run(
				`UPDATE service_combos SET sold_count = sold_count + 1, updated_at = datetime('now') WHERE id = ?`,
				[combo.id],
				{ skipSave: true },
			);

			return { comboOrderId: cbOrderRes.lastInsertRowid, childOrderIds, createdChildren };
		});

		// Step 2: Dispatch any live child orders to their external providers (refunding individual share if rejected)
		for (let i = 0; i < txResult.createdChildren.length; i += 1) {
			const c = txResult.createdChildren[i];
			if (c.mode !== 'live') continue;
			const remoteId = c.svc.remote_service_id || c.svc.provider_service_id;
			try {
				// eslint-disable-next-line no-await-in-loop
				const remote = await baostarClient.createOrder(
					{
						service: remoteId,
						link: cleanLink,
						quantity: c.quantity,
					},
					c.prov,
				);
				run(
					`UPDATE orders SET provider_order_id = ?, status = 'Processing', updated_at = datetime('now') WHERE id = ?`,
					[String(remote.order), c.childId],
				);
			} catch (err) {
				execTransaction(() => {
					run(
						`UPDATE orders SET status = 'Canceled', note = ?, updated_at = datetime('now') WHERE id = ?`,
						[`Lỗi đẩy nguồn Combo: ${err.message}`, c.childId],
						{ skipSave: true },
					);
					if (c.share > 0) {
						applyWalletDelta({
							userId: req.user.id,
							type: 'refund',
							delta: c.share,
							spentDelta: -c.share,
							description: `Hoàn tiền gói con #${c.childId} trong Combo "${combo.name}" do nguồn lỗi`,
							refId: `REF-CB-${c.childId}`,
							inTransaction: true,
						});
					}
				});
			}
		}

		telegramService.sendTelegramMessage(
			`🔥 <b>ĐƠN COMBO 1 CHẠM MỚI #${txResult.comboOrderId}</b>\nKhách: <code>@${req.user.username}</code>\nCombo: <b>${combo.name}</b> (${combo.items.length} dịch vụ)\nĐơn con: <code>${txResult.childOrderIds
				.map((x) => `#${x}`)
				.join(', ')}</code>\nThanh toán: <b>${totalCharge.toLocaleString('vi-VN')} đ</b>\nLink: ${cleanLink}`,
		);

		const updatedUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
		return res.status(201).json({
			combo_order_id: txResult.comboOrderId,
			child_order_ids: txResult.childOrderIds,
			total_charge: totalCharge,
			user: sanitizeUser(updatedUser),
			message: `Đặt thành công "${combo.name}"! Đã tự tạo ${txResult.childOrderIds.length} đơn chạy song song (${txResult.childOrderIds
				.map((x) => `#${x}`)
				.join(', ')}).`,
		});
	} catch (err) {
		return res.status(err.status || 500).json({ error: err.message || 'Lỗi đặt gói Combo.' });
	}
});

// ==================== 2. ZERO-RISK FREE TRIAL 0đ (ANTI-ABUSE) ====================
router.get('/trial/status', requireAuth, (req, res) => {
	const settings = getAllSettings();
	const enabled = settings.free_trial_enabled === '1';
	const svcId = Number(settings.free_trial_service_id || 1);
	const quantity = Math.max(10, Math.round(Number(settings.free_trial_quantity || 100)));

	const svc =
		get(
			'SELECT id, provider_service_id, platform, name, min_qty, max_qty, average_time, service_status, status_note FROM services WHERE id = ? AND is_active = 1',
			[svcId],
		) ||
		get(
			'SELECT id, provider_service_id, platform, name, min_qty, max_qty, average_time, service_status, status_note FROM services WHERE is_active = 1 ORDER BY sell_rate ASC LIMIT 1',
		);

	const claim = get('SELECT * FROM free_trial_claims WHERE user_id = ?', [req.user.id]);

	return res.json({
		trial: {
			enabled: enabled && Boolean(svc),
			title: settings.free_trial_title || 'Quà Tặng Dùng Thử Miễn Phí 0đ',
			note:
				settings.free_trial_note ||
				'Mỗi tài khoản mới nhận ngay 1 lượt chạy miễn phí 0đ để kiểm chứng tốc độ thật!',
			quantity,
			service: svc ? { ...svc, provider_service_id: String(svc.id) } : null,
			already_claimed: Boolean(claim),
			claim: claim || null,
		},
	});
});

router.post('/trial/claim', requireAuth, promoLimiter, async (req, res) => {
	try {
		const settings = getAllSettings();
		if (settings.free_trial_enabled !== '1') {
			return res.status(400).json({ error: 'Chương trình Dùng thử 0đ hiện đang tạm đóng.' });
		}

		const cleanLink = String(req.body.link || '').trim();
		if (!cleanLink || cleanLink.length < 5) {
			return res.status(400).json({ error: 'Vui lòng dán đường dẫn Link bài viết / Video cần chạy thử.' });
		}

		// Anti-abuse #1: 1 claim per account
		const existingUserClaim = get('SELECT id, order_id FROM free_trial_claims WHERE user_id = ?', [
			req.user.id,
		]);
		if (existingUserClaim) {
			return res.status(400).json({
				error: `Tài khoản của bạn đã nhận gói Dùng thử 0đ trước đó (Đơn #${existingUserClaim.order_id}).`,
			});
		}

		// Anti-abuse #2: Max claims per IP address
		const clientIp = extractClientIp(req);
		const maxPerIp = Math.max(1, Math.round(Number(settings.free_trial_max_per_ip || 2)));
		const ipCount =
			get('SELECT COUNT(*) AS count FROM free_trial_claims WHERE client_ip = ?', [clientIp])
				?.count || 0;
		if (clientIp !== 'unknown' && ipCount >= maxPerIp) {
			return res.status(429).json({
				error: 'Thiết bị / mạng này đã đạt giới hạn số lần nhận Dùng thử 0đ. Vui lòng nạp tiền để tiếp tục sử dụng!',
			});
		}

		// Anti-abuse #3: Prevent spamming the exact same link across clone accounts
		const normLink = normalizeLinkForTrial(cleanLink);
		const dupLink = get('SELECT id FROM free_trial_claims WHERE LOWER(link) = ?', [normLink]);
		if (dupLink) {
			return res.status(400).json({
				error: 'Đường dẫn Link này đã được dùng thử miễn phí trước đó. Vui lòng chọn link khác hoặc đặt đơn trả phí!',
			});
		}

		const svcId = Number(settings.free_trial_service_id || 1);
		const svc =
			get('SELECT * FROM services WHERE id = ? AND is_active = 1', [svcId]) ||
			get('SELECT * FROM services WHERE is_active = 1 ORDER BY sell_rate ASC LIMIT 1');
		if (!svc) {
			return res.status(404).json({ error: 'Không tìm thấy dịch vụ Dùng thử khả dụng.' });
		}
		if (svc.service_status === 'maintenance') {
			return res.status(400).json({ error: 'Server Dùng thử hiện đang bảo trì, vui lòng thử lại sau ít phút.' });
		}

		const qty = Math.max(
			Number(svc.min_qty || 10),
			Math.min(Number(svc.max_qty || 10000), Math.round(Number(settings.free_trial_quantity || 100))),
		);
		const prov = resolveProvider(svc.provider_id);
		const mode = prov && prov.is_active && prov.mode === 'live' && prov.api_key ? 'live' : 'demo';
		const providerCost = computeProviderCost(svc.provider_rate || 0, qty);

		const createdOrderId = execTransaction(() => {
			const ordRes = run(
				`INSERT INTO orders
				 (user_id, service_id, provider_id, provider_name, provider_service_id, platform, service_name,
				  link, quantity, comments, note, unit_rate, provider_cost, charge, start_count, remains,
				  status, refill_available, mode)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', 'Gói Dùng thử Miễn phí 0đ', 0, ?, 0, ?, ?, ?, 0, ?)`,
				[
					req.user.id,
					svc.id,
					prov ? prov.id : 1,
					prov ? prov.name : 'Nội bộ / Demo',
					svc.provider_service_id,
					svc.platform,
					svc.name,
					cleanLink,
					qty,
					providerCost,
					Math.floor(20 + Math.random() * 200),
					qty,
					mode === 'live' ? 'Pending' : 'In progress',
					mode,
				],
				{ skipSave: true },
			);
			const oid = ordRes.lastInsertRowid;
			if (mode === 'demo') {
				run(`UPDATE orders SET provider_order_id = ? WHERE id = ?`, [`TRIAL-${oid}`, oid], {
					skipSave: true,
				});
			}
			run(
				`INSERT INTO free_trial_claims (user_id, order_id, service_id, service_name, link, quantity, client_ip)
				 VALUES (?, ?, ?, ?, ?, ?, ?)`,
				[req.user.id, oid, svc.id, svc.name, normLink, qty, clientIp],
				{ skipSave: true },
			);
			return oid;
		});

		if (mode === 'live') {
			try {
				const remote = await baostarClient.createOrder(
					{
						service: svc.remote_service_id || svc.provider_service_id,
						link: cleanLink,
						quantity: qty,
					},
					prov,
				);
				run(
					`UPDATE orders SET provider_order_id = ?, status = 'Processing', updated_at = datetime('now') WHERE id = ?`,
					[String(remote.order), createdOrderId],
				);
			} catch (err) {
				run(
					`UPDATE orders SET status = 'Canceled', note = ?, updated_at = datetime('now') WHERE id = ?`,
					[`Lỗi nguồn Dùng thử: ${err.message}`, createdOrderId],
				);
				return res.status(502).json({ error: `Nguồn tạm bận: ${err.message}` });
			}
		}

		telegramService.sendTelegramMessage(
			`🎁 <b>KHÁCH NHẬN DÙNG THỬ 0đ #${createdOrderId}</b>\nTài khoản: <code>@${req.user.username}</code> (IP: ${clientIp})\nGói: ${svc.name} (${qty} lượt)\nLink: ${cleanLink}`,
		);

		return res.status(201).json({
			order: get('SELECT * FROM orders WHERE id = ?', [createdOrderId]),
			claim: get('SELECT * FROM free_trial_claims WHERE user_id = ?', [req.user.id]),
			message: `Kích hoạt Dùng thử 0đ thành công (Đơn #${createdOrderId} — ${qty.toLocaleString(
				'vi-VN',
			)} lượt)! Theo dõi tiến độ ngay tại Lịch sử đơn hàng.`,
		});
	} catch (err) {
		return res.status(err.status || 500).json({ error: err.message });
	}
});

module.exports = router;
module.exports.hydrateCombo = hydrateCombo;
