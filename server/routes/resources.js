const express = require('express');
const { all, get, run, execTransaction } = require('../db');
const { optionalAuth, requireAuth, sanitizeUser, getEffectiveRate, getTierConfigMap } = require('../middleware/auth');
const { applyWalletDelta } = require('../services/walletService');
const telegramService = require('../services/telegramService');

const router = express.Router();

// Public / Customer: List active digital resource products grouped by dynamic vertical & category
router.get('/products', optionalAuth, (req, res) => {
	const group = String(req.query.group || '').trim().toLowerCase();
	const category = String(req.query.category || '').trim();
	const search = String(req.query.q || '').trim().toLowerCase();

	const clauses = ['p.is_active = 1'];
	const params = [];
	if (group && group !== 'all') {
		clauses.push('p.group_slug = ?');
		params.push(group);
	}
	if (category && category !== 'all') {
		clauses.push('p.category = ?');
		params.push(category);
	}
	if (search) {
		clauses.push('(LOWER(p.name) LIKE ? OR LOWER(p.category) LIKE ? OR LOWER(p.description) LIKE ?)');
		const like = `%${search}%`;
		params.push(like, like, like);
	}

	const rows = all(
		`SELECT p.*,
		        (SELECT COUNT(*) FROM resource_stock_items s WHERE s.product_id = p.id AND s.status = 'available') AS stock_count
		 FROM resource_products p
		 WHERE ${clauses.join(' AND ')}
		 ORDER BY p.sort_order ASC, p.id ASC`,
		params,
	);

	const userTier = req.user ? req.user.tier : 'member';
	const tierMap = getTierConfigMap();
	const discountPercent = (tierMap[userTier] || tierMap.member).discountPercent;

	const products = rows.map((p) => ({
		id: p.id,
		group_slug: p.group_slug || 'marketing',
		category: p.category,
		name: p.name,
		description: p.description,
		country: p.country,
		warranty: p.warranty,
		format_hint: p.format_hint,
		delivery_type: p.delivery_type || 'instant_stock',
		customer_input_label: p.customer_input_label || '',
		customer_input_placeholder: p.customer_input_placeholder || '',
		duration_days: Number(p.duration_days || 0),
		price: Number(p.price || 0),
		original_price: Number(p.original_price || 0),
		effective_price: getEffectiveRate(p.price, userTier),
		discount_percent: discountPercent,
		badge: p.badge || '',
		is_active: !!p.is_active,
		service_status: p.service_status || 'active',
		status_note: p.status_note || '',
		stock_count: Number(p.stock_count || 0),
		sold_count: Number(p.sold_count || 0),
		created_at: p.created_at,
	}));

	const categories = all(
		`SELECT category, group_slug, COUNT(*) AS product_count
		 FROM resource_products WHERE is_active = 1
		 GROUP BY category, group_slug ORDER BY MIN(sort_order) ASC`,
	);

	// Only expose active resource verticals that currently have >= 1 active product (auto-hide empty verticals!)
	const groups = all(
		`SELECT g.id, g.slug, g.name, g.icon, g.color, g.accent_hex, g.description, g.sort_order,
		        COUNT(p.id) AS product_count
		 FROM catalog_groups g
		 JOIN resource_products p ON p.group_slug = g.slug AND p.is_active = 1
		 WHERE g.scope = 'resource' AND g.is_active = 1
		 GROUP BY g.id
		 ORDER BY g.sort_order ASC, g.id ASC`,
	);

	return res.json({ products, categories, groups, tier: userTier, discount_percent: discountPercent });
});

