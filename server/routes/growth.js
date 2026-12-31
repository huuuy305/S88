const express = require('express');
const { all, get, run, execTransaction, getAllSettings } = require('../db');
const { requireAuth, requireAdmin, optionalAuth, sanitizeUser, getEffectiveRate } = require('../middleware/auth');
const { computeOrderCharge, computeProviderCost } = require('../services/pricingEngine');
const { applyWalletDelta } = require('../services/walletService');
const telegramService = require('../services/telegramService');
const leaderboardService = require('../services/leaderboardService');
const { resolveBatchLinks } = require('../services/uidResolverService');
const { promoLimiter, getClientIp } = require('../middleware/rateLimit');

const router = express.Router();

const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const WEEKDAY_FULL_LABELS = [
	'Thứ 2',
	'Thứ 3',
	'Thứ 4',
	'Thứ 5',
	'Thứ 6',
	'Thứ 7',
	'Chủ nhật',
];

function getVnWeekContext() {
	// Vietnam timezone (UTC+7) Monday (T2) -> Sunday (CN) calendar week
	const vnNow = new Date(Date.now() + 7 * 3600 * 1000);
	const todayIso = vnNow.toISOString().slice(0, 10);
	const jsDay = vnNow.getUTCDay(); // 0=Sun, 1=Mon..6=Sat
	const todayIndex = jsDay === 0 ? 6 : jsDay - 1; // 0=T2 .. 6=CN
	const mondayMs = Date.UTC(
		vnNow.getUTCFullYear(),
		vnNow.getUTCMonth(),
		vnNow.getUTCDate() - todayIndex,
	);
	const days = WEEKDAY_LABELS.map((label, idx) => {
		const d = new Date(mondayMs + idx * 86400000);
		const iso = d.toISOString().slice(0, 10);
		return {
			day_number: idx + 1,
			label,
			full_label: WEEKDAY_FULL_LABELS[idx],
			date: iso,
			short_date: `${String(d.getUTCDate()).padStart(2, '0')}/${String(
				d.getUTCMonth() + 1,
			).padStart(2, '0')}`,
			is_today: idx === todayIndex,
			is_past: idx < todayIndex,
			is_future: idx > todayIndex,
		};
	});
	return {
		todayIso,
		todayIndex,
		mondayIso: days[0].date,
		sundayIso: days[6].date,
		days,
	};
}

function parseCheckinRewards(raw) {
	const list = String(raw || '100,100,100,100,100,100,100')
		.split(',')
		.map((x) => Math.max(0, Math.round(Number(x.trim()))))
		.filter((n) => Number.isFinite(n));
	while (list.length < 7) list.push(list[list.length - 1] || 100);
	return list.slice(0, 7);
}

// ==================== 1. VIP MONTHLY SUBSCRIPTIONS (AUTO-LIKE / AUTO-VIEW) ====================
router.get('/subscriptions', requireAuth, (req, res) => {
	const settings = getAllSettings();
	const subscriptions = all(
		'SELECT * FROM vip_subscriptions WHERE user_id = ? ORDER BY id DESC LIMIT 100',
		[req.user.id],
	);
	return res.json({
		subscriptions,
		vip_discount_percent: Number(settings.vip_discount_percent ?? 10),
	});
});

