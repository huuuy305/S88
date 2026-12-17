const { all, get, run } = require('../db');
const baostarClient = require('./baostarClient');
const { toVndCost, computeSellRate, computeMarkupPercent } = require('./pricingEngine');

/**
 * Deterministic realistic demo catalog per provider so admin can test
 * cross-provider price comparison before plugging in real API keys.
 */
function buildDemoCatalogForProvider(provider) {
	const factor = provider.id === 1 ? 1 : Math.max(0.55, 0.92 - ((provider.id * 7) % 4) * 0.1);
	const tag = provider.name.split(' ')[0] || `P${provider.id}`;
	const isUsd = String(provider.currency || 'VND').toUpperCase() === 'USD';
	const fx = Number(provider.exchange_rate) > 100 ? Number(provider.exchange_rate) : 25800;
	const fmtRate = (vndPrice) => {
		const targetVnd = vndPrice * factor;
		return isUsd ? (targetVnd / fx).toFixed(4) : String(Math.round(targetVnd));
	};

	return [
		{
			service: String(1000 + provider.id * 10 + 1),
			category: `Facebook - Like bài viết (${tag})`,
			name: `[${tag}] Like bài viết Facebook Siêu rẻ [Lên nhanh]`,
			type: 'Default',
			rate: fmtRate(isUsd ? 2800 : 13500),
			min: '50',
			max: '100000',
			refill: true,
			cancel: true,
			desc: `Dịch vụ nguồn ${provider.name}, tốc độ cao, giá gốc siêu cạnh tranh.`,
		},
		{
			service: String(1000 + provider.id * 10 + 2),
			category: `Facebook - Follow & Fanpage (${tag})`,
			name: `[${tag}] Follow Trang cá nhân / Fanpage [Bảo hành 30 ngày]`,
			type: 'Default',
			rate: fmtRate(isUsd ? 5600 : 28000),
			min: '100',
			max: '100000',
			refill: true,
			cancel: true,
			desc: `Follow ổn định từ nguồn ${provider.name}, có bảo hành Refill.`,
		},
		{
			service: String(1000 + provider.id * 10 + 3),
			category: `TikTok - View & Tim (${tag})`,
			name: `[${tag}] View Video TikTok Giá Đáy [Siêu rẻ - Tức thì]`,
			type: 'Default',
			rate: fmtRate(isUsd ? 550 : 1200),
			min: '1000',
			max: '10000000',
			refill: false,
			cancel: false,
			desc: `View đề xuất cực rẻ từ nguồn ${provider.name}.`,
		},
		{
			service: String(1000 + provider.id * 10 + 4),
			category: `TikTok - Follow kênh (${tag})`,
			name: `[${tag}] Follow TikTok Mở Live + Giỏ Hàng [Bảo hành 30 ngày]`,
			type: 'Default',
			rate: fmtRate(isUsd ? 22000 : 38000),
			min: '100',
			max: '100000',
			refill: true,
			cancel: true,
			desc: `Follow chất lượng cao từ ${provider.name}, ít tụt.`,
		},
		{
			service: String(1000 + provider.id * 10 + 5),
			category: `Instagram - Follow & Like (${tag})`,
			name: `[${tag}] Follow Instagram Quốc Tế [Bảo hành 30 ngày]`,
			type: 'Default',
			rate: fmtRate(isUsd ? 11500 : 22000),
			min: '100',
			max: '200000',
			refill: true,
			cancel: true,
			desc: `Nguồn ${provider.name} hỗ trợ refill tự động.`,
		},
		{
			service: String(1000 + provider.id * 10 + 6),
			category: `YouTube - View & Sub (${tag})`,
			name: `[${tag}] View YouTube Google Ads [Không tụt - Bảo hành]`,
			type: 'Default',
			rate: fmtRate(isUsd ? 7200 : 41000),
			min: '500',
			max: '500000',
			refill: true,
			cancel: true,
			desc: `View chất lượng cao từ ${provider.name}.`,
		},
		{
			service: String(1000 + provider.id * 10 + 7),
			category: `Telegram - Member Channel (${tag})`,
			name: `[${tag}] Member Channel/Group Telegram Không tụt [30D]`,
			type: 'Default',
			rate: fmtRate(isUsd ? 3200 : 31000),
			min: '100',
			max: '100000',
			refill: true,
			cancel: true,
			desc: `Thành viên thật từ ${provider.name}.`,
		},
		{
			service: String(1000 + provider.id * 10 + 8),
			category: `Spotify & Discord (${tag})`,
			name: `[${tag}] Spotify Plays / Discord Members Quốc Tế [Giá sỉ]`,
			type: 'Default',
			rate: fmtRate(isUsd ? 10500 : 28000),
			min: '100',
			max: '100000',
			refill: true,
			cancel: false,
			desc: `Mở rộng lựa chọn dịch vụ quốc tế từ nguồn ${provider.name}.`,
		},
	];
}

