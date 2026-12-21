const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { get, run, generateApiKey } = require('../db');
const { signToken, sanitizeUser, requireAuth } = require('../middleware/auth');
const { loginLimiter, registerLimiter, otpLimiter, getClientIp } = require('../middleware/rateLimit');
const totpService = require('../services/totpService');
const mailService = require('../services/mailService');
const telegramService = require('../services/telegramService');
const { encryptSecret } = require('../services/cryptoVault');
const { recordAuditLog } = require('../services/auditService');

const MAX_FAILED_LOGINS = 8;
const LOCKOUT_MINUTES = 15;

const router = express.Router();

function maskEmail(email = '') {
	const [local, domain] = String(email).split('@');
	if (!local || !domain) return '***';
	const visible = local.length <= 2 ? local[0] : local.slice(0, 2);
	return `${visible}***@${domain}`;
}

router.post('/register', registerLimiter, (req, res) => {
	try {
		const username = String(req.body.username || '')
			.trim()
			.toLowerCase();
		const email = String(req.body.email || '')
			.trim()
			.toLowerCase();
		const fullName = String(req.body.full_name || '').trim();
		const password = String(req.body.password || '');
		const phone = String(req.body.phone || '').trim();
		const refUsername = String(req.body.ref || '')
			.trim()
			.toLowerCase();

		if (!/^[a-z0-9_]{3,24}$/.test(username)) {
			return res.status(400).json({
				error: 'Tên đăng nhập gồm 3-24 ký tự (chữ thường, số hoặc dấu gạch dưới _).',
			});
		}
		if (!email || !email.includes('@')) {
			return res.status(400).json({ error: 'Địa chỉ email không hợp lệ.' });
		}
		if (password.length < 6) {
			return res.status(400).json({ error: 'Mật khẩu phải có ít nhất 6 ký tự.' });
		}

		const existing = get('SELECT id FROM users WHERE username = ? OR email = ?', [username, email]);
		if (existing) {
			return res.status(409).json({ error: 'Tên đăng nhập hoặc email đã được sử dụng.' });
		}

		let referredById = null;
		if (refUsername && refUsername !== username) {
			const refRow = get('SELECT id FROM users WHERE LOWER(username) = ? AND is_active = 1', [
				refUsername,
			]);
			if (refRow) referredById = refRow.id;
		}

		const passwordHash = bcrypt.hashSync(password, 10);
		const apiKey = generateApiKey();
		const result = run(
			`INSERT INTO users (username, email, full_name, password_hash, role, tier, balance, api_key, phone, referred_by)
			 VALUES (?, ?, ?, ?, 'user', 'member', 0, ?, ?, ?)`,
			[username, email, fullName || username, passwordHash, apiKey, phone, referredById],
		);

		const newUser = get('SELECT * FROM users WHERE id = ?', [result.lastInsertRowid]);
		const token = signToken(newUser);
		return res.status(201).json({ token, user: sanitizeUser(newUser) });
	} catch (err) {
		return res.status(500).json({ error: err.message || 'Lỗi đăng ký tài khoản.' });
	}
});