router.post('/subscriptions', requireAuth, (req, res) => {
	try {
		const serviceId = Number(req.body.service_id);
		const targetLink = String(req.body.target_link || '').trim();
		const targetLabel = String(req.body.target_label || '').trim();
		const postsPerDay = Math.round(Number(req.body.posts_per_day || 5));
		const qtyPerPost = Math.round(Number(req.body.qty_per_post || 100));
		const durationDays = Math.round(Number(req.body.duration_days || 30));
		const allowedReactions = ['like', 'love', 'care', 'haha', 'wow', 'sad', 'angry'];
		const rawReaction = String(req.body.reactions || 'like')
			.trim()
			.toLowerCase()
			.split(',')[0]
			.trim();
		const reactions = allowedReactions.includes(rawReaction) ? rawReaction : 'like';
		const note = String(req.body.note || '').trim();

		if (!targetLink || targetLink.length < 4) {
			return res.status(400).json({ error: 'Vui lòng nhập Link Profile / Fanpage / Kênh cần cài VIP.' });
		}
		if (!Number.isInteger(postsPerDay) || postsPerDay < 1 || postsPerDay > 30) {
			return res.status(400).json({ error: 'Số bài tự động mỗi ngày phải từ 1 đến 30 bài.' });
		}
		if (!Number.isInteger(qtyPerPost) || qtyPerPost < 20 || qtyPerPost > 20000) {
			return res.status(400).json({ error: 'Số lượng mỗi bài phải từ 20 đến 20.000.' });
		}
		if (![7, 15, 30, 60, 90].includes(durationDays)) {
			return res.status(400).json({ error: 'Thời hạn gói VIP hỗ trợ 7, 15, 30, 60 hoặc 90 ngày.' });
		}

		const service = get('SELECT * FROM services WHERE id = ? AND is_active = 1', [serviceId]);
		if (!service) {
			return res.status(404).json({ error: 'Dịch vụ không tồn tại hoặc đang tạm ẩn.' });
		}
		if (service.service_status === 'maintenance') {
			return res.status(400).json({
				error: service.status_note
					? `Server này đang bảo trì: ${service.status_note}`
					: 'Server này hiện đang bảo trì, vui lòng chọn Server ổn định khác!',
			});
		}

		// Total projected volume with configurable monthly VIP discount on top of user's VIP tier rate
		const settings = getAllSettings();
		const vipDiscountPct = Math.max(0, Math.min(50, Number(settings.vip_discount_percent ?? 10)));
		const totalQty = postsPerDay * qtyPerPost * durationDays;
		const tierRate = getEffectiveRate(service.sell_rate, req.user.tier);
		const bundleUnitRate = Math.max(100, Math.round((tierRate * (100 - vipDiscountPct)) / 100));
		const totalCharge = computeOrderCharge(bundleUnitRate, totalQty);
		const providerCost = computeProviderCost(service.provider_rate, totalQty);

		const expiresAt = new Date(Date.now() + durationDays * 86400000).toISOString().slice(0, 19).replace('T', ' ');

		const subId = execTransaction(() => {
			applyWalletDelta({
				userId: req.user.id,
				type: 'order',
				delta: -totalCharge,
				spentDelta: totalCharge,
				description: `Đăng ký VIP ${durationDays} ngày (${postsPerDay} bài/ngày × ${qtyPerPost}) - ${service.name}`,
				refId: `VIP-NEW`,
				inTransaction: true,
			});

			const r = run(
				`INSERT INTO vip_subscriptions
				 (user_id, service_id, platform, service_name, target_link, target_label,
				  posts_per_day, qty_per_post, duration_days, reactions, unit_rate,
				  total_charge, provider_cost, status, expires_at, note)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
				[
					req.user.id,
					service.id,
					service.platform,
					service.name,
					targetLink,
					targetLabel || targetLink.slice(0, 42),
					postsPerDay,
					qtyPerPost,
					durationDays,
					reactions,
					bundleUnitRate,
					totalCharge,
					providerCost,
					expiresAt,
					note,
				],
				{ skipSave: true },
			);
			return r.lastInsertRowid;
		});

		const subscription = get('SELECT * FROM vip_subscriptions WHERE id = ?', [subId]);
		const updatedUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);

		telegramService.sendTelegramMessage(
			`👑 <b>GÓI VIP TỰ ĐỘNG MỚI #${subId}</b>\nKhách: <code>@${req.user.username}</code>\nDịch vụ: ${service.name}\nCấu hình: <b>${postsPerDay} bài/ngày × ${qtyPerPost} (${durationDays} ngày)</b>\nThanh toán: <b>${totalCharge.toLocaleString(
				'vi-VN',
			)} đ</b>\nLink: ${targetLink}`,
		);

		return res.status(201).json({
			subscription,
			user: sanitizeUser(updatedUser),
			message: `Kích hoạt gói VIP #${subId} (${durationDays} ngày) thành công! Hệ thống tự động quét bài mới liên tục.`,
		});
	} catch (err) {
		return res.status(err.status || 500).json({ error: err.message });
	}
});