/**
 * Fetch and normalize a single provider's catalog into unified VND pricing entries.
 */
async function fetchNormalizedCatalog(provider, markupOverride) {
	const markupPercent = Number.isFinite(Number(markupOverride))
		? Number(markupOverride)
		: Number(provider.default_markup ?? 25);
	const isDemoFetch = !provider.api_key;
	const remoteList = isDemoFetch
		? buildDemoCatalogForProvider(provider)
		: await baostarClient.getServices(provider.api_url, provider.api_key);

	const existingRows = all(
		'SELECT remote_service_id, provider_service_id, sell_rate FROM services WHERE provider_id = ?',
		[provider.id],
	);
	const existingMap = {};
	existingRows.forEach((r) => {
		existingMap[String(r.remote_service_id || r.provider_service_id)] = r;
	});

	const services = remoteList.map((item) => {
		const remoteId = String(item.service);
		const name = String(item.name || `Service #${remoteId}`);
		const category = String(item.category || 'Dịch vụ khác');
		const platform = baostarClient.detectPlatform(category, name);
		const rawRate = Number(item.rate || 0);
		const costVnd = toVndCost(rawRate, provider.currency, provider.exchange_rate);
		const suggestedSellVnd = computeSellRate(costVnd, markupPercent);
		const existing = existingMap[remoteId];

		return {
			provider_id: provider.id,
			provider_name: provider.name,
			provider_mode: isDemoFetch ? 'demo' : 'live',
			remote_service_id: remoteId,
			platform,
			category,
			name,
			type: String(item.type || 'Default'),
			description: String(item.desc || item.description || ''),
			raw_rate: rawRate,
			cost_vnd: costVnd,
			suggested_sell_vnd: suggestedSellVnd,
			min_qty: Number(item.min || 100),
			max_qty: Number(item.max || 50000),
			refill: Boolean(item.refill),
			cancel: Boolean(item.cancel),
			already_imported: Boolean(existing),
			current_sell_rate: existing ? Number(existing.sell_rate) : null,
		};
	});

	return {
		mode: isDemoFetch ? 'demo' : 'live',
		services,
	};
}

/**
 * Cross-Provider Best-Price Comparison Algorithm (O(N log N)):
 * - Queries all active external providers concurrently with Promise.allSettled
 *   so 1 failing/slow provider never blocks the comparison.
 * - Normalizes every currency (USD/VND) to VND per 1,000.
 * - Filters by platform / keyword / refillOnly.
 * - Ranks cheapest offers globally & tags #1 Cheapest per platform + saving % vs median.
 */
