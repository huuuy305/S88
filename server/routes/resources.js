const express = require('express');
const { all, get, run, execTransaction } = require('../db');
const { optionalAuth, requireAuth, sanitizeUser, getEffectiveRate, getTierConfigMap } = require('../middleware/auth');

const router = express.Router();

// Public / Customer: List active digital resource products with live available stock count
router.get('/products', optionalAuth, (req, res) => {
	const category = String(req.query.category || '').trim();
	const search = String(req.query.q || '').trim().toLowerCase();

	const clauses = ['p.is_active = 1'];
	const params = [];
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
		...p,
		is_active: !!p.is_active,
		stock_count: Number(p.stock_count || 0),
		sold_count: Number(p.sold_count || 0),
		price: Number(p.price || 0),
		original_price: Number(p.original_price || 0),
		effective_price: getEffectiveRate(p.price, userTier),
		discount_percent: discountPercent,
	}));

	const categories = all(
		`SELECT category, COUNT(*) AS product_count
		 FROM resource_products WHERE is_active = 1
		 GROUP BY category ORDER BY MIN(sort_order) ASC`,
	);

	return res.json({ products, categories, tier: userTier, discount_percent: discountPercent });
});

// Customer: Purchase digital resource items with atomic stock reservation & instant delivery
router.post('/buy', requireAuth, (req, res) => {
	try {
		const productId = Number(req.body.product_id);
		const quantity = Number(req.body.quantity);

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

		const tierMap = getTierConfigMap();
		const discountPercent = (tierMap[req.user.tier] || tierMap.member).discountPercent;
		const unitPrice = getEffectiveRate(product.price, req.user.tier);
		const totalPrice = unitPrice * quantity;

		const purchaseResult = execTransaction(() => {
			const freshUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
			if (Number(freshUser.balance) < totalPrice) {
				throw Object.assign(
					new Error(
						`Số dư không đủ. Cần ${totalPrice.toLocaleString('vi-VN')} đ, hiện có ${Math.floor(
							freshUser.balance,
						).toLocaleString('vi-VN')} đ.`,
					),
					{ status: 400 },
				);
			}

			const stockRows = all(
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

			const balanceBefore = Number(freshUser.balance);
			const balanceAfter = balanceBefore - totalPrice;

			run(
				'UPDATE users SET balance = ?, total_spent = total_spent + ? WHERE id = ?',
				[balanceAfter, totalPrice, req.user.id],
				{ skipSave: true },
			);

			const orderCode = `RES-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 899)}`;
			const orderRes = run(
				`INSERT INTO resource_orders (order_code, user_id, product_id, product_name, category, quantity, unit_price, total_price, discount_percent, status)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed')`,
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

			run(
				`INSERT INTO transactions (user_id, type, amount, balance_before, balance_after, description, ref_id)
				 VALUES (?, 'resource', ?, ?, ?, ?, ?)`,
				[
					req.user.id,
					-totalPrice,
					balanceBefore,
					balanceAfter,
					`Mua tài nguyên ${orderCode} - ${product.name} (SL: ${quantity})`,
					orderCode,
				],
				{ skipSave: true },
			);

			return {
				orderId,
				items: stockRows.map((r) => r.content),
			};
		});

		const order = get('SELECT * FROM resource_orders WHERE id = ?', [purchaseResult.orderId]);
		const updatedUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);

		return res.status(201).json({
			order,
			items: purchaseResult.items,
			user: sanitizeUser(updatedUser),
			message: `Mua thành công ${quantity} tài nguyên (${order.order_code})!`,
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
	if (req.user.role !== 'admin' && order.user_id !== req.user.id) {
		return res.status(403).json({ error: 'Bạn không có quyền xem dữ liệu đơn này.' });
	}
	const items = all(
		'SELECT id, content, sold_at FROM resource_stock_items WHERE order_id = ? ORDER BY id ASC',
		[id],
	);
	return res.json({ order, items });
});

module.exports = router;
