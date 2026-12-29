const express = require('express');
const { all, get, run } = require('../db');
const { optionalAuth, requireAuth, sanitizeUser, getEffectiveRate, getTierConfigMap } = require('../middleware/auth');
const telegramService = require('../services/telegramService');
const {
	getActiveProviderMap,
	computeProductStockInfo,
	executeResourcePurchase,
} = require('../services/resourceFulfillmentService');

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
	const activeProviderMap = getActiveProviderMap();

	// 100% White-Label customer projection: combines local + active API stock seamlessly
	// Never reports out-of-stock while EITHER own stock OR API source has inventory!
	const products = rows.map((p) => {
		const info = computeProductStockInfo(p, activeProviderMap);
		return {
			id: p.id,
			group_slug: p.group_slug || 'marketing',
			category: p.category,
			name: p.name,
			description: p.description,
			country: p.country,
			warranty: p.warranty,
			format_hint: p.format_hint,
			delivery_type: info.delivery_type,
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
			stock_count: info.effective_stock,
			sold_count: Number(p.sold_count || 0),
			created_at: p.created_at,
		};
	});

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

// Customer: Purchase digital resource items (supports Local Stock, Hybrid Local->API Fallback, API-Only & Manual Upgrade)
router.post('/buy', requireAuth, async (req, res) => {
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

		const { order, items } = await executeResourcePurchase({
			user: req.user,
			productId,
			quantity,
			customerInput,
		});
		const updatedUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
		const isManual = order.delivery_type === 'manual_fulfill';

		return res.status(201).json({
			order,
			items,
			user: sanitizeUser(updatedUser),
			message: isManual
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
		`SELECT o.*, COALESCE(p.group_slug, 'marketing') AS group_slug
		 FROM resource_orders o
		 LEFT JOIN resource_products p ON p.id = o.product_id
		 WHERE o.user_id = ?
		 ORDER BY o.id DESC
		 LIMIT 150`,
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
			`🛡️ <b>YÊU CẦU ĐỔI LỖI TÀI NGUYÊN #${claim.id}</b>\nKhách: <code>@${req.user.username}</code>\nĐơn: <code>${order.order_code}</code> - ${order.product_name}\nLý do: ${reason}`,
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