router.patch('/subscriptions/:id/status', requireAuth, (req, res) => {
	const id = Number(req.params.id);
	const sub = get('SELECT * FROM vip_subscriptions WHERE id = ? AND user_id = ?', [id, req.user.id]);
	if (!sub) return res.status(404).json({ error: 'Không tìm thấy gói VIP.' });
	if (sub.status === 'canceled' || sub.status === 'expired') {
		return res.status(400).json({ error: 'Gói VIP này đã kết thúc hoặc bị hủy.' });
	}
	const nextStatus = req.body.status === 'paused' ? 'paused' : 'active';
	run(
		`UPDATE vip_subscriptions SET status = ?, updated_at = datetime('now') WHERE id = ?`,
		[nextStatus, id],
	);
	return res.json({
		subscription: get('SELECT * FROM vip_subscriptions WHERE id = ?', [id]),
		message: nextStatus === 'paused' ? 'Đã tạm dừng quét bài tự động.' : 'Đã bật lại gói VIP tự động.',
	});
});

router.post('/subscriptions/:id/renew', requireAuth, (req, res) => {
	try {
		const id = Number(req.params.id);
		const addDays = Math.round(Number(req.body.days || 30));
		if (![7, 15, 30, 60, 90].includes(addDays)) {
			return res.status(400).json({ error: 'Số ngày gia hạn phải là 7, 15, 30, 60 hoặc 90 ngày.' });
		}
		const sub = get('SELECT * FROM vip_subscriptions WHERE id = ? AND user_id = ?', [id, req.user.id]);
		if (!sub) return res.status(404).json({ error: 'Không tìm thấy gói VIP.' });

		const totalQty = sub.posts_per_day * sub.qty_per_post * addDays;
		const renewCharge = computeOrderCharge(sub.unit_rate, totalQty);
		const service = get('SELECT provider_rate FROM services WHERE id = ?', [sub.service_id]);
		const addCost = computeProviderCost(service?.provider_rate || 0, totalQty);

		const baseMs = Math.max(Date.now(), new Date(`${sub.expires_at.replace(' ', 'T')}Z`).getTime() || Date.now());
		const newExpires = new Date(baseMs + addDays * 86400000).toISOString().slice(0, 19).replace('T', ' ');

		execTransaction(() => {
			applyWalletDelta({
				userId: req.user.id,
				type: 'order',
				delta: -renewCharge,
				spentDelta: renewCharge,
				description: `Gia hạn gói VIP #${sub.id} thêm +${addDays} ngày`,
				refId: `VIP-RENEW-${sub.id}`,
				inTransaction: true,
			});
			run(
				`UPDATE vip_subscriptions
				 SET duration_days = duration_days + ?,
				     total_charge = total_charge + ?,
				     provider_cost = provider_cost + ?,
				     status = 'active',
				     expires_at = ?,
				     updated_at = datetime('now')
				 WHERE id = ?`,
				[addDays, renewCharge, addCost, newExpires, id],
				{ skipSave: true },
			);
		});

		const updatedUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
		return res.json({
			subscription: get('SELECT * FROM vip_subscriptions WHERE id = ?', [id]),
			user: sanitizeUser(updatedUser),
			message: `Đã gia hạn gói VIP #${id} thêm +${addDays} ngày!`,
		});
	} catch (err) {
		return res.status(err.status || 500).json({ error: err.message });
	}
});

// ==================== 2. SAVED CLIENT TARGETS / LINKS (AGENCY PRESETS) ====================
router.get('/saved-targets', requireAuth, (req, res) => {
	const targets = all('SELECT * FROM saved_targets WHERE user_id = ? ORDER BY id DESC LIMIT 100', [
		req.user.id,
	]);
	return res.json({ targets });
});

router.post('/saved-targets', requireAuth, (req, res) => {
	const label = String(req.body.label || '').trim();
	const link = String(req.body.link || '').trim();
	const platform = String(req.body.platform || 'facebook').trim().toLowerCase();
	const note = String(req.body.note || '').trim();

	if (!label || !link) {
		return res.status(400).json({ error: 'Vui lòng nhập tên gợi nhớ và đường dẫn Link/UID.' });
	}
	const r = run(
		`INSERT INTO saved_targets (user_id, platform, label, link, note) VALUES (?, ?, ?, ?, ?)`,
		[req.user.id, platform, label, link, note],
	);
	return res.status(201).json({
		target: get('SELECT * FROM saved_targets WHERE id = ?', [r.lastInsertRowid]),
		message: `Đã lưu "${label}" vào sổ Link khách quen!`,
	});
});

