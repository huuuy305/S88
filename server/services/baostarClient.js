const DEFAULT_API_URL = 'https://smm.baostar.net/api/v2';

/**
 * Detect social platform from service category or name.
 */
function detectPlatform(category = '', name = '') {
	const text = `${category} ${name}`.toLowerCase();
	if (text.includes('facebook') || text.includes('fb ') || text.includes('fanpage')) return 'facebook';
	if (text.includes('tiktok') || text.includes('tik tok')) return 'tiktok';
	if (text.includes('instagram') || text.includes('insta') || text.includes(' ig ')) return 'instagram';
	if (text.includes('youtube') || text.includes('yt ')) return 'youtube';
	if (text.includes('telegram') || text.includes('tele ')) return 'telegram';
	if (text.includes('shopee')) return 'shopee';
	if (text.includes('thread')) return 'threads';
	if (text.includes('twitter') || text.includes('tweet') || /\bx\b/.test(text)) return 'twitter';
	if (text.includes('google') || text.includes('maps')) return 'google';
	return 'other';
}

/**
 * Call Baostar (or any standard SMM Panel V2) JSON API endpoint.
 */
async function callBaostarApi(apiUrl, payload) {
	const url = (apiUrl || DEFAULT_API_URL).trim();
	let response;
	try {
		response = await fetch(url, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				Accept: 'application/json',
			},
			body: JSON.stringify(payload),
			signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined,
		});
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

	if (!response.ok) {
		throw new Error(data.error || `HTTP ${response.status} từ nhà cung cấp`);
	}
	if (data && typeof data === 'object' && !Array.isArray(data) && data.error) {
		throw new Error(String(data.error));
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
};