router.post('/login', loginLimiter, (req, res) => {
	try {
		const identifier = String(req.body.username || req.body.identifier || '')
			.trim()
			.toLowerCase();
		const password = String(req.body.password || '');
		const totpCode = String(req.body.totp_code || '').trim();

		if (!identifier || !password) {
			return res.status(400).json({ error: 'Vui lòng nhập đầy đủ tài khoản và mật khẩu.' });
		}

		const user = get('SELECT * FROM users WHERE LOWER(username) = ? OR LOWER(email) = ?', [
			identifier,
			identifier,
		]);
		const clientIp = getClientIp(req);

		// Check temporary brute-force lockout window
		if (user && user.locked_until) {
			const lockEnd = new Date(user.locked_until).getTime();
			if (!Number.isNaN(lockEnd) && lockEnd > Date.now()) {
				const remainMin = Math.max(1, Math.ceil((lockEnd - Date.now()) / 60000));
				return res.status(429).json({
					error: `Tài khoản tạm khóa bảo vệ do nhập sai quá nhiều lần. Vui lòng thử lại sau ${remainMin} phút.`,
				});
			}
		}

		if (!user || !bcrypt.compareSync(password, user.password_hash)) {
			if (user) {
				const nextFails = Number(user.failed_login_attempts || 0) + 1;
				if (nextFails >= MAX_FAILED_LOGINS) {
					const lockUntilIso = new Date(Date.now() + LOCKOUT_MINUTES * 60000).toISOString();
					run(
						'UPDATE users SET failed_login_attempts = ?, locked_until = ? WHERE id = ?',
						[nextFails, lockUntilIso, user.id],
					);
					recordAuditLog({
						actorId: user.id,
						actorUsername: user.username,
						action: 'security_lockout',
						targetType: 'user',
						targetId: String(user.id),
						summary: `Tạm khóa ${LOCKOUT_MINUTES} phút do sai mật khẩu ${nextFails} lần liên tiếp`,
						ip: clientIp,
					});
					if (user.role === 'admin') {
						telegramService.notifySystemAlert(
							'🚨 CẢNH BÁO DÒ MẬT KHẨU ADMIN',
							`Phát hiện IP ${clientIp} nhập sai mật khẩu tài khoản @${user.username} ${nextFails} lần liên tiếp! Hệ thống đã tự khóa tạm ${LOCKOUT_MINUTES} phút.`,
						);
					}
				} else {
					run('UPDATE users SET failed_login_attempts = ? WHERE id = ?', [nextFails, user.id]);
				}
			}
			return res.status(401).json({ error: 'Tài khoản hoặc mật khẩu không chính xác.' });
		}
		if (!user.is_active) {
			return res.status(403).json({ error: 'Tài khoản đã bị tạm khóa. Vui lòng liên hệ hỗ trợ.' });
		}

		// Two-Factor Authentication (Google Authenticator TOTP) check when enabled
		if (Number(user.totp_enabled) === 1 && user.totp_secret) {
			if (!totpCode) {
				return res.json({
					requires_2fa: true,
					username: user.username,
					message: 'Tài khoản này đã bật bảo mật 2 lớp (2FA). Vui lòng nhập mã 6 số từ Google Authenticator.',
				});
			}
			if (!totpService.verifyTotpCode(user.totp_secret, totpCode, 1)) {
				const nextFails = Number(user.failed_login_attempts || 0) + 1;
				if (nextFails >= MAX_FAILED_LOGINS) {
					const lockUntilIso = new Date(Date.now() + LOCKOUT_MINUTES * 60000).toISOString();
					run(
						'UPDATE users SET failed_login_attempts = ?, locked_until = ? WHERE id = ?',
						[nextFails, lockUntilIso, user.id],
					);
				} else {
					run('UPDATE users SET failed_login_attempts = ? WHERE id = ?', [nextFails, user.id]);
				}
				return res.status(401).json({
					error: 'Mã xác thực 2FA (6 số) không đúng hoặc đã hết hạn. Vui lòng kiểm tra lại đồng hồ điện thoại.',
					requires_2fa: true,
				});
			}
		}

		// Clear lockout counters and record latest login telemetry
		run(
			`UPDATE users
			 SET failed_login_attempts = 0, locked_until = '',
			     last_login_at = datetime('now'), last_login_ip = ?
			 WHERE id = ?`,
			[clientIp, user.id],
		);
		const freshLoggedIn = get('SELECT * FROM users WHERE id = ?', [user.id]) || user;
		const token = signToken(freshLoggedIn);
		return res.json({ token, user: sanitizeUser(freshLoggedIn) });
	} catch (err) {
		return res.status(500).json({ error: err.message || 'Lỗi đăng nhập.' });
	}
});

