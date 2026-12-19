const express = require('express');
const { all, get, run, execTransaction, getAllSettings } = require('../db');
const { requireAuth, sanitizeUser, getEffectiveRate } = require('../middleware/auth');
const { computeOrderCharge, computeProviderCost } = require('../services/pricingEngine');
const { applyWalletDelta } = require('../services/walletService');
const telegramService = require('../services/telegramService');
const leaderboardService = require('../services/leaderboardService');
const { promoLimiter } = require('../middleware/rateLimit');

const router = express.Router();

function getTodayIsoDate() {
	// Vietnam timezone (UTC+7) YYYY-MM-DD so daily check-in resets at midnight VN time
	const vn = new Date(Date.now() + 7 * 3600 * 1000);
	return vn.toISOString().slice(0, 10);
}

function parseCheckinRewards(raw) {
	const list = String(raw || '200,200,200,200,200,200,200')
		.split(',')
		.map((x) => Math.max(0, Math.round(Number(x.trim()))))
		.filter((n) => Number.isFinite(n));
	while (list.length < 7) list.push(list[list.length - 1] || 200);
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
			message: `Kích hoạt gói VIP #${subId} (${durationDays} ngày) thành công! Hệ thống tự động quét bài mới 24/7.`,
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

// ==================== 3. DAILY CHECK-IN 7-DAY AUTO-RESET WEEKLY CYCLE ====================
router.get('/checkin/status', requireAuth, (req, res) => {
	const settings = getAllSettings();
	const enabled = settings.checkin_enabled === '1';
	const rewards = parseCheckinRewards(settings.checkin_rewards);
	const today = getTodayIsoDate();

	const totalRow = get('SELECT COUNT(*) AS count FROM daily_checkins WHERE user_id = ?', [
		req.user.id,
	]);
	const totalCheckins = Number(totalRow?.count || 0);
	const recent = all(
		'SELECT * FROM daily_checkins WHERE user_id = ? ORDER BY checkin_date DESC LIMIT 14',
		[req.user.id],
	);
	const todayRow = recent.find((r) => r.checkin_date === today);
	const checkedToday = Boolean(todayRow);

	// Continuous weekly cycle: every 7 check-ins completes a week and auto-resets to Day 1 of the next week
	const weekNumber = checkedToday
		? Math.floor(Math.max(0, totalCheckins - 1) / 7) + 1
		: Math.floor(totalCheckins / 7) + 1;
	const currentStreak = checkedToday
		? ((Math.max(0, totalCheckins - 1) % 7) + 1)
		: (totalCheckins % 7);
	const nextDay = checkedToday ? currentStreak : (totalCheckins % 7) + 1;
	const nextReward = rewards[nextDay - 1] || 200;

	return res.json({
		checkin: {
			enabled,
			today,
			checked_today: checkedToday,
			current_streak: currentStreak,
			week_number: weekNumber,
			total_checkins: totalCheckins,
			next_day: nextDay,
			next_reward: nextReward,
			rewards,
			recent,
		},
	});
});

router.post('/checkin', requireAuth, promoLimiter, (req, res) => {
	try {
		const settings = getAllSettings();
		if (settings.checkin_enabled !== '1') {
			return res.status(400).json({ error: 'Tính năng điểm danh nhận thưởng hiện đang tạm tắt.' });
		}
		const rewards = parseCheckinRewards(settings.checkin_rewards);
		const today = getTodayIsoDate();

		const already = get(
			'SELECT id FROM daily_checkins WHERE user_id = ? AND checkin_date = ?',
			[req.user.id, today],
		);
		if (already) {
			return res.status(400).json({ error: 'Hôm nay bạn đã điểm danh nhận thưởng rồi! Hẹn gặp lại ngày mai.' });
		}

		const totalBefore = Number(
			get('SELECT COUNT(*) AS count FROM daily_checkins WHERE user_id = ?', [req.user.id])
				?.count || 0,
		);
		const weekNumber = Math.floor(totalBefore / 7) + 1;
		const streakDay = (totalBefore % 7) + 1;
		const rewardAmount = rewards[streakDay - 1] || 200;

		execTransaction(() => {
			run(
				`INSERT INTO daily_checkins (user_id, checkin_date, streak_day, reward_amount) VALUES (?, ?, ?, ?)`,
				[req.user.id, today, streakDay, rewardAmount],
				{ skipSave: true },
			);
			applyWalletDelta({
				userId: req.user.id,
				type: 'checkin',
				delta: rewardAmount,
				description: `Điểm danh hàng ngày — Ngày ${streakDay}/7 (${today})`,
				refId: `CHK-${today}`,
				inTransaction: true,
			});
		});

		const updatedUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
		return res.status(201).json({
			streak_day: streakDay,
			week_number: weekNumber,
			total_checkins: totalBefore + 1,
			reward_amount: rewardAmount,
			user: sanitizeUser(updatedUser),
			message:
				streakDay === 7
					? `Hoàn thành đủ 7/7 ngày! Đã cộng +${rewardAmount.toLocaleString(
							'vi-VN',
					  )} đ — Ngày mai tự động mở chu kỳ 7 ngày mới!`
					: `Điểm danh Ngày ${streakDay}/7 thành công! Đã cộng +${rewardAmount.toLocaleString(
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
	const category = String(req.query.category || 'spend').trim().toLowerCase();
	const rawLimit = Number(req.query.limit || 25);
	const limit = Math.max(5, Math.min(100, Number.isFinite(rawLimit) ? Math.round(rawLimit) : 25));
	const board = leaderboardService.computeMonthlyLeaderboard({
		monthKey,
		category,
		includeAdminData: false,
		viewerUserId: req.user.id,
		limit,
	});
	return res.json(board);
});

module.exports = router;
