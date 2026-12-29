const express = require('express');
const { all, get, getAllSettings, hasActiveLiveProvider } = require('../db');
const { optionalAuth, getEffectiveRate, getTierConfigMap } = require('../middleware/auth');
const { getServiceHealthMap, getDefaultHealth } = require('../services/healthMetricsService');
const { getEffectiveDepositBonus } = require('../services/walletService');
const { getAffiliateLevels, getAffiliateRewardConfig } = require('../services/affiliateService');
const { getActiveProviderMap, computeProductStockInfo } = require('../services/resourceFulfillmentService');
const { getTierReviewConfig } = require('../services/tierReviewService');
const { buildCmsPayload } = require('../config/cmsDefaults');

const router = express.Router();

router.get('/public/overview', (_req, res) => {
	const settings = getAllSettings();
	const serviceCount = get('SELECT COUNT(*) AS count FROM services WHERE is_active = 1')?.count || 0;
	const activeResProviders = getActiveProviderMap();
	const activeResRows = all(
		`SELECT p.*,
		        (SELECT COUNT(*) FROM resource_stock_items s WHERE s.product_id = p.id AND s.status = 'available') AS local_stock
		 FROM resource_products p WHERE p.is_active = 1`,
	);
	const resourceProductCount = activeResRows.length;
	const aiProductCount = activeResRows.filter(
		(p) =>
			p.group_slug === 'premium' ||
			/chatgpt|claude|gemini|openai|canva|capcut|netflix|spotify|youtube premium|ai\b/i.test(
				`${p.category || ''} ${p.name || ''}`,
			),
	).length;
	const resourceStockCount = activeResRows.reduce(
		(sum, p) => sum + computeProductStockInfo(p, activeResProviders).effective_stock,
		0,
	);
	let rewardGifts = [];
	try {
		rewardGifts = all(
			`SELECT id, slug, name, description, points_cost, stock_remaining, badge_text, image_url, wallet_credit_amount
			 FROM reward_gifts
			 WHERE is_active = 1
			 ORDER BY sort_order ASC, id ASC
			 LIMIT 12`,
		).map((g) => ({
			...g,
			points_cost: Number(g.points_cost || 0),
			stock_remaining: Number(g.stock_remaining || 0),
			wallet_credit_amount: Number(g.wallet_credit_amount || 0),
		}));
	} catch (_err) {
		rewardGifts = [];
	}
	const tierRetentionCfg = getTierReviewConfig(settings);
	const checkinDailyReward = (() => {
		const raw = String(settings.checkin_rewards || '100').split(',')[0];
		const n = Number(raw);
		return Number.isFinite(n) && n > 0 ? n : 100;
	})();
	const orderCount = get('SELECT COUNT(*) AS count FROM orders')?.count || 0;
	const resourceOrderCount = get('SELECT COUNT(*) AS count FROM resource_orders')?.count || 0;
	const userCount = get('SELECT COUNT(*) AS count FROM users')?.count || 0;
	const announcements = all(
		`SELECT id, title, content, level, category, badge_text, promo_code, cta_label, cta_url,
		        is_pinned, show_popup, show_on_home, is_active, expires_at, created_at, updated_at
		 FROM announcements
		 WHERE is_active = 1
		   AND (expires_at IS NULL OR expires_at = '' OR datetime(REPLACE(expires_at, 'T', ' ')) > datetime('now'))
		 ORDER BY is_pinned DESC, id DESC LIMIT 12`,
	);
	const promoBonus = getEffectiveDepositBonus(settings);
	const platforms = all(
		`SELECT platform, COUNT(*) AS service_count, MIN(sell_rate) AS min_rate
		 FROM services WHERE is_active = 1 GROUP BY platform ORDER BY service_count DESC`,
	);
	const smmGroups = all(
		`SELECT id, slug, name, icon, color, accent_hex, description, sort_order
		 FROM catalog_groups WHERE scope = 'smm' AND is_active = 1 ORDER BY sort_order ASC, id ASC`,
	);
	const resourceGroups = all(
		`SELECT g.id, g.slug, g.name, g.icon, g.color, g.accent_hex, g.description, g.sort_order,
		        (SELECT COUNT(*) FROM resource_products p WHERE p.group_slug = g.slug AND p.is_active = 1) AS product_count
		 FROM catalog_groups g
		 WHERE g.scope = 'resource' AND g.is_active = 1
		 ORDER BY g.sort_order ASC, g.id ASC`,
	);

	const cms = buildCmsPayload(settings);

	return res.json({
		site: {
			name: cms.site_name,
			domain: cms.site_domain,
			tagline: cms.site_tagline,
			login_slogan: cms.login_slogan,
			hero_badge: cms.hero_badge,
			hero_title: cms.hero_title,
			hero_highlight: cms.hero_highlight,
			hero_description: cms.hero_description,
			hero_slide2_badge: cms.hero_slide2_badge,
			hero_slide2_title: cms.hero_slide2_title,
			hero_slide2_desc: cms.hero_slide2_desc,
			hero_slide3_badge: cms.hero_slide3_badge,
			hero_slide3_title: cms.hero_slide3_title,
			hero_slide3_desc: cms.hero_slide3_desc,
			hero_image: cms.hero_image,
			brand_season: cms.brand_season,
			landing_years_exp: cms.landing_years_exp,
			promo_section_title: cms.promo_section_title,
			promo_section_desc: cms.promo_section_desc,
			terms_content: cms.terms_content,
			faqs: cms.faqs,
			footer_text: cms.footer_text,
			legal_disclaimer: cms.legal_disclaimer,
			order_notice: cms.order_notice,
			deposit_notice: cms.deposit_notice,
			provider_mode: hasActiveLiveProvider() ? 'live' : 'demo',
			support_zalo: cms.support_zalo,
			support_telegram: cms.support_telegram,
			support_facebook: cms.support_facebook,
			support_hotline: cms.support_hotline,
			support_hours: cms.support_hours,
		},
		stats: {
			services: serviceCount,
			resource_products: resourceProductCount,
			ai_products: aiProductCount,
			resource_stock: resourceStockCount,
			orders: orderCount + resourceOrderCount + 12480,
			users: userCount + 1850,
			uptime: '99.9%',
		},
		modules: {
			resources: settings.module_resources !== '0',
			combos: settings.module_combos !== '0',
			vip: settings.module_vip !== '0',
			tools: settings.module_tools !== '0',
			updates: settings.module_updates !== '0',
			checkin: settings.checkin_enabled === '1',
			leaderboard: settings.module_leaderboard !== '0',
			usdt: settings.usdt_enabled === '1',
			show_demo_login: settings.show_demo_login !== '0',
			affiliate_withdraw: settings.affiliate_withdraw_enabled !== '0',
			affiliate_rewards: settings.affiliate_rewards_enabled !== '0',
		},
		tiers: Object.values(getTierConfigMap()),
		tier_retention_percent: tierRetentionCfg.keep_ratio_percent,
		checkin_daily_reward: checkinDailyReward,
		affiliate_levels: getAffiliateLevels(),
		affiliate_f1_bonus_percent: getAffiliateRewardConfig(settings).f1_first_deposit_bonus_percent,
		affiliate_wallet_bonus_percent: getAffiliateRewardConfig(settings).wallet_bonus_percent,
		child_panel_price_monthly: Number(settings.child_panel_price_monthly || 299000),
		reward_gifts: rewardGifts,
		platforms,
		catalog_groups: {
			smm: smmGroups,
			resource: resourceGroups,
		},
		promo_bonus: promoBonus,
		announcements,
	});
});

