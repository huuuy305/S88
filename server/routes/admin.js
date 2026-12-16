const express = require('express');
const { all, get, run, execTransaction, getAllSettings, setSetting } = require('../db');
const { requireAdmin, sanitizeUser, computeTierFromDeposited, getTierConfigMap } = require('../middleware/auth');
const baostarClient = require('../services/baostarClient');
const { syncOrders } = require('../services/orderService');

const router = express.Router();
router.use(requireAdmin);

function maskSecret(key) {
	if (!key) return '';
	if (key.length <= 8) return '••••••••';
	return `${key.slice(0, 4)}••••••••${key.slice(-4)}`;
}

// 1. Admin Dashboard Stats
router.get('/stats', (_req, res) => {
	const orderTotals = get(
		`SELECT
			COUNT(*) AS total_orders,
			COALESCE(SUM(CASE WHEN status != 'Canceled' THEN charge ELSE 0 END), 0) AS total_revenue,
			COALESCE(SUM(CASE WHEN status != 'Canceled' THEN provider_cost ELSE 0 END), 0) AS total_cost,
			SUM(CASE WHEN status IN ('Pending', 'Processing', 'In progress') THEN 1 ELSE 0 END) AS active_orders,
			SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed_orders
		 FROM orders`,
	);
	const userStats = get(
		`SELECT COUNT(*) AS total_users, COALESCE(SUM(balance), 0) AS total_user_balance FROM users`,
	);
	const depositStats = get(
		`SELECT
			COALESCE(SUM(CASE WHEN status = 'approved' THEN amount ELSE 0 END), 0) AS total_approved_deposits,
			SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_deposits
		 FROM deposits`,
	);
	const openTickets = get(`SELECT COUNT(*) AS count FROM tickets WHERE status = 'open'`)?.count || 0;
	const serviceStats = get(
		`SELECT COUNT(*) AS total, SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active FROM services`,
	);
	const resourceStats = get(
		`SELECT
			(SELECT COUNT(*) FROM resource_products WHERE is_active = 1) AS active_products,
			(SELECT COUNT(*) FROM resource_stock_items WHERE status = 'available') AS available_stock,
			(SELECT COUNT(*) FROM resource_orders) AS total_orders,
			(SELECT COALESCE(SUM(total_price), 0) FROM resource_orders WHERE status = 'completed') AS total_revenue`,
	);

	// 7-day revenue & profit chart
	const dailyRows = all(
		`SELECT substr(created_at, 1, 10) AS day,
		        COALESCE(SUM(CASE WHEN status != 'Canceled' THEN charge ELSE 0 END), 0) AS revenue,
		        COALESCE(SUM(CASE WHEN status != 'Canceled' THEN (charge - provider_cost) ELSE 0 END), 0) AS profit,
		        COUNT(*) AS orders
		 FROM orders
		 WHERE created_at >= datetime('now', '-6 days')
		 GROUP BY substr(created_at, 1, 10)
		 ORDER BY day ASC`,
	);
	const rowMap = {};
	dailyRows.forEach((r) => {
		rowMap[r.day] = r;
	});
	const categories = [];
	const revenueSeries = [];
	const profitSeries = [];
	for (let i = 6; i >= 0; i -= 1) {
		const d = new Date(Date.now() - i * 86400000);
		const iso = d.toISOString().slice(0, 10);
		categories.push(`${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`);
		revenueSeries.push(Math.round(Number(rowMap[iso]?.revenue || 0)));
		profitSeries.push(Math.round(Number(rowMap[iso]?.profit || 0)));
	}

	const recentOrders = all(
		`SELECT o.*, u.username FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.id DESC LIMIT 8`,
	);
	const pendingDeposits = all(
		`SELECT d.*, u.username, u.full_name FROM deposits d JOIN users u ON u.id = d.user_id WHERE d.status = 'pending' ORDER BY d.id DESC LIMIT 10`,
	);

	const settings = getAllSettings();
	const smmRevenue = Number(orderTotals?.total_revenue || 0);
	const resRevenue = Number(resourceStats?.total_revenue || 0);
	const revenue = smmRevenue + resRevenue;
	const cost = Number(orderTotals?.total_cost || 0);

	return res.json({
		stats: {
			total_orders: Number(orderTotals?.total_orders || 0) + Number(resourceStats?.total_orders || 0),
			smm_orders: Number(orderTotals?.total_orders || 0),
			resource_orders: Number(resourceStats?.total_orders || 0),
			resource_products: Number(resourceStats?.active_products || 0),
			resource_stock: Number(resourceStats?.available_stock || 0),
			resource_revenue: resRevenue,
			active_orders: Number(orderTotals?.active_orders || 0),
			completed_orders: Number(orderTotals?.completed_orders || 0),
			total_revenue: revenue,
			total_cost: cost,
			estimated_profit: Math.max(0, revenue - cost),
			total_users: Number(userStats?.total_users || 0),
			total_user_balance: Number(userStats?.total_user_balance || 0),
			total_approved_deposits: Number(depositStats?.total_approved_deposits || 0),
			pending_deposits: Number(depositStats?.pending_deposits || 0),
			open_tickets: Number(openTickets),
			total_services: Number(serviceStats?.total || 0),
			active_services: Number(serviceStats?.active || 0),
			provider_mode: settings.provider_mode === 'live' && settings.provider_api_key ? 'live' : 'demo',
			has_provider_key: !!settings.provider_api_key,
		},
		chart: {
			categories,
			revenue: revenueSeries,
			profit: profitSeries,
		},
		recent_orders: recentOrders,
		pending_deposits: pendingDeposits,
	});
});

