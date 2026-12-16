const express = require('express');
const { all, get, getAllSettings } = require('../db');
const { optionalAuth, getEffectiveRate, TIER_CONFIG } = require('../middleware/auth');

const router = express.Router();

router.get('/public/overview', (_req, res) => {
	const settings = getAllSettings();
	const serviceCount = get('SELECT COUNT(*) AS count FROM services WHERE is_active = 1')?.count || 0;
	const orderCount = get('SELECT COUNT(*) AS count FROM orders')?.count || 0;
	const userCount = get('SELECT COUNT(*) AS count FROM users')?.count || 0;
	const announcements = all(
		'SELECT id, title, content, level, is_pinned, created_at FROM announcements ORDER BY is_pinned DESC, id DESC LIMIT 10',
	);
	const platforms = all(
		`SELECT platform, COUNT(*) AS service_count, MIN(sell_rate) AS min_rate
		 FROM services WHERE is_active = 1 GROUP BY platform ORDER BY service_count DESC`,
	);

	return res.json({
		site: {
			name: settings.site_name || 'S88',
			tagline: settings.site_tagline || 'Hệ thống dịch vụ tăng tương tác Mạng Xã Hội tự động #1',
			provider_mode: settings.provider_mode === 'live' && settings.provider_api_key ? 'live' : 'demo',
			support_zalo: settings.support_zalo || '',
			support_telegram: settings.support_telegram || '',
			support_facebook: settings.support_facebook || '',
			support_hours: settings.support_hours || '08:00 - 24:00 hằng ngày',
		},
		stats: {
			services: serviceCount,
			orders: orderCount + 12480,
			users: userCount + 1850,
			uptime: '99.9%',
		},
		tiers: Object.values(TIER_CONFIG),
		platforms,
		announcements,
	});
});

router.get('/services', optionalAuth, (req, res) => {
	const platform = String(req.query.platform || '').trim().toLowerCase();
	const search = String(req.query.q || '').trim().toLowerCase();
	const refillOnly = req.query.refill === '1' || req.query.refill === 'true';

	const clauses = ['is_active = 1'];
	const params = [];
	if (platform && platform !== 'all') {
		clauses.push('platform = ?');
		params.push(platform);
	}
	if (refillOnly) {
		clauses.push('refill = 1');
	}
	if (search) {
		clauses.push('(LOWER(name) LIKE ? OR LOWER(category) LIKE ? OR LOWER(provider_service_id) LIKE ?)');
		const like = `%${search}%`;
		params.push(like, like, like);
	}

	const rows = all(
		`SELECT id, provider_service_id, platform, category, name, description, type,
		        sell_rate, min_qty, max_qty, refill, cancel, average_time
		 FROM services
		 WHERE ${clauses.join(' AND ')}
		 ORDER BY sort_order ASC, id ASC`,
		params,
	);

	const userTier = req.user ? req.user.tier : 'member';
	const discountPercent = (TIER_CONFIG[userTier] || TIER_CONFIG.member).discountPercent;

	const services = rows.map((s) => ({
		...s,
		refill: !!s.refill,
		cancel: !!s.cancel,
		base_rate: Number(s.sell_rate),
		effective_rate: getEffectiveRate(s.sell_rate, userTier),
		discount_percent: discountPercent,
	}));

	return res.json({ services, tier: userTier, discount_percent: discountPercent });
});

module.exports = router;
