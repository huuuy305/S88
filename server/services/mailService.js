const net = require('net');
const tls = require('tls');
const { getAllSettings, setSetting, execTransaction } = require('../db');

function getMailConfig() {
	const s = getAllSettings();
	const provider = String(s.mail_provider || 'none').toLowerCase();
	return {
		provider: ['resend', 'brevo', 'smtp'].includes(provider) ? provider : 'none',
		from_email: String(s.mail_from_email || s.mail_smtp_user || '').trim(),
		from_name: String(s.mail_from_name || s.site_name || 'S88 Social Media').trim(),
		api_key: String(s.mail_api_key || '').trim(),
		smtp_host: String(s.mail_smtp_host || 'smtp.gmail.com').trim(),
		smtp_port: Number(s.mail_smtp_port || 465) || 465,
		smtp_user: String(s.mail_smtp_user || '').trim(),
		smtp_pass: String(s.mail_smtp_pass || '').trim(),
	};
}

function getSafeMailConfigForAdmin() {
	const cfg = getMailConfig();
	return {
		provider: cfg.provider,
		from_email: cfg.from_email,
		from_name: cfg.from_name,
		has_api_key: Boolean(cfg.api_key),
		api_key_masked: cfg.api_key ? `${cfg.api_key.slice(0, 6)}••••${cfg.api_key.slice(-4)}` : '',
		smtp_host: cfg.smtp_host,
		smtp_port: cfg.smtp_port,
		smtp_user: cfg.smtp_user,
		has_smtp_pass: Boolean(cfg.smtp_pass),
		is_ready: isMailConfigured(cfg),
	};
}

function isMailConfigured(cfgOverride) {
	const cfg = cfgOverride || getMailConfig();
	if (cfg.provider === 'resend' || cfg.provider === 'brevo') {
		return Boolean(cfg.api_key && cfg.from_email);
	}
	if (cfg.provider === 'smtp') {
		return Boolean(cfg.smtp_host && cfg.smtp_user && cfg.smtp_pass);
	}
	return false;
}

function updateMailConfig(patch = {}) {
	execTransaction(() => {
		if (patch.provider !== undefined) {
			const p = String(patch.provider || 'none').toLowerCase();
			setSetting('mail_provider', ['resend', 'brevo', 'smtp'].includes(p) ? p : 'none', {
				skipSave: true,
			});
		}
		if (patch.from_email !== undefined) {
			setSetting('mail_from_email', String(patch.from_email || '').trim(), { skipSave: true });
		}
		if (patch.from_name !== undefined) {
			setSetting('mail_from_name', String(patch.from_name || 'S88 Social Media').trim(), {
				skipSave: true,
			});
		}
		if (patch.api_key !== undefined && String(patch.api_key).trim() !== '') {
			setSetting('mail_api_key', String(patch.api_key).trim(), { skipSave: true });
		}
		if (patch.smtp_host !== undefined) {
			setSetting('mail_smtp_host', String(patch.smtp_host || 'smtp.gmail.com').trim(), {
				skipSave: true,
			});
		}
		if (patch.smtp_port !== undefined) {
			const port = Math.max(1, Math.min(65535, Number(patch.smtp_port) || 465));
			setSetting('mail_smtp_port', String(port), { skipSave: true });
		}
		if (patch.smtp_user !== undefined) {
			setSetting('mail_smtp_user', String(patch.smtp_user || '').trim(), { skipSave: true });
		}
		if (patch.smtp_pass !== undefined && String(patch.smtp_pass).trim() !== '') {
			setSetting('mail_smtp_pass', String(patch.smtp_pass).trim().replace(/\s+/g, ''), {
				skipSave: true,
			});
		}
	});
	return getSafeMailConfigForAdmin();
}

function encodeMimeWord(str) {
	return `=?UTF-8?B?${Buffer.from(String(str || ''), 'utf8').toString('base64')}?=`;
}

/**
 * Minimal RFC 5321 SMTP client supporting SMTPS (port 465) and STARTTLS (port 587)
 * with Gmail App Password or standard SMTP credentials (zero external dependencies).
 */