// 1B. CMS Content, Branding, Contact & Tiers Settings
router.get('/cms', (_req, res) => {
	const s = getAllSettings();
	return res.json({
		cms: {
			site_name: s.site_name || 'S88',
			site_tagline: s.site_tagline || 'Hệ thống dịch vụ tăng tương tác Mạng Xã Hội tự động #1',
			hero_badge:
				s.hero_badge || 'Tự động 24/7 • Chuẩn kết nối API V2 Baostar • Nạp tiền VietQR',
			hero_title: s.hero_title || 'Tăng Tương Tác Mạng Xã Hội',
			hero_highlight: s.hero_highlight || 'Nhanh – Chuẩn – Giá Sỉ',
			hero_description:
				s.hero_description ||
				'Nền tảng S88 SMM Panel giúp chủ shop, creator và đại lý tăng Like, Follow, View, Mắt Livestream trên Facebook, TikTok, Instagram, YouTube, Telegram, Shopee chỉ trong vài cú click với giao diện quản trị hiện đại.',
			footer_text:
				s.footer_text ||
				'S88 SMM Panel — Hệ thống tăng tương tác Mạng Xã Hội tự động chuẩn API V2.',
			order_notice:
				s.order_notice ||
				'Bài viết, video hoặc tài khoản cần bật chế độ Công khai (Public) trước khi đặt đơn.\nKhông đặt trùng nhiều đơn cho cùng 1 link khi đơn trước chưa hoàn thành.\nKhông đổi Username / khóa riêng tư link trong suốt quá trình chạy và bảo hành.',
			deposit_notice:
				s.deposit_notice ||
				'Nhập chính xác nội dung chuyển khoản để được cộng tiền nhanh nhất.\nSau khi chuyển khoản, bấm nút xác nhận để Admin duyệt tức thì.\nNếu quá 10 phút chưa thấy cộng tiền, gửi phiếu hỗ trợ kèm ảnh biên lai.',
			support_zalo: s.support_zalo || '',
			support_telegram: s.support_telegram || '',
			support_facebook: s.support_facebook || '',
			support_hotline: s.support_hotline || '0988 888 888',
			support_hours: s.support_hours || '08:00 - 24:00 hằng ngày (kể cả T7, CN)',
			tiers: Object.values(getTierConfigMap()),
		},
	});
});

router.put('/cms', (req, res) => {
	const textKeys = [
		'site_name',
		'site_tagline',
		'hero_badge',
		'hero_title',
		'hero_highlight',
		'hero_description',
		'footer_text',
		'order_notice',
		'deposit_notice',
		'support_zalo',
		'support_telegram',
		'support_facebook',
		'support_hotline',
		'support_hours',
	];

	execTransaction(() => {
		textKeys.forEach((k) => {
			if (req.body[k] !== undefined) {
				setSetting(k, String(req.body[k]), { skipSave: true });
			}
		});
		if (Array.isArray(req.body.tiers) && req.body.tiers.length > 0) {
			const sanitizedTiers = req.body.tiers.map((t) => ({
				key: String(t.key),
				label: String(t.label || t.key),
				discountPercent: Math.max(0, Math.min(80, Number(t.discountPercent || 0))),
				minDeposit: Math.max(0, Number(t.minDeposit || 0)),
				color: String(t.color || 'primary'),
			}));
			setSetting('tiers_json', JSON.stringify(sanitizedTiers), { skipSave: true });
		}
	});

	return res.json({ message: 'Đã lưu toàn bộ nội dung hiển thị web, liên hệ & cấp bậc thành công!' });
});

// 2. Provider (Baostar API V2) & System Settings
router.get('/provider', (_req, res) => {
	const s = getAllSettings();
	return res.json({
		settings: {
			site_name: s.site_name || 'S88',
			site_tagline: s.site_tagline || '',
			provider_api_url: s.provider_api_url || 'https://smm.baostar.net/api/v2',
			provider_api_key_masked: maskSecret(s.provider_api_key || ''),
			has_provider_key: !!(s.provider_api_key || ''),
			provider_mode: s.provider_mode || 'demo',
			provider_currency: s.provider_currency || 'VND',
			usd_to_vnd: Number(s.usd_to_vnd || 27000),
			default_markup_percent: Number(s.default_markup_percent || 25),
			bank_id: s.bank_id || 'MB',
			bank_name: s.bank_name || 'MB Bank (Quân Đội)',
			bank_account_no: s.bank_account_no || '',
			bank_account_name: s.bank_account_name || '',
			deposit_prefix: s.deposit_prefix || 'S88',
			deposit_bonus_percent: Number(s.deposit_bonus_percent || 0),
			deposit_min_amount: Number(s.deposit_min_amount || 20000),
			support_zalo: s.support_zalo || '',
			support_telegram: s.support_telegram || '',
			support_facebook: s.support_facebook || '',
			support_hours: s.support_hours || '',
		},
	});
});

