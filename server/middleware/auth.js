const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { get, DATA_DIR } = require('../db');
const {
	DEFAULT_TIER_CONFIG,
	getTierConfigMap,
	computeTierFromDeposited,
	getEffectiveRate,
} = require('../services/pricingEngine');

const TIER_CONFIG = DEFAULT_TIER_CONFIG;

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
			tv: Number(user.token_version || 1),
		},
		JWT_SECRET,
		{ expiresIn: '7d' },
	);
}

function sanitizeUser(user, { includeAdminMeta = false } = {}) {
	if (!user) return null;
	const tierMap = getTierConfigMap();
	const tierInfo = tierMap[user.tier] || tierMap.member;
	const base = {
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
		affiliate_balance: Number(user.affiliate_balance || 0),
		affiliate_earned: Number(user.affiliate_earned || 0),
		total_deposited: Number(user.total_deposited || 0),
		total_spent: Number(user.total_spent || 0),
		api_key: includeAdminMeta ? '' : user.api_key,
		phone: user.phone || '',
		avatar_url: user.avatar_url || '',
		is_active: !!user.is_active,
		tier_locked: Boolean(user.tier_locked),
		totp_enabled: Boolean(user.totp_enabled),
		twofa_method:
			user.twofa_method && user.twofa_method !== 'none'
				? user.twofa_method
				: Boolean(user.totp_enabled)
				? 'totp'
				: 'none',
		login_alert_email: user.login_alert_email === undefined ? true : Number(user.login_alert_email) === 1,
		last_login_at: user.last_login_at || '',
		last_login_ip: user.last_login_ip || '',
		created_at: user.created_at,
	};
	if (includeAdminMeta) {
		base.failed_login_attempts = Number(user.failed_login_attempts || 0);
		base.locked_until = user.locked_until || '';
		base.referred_by = user.referred_by || null;
		base.affiliate_earned = Number(user.affiliate_earned || 0);
	}
	return base;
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
		const tokenVer = Number(decoded.tv || 1);
		const userVer = Number(user?.token_version || 1);
		req.user = user && tokenVer === userVer ? user : null;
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
		if (Number(decoded.tv || 1) !== Number(user.token_version || 1)) {
			return res.status(401).json({
				error: 'Phiên đăng nhập đã hết hiệu lực do thay đổi bảo mật. Vui lòng đăng nhập lại.',
			});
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
			return res.status(403).json({
				error: 'Chức năng này chỉ dành cho Quản trị viên tối cao (Admin).',
			});
		}
		return next();
	});
}

function requireStaff(req, res, next) {
	requireAuth(req, res, () => {
		if (!['admin', 'support'].includes(req.user.role)) {
			return res.status(403).json({ error: 'Bạn không có quyền truy cập khu vực quản trị.' });
		}
		return next();
	});
}

module.exports = {
	TIER_CONFIG,
	getTierConfigMap,
	signToken,
	sanitizeUser,
	computeTierFromDeposited,
	getEffectiveRate,
	optionalAuth,
	requireAuth,
	requireAdmin,
	requireStaff,
};
