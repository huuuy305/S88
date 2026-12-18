const { decryptSecret } = require('./cryptoVault');

const DEFAULT_API_URL = 'https://smm.baostar.net/api/v2';

/**
 * Detect social platform from service category or name.
 */
function detectPlatform(category = '', name = '') {
	const text = `${category} ${name}`.toLowerCase();
	if (text.includes('tiktok') || text.includes('tik tok')) return 'tiktok';
	if (text.includes('facebook') || /\bfb\b/.test(text) || text.includes('fanpage')) return 'facebook';
	if (text.includes('instagram') || /\big\b/.test(text)) return 'instagram';
	if (text.includes('youtube') || /\byt\b/.test(text)) return 'youtube';
	if (text.includes('telegram') || /\btele\b/.test(text)) return 'telegram';
	if (text.includes('shopee')) return 'shopee';
	if (text.includes('thread')) return 'threads';
	if (text.includes('spotify') || text.includes('soundcloud')) return 'spotify';
	if (text.includes('discord') || text.includes('twitch') || /\bkick\b/.test(text)) return 'discord';
	if (text.includes('twitter') || text.includes('tweet') || /\bx\.com\b/.test(text) || /\bx\/twitter\b/.test(text)) return 'twitter';
	if (text.includes('google') || text.includes('maps')) return 'google';
	return 'other';
}

function extractProviderError(data) {
	if (!data || typeof data !== 'object' || Array.isArray(data)) return '';
	if (data.error) return String(data.error);
	if (data.success === false && data.message) return String(data.message);
	if (Array.isArray(data.errors) && data.errors.length > 0) return String(data.errors[0]);
	return '';
}

async function sendSmmPost(url, payload, useJson = false) {
	const headers = {
		'Content-Type': useJson ? 'application/json' : 'application/x-www-form-urlencoded',
		Accept: 'application/json',
		'User-Agent': 'S88-SMM-Panel/2.0',
	};
	let body;
	if (useJson) {
		body = JSON.stringify(payload);
	} else {
		const params = new URLSearchParams();
		Object.entries(payload).forEach(([k, v]) => {
			if (v !== undefined && v !== null) params.append(k, String(v));
		});
		body = params.toString();
	}
	return fetch(url, {
		method: 'POST',
		headers,
		body,
		signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined,
	});
}

/**
 * Call any standard SMM Panel V2 endpoint (both Global PerfectPanel/SmartPanel & Vietnam providers).
 * Uses application/x-www-form-urlencoded first (universal PHP/PerfectPanel standard) and
 * automatically retries with application/json if the upstream rejects form-encoded bodies.
 */
async function callBaostarApi(apiUrl, payload) {
	const url = (apiUrl || DEFAULT_API_URL).trim();
	const safePayload =
		payload && typeof payload === 'object' && payload.key
			? { ...payload, key: decryptSecret(payload.key) }
			: payload;
	let response;
	try {
		response = await sendSmmPost(url, safePayload, false);
		if (response.status === 415 || response.status === 400) {
			const retryRes = await sendSmmPost(url, safePayload, true);
			if (retryRes.ok || retryRes.status !== 415) {
				response = retryRes;
			}
		}
	} catch (netErr) {
		if (netErr && (netErr.name === 'TimeoutError' || netErr.name === 'AbortError')) {
			throw new Error('Nhà cung cấp API phản hồi quá chậm (quá 20 giây). Vui lòng thử lại.');
		}
		throw new Error(`Không thể kết nối tới API nguồn (${url}): ${netErr.message}`);
	}

	const rawText = await response.text();
	let data;
	try {
		data = JSON.parse(rawText);
	} catch (err) {
		throw new Error(`Phản hồi không hợp lệ từ nhà cung cấp (HTTP ${response.status}): ${rawText.slice(0, 180)}`);
	}

	const providerErr = extractProviderError(data);
	if (!response.ok) {
		throw new Error(providerErr || `HTTP ${response.status} từ nhà cung cấp`);
	}
	if (providerErr) {
		throw new Error(providerErr);
	}
	return data;
}

async function getServices(apiUrl, apiKey) {
	const data = await callBaostarApi(apiUrl, {
		key: apiKey,
		action: 'services',
	});
	if (!Array.isArray(data)) {
		throw new Error('Danh sách dịch vụ từ API nguồn không đúng định dạng mảng JSON.');
	}
	return data;
}

async function getBalance(apiUrl, apiKey) {
	return callBaostarApi(apiUrl, {
		key: apiKey,
		action: 'balance',
	});
}

async function createOrder(apiUrl, apiKey, { service, link, quantity, comments, runs, interval }) {
	const payload = {
		key: apiKey,
		action: 'add',
		service: Number(service) || String(service),
		link,
		quantity: Number(quantity),
	};
	if (comments && String(comments).trim()) {
		payload.comments = String(comments).trim();
	}
	if (Number(runs) > 1 && Number(interval) > 0) {
		payload.runs = Math.round(Number(runs));
		payload.interval = Math.round(Number(interval));
	}
	return callBaostarApi(apiUrl, payload);
}

async function getOrderStatus(apiUrl, apiKey, orderId) {
	return callBaostarApi(apiUrl, {
		key: apiKey,
		action: 'status',
		order: orderId,
	});
}

async function getMultipleOrderStatus(apiUrl, apiKey, orderIds) {
	if (!orderIds || orderIds.length === 0) return {};
	const results = {};
	for (let i = 0; i < orderIds.length; i += 100) {
		const chunk = orderIds.slice(i, i + 100);
		// eslint-disable-next-line no-await-in-loop
		const data = await callBaostarApi(apiUrl, {
			key: apiKey,
			action: 'status',
			orders: chunk.join(','),
		});
		Object.assign(results, data);
	}
	return results;
}

async function requestRefill(apiUrl, apiKey, orderId) {
	return callBaostarApi(apiUrl, {
		key: apiKey,
		action: 'refill',
		order: orderId,
	});
}

async function getRefillStatus(apiUrl, apiKey, refillId) {
	return callBaostarApi(apiUrl, {
		key: apiKey,
		action: 'refill_status',
		refill: refillId,
	});
}

async function cancelOrder(apiUrl, apiKey, orderId) {
	return callBaostarApi(apiUrl, {
		key: apiKey,
		action: 'cancel',
		orders: String(orderId),
		order: orderId,
	});
}

module.exports = {
	DEFAULT_API_URL,
	detectPlatform,
	callBaostarApi,
	getServices,
	getBalance,
	createOrder,
	getOrderStatus,
	getMultipleOrderStatus,
	requestRefill,
	getRefillStatus,
	cancelOrder,
};