router.put('/provider', (req, res) => {
	const allowedKeys = [
		'site_name',
		'site_tagline',
		'provider_api_url',
		'provider_mode',
		'provider_currency',
		'usd_to_vnd',
		'default_markup_percent',
		'bank_id',
		'bank_name',
		'bank_account_no',
		'bank_account_name',
		'deposit_prefix',
		'deposit_bonus_percent',
		'deposit_min_amount',
		'support_zalo',
		'support_telegram',
		'support_facebook',
		'support_hours',
	];

	execTransaction(() => {
		allowedKeys.forEach((k) => {
			if (req.body[k] !== undefined) {
				setSetting(k, req.body[k], { skipSave: true });
			}
		});
		if (typeof req.body.provider_api_key === 'string' && req.body.provider_api_key.trim() !== '') {
			setSetting('provider_api_key', req.body.provider_api_key.trim(), { skipSave: true });
		}
		if (req.body.clear_provider_key === true) {
			setSetting('provider_api_key', '', { skipSave: true });
			setSetting('provider_mode', 'demo', { skipSave: true });
		}
	});

	return res.json({ message: 'Đã lưu cấu hình hệ thống & kết nối API thành công!' });
});

router.post('/provider/test', async (_req, res) => {
	try {
		const s = getAllSettings();
		if (!s.provider_api_key) {
			return res.json({
				mode: 'demo',
				balance: '15000000',
				currency: 'VND',
				message: 'Đang chạy ở chế độ Demo (chưa nhập API Key Baostar thật).',
			});
		}
		const balanceRes = await baostarClient.getBalance(s.provider_api_url, s.provider_api_key);
		return res.json({
			mode: 'live',
			balance: balanceRes.balance,
			currency: balanceRes.currency || s.provider_currency || 'VND',
			message: 'Kết nối API nguồn smm.baostar.net thành công!',
		});
	} catch (err) {
		return res.status(502).json({ error: `Lỗi kết nối API nguồn: ${err.message}` });
	}
});