// Customer: Purchase digital resource items (supports BOTH Instant Stock AND Manual Upgrade/Service Fulfillment)
router.post('/buy', requireAuth, (req, res) => {
	try {
		const productId = Number(req.body.product_id);
		const quantity = Number(req.body.quantity);
		const customerInput = String(req.body.customer_input || '').trim();

		if (!Number.isInteger(productId) || productId <= 0) {
			return res.status(400).json({ error: 'Sản phẩm không hợp lệ.' });
		}
		if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 500) {
			return res.status(400).json({ error: 'Số lượng mua phải là số nguyên từ 1 đến 500.' });
		}

		const product = get('SELECT * FROM resource_products WHERE id = ? AND is_active = 1', [
			productId,
		]);
		if (!product) {
			return res.status(404).json({ error: 'Sản phẩm tài nguyên không tồn tại hoặc đang tạm ẩn.' });
		}
		if (product.service_status === 'maintenance') {
			return res.status(400).json({
				error: product.status_note
					? `Sản phẩm này đang bảo trì: ${product.status_note}`
					: 'Sản phẩm này hiện đang tạm bảo trì. Vui lòng chọn sản phẩm khác!',
			});
		}

		const deliveryType = product.delivery_type === 'manual_fulfill' ? 'manual_fulfill' : 'instant_stock';
		if (deliveryType === 'manual_fulfill') {
			if (quantity > 20) {
				return res.status(400).json({ error: 'Đơn dịch vụ nâng cấp / cấp thủ công tối đa 20 gói mỗi lần.' });
			}
			if (!customerInput || customerInput.length < 3) {
				return res.status(400).json({
					error: `Vui lòng nhập đầy đủ: ${product.customer_input_label || 'Thông tin tài khoản / Email cần xử lý'}.`,
				});
			}
		}

		const tierMap = getTierConfigMap();
		const discountPercent = (tierMap[req.user.tier] || tierMap.member).discountPercent;
		const unitPrice = getEffectiveRate(product.price, req.user.tier);
		const totalPrice = unitPrice * quantity;
		const costPrice = Math.max(0, Math.round(Number(product.cost_price || 0)));
		const totalCost = costPrice * quantity;
		const durationDays = Math.max(0, Math.round(Number(product.duration_days || 0)));
		const expiresAt =
			durationDays > 0 && deliveryType === 'instant_stock'
				? new Date(Date.now() + durationDays * 86400000).toISOString().slice(0, 19).replace('T', ' ')
				: '';

		const purchaseResult = execTransaction(() => {
			let stockRows = [];
			if (deliveryType === 'instant_stock') {
				stockRows = all(
					`SELECT id, content FROM resource_stock_items
					 WHERE product_id = ? AND status = 'available'
					 ORDER BY id ASC LIMIT ?`,
					[productId, quantity],
				);
				if (stockRows.length < quantity) {
					throw Object.assign(
						new Error(
							`Kho hiện chỉ còn ${stockRows.length} sản phẩm, không đủ số lượng ${quantity} bạn chọn.`,
						),
						{ status: 400 },
					);
				}
			}

			const orderCode = `RES-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 899)}`;
			const initialStatus = deliveryType === 'manual_fulfill' ? 'pending' : 'completed';

			applyWalletDelta({
				userId: req.user.id,
				type: 'resource',
				delta: -totalPrice,
				spentDelta: totalPrice,
				description: `Mua ${deliveryType === 'manual_fulfill' ? 'gói nâng cấp' : 'tài nguyên'} ${orderCode} - ${
					product.name
				} (SL: ${quantity})`,
				refId: orderCode,
				inTransaction: true,
			});

			const orderRes = run(
				`INSERT INTO resource_orders
				 (order_code, user_id, product_id, product_name, category, quantity, unit_price, total_price, discount_percent,
				  status, delivery_type, customer_input, cost_price, total_cost, duration_days, expires_at, updated_at)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
				[
					orderCode,
					req.user.id,
					product.id,
					product.name,
					product.category,
					quantity,
					unitPrice,
					totalPrice,
					discountPercent,
					initialStatus,
					deliveryType,
					customerInput,
					costPrice,
					totalCost,
					durationDays,
					expiresAt,
				],
				{ skipSave: true },
			);
			const orderId = orderRes.lastInsertRowid;

			if (deliveryType === 'instant_stock') {
				stockRows.forEach((row) => {
					run(
						`UPDATE resource_stock_items SET status = 'sold', order_id = ?, sold_at = datetime('now') WHERE id = ?`,
						[orderId, row.id],
						{ skipSave: true },
					);
				});
			}

			run(
				`UPDATE resource_products SET sold_count = sold_count + ?, updated_at = datetime('now') WHERE id = ?`,
				[quantity, product.id],
				{ skipSave: true },
			);

			return {
				orderId,
				orderCode,
				items: stockRows.map((r) => r.content),
			};
		});

		const order = get('SELECT * FROM resource_orders WHERE id = ?', [purchaseResult.orderId]);
		const updatedUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);

		if (deliveryType === 'manual_fulfill') {
			telegramService.notifyManualResourceOrder({
				orderCode: purchaseResult.orderCode,
				username: req.user.username,
				productName: product.name,
				quantity,
				totalPrice,
				customerInput,
				durationDays,
			});
		}

		return res.status(201).json({
			order,
			items: purchaseResult.items,
			user: sanitizeUser(updatedUser),
			message:
				deliveryType === 'manual_fulfill'
					? `Đã tiếp nhận đơn nâng cấp ${order.order_code}! Đội ngũ S88 sẽ xử lý và giao kết quả ngay trong mục "Tài nguyên đã mua".`
					: `Mua thành công ${quantity} tài nguyên (${order.order_code})!`,
		});
	} catch (err) {
		return res.status(err.status || 500).json({ error: err.message || 'Lỗi mua tài nguyên.' });
	}
});

// Customer: Purchased resource order history
router.get('/orders', requireAuth, (req, res) => {
	const orders = all(
		'SELECT * FROM resource_orders WHERE user_id = ? ORDER BY id DESC LIMIT 150',
		[req.user.id],
	);
	return res.json({ orders });
});

// Customer (or Admin): View delivered data items of a specific purchased order
router.get('/orders/:id', requireAuth, (req, res) => {
	const id = Number(req.params.id);
	const order = get('SELECT * FROM resource_orders WHERE id = ?', [id]);
	if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn mua tài nguyên.' });
	if (!['admin', 'support'].includes(req.user.role) && order.user_id !== req.user.id) {
		return res.status(403).json({ error: 'Bạn không có quyền xem dữ liệu đơn này.' });
	}
	const items = all(
		'SELECT id, content, sold_at FROM resource_stock_items WHERE order_id = ? ORDER BY id ASC',
		[id],
	);
	const claims = all(
		'SELECT * FROM resource_warranty_claims WHERE order_id = ? ORDER BY id DESC',
		[id],
	);
	return res.json({ order, items, claims });
});

// Customer: View all my Digital Resource Warranty Claims
router.get('/warranties', requireAuth, (req, res) => {
	const claims = all(
		'SELECT * FROM resource_warranty_claims WHERE user_id = ? ORDER BY id DESC LIMIT 100',
		[req.user.id],
	);
	return res.json({ claims });
});

// Customer: 1-Click Warranty Replacement Claim on a faulty purchased stock item
router.post('/orders/:orderId/warranty', requireAuth, (req, res) => {
	try {
		const orderId = Number(req.params.orderId);
		const stockItemId = Number(req.body.stock_item_id);
		const reason = String(req.body.reason || '').trim();

		if (!reason || reason.length < 4) {
			return res.status(400).json({ error: 'Vui lòng mô tả ngắn gọn lỗi tài khoản (VD: sai pass, die checkpoint).' });
		}

		const order = get('SELECT * FROM resource_orders WHERE id = ? AND user_id = ?', [
			orderId,
			req.user.id,
		]);
		if (!order) {
			return res.status(404).json({ error: 'Không tìm thấy đơn mua tài nguyên.' });
		}
		const stockItem = get(
			'SELECT * FROM resource_stock_items WHERE id = ? AND order_id = ?',
			[stockItemId, orderId],
		);
		if (!stockItem) {
			return res.status(404).json({ error: 'Không tìm thấy dòng tài nguyên thuộc đơn hàng này.' });
		}

		const existingClaim = get(
			'SELECT id, status FROM resource_warranty_claims WHERE stock_item_id = ? AND user_id = ?',
			[stockItemId, req.user.id],
		);
		if (existingClaim) {
			return res.status(400).json({
				error: `Dòng tài nguyên này đã gửi yêu cầu bảo hành #${existingClaim.id} (${existingClaim.status}).`,
			});
		}

		const r = run(
			`INSERT INTO resource_warranty_claims
			 (order_id, order_code, user_id, product_id, product_name, stock_item_id, faulty_content, reason, status)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
			[
				order.id,
				order.order_code,
				req.user.id,
				order.product_id,
				order.product_name,
				stockItem.id,
				stockItem.content,
				reason,
			],
		);

		const claim = get('SELECT * FROM resource_warranty_claims WHERE id = ?', [r.lastInsertRowid]);
		telegramService.sendTelegramMessage(
			`🛡️ <b>YÊU CẦU ĐỔI LỖI TÀI NGUYÊN #${claim.id}</b>\nKhách: <code>@${req.user.username}</code>\nĐơn: <code>${order.order_code}</code> — ${order.product_name}\nLý do: ${reason}`,
		);

		return res.status(201).json({
			claim,
			message: `Đã gửi yêu cầu đổi bảo hành #${claim.id}! Admin sẽ kiểm tra và đổi dòng mới ngay.`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

module.exports = router;