router.delete('/saved-targets/:id', requireAuth, (req, res) => {
	const id = Number(req.params.id);
	run('DELETE FROM saved_targets WHERE id = ? AND user_id = ?', [id, req.user.id]);
	return res.json({ message: 'Đã xóa link khỏi danh bạ.' });
});

// ==================== 3. DAILY CHECK-IN (T2 - CN AUTO-RESET EVERY MONDAY) ====================
router.get('/checkin/status', requireAuth, (req, res) => {
	const settings = getAllSettings();
	const enabled = settings.checkin_enabled === '1';
	const rewards = parseCheckinRewards(settings.checkin_rewards);
	const week = getVnWeekContext();

	const totalRow = get('SELECT COUNT(*) AS count FROM daily_checkins WHERE user_id = ?', [
		req.user.id,
	]);
	const totalCheckins = Number(totalRow?.count || 0);
	const weekRows = all(
		`SELECT checkin_date, reward_amount
		 FROM daily_checkins
		 WHERE user_id = ? AND checkin_date >= ? AND checkin_date <= ?
		 ORDER BY checkin_date ASC`,
		[req.user.id, week.mondayIso, week.sundayIso],
	);
	const checkedMap = new Map();
	weekRows.forEach((r) => checkedMap.set(r.checkin_date, Number(r.reward_amount || 0)));

	const checkedToday = checkedMap.has(week.todayIso);
	const weekDays = week.days.map((d, idx) => ({
		...d,
		reward: checkedMap.has(d.date) ? checkedMap.get(d.date) : rewards[idx] || 100,
		checked: checkedMap.has(d.date),
	}));
	const checkedThisWeek = weekDays.filter((d) => d.checked).length;
	const nextDay = week.todayIndex + 1;
	const nextReward = rewards[week.todayIndex] || 100;

	return res.json({
		checkin: {
			enabled,
			today: week.todayIso,
			checked_today: checkedToday,
			current_streak: checkedThisWeek,
			total_checkins: totalCheckins,
			next_day: nextDay,
			next_reward: nextReward,
			requires_deposit: Number(req.user.total_deposited || 0) < 10000,
			min_deposit_required: 10000,
			rewards,
			week_days: weekDays,
		},
	});
});

