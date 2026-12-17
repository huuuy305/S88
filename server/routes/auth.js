const express = require('express');
const bcrypt = require('bcryptjs');
const { get, run, generateApiKey } = require('../db');
const { signToken, sanitizeUser, requireAuth } = require('../middleware/auth');

const router = express.Router();

router.post('/register', (req, res) => {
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

router.post('/login', (req, res) => {
	try {
		const identifier = String(req.body.username || req.body.identifier || '')
			.trim()
			.toLowerCase();
		const password = String(req.body.password || '');

		if (!identifier || !password) {
			return res.status(400).json({ error: 'Vui lòng nhập đầy đủ tài khoản và mật khẩu.' });
		}

		const user = get('SELECT * FROM users WHERE LOWER(username) = ? OR LOWER(email) = ?', [
			identifier,
			identifier,
		]);
		if (!user || !bcrypt.compareSync(password, user.password_hash)) {
			return res.status(401).json({ error: 'Tài khoản hoặc mật khẩu không chính xác.' });
		}
		if (!user.is_active) {
			return res.status(403).json({ error: 'Tài khoản đã bị tạm khóa. Vui lòng liên hệ hỗ trợ.' });
		}

		const token = signToken(user);
		return res.json({ token, user: sanitizeUser(user) });
	} catch (err) {
		return res.status(500).json({ error: err.message || 'Lỗi đăng nhập.' });
	}
});

router.get('/me', requireAuth, (req, res) => {
	return res.json({ user: sanitizeUser(req.user) });
});

router.put('/profile', requireAuth, (req, res) => {
	try {
		const fullName = String(req.body.full_name || '').trim();
		const phone = String(req.body.phone || '').trim();
		if (!fullName) {
			return res.status(400).json({ error: 'Họ tên không được để trống.' });
		}
		run('UPDATE users SET full_name = ?, phone = ? WHERE id = ?', [fullName, phone, req.user.id]);
		const updated = get('SELECT * FROM users WHERE id = ?', [req.user.id]);
		return res.json({ user: sanitizeUser(updated) });
	} catch (err) {
		return res.status(500).json({ error: err.message });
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
		run('UPDATE users SET password_hash = ? WHERE id = ?', [hash, req.user.id]);
		return res.json({ message: 'Đổi mật khẩu thành công.' });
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