function sendViaSmtp(cfg, { to, subject, html }) {
	return new Promise((resolve, reject) => {
		const host = cfg.smtp_host;
		const port = Number(cfg.smtp_port || 465);
		const useImplicitTls = port === 465;

		let socket = useImplicitTls
			? tls.connect({ host, port, servername: host, timeout: 12000 })
			: net.connect({ host, port, timeout: 12000 });

		let buffer = '';
		let settled = false;
		let pendingResolve = null;
		let pendingReject = null;

		const cleanup = (err) => {
			if (!settled) {
				settled = true;
				try {
					socket.destroy();
				} catch (_e) {
					// ignore
				}
				if (err) {
					if (pendingReject) pendingReject(err);
					reject(err);
				}
			}
		};

		const attachListeners = (sock) => {
			sock.on('data', (chunk) => {
				buffer += chunk.toString('utf8');
				const lines = buffer.split(/\r?\n/);
				buffer = lines.pop() || '';
				// Multi-line SMTP responses have '-' after 3-digit code; final line has ' '
				for (let i = 0; i < lines.length; i += 1) {
					const line = lines[i];
					if (/^\d{3}\s/.test(line)) {
						const code = Number(line.slice(0, 3));
						if (pendingResolve) {
							const fn = pendingResolve;
							pendingResolve = null;
							pendingReject = null;
							fn({ code, line });
						}
					}
				}
			});
			sock.on('timeout', () => cleanup(new Error('Kết nối SMTP quá thời gian (12s).')));
			sock.on('error', (err) => cleanup(err));
		};

		attachListeners(socket);

		const readResponse = () =>
			new Promise((res, rej) => {
				pendingResolve = res;
				pendingReject = rej;
			});

		const sendCmd = async (cmd, expectedCodes) => {
			const wait = readResponse();
			socket.write(`${cmd}\r\n`);
			const resp = await wait;
			if (!expectedCodes.includes(resp.code)) {
				throw new Error(`SMTP ${resp.code}: ${resp.line}`);
			}
			return resp;
		};

		(async () => {
			const greeting = await readResponse();
			if (greeting.code !== 220) throw new Error(`SMTP greeting ${greeting.code}: ${greeting.line}`);

			await sendCmd('EHLO s88social.local', [250]);

			if (!useImplicitTls) {
				await sendCmd('STARTTLS', [220]);
				socket.removeAllListeners('data');
				socket.removeAllListeners('error');
				socket.removeAllListeners('timeout');
				socket = tls.connect({ socket, servername: host, timeout: 12000 });
				attachListeners(socket);
				await new Promise((r) => socket.once('secureConnect', r));
				await sendCmd('EHLO s88social.local', [250]);
			}

			await sendCmd('AUTH LOGIN', [334]);
			await sendCmd(Buffer.from(cfg.smtp_user, 'utf8').toString('base64'), [334]);
			await sendCmd(Buffer.from(cfg.smtp_pass, 'utf8').toString('base64'), [235]);

			const fromEmail = cfg.from_email || cfg.smtp_user;
			await sendCmd(`MAIL FROM:<${fromEmail}>`, [250]);
			await sendCmd(`RCPT TO:<${to}>`, [250, 251]);
			await sendCmd('DATA', [354]);

			const htmlBase64 = Buffer.from(html, 'utf8')
				.toString('base64')
				.replace(/.{1,76}/g, '$&\r\n');
			const mimeMessage = [
				`From: ${encodeMimeWord(cfg.from_name)} <${fromEmail}>`,
				`To: <${to}>`,
				`Subject: ${encodeMimeWord(subject)}`,
				'MIME-Version: 1.0',
				'Content-Type: text/html; charset=UTF-8',
				'Content-Transfer-Encoding: base64',
				'',
				htmlBase64,
				'.',
			].join('\r\n');

			await sendCmd(mimeMessage, [250]);
			try {
				await sendCmd('QUIT', [221, 250]);
			} catch (_e) {
				// ignore quit error
			}
			settled = true;
			try {
				socket.end();
			} catch (_e) {
				// ignore
			}
			resolve({ sent: true, via: 'smtp' });
		})().catch((err) => cleanup(err));
	});
}

