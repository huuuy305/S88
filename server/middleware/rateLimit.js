/**
 * Lightweight, zero-dependency sliding-window rate limiter to protect
 * login, registration (anti-fake-account farming), password reset OTP,
 * check-in / free trial abuse, and checkout endpoints.
 */
const stores = new Map();

function getClientIp(req) {
	const xff = String(req.headers['x-forwarded-for'] || '')
		.split(',')[0]
		.trim();
	return xff || req.ip || req.socket?.remoteAddress || 'unknown';
}

function createRateLimiter({
	name = 'default',
	windowMs = 15 * 60 * 1000,
	max = 60,
	keyGenerator = null,
	message = 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
} = {}) {
	const bucketMap = new Map();
	stores.set(name, { bucketMap, windowMs });

	return (req, res, next) => {
		const now = Date.now();
		const key = keyGenerator ? String(keyGenerator(req)) : getClientIp(req);
		let entry = bucketMap.get(key);
		if (!entry || now >= entry.resetAt) {
			entry = { count: 0, resetAt: now + windowMs };
		}
		entry.count += 1;
		bucketMap.set(key, entry);

		if (entry.count > max) {
			const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
			res.setHeader('Retry-After', String(retryAfterSec));
			return res.status(429).json({
				error: `${message} (Thử lại sau ${retryAfterSec} giây)`,
				retry_after_sec: retryAfterSec,
			});
		}

		return next();
	};
}

// Periodically evict expired buckets so memory never leaks
const cleanupTimer = setInterval(() => {
	const now = Date.now();
	stores.forEach(({ bucketMap }) => {
		bucketMap.forEach((entry, key) => {
			if (now >= entry.resetAt) {
				bucketMap.delete(key);
			}
		});
	});
}, 5 * 60 * 1000);
if (typeof cleanupTimer.unref === 'function') {
	cleanupTimer.unref();
}

const loginLimiter = createRateLimiter({
	name: 'login',
	windowMs: 15 * 60 * 1000,
	max: 15,
	message: 'Quá nhiều lần đăng nhập liên tiếp từ địa chỉ IP này.',
});

const registerLimiter = createRateLimiter({
	name: 'register',
	windowMs: 60 * 60 * 1000,
	max: 5,
	message: 'Mỗi địa chỉ IP chỉ được tạo tối đa 5 tài khoản trong 1 giờ.',
});

const otpLimiter = createRateLimiter({
	name: 'otp',
	windowMs: 15 * 60 * 1000,
	max: 6,
	message: 'Bạn đã yêu cầu mã xác nhận quá nhiều lần.',
});

const orderLimiter = createRateLimiter({
	name: 'order',
	windowMs: 5 * 60 * 1000,
	max: 60,
	keyGenerator: (req) => (req.user?.id ? `u:${req.user.id}` : `ip:${getClientIp(req)}`),
	message: 'Tốc độ tạo đơn vượt quá giới hạn an toàn.',
});

const promoLimiter = createRateLimiter({
	name: 'promo',
	windowMs: 15 * 60 * 1000,
	max: 12,
	message: 'Quá nhiều lượt yêu cầu ưu đãi từ địa chỉ IP này.',
});

const globalApiLimiter = createRateLimiter({
	name: 'global_api',
	windowMs: 60 * 1000,
	max: 300,
	message: 'Hệ thống phát hiện lưu lượng truy cập bất thường từ IP của bạn.',
});

module.exports = {
	getClientIp,
	createRateLimiter,
	globalApiLimiter,
	loginLimiter,
	registerLimiter,
	otpLimiter,
	orderLimiter,
	promoLimiter,
};