async function compareAcrossAllProviders({
	platform = 'all',
	keyword = '',
	refillOnly = false,
	markupPercent = 25,
	limit = 200,
} = {}) {
	const providers = all('SELECT * FROM api_providers WHERE is_active = 1 ORDER BY id ASC');
	const settled = await Promise.allSettled(
		providers.map(async (p) => {
			const res = await fetchNormalizedCatalog(p, markupPercent);
			return { provider: p, ...res };
		}),
	);

	const providerStatus = [];
	const combined = [];

	settled.forEach((outcome, idx) => {
		const p = providers[idx];
		if (outcome.status === 'fulfilled') {
			providerStatus.push({
				id: p.id,
				name: p.name,
				ok: true,
				mode: outcome.value.mode,
				count: outcome.value.services.length,
			});
			combined.push(...outcome.value.services);
		} else {
			providerStatus.push({
				id: p.id,
				name: p.name,
				ok: false,
				mode: p.mode,
				count: 0,
				error: outcome.reason ? outcome.reason.message : 'Lỗi kết nối',
			});
		}
	});

	const cleanPlatform = String(platform || 'all').trim().toLowerCase();
	const q = String(keyword || '').trim().toLowerCase();

	const filtered = combined.filter((item) => {
		if (cleanPlatform !== 'all' && item.platform !== cleanPlatform) return false;
		if (refillOnly && !item.refill) return false;
		if (
			q &&
			!item.name.toLowerCase().includes(q) &&
			!item.category.toLowerCase().includes(q) &&
			!item.provider_name.toLowerCase().includes(q) &&
			!item.remote_service_id.toLowerCase().includes(q)
		) {
			return false;
		}
		return true;
	});

	// Sort globally from cheapest VND cost to most expensive
	filtered.sort((a, b) => a.cost_vnd - b.cost_vnd);

	// Compute average cost per platform & rank #1 cheapest per platform
	const platformStats = {};
	filtered.forEach((item) => {
		if (!platformStats[item.platform]) {
			platformStats[item.platform] = { sum: 0, count: 0, min: item.cost_vnd };
		}
		const st = platformStats[item.platform];
		st.sum += item.cost_vnd;
		st.count += 1;
		if (item.cost_vnd < st.min) st.min = item.cost_vnd;
	});

	const platformRankCounter = {};
	const ranked = filtered.slice(0, Math.min(500, Math.max(10, Number(limit) || 200))).map((item) => {
		platformRankCounter[item.platform] = (platformRankCounter[item.platform] || 0) + 1;
		const rankInPlatform = platformRankCounter[item.platform];
		const st = platformStats[item.platform];
		const avg = st && st.count > 0 ? st.sum / st.count : item.cost_vnd;
		const savingVsAvg = avg > 0 ? Math.round(((avg - item.cost_vnd) / avg) * 100) : 0;

		return {
			...item,
			rank_in_platform: rankInPlatform,
			is_best_price: rankInPlatform === 1 && st.count > 1,
			saving_vs_avg_percent: Math.max(0, savingVsAvg),
		};
	});

	return {
		providers_checked: providerStatus,
		total_matched: filtered.length,
		items: ranked,
	};
}

/**
 * 1-Click Switch Provider for an existing S88 service while keeping the customer-facing
 * service ID & historical order links intact.
 */
function switchServiceProvider({
	serviceId,
	providerId,
	remoteServiceId,
	costVnd,
	recalculateSellRate = false,
}) {
	const svc = get('SELECT * FROM services WHERE id = ?', [Number(serviceId)]);
	if (!svc) {
		throw Object.assign(new Error('Không tìm thấy dịch vụ S88 cần chuyển nguồn.'), { status: 404 });
	}
	const provider = get('SELECT * FROM api_providers WHERE id = ?', [Number(providerId)]);
	if (!provider) {
		throw Object.assign(new Error('Không tìm thấy nguồn API đích.'), { status: 404 });
	}

	const nextCost = Number.isFinite(Number(costVnd)) && Number(costVnd) >= 0 ? Math.round(Number(costVnd)) : svc.provider_rate;
	const nextSell = recalculateSellRate
		? computeSellRate(nextCost, Number(svc.markup_percent ?? provider.default_markup ?? 25))
		: Number(svc.sell_rate);
	const nextMarkup = computeMarkupPercent(nextCost, nextSell, svc.markup_percent);

	run(
		`UPDATE services
		 SET provider_id = ?, remote_service_id = ?, provider_rate = ?, sell_rate = ?, markup_percent = ?, updated_at = datetime('now')
		 WHERE id = ?`,
		[
			provider.id,
			String(remoteServiceId || svc.remote_service_id || svc.provider_service_id).trim(),
			nextCost,
			nextSell,
			nextMarkup,
			svc.id,
		],
	);

	return get(
		`SELECT s.*, COALESCE(p.name, 'Thủ công') AS provider_name
		 FROM services s LEFT JOIN api_providers p ON p.id = s.provider_id
		 WHERE s.id = ?`,
		[svc.id],
	);
}

module.exports = {
	buildDemoCatalogForProvider,
	fetchNormalizedCatalog,
	compareAcrossAllProviders,
	switchServiceProvider,
};