// ==================== FORGOT / RESET PASSWORD VIA 6-DIGIT OTP ====================
router.post('/forgot-password', otpLimiter, async (req, res) => {
	try {
		const identifier = String(req.body.identifier || req.body.email || req.body.username || '')
			.trim()
			.toLowerCase();
		if (!identifier) {
			return res.status(400).json({ error: 'Vui lòng nhập Tên đăng nhập hoặc Email đã đăng ký.' });
		}

		const user = get('SELECT * FROM users WHERE LOWER(username) = ? OR LOWER(email) = ?', [
			identifier,
			identifier,
		]);
		if (!user || !user.is_active) {
			return res.status(404).json({
				error: 'Không tìm thấy tài khoản hoặc email này trên hệ thống S88.',
			});
		}

		const otp = String(crypto.randomInt(100000, 999999));
		const otpHash = bcrypt.hashSync(otp, 8);

		// Invalidate any previous unused OTPs for this account
		run('UPDATE password_reset_otps SET used = 1 WHERE user_id = ? AND used = 0', [user.id]);
		run(
			`INSERT INTO password_reset_otps (user_id, email, otp_hash, attempts, used, expires_at)
			 VALUES (?, ?, ?, 0, 0, datetime('now', '+10 minutes'))`,
			[user.id, user.email, otpHash],
		);

		let sentByEmail = false;
		if (mailService.isMailConfigured() && user.email) {
			try {
				const mailRes = await mailService.sendPasswordResetOtpEmail({
					to: user.email,
					username: user.username,
					otp,
				});
				sentByEmail = Boolean(mailRes.sent);
			} catch (mailErr) {
				telegramService.notifySystemAlert(
					'Lỗi gửi Email OTP khôi phục mật khẩu',
					`Không gửi được mail tới ${user.email}: ${mailErr.message}`,
				);
			}
		}

		if (!sentByEmail) {
			telegramService.notifyPasswordResetFallback({
				username: user.username,
				email: user.email,
				otp,
				ip: getClientIp(req),
			});
		}

		return res.json({
			ok: true,
			delivery: sentByEmail ? 'email' : 'support',
			masked_email: maskEmail(user.email),
			message: sentByEmail
				? `Đã gửi mã OTP 6 số tới email ${maskEmail(user.email)} (hiệu lực 10 phút). Kiểm tra cả hộp thư Spam nếu chưa thấy!`
				: `Đã khởi tạo mã xác thực cho tài khoản @${user.username}. Vui lòng liên hệ CSKH Zalo/Telegram S88 để nhận mã OTP khôi phục tức thì!`,
		});
	} catch (err) {
		return res.status(500).json({ error: err.message || 'Lỗi tạo yêu cầu khôi phục mật khẩu.' });
	}
});

router.post('/reset-password', otpLimiter, (req, res) => {
	try {
		const identifier = String(req.body.identifier || req.body.email || req.body.username || '')
			.trim()
			.toLowerCase();
		const otp = String(req.body.otp || '').replace(/\s+/g, '');
		const newPassword = String(req.body.new_password || '');

		if (!identifier || !/^\d{6}$/.test(otp)) {
			return res.status(400).json({ error: 'Vui lòng nhập đúng tài khoản/email và mã OTP gồm 6 chữ số.' });
		}
		if (newPassword.length < 6) {
			return res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
		}

		const user = get('SELECT * FROM users WHERE LOWER(username) = ? OR LOWER(email) = ?', [
			identifier,
			identifier,
		]);
		if (!user || !user.is_active) {
			return res.status(404).json({ error: 'Tài khoản không tồn tại hoặc đang bị khóa.' });
		}

		const otpRow = get(
			`SELECT * FROM password_reset_otps
			 WHERE user_id = ? AND used = 0 AND expires_at > datetime('now')
			 ORDER BY id DESC LIMIT 1`,
			[user.id],
		);
		if (!otpRow) {
			return res.status(400).json({
				error: 'Mã OTP không tồn tại hoặc đã hết hạn 10 phút. Vui lòng bấm gửi lại mã mới!',
			});
		}
		if (Number(otpRow.attempts || 0) >= 5) {
			run('UPDATE password_reset_otps SET used = 1 WHERE id = ?', [otpRow.id]);
			return res.status(400).json({
				error: 'Bạn đã nhập sai OTP quá 5 lần. Mã đã bị hủy — vui lòng yêu cầu mã OTP mới.',
			});
		}

		if (!bcrypt.compareSync(otp, otpRow.otp_hash)) {
			run('UPDATE password_reset_otps SET attempts = attempts + 1 WHERE id = ?', [otpRow.id]);
			const remain = Math.max(0, 4 - Number(otpRow.attempts || 0));
			return res.status(400).json({
				error: `Mã OTP chưa chính xác (còn ${remain} lần thử).`,
			});
		}

		const hash = bcrypt.hashSync(newPassword, 10);
		run(
			`UPDATE users
			 SET password_hash = ?, token_version = COALESCE(token_version, 1) + 1,
			     failed_login_attempts = 0, locked_until = ''
			 WHERE id = ?`,
			[hash, user.id],
		);
		run('UPDATE password_reset_otps SET used = 1 WHERE user_id = ? AND used = 0', [user.id]);

		return res.json({
			ok: true,
			message: 'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập bằng mật khẩu mới ngay bây giờ.',
		});
	} catch (err) {
		return res.status(500).json({ error: err.message || 'Lỗi đặt lại mật khẩu.' });
	}
});