router.post('/checkin', requireAuth, promoLimiter, (req, res) => {
	try {
		const settings = getAllSettings();
		if (settings.checkin_enabled !== '1') {
			return res.status(400).json({ error: 'Tính năng điểm danh nhận thưởng hiện đang tạm tắt.' });
		}
		if (Number(req.user.total_deposited || 0) < 10000) {
			return res.status(400).json({
				error: 'Tài khoản cần nạp tối thiểu 10.000 đ để kích hoạt điểm danh nhận thưởng hàng ngày.',
			});
		}

		const rewards = parseCheckinRewards(settings.checkin_rewards);
		const week = getVnWeekContext();
		const today = week.todayIso;
		const clientIp = String(getClientIp(req) || '').trim().replace(/^::ffff:/i, '');
		const isRealIp = clientIp && clientIp !== '127.0.0.1' && clientIp !== '::1';

		if (isRealIp) {
			const ipRow = get(
				`SELECT COUNT(DISTINCT user_id) AS cnt
				 FROM daily_checkins
				 WHERE checkin_date = ? AND client_ip = ? AND user_id != ?`,
				[today, clientIp, req.user.id],
			);
			if (Number(ipRow?.cnt || 0) >= 2) {
				return res.status(429).json({
					error: 'Mạng/thiết bị này đã đạt giới hạn tối đa 2 tài khoản điểm danh trong ngày.',
				});
			}
		}

		const already = get(
			'SELECT id FROM daily_checkins WHERE user_id = ? AND checkin_date = ?',
			[req.user.id, today],
		);
		if (already) {
			return res.status(400).json({ error: 'Hôm nay bạn đã điểm danh nhận thưởng rồi! Hẹn gặp lại ngày mai.' });
		}

		const streakDay = week.todayIndex + 1; // 1 (T2) .. 7 (CN)
		const todayMeta = week.days[week.todayIndex];
		const rewardAmount = rewards[week.todayIndex] || 100;

		execTransaction(() => {
			run(
				`INSERT INTO daily_checkins (user_id, checkin_date, streak_day, reward_amount, client_ip) VALUES (?, ?, ?, ?, ?)`,
				[req.user.id, today, streakDay, rewardAmount, isRealIp ? clientIp : ''],
				{ skipSave: true },
			);
			applyWalletDelta({
				userId: req.user.id,
				type: 'checkin',
				delta: rewardAmount,
				description: `Điểm danh ${todayMeta.full_label} (${today})`,
				refId: `CHK-${today}`,
				inTransaction: true,
			});
		});

		const updatedUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
		return res.status(201).json({
			streak_day: streakDay,
			reward_amount: rewardAmount,
			user: sanitizeUser(updatedUser),
			message:
				streakDay === 7
					? `Điểm danh ${todayMeta.full_label} thành công! Đã cộng +${rewardAmount.toLocaleString(
							'vi-VN',
					  )} đ - Thứ 2 tuần tới tự động mở lịch điểm danh mới!`
					: `Điểm danh ${todayMeta.full_label} thành công! Đã cộng +${rewardAmount.toLocaleString(
							'vi-VN',
					  )} đ vào ví S88.`,
		});
	} catch (err) {
		return res.status(err.status || 400).json({ error: err.message });
	}
});

// ==================== 4. WHITE-LABEL CHILD PANEL RESELLER RENTAL ====================
router.get('/child-panels', requireAuth, (req, res) => {
	const settings = getAllSettings();
	const panels = all(
		'SELECT * FROM child_panel_requests WHERE user_id = ? ORDER BY id DESC LIMIT 50',
		[req.user.id],
	);
	return res.json({
		config: {
			monthly_price: Number(settings.child_panel_price_monthly || 299000),
			nameservers: String(settings.child_panel_nameservers || 'ns1.s88cloud.vn\nns2.s88cloud.vn')
				.split('\n')
				.map((x) => x.trim())
				.filter(Boolean),
		},
		panels,
	});
});

