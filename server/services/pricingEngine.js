const { getSetting } = require('../db');

const DEFAULT_TIER_CONFIG = {
	member: { key: 'member', label: 'Thành viên', discountPercent: 0, minDeposit: 0, color: 'secondary' },
	ctv: { key: 'ctv', label: 'Cộng tác viên', discountPercent: 3, minDeposit: 1000000, color: 'info' },
	agency: { key: 'agency', label: 'Đại lý', discountPercent: 6, minDeposit: 5000000, color: 'primary' },
	npp: { key: 'npp', label: 'Nhà phân phối', discountPercent: 10, minDeposit: 20000000, color: 'warning' },
};

const TIER_RANK = { member: 0, ctv: 1, agency: 2, npp: 3 };

/**
 * Load dynamic member tiers & discounts configured via Admin CMS (with safe fallback).
 */
function getTierConfigMap() {
	try {
		const raw = getSetting('tiers_json', '');
		if (!raw) return DEFAULT_TIER_CONFIG;
		const arr = JSON.parse(raw);
		if (!Array.isArray(arr) || arr.length === 0) return DEFAULT_TIER_CONFIG;
		const map = { ...DEFAULT_TIER_CONFIG };
		arr.forEach((item) => {
			if (item && item.key && map[item.key]) {
				map[item.key] = {
					key: item.key,
					label: String(item.label || map[item.key].label),
					discountPercent: Math.max(
						0,
						Math.min(80, Number(item.discountPercent ?? map[item.key].discountPercent)),
					),
					minDeposit: Math.max(0, Number(item.minDeposit ?? map[item.key].minDeposit)),
					color: item.color || map[item.key].color,
				};
			}
		});
		return map;
	} catch (_err) {
		return DEFAULT_TIER_CONFIG;
	}
}

/**
 * Compute new tier from cumulative deposits (monotonically upgrades, never downgrades an admin-granted tier).
 */
function computeTierFromDeposited(totalDeposited, currentTier = 'member') {
	const tierMap = getTierConfigMap();
	const deposited = Number(totalDeposited || 0);
	let earned = 'member';
	if (deposited >= tierMap.npp.minDeposit) earned = 'npp';
	else if (deposited >= tierMap.agency.minDeposit) earned = 'agency';
	else if (deposited >= tierMap.ctv.minDeposit) earned = 'ctv';

	const curRank = TIER_RANK[currentTier] ?? 0;
	const earnedRank = TIER_RANK[earned] ?? 0;
	return earnedRank >= curRank ? earned : currentTier;
}

/**
 * Convert external provider rate (USD or VND per 1,000) into integer VND cost.
 */
function toVndCost(rawRate, currency = 'VND', exchangeRate = 27000) {
	const numRate = Number(rawRate || 0);
	if (!Number.isFinite(numRate) || numRate <= 0) return 0;
	const cur = String(currency || 'VND').toUpperCase();
	const fx = Number.isFinite(Number(exchangeRate)) && Number(exchangeRate) > 0 ? Number(exchangeRate) : 27000;
	return cur === 'USD' ? Math.round(numRate * fx) : Math.round(numRate);
}

/**
 * Compute clean sell price from VND cost + markup %, with smart rounding step:
 * - Micro view packages (< 500đ): round up to nearest 10đ
 * - Low packages (< 2.000đ): round up to nearest 50đ
 * - Standard packages (>= 2.000đ): round up to nearest 100đ for tidy pricing
 */
function computeSellRate(costVnd, markupPercent = 25) {
	const cost = Math.max(0, Number(costVnd || 0));
	const markup = Math.max(0, Number(markupPercent || 0));
	const raw = cost * (1 + markup / 100);
	if (raw <= 100) return 100;
	const step = raw < 500 ? 10 : raw < 2000 ? 50 : 100;
	return Math.ceil(raw / step) * step;
}

/**
 * Compute actual profit markup percentage between provider cost and selling price.
 */
function computeMarkupPercent(costVnd, sellVnd, fallback = 25) {
	const cost = Number(costVnd || 0);
	const sell = Number(sellVnd || 0);
	if (!Number.isFinite(cost) || cost <= 0) return fallback;
	return Math.round(((sell - cost) / cost) * 100);
}

/**
 * Apply member tier discount to base sell rate (per 1,000 for SMM or per unit for Resources).
 */
function getEffectiveRate(baseSellRate, tier = 'member') {
	const tierMap = getTierConfigMap();
	const discount = (tierMap[tier] || tierMap.member).discountPercent;
	return Math.max(1, Math.round(Number(baseSellRate || 0) * (1 - discount / 100)));
}

/**
 * Compute total customer charge for an SMM order (rate is per 1,000 units).
 */
function computeOrderCharge(effectiveRatePer1000, quantity) {
	return Math.max(1, Math.round((Number(effectiveRatePer1000 || 0) * Number(quantity || 0)) / 1000));
}

/**
 * Compute provider cost for an SMM order (rate is per 1,000 units).
 */
function computeProviderCost(providerRatePer1000, quantity) {
	return Math.max(0, Math.round((Number(providerRatePer1000 || 0) * Number(quantity || 0)) / 1000));
}

/**
 * Compute proportional partial refund clamped strictly to [0, charge].
 */
function computePartialRefund(charge, remains, quantity) {
	const qty = Math.max(1, Number(quantity || 1));
	const rem = Math.max(0, Math.min(qty, Math.round(Number(remains || 0))));
	const raw = Math.round((Number(charge || 0) * rem) / qty);
	return Math.max(0, Math.min(Number(charge || 0), raw));
}

module.exports = {
	DEFAULT_TIER_CONFIG,
	getTierConfigMap,
	computeTierFromDeposited,
	toVndCost,
	computeSellRate,
	computeMarkupPercent,
	getEffectiveRate,
	computeOrderCharge,
	computeProviderCost,
	computePartialRefund,
};
