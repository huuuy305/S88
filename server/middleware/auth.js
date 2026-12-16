const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { get, DATA_DIR } = require('../db');

const TIER_CONFIG = {
	member: { key: 'member', label: 'Thành viên', discountPercent: 0, minDeposit: 0, color: 'secondary' },
	ctv: { key: 'ctv', label: 'Cộng tác viên', discountPercent: 3, minDeposit: 1000000, color: 'info' },
	agency: { key: 'agency', label: 'Đại lý', discountPercent: 6, minDeposit: 5000000, color: 'primary' },
	npp: { key: 'npp', label: 'Nhà phân phối', discountPercent: 10, minDeposit: 20000000, color: 'warning' },
};

function getJwtSecret() {
	if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
	if (!fs.existsSync(DATA_DIR)) {
		fs.mkdirSync(DATA_DIR, { recursive: true });
	}
	const secretFile = path.join(DATA_DIR, '.jwt_secret');
	if (fs.existsSync(secretFile)) {
		return fs.readFileSync(secretFile, 'utf8').trim();
	}
	const generated = crypto.randomBytes(48).toString('hex');
	fs.writeFileSync(secretFile, generated, { mode: 0o600 });
	return generated;
}

const JWT_SECRET = getJwtSecret();

function signToken(user) {
	return jwt.sign(
		{
			sub: user.id,
			username: user.username,
			role: user.role,
		},
		JWT_SECRET,
		{ expiresIn: '7d' },
	);
}

function sanitizeUser(user) {
	if (!user) return null;
	const tierInfo = TIER_CONFIG[user.tier] || TIER_CONFIG.member;
	return {
		id: user.id,
		username: user.username,
		email: user.email,
		full_name: user.full_name,
		role: user.role,
		tier: user.tier,
		tier_label: tierInfo.label,
		tier_discount: tierInfo.discountPercent,
		tier_color: tierInfo.color,
		balance: Number(user.balance || 0),
		total_deposited: Number(user.total_deposited || 0),
		total_spent: Number(user.total_spent || 0),
		api_key: user.api_key,
		phone: user.phone || '',
		is_active: !!user.is_active,
		created_at: user.created_at,
	};
}

function computeTierFromDeposited(totalDeposited, currentTier) {
	if (currentTier === 'npp') return 'npp';
	if (totalDeposited >= TIER_CONFIG.npp.minDeposit) return 'npp';
	if (totalDeposited >= TIER_CONFIG.agency.minDeposit) return 'agency';
	if (totalDeposited >= TIER_CONFIG.ctv.minDeposit) return 'ctv';
	return currentTier || 'member';
}

function getEffectiveRate(baseSellRate, tier) {
	const discount = (TIER_CONFIG[tier] || TIER_CONFIG.member).discountPercent;
	return Math.max(1, Math.round(Number(baseSellRate) * (1 - discount / 100)));
}

function extractBearer(req) {
	const auth = req.headers.authorization || '';
	if (auth.startsWith('Bearer ')) {
		return auth.slice(7).trim();
	}
	return null;
}

function optionalAuth(req, _res, next) {
	const token = extractBearer(req);
	if (!token) {
		req.user = null;
		return next();
	}
	try {
		const decoded = jwt.verify(token, JWT_SECRET);
		const user = get('SELECT * FROM users WHERE id = ? AND is_active = 1', [decoded.sub]);
		req.user = user || null;
	} catch (err) {
		req.user = null;
	}
	return next();
}

function requireAuth(req, res, next) {
	const token = extractBearer(req);
	if (!token) {
		return res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
	}
	try {
		const decoded = jwt.verify(token, JWT_SECRET);
		const user = get('SELECT * FROM users WHERE id = ? AND is_active = 1', [decoded.sub]);
		if (!user) {
			return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc tài khoản đã bị khóa.' });
		}
		req.user = user;
		return next();
	} catch (err) {
		return res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' });
	}
}

function requireAdmin(req, res, next) {
	requireAuth(req, res, () => {
		if (req.user.role !== 'admin') {
			return res.status(403).json({ error: 'Bạn không có quyền truy cập khu vực quản trị.' });
		}
		return next();
	});
}

module.exports = {
	TIER_CONFIG,
	signToken,
	sanitizeUser,
	computeTierFromDeposited,
	getEffectiveRate,
	optionalAuth,
	requireAuth,
	requireAdmin,
};