router.post('/child-panels', requireAuth, (req, res) => {
	try {
		const domain = String(req.body.domain || '')
			.trim()
			.toLowerCase()
			.replace(/^https?:\/\//, '')
			.replace(/\/.*$/, '');
		const brandName = String(req.body.brand_name || '').trim();
		const adminUsername = String(req.body.admin_username || 'admin').trim();
		const currency = String(req.body.currency || 'VND').toUpperCase() === 'USD' ? 'USD' : 'VND';

		if (!domain || !domain.includes('.') || domain.length < 4) {
			return res.status(400).json({ error: 'Vui lòng nhập tên miền hợp lệ (VD: shopsubcuaban.vn).' });
		}
		if (!brandName) {
			return res.status(400).json({ error: 'Vui lòng nhập tên thương hiệu hiển thị cho Web Con.' });
		}

		const settings = getAllSettings();
		const monthlyPrice = Number(settings.child_panel_price_monthly || 299000);
		const nameservers = String(settings.child_panel_nameservers || 'ns1.s88cloud.vn\nns2.s88cloud.vn');
		const expiresAt = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 19).replace('T', ' ');

		const panelId = execTransaction(() => {
			applyWalletDelta({
				userId: req.user.id,
				type: 'order',
				delta: -monthlyPrice,
				spentDelta: monthlyPrice,
				description: `Đăng ký thuê Web Con (Child Panel) 1 tháng: ${domain}`,
				refId: `CP-${domain}`,
				inTransaction: true,
			});
			const r = run(
				`INSERT INTO child_panel_requests (user_id, domain, brand_name, admin_username, currency, monthly_price, status, nameservers, expires_at)
				 VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
				[req.user.id, domain, brandName, adminUsername, currency, monthlyPrice, nameservers, expiresAt],
				{ skipSave: true },
			);
			return r.lastInsertRowid;
		});

		const panel = get('SELECT * FROM child_panel_requests WHERE id = ?', [panelId]);
		const updatedUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);

		telegramService.sendTelegramMessage(
			`🌐 <b>YÊU CẦU TẠO WEB CON MỚI #${panelId}</b>\nĐại lý: <code>@${req.user.username}</code>\nTên miền: <b>${domain}</b>\nThương hiệu: ${brandName}\nPhí tháng: <b>${monthlyPrice.toLocaleString(
				'vi-VN',
			)} đ</b>`,
		);

		return res.status(201).json({
			panel,
			user: sanitizeUser(updatedUser),
			message: `Đã gửi yêu cầu khởi tạo Web Con "${domain}" thành công! Hãy trỏ DNS theo hướng dẫn bên dưới.`,
		});
	} catch (err) {
		return res.status(err.status || 400).json({ error: err.message });
	}
});

// ==================== 5. MONTHLY MULTI-CATEGORY LEADERBOARD (ĐUA TOP THÁNG CHỐNG GIAN LẬN) ====================
router.get('/leaderboard', requireAuth, (req, res) => {
	const monthKey = String(req.query.month || '').trim();
	const category = String(req.query.category || 'smm').trim().toLowerCase();
	const rawLimit = Number(req.query.limit || 50);
	const limit = Math.max(5, Math.min(50, Number.isFinite(rawLimit) ? Math.round(rawLimit) : 50));
	const board = leaderboardService.computeMonthlyLeaderboard({
		monthKey,
		category,
		includeAdminData: false,
		viewerUserId: req.user.id,
		limit,
	});
	return res.json(board);
});

// ==================== 6. COMMUNITY FREE MMO TOOLS SHARING HUB ====================
router.get('/shared-tools', optionalAuth, (req, res) => {
	const includeInactive = req.user?.role === 'admin' && req.query.include_inactive === '1';
	const tools = all(
		`SELECT * FROM shared_free_tools
		 ${includeInactive ? '' : 'WHERE is_active = 1'}
		 ORDER BY downloads_count DESC, sort_order ASC, id DESC`,
	);
	return res.json({ tools });
});

router.post('/shared-tools/:id/download', optionalAuth, (req, res) => {
	const id = Number(req.params.id);
	const tool = get('SELECT * FROM shared_free_tools WHERE id = ? AND is_active = 1', [id]);
	if (!tool) return res.status(404).json({ error: 'Không tìm thấy công cụ chia sẻ này.' });
	run(
		"UPDATE shared_free_tools SET downloads_count = downloads_count + 1, updated_at = datetime('now') WHERE id = ?",
		[id],
	);
	const updated = get('SELECT * FROM shared_free_tools WHERE id = ?', [id]);
	return res.json({ tool: updated });
});

router.post('/shared-tools', requireAuth, requireAdmin, (req, res) => {
	const title = String(req.body.title || '').trim();
	const category = String(req.body.category || 'Tool & Extension').trim() || 'Tool & Extension';
	const version = String(req.body.version || 'v1.0').trim() || 'v1.0';
	const platform = String(req.body.platform || 'Web / Chrome').trim() || 'Web / Chrome';
	const description = String(req.body.description || '').trim();
	const downloadUrl = String(req.body.download_url || '').trim();
	const guideNote = String(req.body.guide_note || '').trim();
	const badge = String(req.body.badge || 'Miễn phí').trim();
	const icon = String(req.body.icon || 'Extension').trim() || 'Extension';
	const isFeatured = req.body.is_featured ? 1 : 0;
	const isActive = req.body.is_active === false ? 0 : 1;
	const sortOrder = Math.round(Number(req.body.sort_order || 0));

	if (title.length < 3) {
		return res.status(400).json({ error: 'Tên bài viết / công cụ phải có ít nhất 3 ký tự.' });
	}
	if (downloadUrl && !/^https?:\/\//i.test(downloadUrl)) {
		return res.status(400).json({ error: 'Đường dẫn tải/mở (nếu có) phải bắt đầu bằng http:// hoặc https://.' });
	}

	const r = run(
		`INSERT INTO shared_free_tools
		 (title, category, version, platform, description, download_url, guide_note, badge, icon, is_featured, is_active, sort_order)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		[title, category, version, platform, description, downloadUrl, guideNote, badge, icon, isFeatured, isActive, sortOrder],
	);
	return res.status(201).json({
		tool: get('SELECT * FROM shared_free_tools WHERE id = ?', [r.lastInsertRowid]),
		message: 'Đã đăng chia sẻ công cụ MMO miễn phí mới.',
	});
});

router.put('/shared-tools/:id', requireAuth, requireAdmin, (req, res) => {
	const id = Number(req.params.id);
	const existing = get('SELECT * FROM shared_free_tools WHERE id = ?', [id]);
	if (!existing) return res.status(404).json({ error: 'Không tìm thấy công cụ cần sửa.' });

	const title = String(req.body.title ?? existing.title).trim();
	const category = String(req.body.category ?? existing.category).trim() || 'Tool & Extension';
	const version = String(req.body.version ?? existing.version).trim() || 'v1.0';
	const platform = String(req.body.platform ?? existing.platform).trim() || 'Web / Chrome';
	const description = String(req.body.description ?? existing.description).trim();
	const downloadUrl = String(req.body.download_url ?? existing.download_url).trim();
	const guideNote = String(req.body.guide_note ?? existing.guide_note).trim();
	const badge = String(req.body.badge ?? existing.badge).trim();
	const icon = String(req.body.icon ?? existing.icon).trim() || 'Extension';
	const isFeatured = req.body.is_featured !== undefined ? (req.body.is_featured ? 1 : 0) : existing.is_featured;
	const isActive = req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : existing.is_active;
	const sortOrder = req.body.sort_order !== undefined ? Math.round(Number(req.body.sort_order || 0)) : existing.sort_order;

	if (title.length < 3) {
		return res.status(400).json({ error: 'Tên bài viết / công cụ phải có ít nhất 3 ký tự.' });
	}
	if (downloadUrl && !/^https?:\/\//i.test(downloadUrl)) {
		return res.status(400).json({ error: 'Đường dẫn tải/mở (nếu có) phải bắt đầu bằng http:// hoặc https://.' });
	}

	run(
		`UPDATE shared_free_tools
		 SET title = ?, category = ?, version = ?, platform = ?, description = ?,
		     download_url = ?, guide_note = ?, badge = ?, icon = ?,
		     is_featured = ?, is_active = ?, sort_order = ?, updated_at = datetime('now')
		 WHERE id = ?`,
		[title, category, version, platform, description, downloadUrl, guideNote, badge, icon, isFeatured, isActive, sortOrder, id],
	);
	return res.json({
		tool: get('SELECT * FROM shared_free_tools WHERE id = ?', [id]),
		message: 'Đã cập nhật thông tin công cụ chia sẻ.',
	});
});

router.delete('/shared-tools/:id', requireAuth, requireAdmin, (req, res) => {
	const id = Number(req.params.id);
	const existing = get('SELECT id FROM shared_free_tools WHERE id = ?', [id]);
	if (!existing) return res.status(404).json({ error: 'Không tìm thấy công cụ cần xóa.' });
	run('DELETE FROM shared_free_tools WHERE id = ?', [id]);
	return res.json({ message: 'Đã xóa công cụ khỏi kho chia sẻ.' });
});

// ==================== 7. MULTI-PLATFORM POST & PROFILE UID RESOLVER + LIVE PRIVACY CHECK ====================
router.post('/tools/resolve-uid', optionalAuth, async (req, res) => {
	try {
		const rawLinks = Array.isArray(req.body?.links)
			? req.body.links
			: String(req.body?.text || '')
					.split(/\r?\n/)
					.map((x) => x.trim())
					.filter(Boolean);

		if (rawLinks.length === 0) {
			return res.status(400).json({ error: 'Vui lòng dán ít nhất 1 đường dẫn bài viết hoặc trang cá nhân.' });
		}
		const { results, summary } = await resolveBatchLinks(rawLinks);
		return res.json({ results, summary });
	} catch (err) {
		return res.status(500).json({ error: err.message || 'Không thể kiểm tra liên kết lúc này.' });
	}
});

module.exports = router;
