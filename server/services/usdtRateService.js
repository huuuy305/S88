/**
 * Live USDT / VND Market Exchange Rate Service
 * Sources (priority order):
 *   1. Binance P2P Vietnam (Official public merchant orderbook median - #1 benchmark in VN)
 *   2. CoinGecko Spot Price (tether -> vnd)
 *   3. Open ExchangeRate-API (USD -> VND)
 *   4. Configured Admin fallback (usdt_rate_vnd in settings)
 */

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MIN_REFRESH_GAP_MS = 10 * 1000; // Prevent upstream spam

let cachedRate = null;
let lastFetchAt = 0;

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 4500) {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	try {
		const res = await fetch(url, {
			...options,
			signal: controller.signal,
			headers: {
				Accept: 'application/json',
				'User-Agent': 'S88-MarketRate/1.0',
				...(options.headers || {}),
			},
		});
		if (!res.ok) {
			throw new Error(`HTTP ${res.status}`);
		}
		return await res.json();
	} finally {
		clearTimeout(timer);
	}
}

function calcMedian(nums) {
	if (!Array.isArray(nums) || nums.length === 0) return 0;
	const sorted = [...nums].sort((a, b) => a - b);
	const mid = Math.floor(sorted.length / 2);
	return sorted.length % 2 === 0
		? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
		: Math.round(sorted[mid]);
}

async function fetchBinanceP2PSide(tradeType) {
	const data = await fetchJsonWithTimeout(
		'https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search',
		{
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				fiat: 'VND',
				page: 1,
				rows: 8,
				tradeType,
				asset: 'USDT',
				countries: [],
				proMerchantAds: false,
				shieldMerchantAds: false,
				publisherType: 'merchant',
				payTypes: [],
				classifies: ['mass', 'profession'],
			}),
		},
		4500,
	);
	const ads = Array.isArray(data?.data) ? data.data : [];
	const prices = ads
		.map((item) => Number(item?.adv?.price || 0))
		.filter((p) => Number.isFinite(p) && p > 15000 && p < 50000);
	// Skip extreme top-1 promoted outlier if we have >= 5 merchant quotes
	const core = prices.length >= 5 ? prices.slice(1, 6) : prices;
	return calcMedian(core);
}

async function fetchFromBinanceP2P() {
	const [buyVnd, sellVnd] = await Promise.all([
		fetchBinanceP2PSide('BUY').catch(() => 0),
		fetchBinanceP2PSide('SELL').catch(() => 0),
	]);
	if (buyVnd > 0 && sellVnd > 0) {
		return {
			rate_vnd: Math.round((buyVnd + sellVnd) / 2),
			buy_vnd: buyVnd,
			sell_vnd: sellVnd,
			source: 'Binance P2P',
		};
	}
	const single = buyVnd || sellVnd;
	if (single > 0) {
		return {
			rate_vnd: single,
			buy_vnd: buyVnd || single,
			sell_vnd: sellVnd || single,
			source: 'Binance P2P',
		};
	}
	throw new Error('No Binance P2P quotes');
}

async function fetchFromCoinGecko() {
	const data = await fetchJsonWithTimeout(
		'https://api.coingecko.com/api/v3/simple/price?ids=tether&vs_currencies=vnd',
		{},
		4000,
	);
	const price = Math.round(Number(data?.tether?.vnd || 0));
	if (price > 15000 && price < 50000) {
		return {
			rate_vnd: price,
			buy_vnd: price,
			sell_vnd: price,
			source: 'CoinGecko',
		};
	}
	throw new Error('Invalid CoinGecko rate');
}

async function fetchFromOpenErApi() {
	const data = await fetchJsonWithTimeout('https://open.er-api.com/v6/latest/USD', {}, 4000);
	const price = Math.round(Number(data?.rates?.VND || 0));
	if (price > 15000 && price < 50000) {
		return {
			rate_vnd: price,
			buy_vnd: price,
			sell_vnd: price,
			source: 'Thị trường USD/VND',
		};
	}
	throw new Error('Invalid OpenER rate');
}

async function getLiveUsdtVndRate({ fallbackRate = 25500, forceRefresh = false } = {}) {
	const safeFallback =
		Number.isFinite(Number(fallbackRate)) && Number(fallbackRate) > 1000
			? Math.round(Number(fallbackRate))
			: 25500;
	const now = Date.now();

	if (
		cachedRate &&
		cachedRate.is_live &&
		((!forceRefresh && now - lastFetchAt < CACHE_TTL_MS) ||
			(forceRefresh && now - lastFetchAt < MIN_REFRESH_GAP_MS))
	) {
		return { ...cachedRate, fallback_rate_vnd: safeFallback, cached: true };
	}

	const fetchers = [fetchFromBinanceP2P, fetchFromCoinGecko, fetchFromOpenErApi];
	for (let i = 0; i < fetchers.length; i += 1) {
		try {
			// eslint-disable-next-line no-await-in-loop
			const quote = await fetchers[i]();
			cachedRate = {
				...quote,
				is_live: true,
				updated_at: new Date().toISOString(),
			};
			lastFetchAt = Date.now();
			return { ...cachedRate, fallback_rate_vnd: safeFallback, cached: false };
		} catch (_err) {
			// Try next reliable market source
		}
	}

	if (cachedRate && cachedRate.is_live) {
		return { ...cachedRate, fallback_rate_vnd: safeFallback, cached: true };
	}

	return {
		rate_vnd: safeFallback,
		buy_vnd: safeFallback,
		sell_vnd: safeFallback,
		source: 'Cấu hình S88',
		is_live: false,
		updated_at: new Date().toISOString(),
		fallback_rate_vnd: safeFallback,
		cached: false,
	};
}

function getCachedUsdtVndRate(fallbackRate = 25500) {
	if (cachedRate && cachedRate.is_live && cachedRate.rate_vnd > 15000) {
		return cachedRate;
	}
	const safeFallback =
		Number.isFinite(Number(fallbackRate)) && Number(fallbackRate) > 1000
			? Math.round(Number(fallbackRate))
			: 25500;
	return {
		rate_vnd: safeFallback,
		buy_vnd: safeFallback,
		sell_vnd: safeFallback,
		source: 'Cấu hình S88',
		is_live: false,
		updated_at: null,
	};
}

module.exports = {
	getLiveUsdtVndRate,
	getCachedUsdtVndRate,
};