async function sendMail({ to, subject, html, text = '' }) {
	const cfg = getMailConfig();
	if (!isMailConfigured(cfg)) {
		return { sent: false, reason: 'Chưa cấu hình dịch vụ gửi Email trong Admin Studio.' };
	}

	if (cfg.provider === 'resend') {
		const res = await fetch('https://api.resend.com/emails', {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${cfg.api_key}`,
				'Content-Type': 'application/json',
			},
			body: JSON.stringify({
				from: `${cfg.from_name} <${cfg.from_email}>`,
				to: [to],
				subject,
				html,
				text: text || undefined,
			}),
			signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined,
		});
		const data = await res.json().catch(() => ({}));
		if (!res.ok) {
			throw new Error(data.message || data.error || `Resend HTTP ${res.status}`);
		}
		return { sent: true, via: 'resend', id: data.id };
	}

	if (cfg.provider === 'brevo') {
		const res = await fetch('https://api.brevo.com/v3/smtp/email', {
			method: 'POST',
			headers: {
				'api-key': cfg.api_key,
				'Content-Type': 'application/json',
			},
			body: JSON.stringify({
				sender: { name: cfg.from_name, email: cfg.from_email },
				to: [{ email: to }],
				subject,
				htmlContent: html,
				textContent: text || undefined,
			}),
			signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined,
		});
		const data = await res.json().catch(() => ({}));
		if (!res.ok) {
			throw new Error(data.message || `Brevo HTTP ${res.status}`);
		}
		return { sent: true, via: 'brevo', id: data.messageId };
	}

	return sendViaSmtp(cfg, { to, subject, html });
}

async function sendPasswordResetOtpEmail({ to, username, otp }) {
	const html = `
		<div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
			<div style="height:4px;background:linear-gradient(90deg,#f59e0b 0%,#d92d20 50%,#0e7490 100%);"></div>
			<div style="background:#0f172a;color:#ffffff;padding:22px 28px;">
				<div style="font-size:18px;font-weight:800;letter-spacing:-0.02em;">S88 SOCIAL MEDIA</div>
				<div style="font-size:12px;color:#94a3b8;margin-top:4px;">Yêu cầu khôi phục mật khẩu tài khoản</div>
			</div>
			<div style="padding:28px;color:#1e293b;">
				<p style="margin:0 0 14px;">Xin chào <strong>@${username}</strong>,</p>
				<p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#475569;">
					Hệ thống S88 Social Media vừa nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn. Vui lòng nhập mã xác nhận OTP dưới đây (hiệu lực trong <strong>10 phút</strong>):
				</p>
				<div style="text-align:center;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:12px;padding:18px;margin:0 0 18px;">
					<span style="font-size:32px;font-weight:800;letter-spacing:8px;color:#d92d20;font-family:monospace;">${otp}</span>
				</div>
				<p style="margin:0;font-size:12px;color:#64748b;line-height:1.5;">
					Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email này và tuyệt đối không chia sẻ mã OTP cho bất kỳ ai.
				</p>
			</div>
		</div>
	`;
	return sendMail({
		to,
		subject: `[S88 Social Media] Mã OTP đặt lại mật khẩu: ${otp}`,
		html,
		text: `Ma OTP dat lai mat khau S88 Social Media cua @${username} la: ${otp} (hieu luc 10 phut).`,
	});
}

async function sendExclusiveVoucherEmail({ to, username, code, type, value, note, expiresAt }) {
	const valueLabel =
		type === 'wallet_gift'
			? `Cộng thẳng +${Math.round(Number(value || 0)).toLocaleString('vi-VN')} đ vào ví`
			: type === 'order_percent'
			? `Giảm ${Number(value || 0)}% cho đơn hàng`
			: `Giảm trực tiếp ${Math.round(Number(value || 0)).toLocaleString('vi-VN')} đ cho đơn hàng`;
	const howToUse =
		type === 'wallet_gift'
			? 'Vào mục <strong>Nạp tiền &amp; Ví</strong> → kéo xuống ô <strong>Nhập Giftcode</strong> và dán mã này để cộng tiền ngay.'
			: 'Vào mục <strong>Đặt dịch vụ MXH</strong> → dán mã này vào ô <strong>Mã giảm giá (Voucher)</strong> trước khi thanh toán.';
	const html = `
		<div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
			<div style="height:4px;background:linear-gradient(90deg,#f59e0b 0%,#d92d20 50%,#0e7490 100%);"></div>
			<div style="background:#0f172a;color:#ffffff;padding:22px 28px;">
				<div style="font-size:18px;font-weight:800;letter-spacing:-0.02em;">S88 SOCIAL MEDIA</div>
				<div style="font-size:12px;color:#94a3b8;margin-top:4px;">Quà tặng / Mã ưu đãi độc quyền dành riêng cho bạn</div>
			</div>
			<div style="padding:28px;color:#1e293b;">
				<p style="margin:0 0 12px;">Xin chào <strong>@${username}</strong>,</p>
				<p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#475569;">
					S88 Social Media gửi tặng riêng cho tài khoản của bạn một mã ưu đãi độc quyền: <strong>${valueLabel}</strong>${
						note ? ` (${note})` : ''
					}.
				</p>
				<div style="text-align:center;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:12px;padding:18px;margin:0 0 16px;">
					<span style="font-size:26px;font-weight:800;letter-spacing:3px;color:#059669;font-family:monospace;">${code}</span>
					${
						expiresAt
							? `<div style="font-size:12px;color:#64748b;margin-top:6px;">Hạn sử dụng: ${expiresAt}</div>`
							: ''
					}
				</div>
				<p style="margin:0;font-size:13px;color:#475569;line-height:1.6;">
					<strong>Cách dùng:</strong> ${howToUse}
				</p>
				<p style="margin:12px 0 0;font-size:12px;color:#94a3b8;">
					Lưu ý: Mã này được khóa bảo mật dành riêng cho tài khoản @${username} (dùng 1 lần).
				</p>
			</div>
		</div>
	`;
	return sendMail({
		to,
		subject: `[S88 Social Media] Mã ưu đãi độc quyền dành riêng cho @${username}: ${code}`,
		html,
		text: `S88 Social Media gui tang rieng @${username} ma uu dai doc quyen: ${code} (${valueLabel}).`,
	});
}

async function sendNewDeviceLoginAlertEmail({ to, username, deviceLabel, ip, timeLabel, reason }) {
	const html = `
		<div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
			<div style="background:#0f172a;color:#ffffff;padding:20px 26px;">
				<div style="font-size:17px;font-weight:800;letter-spacing:-0.02em;">S88 SOCIAL MEDIA</div>
				<div style="font-size:12px;color:#fca5a5;margin-top:4px;">Cảnh báo bảo mật: Phát hiện đăng nhập mới</div>
			</div>
			<div style="padding:26px;color:#1e293b;">
				<p style="margin:0 0 12px;">Xin chào <strong>@${username}</strong>,</p>
				<p style="margin:0 0 16px;font-size:14px;line-height:1.55;color:#475569;">
					Tài khoản của bạn vừa đăng nhập từ <strong>${reason || 'thiết bị / địa chỉ IP mới'}</strong>:
				</p>
				<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px 16px;margin:0 0 16px;font-size:13px;line-height:1.7;">
					<div><strong>Thiết bị:</strong> ${deviceLabel || 'Không xác định'}</div>
					<div><strong>Địa chỉ IP:</strong> <code>${ip || 'Không rõ'}</code></div>
					<div><strong>Thời gian:</strong> ${timeLabel}</div>
				</div>
				<p style="margin:0;font-size:13px;color:#475569;line-height:1.55;">
					Nếu là bạn, hãy bỏ qua email này. Nếu <strong>không phải bạn</strong>, hãy đổi mật khẩu ngay và bật bảo mật 2FA trong mục <strong>Hồ sơ</strong>.
				</p>
			</div>
		</div>
	`;
	return sendMail({
		to,
		subject: `[S88 Social Media] Cảnh báo đăng nhập mới (@${username})`,
		html,
		text: `Canh bao dang nhap moi vao tai khoan @${username} luc ${timeLabel} | Thiet bi: ${deviceLabel} | IP: ${ip}. Neu khong phai ban, hay doi mat khau ngay.`,
	});
}

async function sendLogin2faOtpEmail({ to, username, otp }) {
	const html = `
		<div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
			<div style="background:#0f172a;color:#ffffff;padding:20px 26px;">
				<div style="font-size:17px;font-weight:800;letter-spacing:-0.02em;">S88 SOCIAL MEDIA</div>
				<div style="font-size:12px;color:#93c5fd;margin-top:4px;">Mã xác thực đăng nhập 2 lớp (2FA Email)</div>
			</div>
			<div style="padding:26px;color:#1e293b;">
				<p style="margin:0 0 12px;">Xin chào <strong>@${username}</strong>,</p>
				<p style="margin:0 0 16px;font-size:14px;line-height:1.55;color:#475569;">
					Vui lòng nhập mã 6 số bên dưới để hoàn tất đăng nhập (hiệu lực <strong>5 phút</strong>):
				</p>
				<div style="text-align:center;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:12px;padding:16px;margin:0 0 16px;">
					<span style="font-size:32px;font-weight:800;letter-spacing:8px;color:#0f172a;font-family:monospace;">${otp}</span>
				</div>
				<p style="margin:0;font-size:12px;color:#64748b;">
					Không chia sẻ mã này cho bất kỳ ai. Nếu không phải bạn đăng nhập, hãy đổi mật khẩu ngay.
				</p>
			</div>
		</div>
	`;
	return sendMail({
		to,
		subject: `[S88 Social Media] Mã đăng nhập 2FA: ${otp}`,
		html,
		text: `Ma xac thuc dang nhap 2FA S88 Social Media cua @${username} la: ${otp} (hieu luc 5 phut).`,
	});
}

module.exports = {
	getMailConfig,
	getSafeMailConfigForAdmin,
	isMailConfigured,
	updateMailConfig,
	sendMail,
	sendPasswordResetOtpEmail,
	sendExclusiveVoucherEmail,
	sendNewDeviceLoginAlertEmail,
	sendLogin2faOtpEmail,
};
