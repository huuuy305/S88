const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { get, all, run, generateApiKey } = require('../db');
const { signToken, sanitizeUser, requireAuth } = require('../middleware/auth');
const { loginLimiter, registerLimiter, otpLimiter, getClientIp } = require('../middleware/rateLimit');
const totpService = require('../services/totpService');
const mailService = require('../services/mailService');
const telegramService = require('../services/telegramService');
const { encryptSecret } = require('../services/cryptoVault');
const { recordAuditLog } = require('../services/auditService');
const { getAffiliateRewardConfig } = require('../services/affiliateService');
const { getUserTierRetentionStatus } = require('../services/tierReviewService');

const MAX_FAILED_LOGINS = 8;
const LOCKOUT_MINUTES = 15;

const router = express.Router();

function maskEmail(email = '') {
	const [local, domain] = String(email).split('@');
	if (!local || !domain) return '***';
	const visible = local.length <= 2 ? local[0] : local.slice(0, 2);
	return `${visible}***@${domain}`;
}

function parseUserAgentLabel(uaRaw = '') {
	const ua = String(uaRaw || '');
	if (!ua) return 'Trình duyệt không xác định';
	let browser = 'Trình duyệt';
	if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
	else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
	else if (/CocCoc/i.test(ua)) browser = 'Cốc Cốc';
	else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
	else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = 'Safari';
	else if (/Firefox\//i.test(ua)) browser = 'Firefox';

	let os = 'Thiết bị khác';
	if (/Windows/i.test(ua)) os = 'Windows';
	else if (/iPhone/i.test(ua)) os = 'iPhone';
	else if (/iPad/i.test(ua)) os = 'iPad';
	else if (/Android/i.test(ua)) os = 'Android';
	else if (/Macintosh|Mac OS/i.test(ua)) os = 'macOS';
	else if (/Linux/i.test(ua)) os = 'Linux';

	return `${browser} trên ${os}`;
}

function trackDeviceAndAlertLogin(user, req, clientIp) {
	try {
		const ua = String(req.headers['user-agent'] || '').slice(0, 260);
		const deviceLabel = parseUserAgentLabel(ua);
		const deviceHash = crypto
			.createHash('sha256')
			.update(`${deviceLabel}|${clientIp}`)
			.digest('hex')
			.slice(0, 32);

		const knownRows = all(
			'SELECT id, device_hash, last_seen_at FROM user_known_devices WHERE user_id = ? ORDER BY last_seen_at DESC',
			[user.id],
		);
		const matched = knownRows.find((r) => r.device_hash === deviceHash);

		let alertReason = '';
		if (knownRows.length === 0) {
			// First tracked device for this account: register silently
			run(
				`INSERT OR IGNORE INTO user_known_devices (user_id, device_hash, device_label, ip, user_agent)
				 VALUES (?, ?, ?, ?, ?)`,
				[user.id, deviceHash, deviceLabel, clientIp, ua],
			);
		} else if (matched) {
			const lastSeenMs = new Date(
				String(matched.last_seen_at || '').includes('T')
					? matched.last_seen_at
					: `${String(matched.last_seen_at || '').replace(' ', 'T')}Z`,
			).getTime();
			const daysSince = Number.isNaN(lastSeenMs)
				? 0
				: (Date.now() - lastSeenMs) / (1000 * 60 * 60 * 24);
			if (daysSince >= 30) {
				alertReason = 'thiết bị lâu ngày không sử dụng';
			}
			run(
				`UPDATE user_known_devices SET last_seen_at = datetime('now'), user_agent = ? WHERE id = ?`,
				[ua, matched.id],
			);
		} else {
			alertReason = 'thiết bị hoặc địa chỉ IP lạ';
			run(
				`INSERT OR REPLACE INTO user_known_devices (user_id, device_hash, device_label, ip, user_agent, first_seen_at, last_seen_at)
				 VALUES (?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
				[user.id, deviceHash, deviceLabel, clientIp, ua],
			);
			// Keep at most 25 recent devices per user
			if (knownRows.length >= 25) {
				const staleIds = knownRows.slice(24).map((r) => r.id);
				staleIds.forEach((sid) => run('DELETE FROM user_known_devices WHERE id = ?', [sid]));
			}
		}

		const shouldSend =
			Boolean(alertReason) &&
			Number(user.login_alert_email ?? 1) === 1 &&
			Boolean(user.email) &&
			!String(user.email).endsWith('.local') &&
			!String(user.email).endsWith('@demo.s88.vn') &&
			mailService.isMailConfigured();

		if (shouldSend) {
			const timeLabel = new Intl.DateTimeFormat('vi-VN', {
				timeZone: 'Asia/Ho_Chi_Minh',
				hour: '2-digit',
				minute: '2-digit',
				day: '2-digit',
				month: '2-digit',
				year: 'numeric',
			}).format(new Date());
			mailService
				.sendNewDeviceLoginAlertEmail({
					to: user.email,
					username: user.username,
					deviceLabel,
					ip: clientIp,
					timeLabel: `${timeLabel} (GMT+7)`,
					reason: alertReason,
				})
				.catch(() => {});
		}

		return { device_label: deviceLabel, is_new_device: Boolean(alertReason) };
	} catch (_err) {
		return { device_label: '', is_new_device: false };
	}
}

router.get('/check-referral', (req, res) => {
	try {
		const code = String(req.query.code || '')
			.trim()
			.toLowerCase();
		if (!code) {
			return res.json({ valid: true, empty: true });
		}
		if (!/^[a-z0-9_]{3,24}$/.test(code)) {
			return res.json({
				valid: false,
				error: 'Mã giới thiệu không hợp lệ hoặc không tồn tại trên hệ thống.',
			});
		}
		const refRow = get(
			'SELECT id, username, full_name FROM users WHERE LOWER(username) = ? AND is_active = 1',
			[code],
		);
		if (!refRow) {
			return res.json({
				valid: false,
				error: 'Mã giới thiệu không tồn tại trên hệ thống.',
			});
		}
		const cfg = getAffiliateRewardConfig();
		return res.json({
			valid: true,
			welcome_bonus_percent: cfg.f1_first_deposit_bonus_percent,
			welcome_bonus_max: cfg.f1_first_deposit_bonus_max,
			referrer: {
				username: refRow.username,
				full_name: refRow.full_name || refRow.username,
			},
		});
	} catch (err) {
		return res.status(500).json({ valid: false, error: 'Không thể kiểm tra mã giới thiệu.' });
	}
});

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
		if (refUsername) {
			if (refUsername === username) {
				return res.status(400).json({
					error: 'Bạn không thể tự sử dụng tên đăng nhập của mình làm mã giới thiệu.',
				});
			}
			const refRow = get('SELECT id FROM users WHERE LOWER(username) = ? AND is_active = 1', [
				refUsername,
			]);
			if (!refRow) {
				return res.status(400).json({
					error: 'Mã giới thiệu không tồn tại trên hệ thống. Vui lòng kiểm tra lại hoặc để trống.',
				});
			}
			referredById = refRow.id;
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

router.post('/login', loginLimiter, async (req, res) => {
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

		// Two-Factor Authentication check (supports BOTH Google Authenticator TOTP & Email OTP 2FA)
		const active2faMethod =
			user.twofa_method && user.twofa_method !== 'none'
				? user.twofa_method
				: Number(user.totp_enabled) === 1 && user.totp_secret
				? 'totp'
				: 'none';

		if (active2faMethod === 'totp' && user.totp_secret) {
			if (!totpCode) {
				return res.json({
					requires_2fa: true,
					twofa_method: 'totp',
					username: user.username,
					message: 'Nhập mã 6 số từ Google Authenticator để tiếp tục đăng nhập.',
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
					error: 'Mã xác thực 2FA (6 số) không đúng hoặc đã hết hạn.',
					requires_2fa: true,
					twofa_method: 'totp',
				});
			}
		} else if (active2faMethod === 'email') {
			const resendFlag = Boolean(req.body.resend_2fa_email);
			if (!totpCode || resendFlag) {
				const otp = String(crypto.randomInt(100000, 999999));
				const otpHash = bcrypt.hashSync(otp, 8);
				run('UPDATE login_2fa_otps SET used = 1 WHERE user_id = ? AND used = 0', [user.id]);
				run(
					`INSERT INTO login_2fa_otps (user_id, otp_hash, attempts, used, expires_at)
					 VALUES (?, ?, 0, 0, datetime('now', '+5 minutes'))`,
					[user.id, otpHash],
				);

				let sent = false;
				if (mailService.isMailConfigured() && user.email) {
					try {
						const r = await mailService.sendLogin2faOtpEmail({
							to: user.email,
							username: user.username,
							otp,
						});
						sent = Boolean(r.sent);
					} catch (_err) {
						// fallback below
					}
				}
				if (!sent) {
					telegramService.notifySystemAlert(
						'Mã 2FA Email (Fallback)',
						`Tài khoản @${user.username} (${user.email}) yêu cầu mã đăng nhập 2FA: ${otp}`,
					);
				}
				return res.json({
					requires_2fa: true,
					twofa_method: 'email',
					masked_email: maskEmail(user.email),
					username: user.username,
					message: sent
						? `Đã gửi mã xác thực 6 số về Email ${maskEmail(user.email)} (hiệu lực 5 phút).`
						: `Đã tạo mã đăng nhập 2FA cho @${user.username}. Kiểm tra email hoặc liên hệ CSKH nếu chưa cấu hình SMTP.`,
				});
			}

			const cleanOtp = totpCode.replace(/\s+/g, '');
			const otpRow = get(
				`SELECT * FROM login_2fa_otps
				 WHERE user_id = ? AND used = 0 AND expires_at > datetime('now')
				 ORDER BY id DESC LIMIT 1`,
				[user.id],
			);
			if (!otpRow || !/^\d{6}$/.test(cleanOtp)) {
				return res.status(401).json({
					error: 'Mã xác thực Email không hợp lệ hoặc đã hết hạn 5 phút. Bấm gửi lại mã mới.',
					requires_2fa: true,
					twofa_method: 'email',
					masked_email: maskEmail(user.email),
				});
			}
			if (Number(otpRow.attempts || 0) >= 5) {
				run('UPDATE login_2fa_otps SET used = 1 WHERE id = ?', [otpRow.id]);
				return res.status(401).json({
					error: 'Nhập sai quá 5 lần. Vui lòng bấm gửi lại mã mới.',
					requires_2fa: true,
					twofa_method: 'email',
					masked_email: maskEmail(user.email),
				});
			}
			if (!bcrypt.compareSync(cleanOtp, otpRow.otp_hash)) {
				run('UPDATE login_2fa_otps SET attempts = attempts + 1 WHERE id = ?', [otpRow.id]);
				return res.status(401).json({
					error: 'Mã 6 số từ Email chưa chính xác. Vui lòng kiểm tra lại.',
					requires_2fa: true,
					twofa_method: 'email',
					masked_email: maskEmail(user.email),
				});
			}
			run('UPDATE login_2fa_otps SET used = 1 WHERE id = ?', [otpRow.id]);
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
		const deviceInfo = trackDeviceAndAlertLogin(freshLoggedIn, req, clientIp);
		const token = signToken(freshLoggedIn);
		return res.json({
			token,
			user: sanitizeUser(freshLoggedIn),
			new_device_alert: deviceInfo.is_new_device,
		});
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
				error: 'Bạn đã nhập sai OTP quá 5 lần. Mã đã bị hủy - vui lòng yêu cầu mã OTP mới.',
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
		run("UPDATE users SET totp_enabled = 1, twofa_method = 'totp' WHERE id = ?", [req.user.id]);
		const updated = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
		return res.json({
			user: sanitizeUser(updated),
			message: 'Đã bật bảo vệ 2 lớp (Google Authenticator) thành công!',
		});
	} catch (err) {
		return res.status(500).json({ error: err.message });
	}
});

router.post('/2fa/email/enable', requireAuth, (req, res) => {
	try {
		const password = String(req.body.password || '');
		const freshUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
		if (!freshUser || !bcrypt.compareSync(password, freshUser.password_hash)) {
			return res.status(400).json({ error: 'Mật khẩu hiện tại không đúng.' });
		}
		if (!freshUser.email || !freshUser.email.includes('@')) {
			return res.status(400).json({ error: 'Tài khoản chưa có Email hợp lệ.' });
		}
		run("UPDATE users SET totp_enabled = 1, twofa_method = 'email', totp_secret = '' WHERE id = ?", [
			req.user.id,
		]);
		const updated = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
		return res.json({
			user: sanitizeUser(updated),
			message: `Đã bật 2FA qua Email (${maskEmail(freshUser.email)})! Mỗi lần đăng nhập sẽ nhận mã 6 số về hộp thư.`,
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
		const method =
			freshUser.twofa_method && freshUser.twofa_method !== 'none'
				? freshUser.twofa_method
				: Number(freshUser.totp_enabled) === 1
				? 'totp'
				: 'none';

		if (method === 'totp' && freshUser.totp_secret) {
			if (!code || !totpService.verifyTotpCode(freshUser.totp_secret, code, 1)) {
				return res.status(400).json({
					error: 'Vui lòng nhập đúng mã 6 số từ Google Authenticator để tắt 2FA.',
				});
			}
		}
		run("UPDATE users SET totp_enabled = 0, twofa_method = 'none', totp_secret = '' WHERE id = ?", [
			req.user.id,
		]);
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
	return res.json({
		user: sanitizeUser(req.user),
		tier_retention: getUserTierRetentionStatus(req.user),
	});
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
		const nextLoginAlert =
			req.body.login_alert_email !== undefined
				? req.body.login_alert_email
					? 1
					: 0
				: Number(req.user.login_alert_email ?? 1);

		run(
			'UPDATE users SET full_name = ?, phone = ?, avatar_url = ?, login_alert_email = ? WHERE id = ?',
			[fullName, nextPhone, nextAvatar, nextLoginAlert, req.user.id],
		);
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

router.post('/logout-all', requireAuth, (req, res) => {
	try {
		run('UPDATE users SET token_version = COALESCE(token_version, 1) + 1 WHERE id = ?', [
			req.user.id,
		]);
		const updatedUser = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
		const nextToken = signToken(updatedUser);
		return res.json({
			token: nextToken,
			message: 'Đã đăng xuất toàn bộ thiết bị khác. Phiên hiện tại vẫn được giữ an toàn.',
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