// ==================== TWO-FACTOR AUTHENTICATION (GOOGLE AUTHENTICATOR TOTP) ====================
router.post('/2fa/setup', requireAuth, (req, res) => {
	try {
		const secret = totpService.generateTotpSecret(20);
		run('UPDATE users SET totp_secret = ? WHERE id = ?', [encryptSecret(secret), req.user.id]);
		const otpauthUri = totpService.buildOtpAuthUri({
			secret,
			accountName: req.user.username,
			issuer: 'S88 Social Media',
		});
		return res.json({
			secret,
			otpauth_uri: otpauthUri,
			qr_url: totpService.buildQrImageUrl(otpauthUri),
			already_enabled: Boolean(req.user.totp_enabled),
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

router.post('/2fa/enable', requireAuth, (req, res) => {
	try {
		const code = String(req.body.code || '').trim();
		const freshUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
		if (!freshUser || !freshUser.totp_secret) {
			return res.status(400).json({ error: 'Vui lòng bấm "Tạo mã QR 2FA" trước khi kích hoạt.' });
		}
		if (!totpService.verifyTotpCode(freshUser.totp_secret, code, 1)) {
			return res.status(400).json({
				error: 'Mã xác thực 6 số chưa khớp. Hãy kiểm tra mã mới nhất trên Google Authenticator!',
			});
		}
		run('UPDATE users SET totp_enabled = 1 WHERE id = ?', [req.user.id]);
		const updated = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
		return res.json({
			user: sanitizeUser(updated),
			message: 'Đã bật bảo vệ 2 lớp (2FA Google Authenticator) thành công!',
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

router.post('/2fa/disable', requireAuth, (req, res) => {
	try {
		const password = String(req.body.password || '');
		const code = String(req.body.code || '').trim();
		const freshUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
		if (!freshUser || !bcrypt.compareSync(password, freshUser.password_hash)) {
			return res.status(400).json({ error: 'Mật khẩu hiện tại không đúng.' });
		}
		if (Number(freshUser.totp_enabled) === 1 && freshUser.totp_secret) {
			if (!code || !totpService.verifyTotpCode(freshUser.totp_secret, code, 1)) {
				return res.status(400).json({
					error: 'Vui lòng nhập đúng mã xác thực 2FA (6 số) từ Google Authenticator để tắt bảo mật 2 lớp.',
				});
			}
		}
		run("UPDATE users SET totp_enabled = 0, totp_secret = '' WHERE id = ?", [req.user.id]);
		const updated = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
		return res.json({
			user: sanitizeUser(updated),
			message: 'Đã tắt bảo mật 2 lớp (2FA).',
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

router.get('/me', requireAuth, (req, res) => {
	return res.json({ user: sanitizeUser(req.user) });
});

function validateAvatarDataUrl(raw) {
	const s = String(raw || '').trim();
	if (!s) return '';
	if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(s)) {
		throw Object.assign(
			new Error('Ảnh đại diện chỉ hỗ trợ định dạng PNG, JPG hoặc WEBP hợp lệ.'),
			{ status: 400 },
		);
	}
	if (s.length > 240000) {
		throw Object.assign(
			new Error('Ảnh đại diện quá lớn sau khi nén. Vui lòng chọn ảnh gọn hơn (< 160KB).'),
			{ status: 400 },
		);
	}
	return s;
}

router.put('/profile', requireAuth, (req, res) => {
	try {
		const isAdminUser = req.user.role === 'admin';
		const hasFullName = req.body.full_name !== undefined;
		const hasAvatar = req.body.avatar_url !== undefined;
		const fullName = hasFullName ? String(req.body.full_name || '').trim() : req.user.full_name;
		if (!fullName || fullName.length < 2) {
			return res.status(400).json({ error: 'Họ tên phải có ít nhất 2 ký tự.' });
		}
		if (fullName.length > 80) {
			return res.status(400).json({ error: 'Họ tên không vượt quá 80 ký tự.' });
		}

		// Security Policy: Customers CANNOT self-change Email or Phone after registration
		// (Email is bound to password recovery; changes must be verified & updated by Admin).
		if (!isAdminUser) {
			if (
				req.body.email !== undefined &&
				String(req.body.email || '').trim().toLowerCase() !== String(req.user.email || '').toLowerCase()
			) {
				return res.status(403).json({
					error: 'Email đăng ký đã được cố định để bảo mật khôi phục mật khẩu. Vui lòng liên hệ Admin qua Phiếu hỗ trợ để đổi giúp bạn!',
				});
			}
			if (
				req.body.phone !== undefined &&
				String(req.body.phone || '').trim() !== String(req.user.phone || '').trim()
			) {
				return res.status(403).json({
					error: 'Số điện thoại không thể tự chỉnh sửa. Vui lòng liên hệ Admin qua Phiếu hỗ trợ để xác minh cập nhật!',
				});
			}
		}

		const nextAvatar = hasAvatar ? validateAvatarDataUrl(req.body.avatar_url) : req.user.avatar_url || '';
		const nextPhone =
			isAdminUser && req.body.phone !== undefined
				? String(req.body.phone || '').trim()
				: req.user.phone || '';

		run('UPDATE users SET full_name = ?, phone = ?, avatar_url = ? WHERE id = ?', [
			fullName,
			nextPhone,
			nextAvatar,
			req.user.id,
		]);
		const updated = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
		return res.json({
			user: sanitizeUser(updated),
			message: 'Đã cập nhật thông tin tài khoản thành công!',
		});
	} catch (err) {
		return res.status(err.status || 500).json({ error: err.message });
	}
});

router.put('/password', requireAuth, (req, res) => {
	try {
		const currentPassword = String(req.body.current_password || '');
		const newPassword = String(req.body.new_password || '');
		if (!bcrypt.compareSync(currentPassword, req.user.password_hash)) {
			return res.status(400).json({ error: 'Mật khẩu hiện tại không đúng.' });
		}
		if (newPassword.length < 6) {
			return res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
		}
		const hash = bcrypt.hashSync(newPassword, 10);
		run(
			`UPDATE users
			 SET password_hash = ?, token_version = COALESCE(token_version, 1) + 1
			 WHERE id = ?`,
			[hash, req.user.id],
		);
		const updatedUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
		const nextToken = signToken(updatedUser);
		return res.json({
			token: nextToken,
			message: 'Đổi mật khẩu thành công! Mọi phiên đăng nhập trên thiết bị khác đã được đăng xuất.',
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

router.post('/regenerate-api-key', requireAuth, (req, res) => {
	try {
		const newKey = generateApiKey();
		run('UPDATE users SET api_key = ? WHERE id = ?', [newKey, req.user.id]);
		return res.json({ api_key: newKey });
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

module.exports = router;