router.post('/provider/sync', async (req, res) => {
	try {
		const s = getAllSettings();
		const markupPercent = Number(req.body.markup_percent ?? s.default_markup_percent ?? 25);
		const usdToVnd = Number(req.body.usd_to_vnd ?? s.usd_to_vnd ?? 27000);
		const sourceCurrency = String(req.body.provider_currency || s.provider_currency || 'VND').toUpperCase();

		if (!s.provider_api_key) {
			return res.status(400).json({
				error: 'Chưa cấu hình API Key nguồn smm.baostar.net. Vui lòng nhập API Key và bấm Lưu trước khi đồng bộ thật.',
			});
		}

		const remoteServices = await baostarClient.getServices(s.provider_api_url, s.provider_api_key);
		let created = 0;
		let updated = 0;

		execTransaction(() => {
			remoteServices.forEach((item, idx) => {
				const providerServiceId = String(item.service);
				const name = String(item.name || `Service #${providerServiceId}`);
				const category = String(item.category || 'Dịch vụ khác');
				const platform = baostarClient.detectPlatform(category, name);
				const rawRate = Number(item.rate || 0);
				// Convert USD to VND if provider prices in USD (or rate looks like USD < 100 while sourceCurrency === 'USD')
				const providerRateVnd =
					sourceCurrency === 'USD' ? Math.round(rawRate * usdToVnd) : Math.round(rawRate);
				const sellRateVnd = Math.max(100, Math.ceil(providerRateVnd * (1 + markupPercent / 100)));
				const minQty = Number(item.min || 100);
				const maxQty = Number(item.max || 50000);
				const refill = item.refill ? 1 : 0;
				const cancel = item.cancel ? 1 : 0;
				const desc = String(item.desc || item.description || '');
				const type = String(item.type || 'Default');

				const existing = get('SELECT id FROM services WHERE provider_service_id = ?', [
					providerServiceId,
				]);
				if (existing) {
					run(
						`UPDATE services
						 SET platform = ?, category = ?, name = ?, description = CASE WHEN ? != '' THEN ? ELSE description END,
						     type = ?, provider_rate = ?, sell_rate = ?, markup_percent = ?,
						     min_qty = ?, max_qty = ?, refill = ?, cancel = ?, updated_at = datetime('now')
						 WHERE id = ?`,
						[
							platform,
							category,
							name,
							desc,
							desc,
							type,
							providerRateVnd,
							sellRateVnd,
							markupPercent,
							minQty,
							maxQty,
							refill,
							cancel,
							existing.id,
						],
						{ skipSave: true },
					);
					updated += 1;
				} else {
					run(
						`INSERT INTO services (provider_service_id, platform, category, name, description, type, provider_rate, sell_rate, markup_percent, min_qty, max_qty, refill, cancel, is_active, sort_order)
						 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
						[
							providerServiceId,
							platform,
							category,
							name,
							desc,
							type,
							providerRateVnd,
							sellRateVnd,
							markupPercent,
							minQty,
							maxQty,
							refill,
							cancel,
							idx + 1,
						],
						{ skipSave: true },
					);
					created += 1;
				}
			});
		});

		return res.json({
			total: remoteServices.length,
			created,
			updated,
			message: `Đồng bộ thành công ${remoteServices.length} dịch vụ từ Baostar (Thêm mới: ${created}, Cập nhật: ${updated})!`,
		});
	} catch (err) {
		return res.status(502).json({ error: `Đồng bộ thất bại: ${err.message}` });
	}
});

// 3. Services Management
router.get('/services', (req, res) => {
	const platform = String(req.query.platform || '').trim().toLowerCase();
	const search = String(req.query.q || '').trim().toLowerCase();
	const clauses = ['1=1'];
	const params = [];
	if (platform && platform !== 'all') {
		clauses.push('platform = ?');
		params.push(platform);
	}
	if (search) {
		clauses.push('(LOWER(name) LIKE ? OR LOWER(category) LIKE ? OR LOWER(provider_service_id) LIKE ?)');
		const like = `%${search}%`;
		params.push(like, like, like);
	}
	const services = all(
		`SELECT * FROM services WHERE ${clauses.join(' AND ')} ORDER BY sort_order ASC, id ASC`,
		params,
	);
	return res.json({ services });
});

router.post('/services', (req, res) => {
	try {
		const {
			provider_service_id,
			platform,
			category,
			name,
			description,
			provider_rate,
			sell_rate,
			min_qty,
			max_qty,
			refill,
			cancel,
			average_time,
		} = req.body;
		if (!provider_service_id || !name || !category) {
			return res.status(400).json({ error: 'Vui lòng nhập ID nguồn, tên dịch vụ và danh mục.' });
		}
		const pRate = Number(provider_rate || 0);
		const sRate = Number(sell_rate || pRate);
		const markup = pRate > 0 ? Math.round(((sRate - pRate) / pRate) * 100) : 25;
		const r = run(
			`INSERT INTO services (provider_service_id, platform, category, name, description, provider_rate, sell_rate, markup_percent, min_qty, max_qty, refill, cancel, average_time, is_active)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
			[
				String(provider_service_id).trim(),
				platform || baostarClient.detectPlatform(category, name),
				String(category).trim(),
				String(name).trim(),
				String(description || '').trim(),
				pRate,
				sRate,
				markup,
				Number(min_qty || 100),
				Number(max_qty || 50000),
				refill ? 1 : 0,
				cancel ? 1 : 0,
				String(average_time || '15 - 60 phút'),
			],
		);
		return res.status(201).json({ service: get('SELECT * FROM services WHERE id = ?', [r.lastInsertRowid]) });
	} catch (err) {
		return res.status(400).json({ error: err.message });
	}
});

router.put('/services/:id', (req, res) => {
	const id = Number(req.params.id);
	const existing = get('SELECT * FROM services WHERE id = ?', [id]);
	if (!existing) return res.status(404).json({ error: 'Không tìm thấy dịch vụ.' });

	const providerRate = req.body.provider_rate !== undefined ? Number(req.body.provider_rate) : existing.provider_rate;
	const sellRate = req.body.sell_rate !== undefined ? Number(req.body.sell_rate) : existing.sell_rate;
	const markup = providerRate > 0 ? Math.round(((sellRate - providerRate) / providerRate) * 100) : existing.markup_percent;

	run(
		`UPDATE services
		 SET name = ?, category = ?, platform = ?, description = ?,
		     provider_rate = ?, sell_rate = ?, markup_percent = ?,
		     min_qty = ?, max_qty = ?, refill = ?, cancel = ?, is_active = ?, average_time = ?,
		     updated_at = datetime('now')
		 WHERE id = ?`,
		[
			req.body.name ?? existing.name,
			req.body.category ?? existing.category,
			req.body.platform ?? existing.platform,
			req.body.description ?? existing.description,
			providerRate,
			sellRate,
			markup,
			req.body.min_qty !== undefined ? Number(req.body.min_qty) : existing.min_qty,
			req.body.max_qty !== undefined ? Number(req.body.max_qty) : existing.max_qty,
			req.body.refill !== undefined ? (req.body.refill ? 1 : 0) : existing.refill,
			req.body.cancel !== undefined ? (req.body.cancel ? 1 : 0) : existing.cancel,
			req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active,
			req.body.average_time ?? existing.average_time,
			id,
		],
	);
	return res.json({ service: get('SELECT * FROM services WHERE id = ?', [id]) });
});

router.delete('/services/:id', (req, res) => {
	const id = Number(req.params.id);
	const existing = get('SELECT * FROM services WHERE id = ?', [id]);
	if (!existing) return res.status(404).json({ error: 'Không tìm thấy dịch vụ.' });

	const orderRef = get('SELECT COUNT(*) AS count FROM orders WHERE service_id = ?', [id]);
	if (orderRef && orderRef.count > 0) {
		run("UPDATE services SET is_active = 0, updated_at = datetime('now') WHERE id = ?", [id]);
		return res.json({
			archived: true,
			message: 'Dịch vụ đã có lịch sử đơn hàng nên hệ thống tự động ẩn (tắt) thay vì xóa vĩnh viễn.',
		});
	}

	run('DELETE FROM services WHERE id = ?', [id]);
	return res.json({ archived: false, message: 'Đã xóa dịch vụ thành công!' });
});

router.post('/services/bulk-markup', (req, res) => {
	const markupPercent = Number(req.body.markup_percent);
	if (!Number.isFinite(markupPercent) || markupPercent < 0 || markupPercent > 500) {
		return res.status(400).json({ error: 'Phần trăm lợi nhuận phải từ 0% đến 500%.' });
	}
	execTransaction(() => {
		const rows = all('SELECT id, provider_rate FROM services WHERE provider_rate > 0');
		rows.forEach((s) => {
			const newSell = Math.max(100, Math.ceil(Number(s.provider_rate) * (1 + markupPercent / 100)));
			run(
				`UPDATE services SET sell_rate = ?, markup_percent = ?, updated_at = datetime('now') WHERE id = ?`,
				[newSell, markupPercent, s.id],
				{ skipSave: true },
			);
		});
		setSetting('default_markup_percent', markupPercent, { skipSave: true });
	});
	return res.json({ message: `Đã cập nhật đồng loạt mức lãi +${markupPercent}% cho toàn bộ bảng giá!` });
});

// 4. Orders Management
router.get('/orders', (req, res) => {
	const status = String(req.query.status || '').trim();
	const search = String(req.query.q || '').trim().toLowerCase();
	const clauses = ['1=1'];
	const params = [];
	if (status && status !== 'all') {
		clauses.push('LOWER(o.status) = LOWER(?)');
		params.push(status);
	}
	if (search) {
		clauses.push('(CAST(o.id AS TEXT) LIKE ? OR LOWER(u.username) LIKE ? OR LOWER(o.link) LIKE ? OR LOWER(o.provider_order_id) LIKE ?)');
		const like = `%${search}%`;
		params.push(like, like, like, like);
	}
	const orders = all(
		`SELECT o.*, u.username, u.full_name
		 FROM orders o JOIN users u ON u.id = o.user_id
		 WHERE ${clauses.join(' AND ')}
		 ORDER BY o.id DESC LIMIT 250`,
		params,
	);
	return res.json({ orders });
});

router.patch('/orders/:id', (req, res) => {
	try {
		const id = Number(req.params.id);
		const order = get('SELECT * FROM orders WHERE id = ?', [id]);
		if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng.' });

		const newStatus = String(req.body.status || order.status);
		const refundUser = !!req.body.refund && newStatus === 'Canceled' && order.status !== 'Canceled';
		const remains = req.body.remains !== undefined ? Number(req.body.remains) : newStatus === 'Completed' ? 0 : order.remains;

		execTransaction(() => {
			run(
				`UPDATE orders SET status = ?, remains = ?, updated_at = datetime('now') WHERE id = ?`,
				[newStatus, remains, id],
				{ skipSave: true },
			);
			if (refundUser) {
				const user = get('SELECT * FROM users WHERE id = ?', [order.user_id]);
				const balanceBefore = Number(user.balance);
				const balanceAfter = balanceBefore + Number(order.charge);
				run(
					'UPDATE users SET balance = ?, total_spent = MAX(0, total_spent - ?) WHERE id = ?',
					[balanceAfter, order.charge, order.user_id],
					{ skipSave: true },
				);
				run(
					`INSERT INTO transactions (user_id, type, amount, balance_before, balance_after, description, ref_id)
					 VALUES (?, 'refund', ?, ?, ?, ?, ?)`,
					[
						order.user_id,
						order.charge,
						balanceBefore,
						balanceAfter,
						`Hoàn tiền đơn hủy #${order.id} bởi Admin`,
						`REFUND-${order.id}`,
					],
					{ skipSave: true },
				);
			}
		});

		return res.json({
			order: get('SELECT * FROM orders WHERE id = ?', [id]),
			message: refundUser ? `Đã hủy đơn #${id} và hoàn tiền cho khách!` : `Đã cập nhật đơn #${id}.`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

router.post('/orders/sync-all', async (_req, res) => {
	try {
		const activeOrders = all(
			`SELECT * FROM orders WHERE status NOT IN ('Completed', 'Canceled', 'Partial') ORDER BY id DESC LIMIT 100`,
		);
		const updated = await syncOrders(activeOrders);
		return res.json({
			updated_count: updated.length,
			message: `Đã đồng bộ trạng thái ${updated.length} đơn hàng đang hoạt động.`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

// 5. Users & Deposits Management
router.get('/users', (_req, res) => {
	const users = all('SELECT * FROM users ORDER BY id DESC').map(sanitizeUser);
	return res.json({ users });
});

router.post('/users/:id/adjust-balance', (req, res) => {
	try {
		const userId = Number(req.params.id);
		const amount = Math.round(Number(req.body.amount || 0));
		const reason = String(req.body.reason || 'Admin điều chỉnh số dư').trim();
		if (!amount) return res.status(400).json({ error: 'Số tiền điều chỉnh phải khác 0.' });

		const user = get('SELECT * FROM users WHERE id = ?', [userId]);
		if (!user) return res.status(404).json({ error: 'Không tìm thấy thành viên.' });

		execTransaction(() => {
			const balanceBefore = Number(user.balance);
			const balanceAfter = Math.max(0, balanceBefore + amount);
			const newDeposited = amount > 0 ? Number(user.total_deposited) + amount : Number(user.total_deposited);
			const newTier = computeTierFromDeposited(newDeposited, user.tier);

			run(
				'UPDATE users SET balance = ?, total_deposited = ?, tier = ? WHERE id = ?',
				[balanceAfter, newDeposited, newTier, userId],
				{ skipSave: true },
			);
			run(
				`INSERT INTO transactions (user_id, type, amount, balance_before, balance_after, description, ref_id)
				 VALUES (?, ?, ?, ?, ?, ?, ?)`,
				[
					userId,
					amount > 0 ? 'deposit' : 'adjust',
					amount,
					balanceBefore,
					balanceAfter,
					reason,
					`ADMIN-${Date.now().toString().slice(-6)}`,
				],
				{ skipSave: true },
			);
		});

		const updated = get('SELECT * FROM users WHERE id = ?', [userId]);
		return res.json({
			user: sanitizeUser(updated),
			message: `Đã ${amount > 0 ? 'cộng' : 'trừ'} ${Math.abs(amount).toLocaleString('vi-VN')} đ cho tài khoản ${user.username}!`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

router.patch('/users/:id', (req, res) => {
	const userId = Number(req.params.id);
	const user = get('SELECT * FROM users WHERE id = ?', [userId]);
	if (!user) return res.status(404).json({ error: 'Không tìm thấy thành viên.' });

	const tier = req.body.tier || user.tier;
	const role = req.body.role || user.role;
	const isActive = req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : user.is_active;

	run('UPDATE users SET tier = ?, role = ?, is_active = ? WHERE id = ?', [
		tier,
		role,
		isActive,
		userId,
	]);
	return res.json({ user: sanitizeUser(get('SELECT * FROM users WHERE id = ?', [userId])) });
});

router.get('/deposits', (_req, res) => {
	const deposits = all(
		`SELECT d.*, u.username, u.full_name
		 FROM deposits d JOIN users u ON u.id = d.user_id
		 ORDER BY CASE WHEN d.status = 'pending' THEN 0 ELSE 1 END, d.id DESC
		 LIMIT 150`,
	);
	return res.json({ deposits });
});

router.post('/deposits/:id/approve', (req, res) => {
	try {
		const id = Number(req.params.id);
		const dep = get('SELECT * FROM deposits WHERE id = ?', [id]);
		if (!dep) return res.status(404).json({ error: 'Không tìm thấy phiếu nạp.' });
		if (dep.status !== 'pending') return res.status(400).json({ error: 'Phiếu nạp này đã được xử lý trước đó.' });

		execTransaction(() => {
			const user = get('SELECT * FROM users WHERE id = ?', [dep.user_id]);
			const totalCredit = Number(dep.amount) + Number(dep.bonus || 0);
			const balanceBefore = Number(user.balance);
			const balanceAfter = balanceBefore + totalCredit;
			const newDeposited = Number(user.total_deposited) + Number(dep.amount);
			const newTier = computeTierFromDeposited(newDeposited, user.tier);

			run(
				`UPDATE deposits SET status = 'approved', approved_by = ?, updated_at = datetime('now') WHERE id = ?`,
				[req.user.id, id],
				{ skipSave: true },
			);
			run(
				'UPDATE users SET balance = ?, total_deposited = ?, tier = ? WHERE id = ?',
				[balanceAfter, newDeposited, newTier, dep.user_id],
				{ skipSave: true },
			);
			run(
				`INSERT INTO transactions (user_id, type, amount, balance_before, balance_after, description, ref_id)
				 VALUES (?, 'deposit', ?, ?, ?, ?, ?)`,
				[
					dep.user_id,
					totalCredit,
					balanceBefore,
					balanceAfter,
					`Duyệt nạp VietQR #${dep.id} (${dep.transfer_code})`,
					`DEP-${dep.id}`,
				],
				{ skipSave: true },
			);
		});

		return res.json({ message: `Đã duyệt phiếu nạp #${id} và cộng tiền cho khách!` });
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

router.post('/deposits/:id/reject', (req, res) => {
	const id = Number(req.params.id);
	const dep = get('SELECT * FROM deposits WHERE id = ?', [id]);
	if (!dep) return res.status(404).json({ error: 'Không tìm thấy phiếu nạp.' });
	if (dep.status !== 'pending') return res.status(400).json({ error: 'Phiếu nạp này đã được xử lý.' });

	run(
		`UPDATE deposits SET status = 'rejected', note = ?, approved_by = ?, updated_at = datetime('now') WHERE id = ?`,
		[String(req.body.note || 'Chưa nhận được giao dịch chuyển khoản'), req.user.id, id],
	);
	return res.json({ message: `Đã từ chối phiếu nạp #${id}.` });
});

// 6. Announcements Management
router.get('/announcements', (_req, res) => {
	return res.json({
		announcements: all('SELECT * FROM announcements ORDER BY is_pinned DESC, id DESC'),
	});
});

router.post('/announcements', (req, res) => {
	const title = String(req.body.title || '').trim();
	const content = String(req.body.content || '').trim();
	const level = String(req.body.level || 'info');
	const isPinned = req.body.is_pinned ? 1 : 0;
	if (!title || !content) return res.status(400).json({ error: 'Nhập tiêu đề và nội dung thông báo.' });
	const r = run(
		'INSERT INTO announcements (title, content, level, is_pinned) VALUES (?, ?, ?, ?)',
		[title, content, level, isPinned],
	);
	return res.status(201).json({ announcement: get('SELECT * FROM announcements WHERE id = ?', [r.lastInsertRowid]) });
});

router.delete('/announcements/:id', (req, res) => {
	run('DELETE FROM announcements WHERE id = ?', [Number(req.params.id)]);
	return res.json({ message: 'Đã xóa thông báo.' });
});

// 7. Digital Resources Store & Inventory Management
router.get('/resources/products', (_req, res) => {
	const products = all(
		`SELECT p.*,
		        (SELECT COUNT(*) FROM resource_stock_items s WHERE s.product_id = p.id AND s.status = 'available') AS available_stock,
		        (SELECT COUNT(*) FROM resource_stock_items s WHERE s.product_id = p.id AND s.status = 'sold') AS sold_stock,
		        (SELECT COALESCE(SUM(o.total_price), 0) FROM resource_orders o WHERE o.product_id = p.id AND o.status = 'completed') AS total_revenue
		 FROM resource_products p
		 ORDER BY p.sort_order ASC, p.id DESC`,
	);
	return res.json({ products });
});

router.post('/resources/products', (req, res) => {
	try {
		const {
			category,
			name,
			description,
			country,
			warranty,
			format_hint,
			price,
			original_price,
			badge,
			is_active,
		} = req.body;
		if (!category || !name) {
			return res.status(400).json({ error: 'Vui lòng nhập danh mục và tên sản phẩm tài nguyên.' });
		}
		const r = run(
			`INSERT INTO resource_products (category, name, description, country, warranty, format_hint, price, original_price, badge, is_active)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			[
				String(category).trim(),
				String(name).trim(),
				String(description || '').trim(),
				String(country || 'VN').trim(),
				String(warranty || 'Bảo hành đăng nhập lần đầu 24h').trim(),
				String(format_hint || 'UID|PASS|2FA|MAIL').trim(),
				Math.max(0, Math.round(Number(price || 0))),
				Math.max(0, Math.round(Number(original_price || 0))),
				String(badge || '').trim(),
				is_active === false ? 0 : 1,
			],
		);
		return res
			.status(201)
			.json({ product: get('SELECT * FROM resource_products WHERE id = ?', [r.lastInsertRowid]) });
	} catch (err) {
		return res.status(400).json({ error: err.message });
	}
});

router.put('/resources/products/:id', (req, res) => {
	const id = Number(req.params.id);
	const existing = get('SELECT * FROM resource_products WHERE id = ?', [id]);
	if (!existing) return res.status(404).json({ error: 'Không tìm thấy sản phẩm tài nguyên.' });

	run(
		`UPDATE resource_products
		 SET category = ?, name = ?, description = ?, country = ?, warranty = ?, format_hint = ?,
		     price = ?, original_price = ?, badge = ?, is_active = ?, updated_at = datetime('now')
		 WHERE id = ?`,
		[
			req.body.category ?? existing.category,
			req.body.name ?? existing.name,
			req.body.description ?? existing.description,
			req.body.country ?? existing.country,
			req.body.warranty ?? existing.warranty,
			req.body.format_hint ?? existing.format_hint,
			req.body.price !== undefined ? Math.max(0, Math.round(Number(req.body.price))) : existing.price,
			req.body.original_price !== undefined
				? Math.max(0, Math.round(Number(req.body.original_price)))
				: existing.original_price,
			req.body.badge ?? existing.badge,
			req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active,
			id,
		],
	);
	return res.json({ product: get('SELECT * FROM resource_products WHERE id = ?', [id]) });
});

router.delete('/resources/products/:id', (req, res) => {
	const id = Number(req.params.id);
	const existing = get('SELECT * FROM resource_products WHERE id = ?', [id]);
	if (!existing) return res.status(404).json({ error: 'Không tìm thấy sản phẩm.' });

	const orderRef = get('SELECT COUNT(*) AS count FROM resource_orders WHERE product_id = ?', [id]);
	if (orderRef && orderRef.count > 0) {
		run("UPDATE resource_products SET is_active = 0, updated_at = datetime('now') WHERE id = ?", [
			id,
		]);
		return res.json({
			archived: true,
			message: 'Sản phẩm đã có khách mua nên hệ thống tự động ẩn thay vì xóa vĩnh viễn.',
		});
	}

	execTransaction(() => {
		run('DELETE FROM resource_stock_items WHERE product_id = ?', [id], { skipSave: true });
		run('DELETE FROM resource_products WHERE id = ?', [id], { skipSave: true });
	});
	return res.json({ archived: false, message: 'Đã xóa sản phẩm và tồn kho kèm theo!' });
});

router.get('/resources/products/:id/stock', (req, res) => {
	const productId = Number(req.params.id);
	const product = get('SELECT * FROM resource_products WHERE id = ?', [productId]);
	if (!product) return res.status(404).json({ error: 'Không tìm thấy sản phẩm.' });

	const items = all(
		`SELECT id, content, status, order_id, created_at, sold_at
		 FROM resource_stock_items
		 WHERE product_id = ?
		 ORDER BY CASE WHEN status = 'available' THEN 0 ELSE 1 END, id DESC
		 LIMIT 300`,
		[productId],
	);
	return res.json({ product, items });
});

router.post('/resources/products/:id/stock', (req, res) => {
	try {
		const productId = Number(req.params.id);
		const product = get('SELECT * FROM resource_products WHERE id = ?', [productId]);
		if (!product) return res.status(404).json({ error: 'Không tìm thấy sản phẩm.' });

		const rawLines = Array.isArray(req.body.lines)
			? req.body.lines
			: String(req.body.content || '').split('\n');
		const cleaned = rawLines.map((l) => String(l || '').trim()).filter(Boolean);
		if (cleaned.length === 0) {
			return res.status(400).json({ error: 'Vui lòng dán ít nhất 1 dòng tài nguyên để nhập kho.' });
		}

		const dedupe = req.body.dedupe !== false;
		const existingSet = new Set(
			dedupe
				? all('SELECT content FROM resource_stock_items WHERE product_id = ?', [productId]).map(
						(r) => r.content,
				  )
				: [],
		);

		let added = 0;
		let skipped = 0;
		execTransaction(() => {
			cleaned.forEach((line) => {
				if (dedupe && existingSet.has(line)) {
					skipped += 1;
					return;
				}
				existingSet.add(line);
				run(
					`INSERT INTO resource_stock_items (product_id, content, status) VALUES (?, ?, 'available')`,
					[productId, line],
					{ skipSave: true },
				);
				added += 1;
			});
		});

		return res.status(201).json({
			added,
			skipped,
			message: `Đã nhập kho thành công ${added} dòng tài nguyên${skipped > 0 ? ` (bỏ qua ${skipped} dòng trùng)` : ''}!`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

router.delete('/resources/stock/:itemId', (req, res) => {
	const itemId = Number(req.params.itemId);
	const item = get('SELECT * FROM resource_stock_items WHERE id = ?', [itemId]);
	if (!item) return res.status(404).json({ error: 'Không tìm thấy dòng tồn kho.' });
	if (item.status === 'sold') {
		return res.status(400).json({ error: 'Không thể xóa dòng tài nguyên đã giao cho khách.' });
	}
	run('DELETE FROM resource_stock_items WHERE id = ?', [itemId]);
	return res.json({ message: 'Đã xóa dòng tồn kho.' });
});

router.delete('/resources/products/:id/stock-available', (req, res) => {
	const productId = Number(req.params.id);
	run(`DELETE FROM resource_stock_items WHERE product_id = ? AND status = 'available'`, [
		productId,
	]);
	return res.json({ message: 'Đã dọn sạch toàn bộ tồn kho chưa bán của sản phẩm này.' });
});

router.get('/resources/orders', (_req, res) => {
	const orders = all(
		`SELECT o.*, u.username, u.full_name
		 FROM resource_orders o
		 JOIN users u ON u.id = o.user_id
		 ORDER BY o.id DESC
		 LIMIT 200`,
	);
	return res.json({ orders });
});

module.exports = router;