router.get('/catalog-groups', (_req, res) => {
	const smm = all(
		`SELECT id, slug, name, icon, color, accent_hex, description, sort_order
		 FROM catalog_groups WHERE scope = 'smm' AND is_active = 1 ORDER BY sort_order ASC, id ASC`,
	);
	const resource = all(
		`SELECT g.id, g.slug, g.name, g.icon, g.color, g.accent_hex, g.description, g.sort_order,
		        (SELECT COUNT(*) FROM resource_products p WHERE p.group_slug = g.slug AND p.is_active = 1) AS product_count
		 FROM catalog_groups g
		 WHERE g.scope = 'resource' AND g.is_active = 1
		 ORDER BY g.sort_order ASC, g.id ASC`,
	);
	return res.json({ smm, resource });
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
		clauses.push('(LOWER(name) LIKE ? OR LOWER(category) LIKE ? OR CAST(id AS TEXT) LIKE ?)');
		const like = `%${search}%`;
		params.push(like, like, like);
	}

	const rows = all(
		`SELECT id, platform, category, name, description, type,
		        sell_rate, min_qty, max_qty, refill, cancel, dripfeed, average_time,
		        service_status, status_note
		 FROM services
		 WHERE ${clauses.join(' AND ')}
		 ORDER BY sort_order ASC, id ASC`,
		params,
	);

	const favSet = new Set(
		req.user
			? all('SELECT service_id FROM user_favorite_services WHERE user_id = ?', [req.user.id]).map(
					(r) => Number(r.service_id),
			  )
			: [],
	);

	const userTier = req.user ? req.user.tier : 'member';
	const tierMap = getTierConfigMap();
	const discountPercent = (tierMap[userTier] || tierMap.member).discountPercent;
	const healthMap = getServiceHealthMap();

	const services = rows.map((s) => ({
		...s,
		provider_service_id: String(s.id),
		refill: !!s.refill,
		cancel: !!s.cancel,
		dripfeed: !!s.dripfeed,
		service_status: s.service_status || 'active',
		status_note: s.status_note || '',
		is_favorite: favSet.has(Number(s.id)),
		base_rate: Number(s.sell_rate),
		effective_rate: getEffectiveRate(s.sell_rate, userTier),
		discount_percent: discountPercent,
		health: healthMap[Number(s.id)] || getDefaultHealth(),
	}));

	return res.json({ services, tier: userTier, discount_percent: discountPercent });
});

router.get('/public/service-updates', (req, res) => {
	const type = String(req.query.type || '').trim();
	const platform = String(req.query.platform || '').trim().toLowerCase();
	const limit = Math.max(1, Math.min(200, Number(req.query.limit || 80)));

	const clauses = ['1=1'];
	const params = [];
	if (type && type !== 'all') {
		clauses.push('change_type = ?');
		params.push(type);
	}
	if (platform && platform !== 'all') {
		clauses.push('platform = ?');
		params.push(platform);
	}
	params.push(limit);

	const updates = all(
		`SELECT * FROM service_updates WHERE ${clauses.join(' AND ')} ORDER BY id DESC LIMIT ?`,
		params,
	).map((u) => ({
		...u,
		provider_service_id: u.service_id ? String(u.service_id) : '',
	}));
	return res.json({ updates });
});

module.exports = router;
