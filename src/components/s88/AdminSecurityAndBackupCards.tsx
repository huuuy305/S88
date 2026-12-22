import React, { useCallback, useContext, useEffect, useState } from 'react';
import Card, {
	CardActions,
	CardBody,
	CardHeader,
	CardLabel,
	CardSubTitle,
	CardTitle,
} from '../bootstrap/Card';
import Button from '../bootstrap/Button';
import Input from '../bootstrap/forms/Input';
import Spinner from '../bootstrap/Spinner';
import showNotification from '../extras/showNotification';
import AuthContext from '../../contexts/authContext';
import {
	apiRequest,
	copyTextToClipboard,
	formatDateTime,
	ISmmUser,
	TOKEN_STORAGE_KEY,
} from '../../services/api';

interface IBackupItem {
	file_name: string;
	size_bytes: number;
	created_at: string;
}

interface IBackupStatus {
	enabled: boolean;
	interval_hours: number;
	keep_count: number;
	send_telegram: boolean;
	is_running: boolean;
	last_backup_at: string | null;
	last_backup_file: string;
	last_telegram_sent: boolean;
	last_error: string;
	backups: IBackupItem[];
}

interface IMailConfig {
	provider: 'none' | 'resend' | 'brevo' | 'smtp';
	from_email: string;
	from_name: string;
	has_api_key: boolean;
	api_key_masked: string;
	smtp_host: string;
	smtp_port: number;
	smtp_user: string;
	has_smtp_pass: boolean;
	is_ready: boolean;
}

export const AdminSecurityAndBackupCards = () => {
	const { currentUser, setCurrentUser } = useContext(AuthContext);

	// 1. Auto-Backup SQLite state
	const [backup, setBackup] = useState<IBackupStatus | null>(null);
	const [busyBackup, setBusyBackup] = useState<boolean>(false);

	// 2. Email OTP (SMTP / Resend / Brevo) state
	const [mail, setMail] = useState<IMailConfig | null>(null);
	const [mailApiKeyInput, setMailApiKeyInput] = useState<string>('');
	const [mailSmtpPassInput, setMailSmtpPassInput] = useState<string>('');
	const [testEmailTo, setTestEmailTo] = useState<string>(currentUser?.email || '');
	const [savingMail, setSavingMail] = useState<boolean>(false);
	const [testingMail, setTestingMail] = useState<boolean>(false);

	// 3. Admin 2FA Google Authenticator (TOTP) state
	const [totpSetup, setTotpSetup] = useState<{
		secret: string;
		qr_url: string;
	} | null>(null);
	const [totpVerifyCode, setTotpVerifyCode] = useState<string>('');
	const [disablePassword, setDisablePassword] = useState<string>('');
	const [busy2fa, setBusy2fa] = useState<boolean>(false);

	// 4. Customer Telegram Promo Channel (uses the SAME single Bot, isolated from Admin DM)
	const [promoChatId, setPromoChatId] = useState<string>('');
	const [promoCtaUrl, setPromoCtaUrl] = useState<string>('');
	const [promoTitle, setPromoTitle] = useState<string>('');
	const [promoBadge, setPromoBadge] = useState<string>('ƯU ĐÃI S88');
	const [promoCode, setPromoCode] = useState<string>('');
	const [promoContent, setPromoContent] = useState<string>('');
	const [savingPromoCfg, setSavingPromoCfg] = useState<boolean>(false);
	const [sendingPromo, setSendingPromo] = useState<boolean>(false);

	const loadData = useCallback(async () => {
		try {
			const [bRes, mRes, iRes] = await Promise.all([
				apiRequest<{ backup: IBackupStatus }>('/api/admin/backups'),
				apiRequest<{ mail: IMailConfig }>('/api/admin/mail-config'),
				apiRequest<{
					integrations: {
						telegram_promo_chat_id?: string;
						telegram_promo_cta_url?: string;
					};
				}>('/api/admin/integrations'),
			]);
			setBackup(bRes.backup);
			setMail(mRes.mail);
			setPromoChatId(iRes.integrations?.telegram_promo_chat_id || '');
			setPromoCtaUrl(iRes.integrations?.telegram_promo_cta_url || '');
		} catch (_err) {
			// non-fatal
		}
	}, []);

	useEffect(() => {
		loadData();
	}, [loadData]);

	const handleUpdateBackup = async (patch: Record<string, any>) => {
		setBusyBackup(true);
		try {
			const res = await apiRequest<{ backup: IBackupStatus; message: string }>(
				'/api/admin/backups/config',
				{ method: 'PUT', body: patch },
			);
			setBackup(res.backup);
			showNotification('Cấu hình Sao lưu', res.message, 'success');
		} catch (err: any) {
			showNotification('Lỗi cấu hình sao lưu', err.message, 'danger');
		} finally {
			setBusyBackup(false);
		}
	};

	const handleRunBackupNow = async (sendTelegram: boolean) => {
		setBusyBackup(true);
		try {
			const res = await apiRequest<{ backup: IBackupStatus; message: string }>(
				'/api/admin/backups/run',
				{ method: 'POST', body: { send_telegram: sendTelegram } },
			);
			setBackup(res.backup);
			showNotification('Sao lưu dữ liệu thành công', res.message, 'success');
		} catch (err: any) {
			showNotification('Lỗi sao lưu database', err.message, 'danger');
		} finally {
			setBusyBackup(false);
		}
	};

	const handleDownloadBackup = async (fileName: string) => {
		try {
			const token = localStorage.getItem(TOKEN_STORAGE_KEY) || '';
			const res = await fetch(`/api/admin/backups/download/${encodeURIComponent(fileName)}`, {
				headers: { Authorization: `Bearer ${token}` },
			});
			if (!res.ok) throw new Error('Không thể tải file sao lưu.');
			const blob = await res.blob();
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = fileName;
			document.body.appendChild(a);
			a.click();
			document.body.removeChild(a);
			URL.revokeObjectURL(url);
		} catch (err: any) {
			showNotification('Lỗi tải file backup', err.message, 'danger');
		}
	};

	const handleSaveMail = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!mail) return;
		setSavingMail(true);
		try {
			const res = await apiRequest<{ mail: IMailConfig; message: string }>(
				'/api/admin/mail-config',
				{
					method: 'PUT',
					body: {
						provider: mail.provider,
						from_email: mail.from_email,
						from_name: mail.from_name,
						api_key: mailApiKeyInput.trim() || undefined,
						smtp_host: mail.smtp_host,
						smtp_port: mail.smtp_port,
						smtp_user: mail.smtp_user,
						smtp_pass: mailSmtpPassInput.trim() || undefined,
					},
				},
			);
			setMail(res.mail);
			setMailApiKeyInput('');
			setMailSmtpPassInput('');
			showNotification('Đã lưu cấu hình Email OTP', res.message, 'success');
		} catch (err: any) {
			showNotification('Lỗi lưu cấu hình Email', err.message, 'danger');
		} finally {
			setSavingMail(false);
		}
	};

	const handleTestMail = async () => {
		setTestingMail(true);
		try {
			const res = await apiRequest<{ message: string }>('/api/admin/mail-config/test', {
				method: 'POST',
				body: { to: testEmailTo.trim() || currentUser?.email || '' },
			});
			showNotification('Gửi Email kiểm thử thành công', res.message, 'success');
		} catch (err: any) {
			showNotification('Lỗi gửi Email kiểm thử', err.message, 'danger');
		} finally {
			setTestingMail(false);
		}
	};

	const handleStart2faSetup = async () => {
		setBusy2fa(true);
		try {
			const res = await apiRequest<{ secret: string; qr_url: string }>(
				'/api/auth/2fa/setup',
				{
					method: 'POST',
				},
			);
			setTotpSetup({ secret: res.secret, qr_url: res.qr_url });
			setTotpVerifyCode('');
		} catch (err: any) {
			showNotification('Lỗi khởi tạo 2FA', err.message, 'danger');
		} finally {
			setBusy2fa(false);
		}
	};

	const handleEnable2fa = async (e: React.FormEvent) => {
		e.preventDefault();
		setBusy2fa(true);
		try {
			const res = await apiRequest<{ user: ISmmUser; message: string }>(
				'/api/auth/2fa/enable',
				{ method: 'POST', body: { code: totpVerifyCode.trim() } },
			);
			if (res.user) setCurrentUser(res.user);
			setTotpSetup(null);
			setTotpVerifyCode('');
			showNotification('Đã kích hoạt 2FA Admin', res.message, 'success');
		} catch (err: any) {
			showNotification('Kích hoạt 2FA thất bại', err.message, 'danger');
		} finally {
			setBusy2fa(false);
		}
	};

	const handleDisable2fa = async (e: React.FormEvent) => {
		e.preventDefault();
		setBusy2fa(true);
		try {
			const res = await apiRequest<{ user: ISmmUser; message: string }>(
				'/api/auth/2fa/disable',
				{ method: 'POST', body: { password: disablePassword } },
			);
			if (res.user) setCurrentUser(res.user);
			setDisablePassword('');
			showNotification('Đã tắt 2FA Admin', res.message, 'info');
		} catch (err: any) {
			showNotification('Không thể tắt 2FA', err.message, 'danger');
		} finally {
			setBusy2fa(false);
		}
	};

	const handleSavePromoChannel = async () => {
		setSavingPromoCfg(true);
		try {
			await apiRequest('/api/admin/integrations', {
				method: 'PUT',
				body: {
					telegram_promo_chat_id: promoChatId.trim(),
					telegram_promo_cta_url: promoCtaUrl.trim(),
				},
			});
			showNotification(
				'Đã lưu Kênh Khuyến mãi',
				'Đã cập nhật Kênh / Nhóm Telegram nhận tin ưu đãi cho khách hàng!',
				'success',
			);
		} catch (err: any) {
			showNotification('Lỗi lưu cấu hình Kênh', err.message, 'danger');
		} finally {
			setSavingPromoCfg(false);
		}
	};

	const handleBroadcastPromo = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!promoTitle.trim() || !promoContent.trim()) {
			showNotification('Thiếu nội dung', 'Vui lòng nhập Tiêu đề và Nội dung tin.', 'warning');
			return;
		}
		setSendingPromo(true);
		try {
			const res = await apiRequest<{ message: string }>(
				'/api/admin/integrations/broadcast-promo',
				{
					method: 'POST',
					body: {
						telegram_promo_chat_id: promoChatId.trim() || undefined,
						cta_url: promoCtaUrl.trim() || undefined,
						badge: promoBadge.trim() || 'ƯU ĐÃI S88',
						title: promoTitle.trim(),
						promo_code: promoCode.trim().toUpperCase(),
						content: promoContent.trim(),
					},
				},
			);
			showNotification('Đã đăng lên Kênh khách hàng', res.message, 'success');
			setPromoTitle('');
			setPromoCode('');
			setPromoContent('');
		} catch (err: any) {
			showNotification('Chưa gửi được vào Kênh', err.message, 'danger');
		} finally {
			setSendingPromo(false);
		}
	};

	return (
		<>
			{/* 1. AUTO-BACKUP DATABASE SQLITE & TELEGRAM EXPORT */}
			{backup && (
				<div className='col-lg-6'>
					<Card stretch className='mb-0'>
						<CardHeader borderSize={1}>
							<CardLabel icon='Backup' iconColor='primary'>
								<CardTitle>Tự động Sao lưu Database (Auto-Backup)</CardTitle>
								<CardSubTitle>
									Sao lưu toàn bộ số dư ví khách, đơn hàng &amp; API Key - tự gửi
									thẳng file về Telegram Admin
								</CardSubTitle>
							</CardLabel>
							<CardActions>
								<span
									className={`badge ${
										backup.enabled
											? 'bg-l10-success text-success'
											: 'bg-l10-light text-muted'
									}`}>
									{backup.enabled ? `Mỗi ${backup.interval_hours}h` : 'Đang tắt'}
								</span>
							</CardActions>
						</CardHeader>
						<CardBody className='d-flex flex-column justify-content-between gap-3'>
							<div>
								<div className='row g-2 align-items-end mb-3'>
									<div className='col-sm-4'>
										<label
											htmlFor='bk-interval'
											className='form-label small fw-bold mb-1'>
											Chu kỳ tự lưu
										</label>
										<select
											id='bk-interval'
											className='form-select form-select-sm'
											disabled={busyBackup}
											value={backup.interval_hours}
											onChange={(e) =>
												handleUpdateBackup({
													interval_hours: Number(e.target.value),
												})
											}>
											<option value={6}>Mỗi 6 giờ</option>
											<option value={12}>Mỗi 12 giờ</option>
											<option value={24}>Mỗi 24 giờ (1 ngày)</option>
											<option value={72}>Mỗi 3 ngày</option>
										</select>
									</div>
									<div className='col-sm-4'>
										<label
											htmlFor='bk-keep'
											className='form-label small fw-bold mb-1'>
											Giữ lại gần nhất
										</label>
										<select
											id='bk-keep'
											className='form-select form-select-sm'
											disabled={busyBackup}
											value={backup.keep_count}
											onChange={(e) =>
												handleUpdateBackup({
													keep_count: Number(e.target.value),
												})
											}>
											<option value={5}>5 bản gần nhất</option>
											<option value={7}>7 bản gần nhất</option>
											<option value={14}>14 bản gần nhất</option>
											<option value={30}>30 bản gần nhất</option>
										</select>
									</div>
									<div className='col-sm-4 d-flex gap-2'>
										<Button
											size='sm'
											color={backup.enabled ? 'warning' : 'success'}
											isLight
											className='w-100'
											isDisable={busyBackup}
											onClick={() =>
												handleUpdateBackup({ enabled: !backup.enabled })
											}>
											{backup.enabled ? 'Tắt lịch' : 'Bật lịch'}
										</Button>
									</div>
								</div>

								<div className='form-check form-switch mb-3'>
									<input
										id='bk-send-tg'
										type='checkbox'
										className='form-check-input'
										checked={backup.send_telegram}
										disabled={busyBackup}
										onChange={(e) =>
											handleUpdateBackup({ send_telegram: e.target.checked })
										}
									/>
									<label
										htmlFor='bk-send-tg'
										className='form-check-label small fw-semibold'>
										Tự động gửi file <code>.sqlite</code> về Telegram riêng của
										Admin sau mỗi lần sao lưu
									</label>
								</div>

								<div className='d-flex flex-wrap gap-2 mb-3'>
									<Button
										size='sm'
										color='primary'
										icon='CloudUpload'
										isDisable={busyBackup}
										onClick={() => handleRunBackupNow(true)}>
										{busyBackup && <Spinner isSmall inButton isGrow />}
										Sao lưu &amp; Gửi Telegram ngay
									</Button>
									<Button
										size='sm'
										color='light'
										className='border'
										icon='Save'
										isDisable={busyBackup}
										onClick={() => handleRunBackupNow(false)}>
										Chỉ lưu trên máy
									</Button>
								</div>

								<div className='small fw-bold text-muted mb-2'>
									Các bản sao lưu hiện có ({backup.backups.length}):
								</div>
								{backup.backups.length === 0 ? (
									<div className='p-3 rounded-3 border text-center small text-muted'>
										Chưa có bản sao lưu nào. Bấm &ldquo;Sao lưu ngay&rdquo; để
										tạo bản đầu tiên!
									</div>
								) : (
									<div
										className='d-flex flex-column gap-1'
										style={{ maxHeight: 165, overflowY: 'auto' }}>
										{backup.backups.map((b) => (
											<div
												key={b.file_name}
												className='p-2 px-3 rounded-3 border d-flex justify-content-between align-items-center gap-2 small'>
												<div className='min-w-0'>
													<div className='fw-semibold text-truncate font-monospace'>
														{b.file_name}
													</div>
													<div className='text-muted'>
														{Math.round(b.size_bytes / 1024)} KB •{' '}
														{formatDateTime(b.created_at)}
													</div>
												</div>
												<Button
													size='sm'
													color='light'
													className='border flex-shrink-0'
													icon='Download'
													onClick={() =>
														handleDownloadBackup(b.file_name)
													}>
													Tải về
												</Button>
											</div>
										))}
									</div>
								)}
							</div>
						</CardBody>
					</Card>
				</div>
			)}

			{/* 2. ADMIN 2FA GOOGLE AUTHENTICATOR */}
			<div className='col-lg-6'>
				<Card stretch className='mb-0'>
					<CardHeader borderSize={1}>
						<CardLabel icon='VerifiedUser' iconColor='success'>
							<CardTitle>Bảo mật 2 lớp Admin (Google Authenticator 2FA)</CardTitle>
							<CardSubTitle>
								Yêu cầu mã 6 số trên điện thoại mỗi khi đăng nhập tài khoản Quản trị
								viên (miễn phí 100%)
							</CardSubTitle>
						</CardLabel>
						<CardActions>
							<span
								className={`badge ${
									currentUser?.totp_enabled
										? 'bg-l10-success text-success'
										: 'bg-l10-warning text-warning'
								}`}>
								{currentUser?.totp_enabled ? '🛡️ Đang bật 2FA' : 'Chưa bật'}
							</span>
						</CardActions>
					</CardHeader>
					<CardBody>
						{currentUser?.totp_enabled ? (
							<div>
								<div className='p-3 rounded-3 border border-success mb-3 small'>
									<div className='fw-bold text-success mb-1'>
										✓ Tài khoản Admin @{currentUser.username} đã được bảo vệ 2
										lớp!
									</div>
									<div className='text-muted'>
										Kể cả khi lộ mật khẩu, người lạ vẫn không thể vào Admin
										Studio nếu không có mã 6 số trên điện thoại của bạn.
									</div>
								</div>
								<form onSubmit={handleDisable2fa} className='d-flex gap-2'>
									<Input
										type='password'
										size='sm'
										placeholder='Nhập mật khẩu Admin hiện tại để tắt 2FA...'
										value={disablePassword}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setDisablePassword(e.target.value)
										}
										required
									/>
									<Button
										type='submit'
										size='sm'
										color='danger'
										isLight
										className='flex-shrink-0'
										isDisable={busy2fa}>
										{busy2fa && <Spinner isSmall inButton isGrow />}
										Tắt 2FA
									</Button>
								</form>
							</div>
						) : totpSetup ? (
							<div className='row g-3 align-items-center'>
								<div className='col-sm-5 text-center'>
									<img
										src={totpSetup.qr_url}
										alt='QR Google Authenticator 2FA'
										className='img-fluid rounded-3 border p-2 bg-white'
										style={{ maxWidth: 170 }}
									/>
								</div>
								<div className='col-sm-7'>
									<div className='small fw-bold mb-1'>
										Bước 1: Quét QR bằng app Google Authenticator
									</div>
									<div className='small text-muted mb-2'>
										Hoặc nhập thủ công khóa bí mật:
									</div>
									<div className='d-flex gap-1 mb-3'>
										<code className='p-2 rounded border bg-light small flex-grow-1 text-break'>
											{totpSetup.secret}
										</code>
										<Button
											size='sm'
											color='light'
											className='border'
											icon='ContentCopy'
											onClick={async () => {
												await copyTextToClipboard(totpSetup.secret);
												showNotification(
													'Đã sao chép khóa 2FA',
													'Lưu lại mã này ở nơi an toàn dự phòng khi đổi điện thoại.',
													'info',
												);
											}}
										/>
									</div>
									<form onSubmit={handleEnable2fa}>
										<label
											htmlFor='totp-confirm'
											className='form-label small fw-bold mb-1'>
											Bước 2: Nhập mã 6 số hiển thị trên điện thoại
										</label>
										<div className='d-flex gap-2'>
											<Input
												id='totp-confirm'
												size='sm'
												placeholder='VD: 123456'
												value={totpVerifyCode}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setTotpVerifyCode(e.target.value.slice(0, 6))}
												required
											/>
											<Button
												type='submit'
												size='sm'
												color='success'
												isDisable={busy2fa}>
												{busy2fa && <Spinner isSmall inButton isGrow />}
												Kích hoạt
											</Button>
										</div>
									</form>
								</div>
							</div>
						) : (
							<div>
								<p className='small text-muted mb-3'>
									Tải miễn phí app <strong>Google Authenticator</strong> (iOS /
									Android), bấm nút bên dưới để tạo mã QR và quét trong 10 giây -{' '}
									<strong>không cần đăng ký tài khoản hay API bên ngoài</strong>.
								</p>
								<Button
									color='dark'
									icon='QrCode2'
									isDisable={busy2fa}
									onClick={handleStart2faSetup}>
									{busy2fa && <Spinner isSmall inButton isGrow />}
									Tạo mã QR bật 2FA ngay
								</Button>
							</div>
						)}
					</CardBody>
				</Card>
			</div>

			{/* 3. EMAIL OTP CONFIG FOR FORGOT PASSWORD */}
			{mail && (
				<div className='col-12'>
					<Card className='mb-0'>
						<CardHeader borderSize={1}>
							<CardLabel icon='Email' iconColor='info'>
								<CardTitle>
									Cấu hình Email gửi Mã OTP Quên mật khẩu (Miễn phí)
								</CardTitle>
								<CardSubTitle>
									Hỗ trợ Gmail App Password, Resend (3.000 mail/tháng) hoặc Brevo
									(300 mail/ngày). Khi chưa bật, OTP tự báo về Telegram Admin để
									hỗ trợ khách!
								</CardSubTitle>
							</CardLabel>
							<CardActions>
								<span
									className={`badge ${
										mail.is_ready
											? 'bg-l10-success text-success'
											: 'bg-l10-warning text-warning'
									}`}>
									{mail.is_ready
										? `✓ Sẵn sàng (${mail.provider.toUpperCase()})`
										: 'Đang dùng Telegram Admin dự phòng'}
								</span>
							</CardActions>
						</CardHeader>
						<CardBody>
							<form onSubmit={handleSaveMail} className='row g-3'>
								<div className='col-md-4'>
									<label htmlFor='mail-prov' className='form-label small fw-bold'>
										Phương thức gửi Email OTP
									</label>
									<select
										id='mail-prov'
										className='form-select'
										value={mail.provider}
										onChange={(e) =>
											setMail((prev) =>
												prev
													? {
															...prev,
															provider: e.target
																.value as IMailConfig['provider'],
													  }
													: prev,
											)
										}>
										<option value='none'>
											Tắt (Báo mã OTP qua Telegram Admin dự phòng)
										</option>
										<option value='smtp'>
											Gmail / SMTP (Miễn phí - dùng App Password 16 ký tự)
										</option>
										<option value='brevo'>
											Brevo API (Miễn phí 300 mail/ngày - dùng được Gmail)
										</option>
										<option value='resend'>
											Resend API (Miễn phí 3.000 mail/tháng - có domain riêng)
										</option>
									</select>
								</div>

								<div className='col-md-4'>
									<label
										htmlFor='mail-from-name'
										className='form-label small fw-bold'>
										Tên hiển thị người gửi
									</label>
									<Input
										id='mail-from-name'
										value={mail.from_name}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setMail((prev) =>
												prev
													? { ...prev, from_name: e.target.value }
													: prev,
											)
										}
									/>
								</div>

								<div className='col-md-4'>
									<label
										htmlFor='mail-from-email'
										className='form-label small fw-bold'>
										Email gửi đi (From Email)
									</label>
									<Input
										id='mail-from-email'
										placeholder='vd: hotro.s88@gmail.com'
										value={mail.from_email}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setMail((prev) =>
												prev
													? { ...prev, from_email: e.target.value }
													: prev,
											)
										}
									/>
								</div>

								{mail.provider === 'smtp' && (
									<>
										<div className='col-md-3'>
											<label
												htmlFor='mail-host'
												className='form-label small fw-bold'>
												SMTP Host
											</label>
											<Input
												id='mail-host'
												value={mail.smtp_host}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) =>
													setMail((prev) =>
														prev
															? { ...prev, smtp_host: e.target.value }
															: prev,
													)
												}
											/>
										</div>
										<div className='col-md-2'>
											<label
												htmlFor='mail-port'
												className='form-label small fw-bold'>
												Cổng (465 SSL / 587)
											</label>
											<Input
												id='mail-port'
												type='number'
												value={mail.smtp_port}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) =>
													setMail((prev) =>
														prev
															? {
																	...prev,
																	smtp_port: Number(
																		e.target.value,
																	),
															  }
															: prev,
													)
												}
											/>
										</div>
										<div className='col-md-3'>
											<label
												htmlFor='mail-user'
												className='form-label small fw-bold'>
												Tài khoản Gmail / SMTP User
											</label>
											<Input
												id='mail-user'
												placeholder='yourmail@gmail.com'
												value={mail.smtp_user}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) =>
													setMail((prev) =>
														prev
															? { ...prev, smtp_user: e.target.value }
															: prev,
													)
												}
											/>
										</div>
										<div className='col-md-4'>
											<label
												htmlFor='mail-pass'
												className='form-label small fw-bold'>
												Mật khẩu ứng dụng (App Password 16 ký tự){' '}
												{mail.has_smtp_pass && (
													<span className='text-success'>• Đã lưu</span>
												)}
											</label>
											<Input
												id='mail-pass'
												type='password'
												placeholder={
													mail.has_smtp_pass
														? 'Để trống nếu giữ nguyên mật khẩu đã lưu'
														: 'xxxx xxxx xxxx xxxx'
												}
												value={mailSmtpPassInput}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setMailSmtpPassInput(e.target.value)}
											/>
										</div>
									</>
								)}

								{(mail.provider === 'resend' || mail.provider === 'brevo') && (
									<div className='col-md-8'>
										<label
											htmlFor='mail-apikey'
											className='form-label small fw-bold'>
											{mail.provider === 'resend'
												? 'Resend API Key'
												: 'Brevo API Key (v3)'}{' '}
											{mail.has_api_key && (
												<span className='text-success'>
													• Đã lưu ({mail.api_key_masked})
												</span>
											)}
										</label>
										<Input
											id='mail-apikey'
											type='password'
											placeholder={
												mail.has_api_key
													? 'Để trống nếu giữ nguyên API Key cũ'
													: 'Dán API Key vào đây...'
											}
											value={mailApiKeyInput}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setMailApiKeyInput(e.target.value)
											}
										/>
									</div>
								)}

								<div className='col-12 d-flex flex-wrap justify-content-between align-items-center gap-2 pt-2 border-top'>
									<div className='d-flex gap-2 align-items-center flex-wrap'>
										<Input
											size='sm'
											style={{ width: 240 }}
											placeholder='Email nhận thư thử nghiệm...'
											value={testEmailTo}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setTestEmailTo(e.target.value)
											}
										/>
										<Button
											size='sm'
											color='light'
											className='border fw-semibold'
											icon='Send'
											isDisable={testingMail || !mail.is_ready}
											onClick={handleTestMail}>
											{testingMail && <Spinner isSmall inButton isGrow />}
											Gửi thư kiểm thử
										</Button>
									</div>
									<Button
										type='submit'
										color='primary'
										icon='Save'
										isDisable={savingMail}>
										{savingMail && <Spinner isSmall inButton isGrow />}
										Lưu cấu hình Email OTP
									</Button>
								</div>
							</form>
						</CardBody>
					</Card>
				</div>
			)}

			{/* 4. CUSTOMER TELEGRAM PROMO CHANNEL (USES THE SAME SINGLE BOT) */}
			<div className='col-12'>
				<Card className='mb-0'>
					<CardHeader borderSize={1}>
						<CardLabel icon='Campaign' iconColor='primary'>
							<CardTitle>
								Kênh / Nhóm Telegram Khuyến mãi Khách hàng (Dùng chung 1 Bot)
							</CardTitle>
							<CardSubTitle>
								Tách biệt 100% với tin nội bộ Admin - chỉ đăng Khuyến mãi, Giftcode
								&amp; Ưu đãi cho khách bằng chính Bot hiện tại!
							</CardSubTitle>
						</CardLabel>
						<CardActions>
							<span
								className={`badge ${
									promoChatId.trim()
										? 'bg-l10-success text-success'
										: 'bg-l10-light text-muted'
								}`}>
								{promoChatId.trim()
									? `✓ Kênh: ${promoChatId.trim()}`
									: 'Chưa gắn Kênh khách'}
							</span>
						</CardActions>
					</CardHeader>
					<CardBody>
						<div className='row g-3 align-items-end mb-4 pb-3 border-bottom'>
							<div className='col-md-5'>
								<label htmlFor='tg-promo-chat' className='form-label small fw-bold'>
									Username Kênh hoặc ID Nhóm Khách hàng (VD: @s88_khuyenmai hoặc
									-100...)
								</label>
								<Input
									id='tg-promo-chat'
									placeholder='@s88_khuyenmai hoặc -1001234567890'
									value={promoChatId}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setPromoChatId(e.target.value)
									}
								/>
							</div>
							<div className='col-md-5'>
								<label htmlFor='tg-promo-url' className='form-label small fw-bold'>
									Link nút bấm trong bài đăng (tùy chọn, VD: https://tenmien.com)
								</label>
								<Input
									id='tg-promo-url'
									placeholder='https://tenmien.com'
									value={promoCtaUrl}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setPromoCtaUrl(e.target.value)
									}
								/>
							</div>
							<div className='col-md-2'>
								<Button
									color='dark'
									icon='Save'
									className='w-100'
									isDisable={savingPromoCfg}
									onClick={handleSavePromoChannel}>
									{savingPromoCfg && <Spinner isSmall inButton isGrow />}
									Lưu Kênh
								</Button>
							</div>
						</div>

						<form onSubmit={handleBroadcastPromo} className='row g-3'>
							<div className='col-md-3'>
								<label htmlFor='pr-badge' className='form-label small fw-bold'>
									Nhãn đầu bài
								</label>
								<Input
									id='pr-badge'
									placeholder='ƯU ĐÃI S88 / FLASH SALE'
									value={promoBadge}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setPromoBadge(e.target.value)
									}
								/>
							</div>
							<div className='col-md-6'>
								<label htmlFor='pr-title' className='form-label small fw-bold'>
									Tiêu đề chương trình khuyến mãi / thông báo
								</label>
								<Input
									id='pr-title'
									placeholder='VD: Giảm 15% toàn bộ dịch vụ TikTok & Tặng Giftcode cuối tuần!'
									value={promoTitle}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setPromoTitle(e.target.value)
									}
									required
								/>
							</div>
							<div className='col-md-3'>
								<label htmlFor='pr-code' className='form-label small fw-bold'>
									Mã Voucher kèm theo (tùy chọn)
								</label>
								<Input
									id='pr-code'
									placeholder='VD: S88VIP15'
									value={promoCode}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setPromoCode(e.target.value.toUpperCase())
									}
								/>
							</div>
							<div className='col-12'>
								<label htmlFor='pr-content' className='form-label small fw-bold'>
									Nội dung chi tiết gửi cho khách hàng
								</label>
								<textarea
									id='pr-content'
									className='form-control'
									rows={3}
									placeholder='Nhập thông tin ưu đãi, thời gian áp dụng, hướng dẫn nhận quà...'
									value={promoContent}
									onChange={(e) => setPromoContent(e.target.value)}
									required
								/>
							</div>
							<div className='col-12 d-flex justify-content-between align-items-center flex-wrap gap-2'>
								<div className='small text-muted'>
									💡 Nhớ thêm <strong>@S88_Notify_Bot</strong> làm{' '}
									<strong>Quản trị viên (Admin có quyền đăng bài)</strong> của
									Kênh/Nhóm khách hàng trên Telegram!
								</div>
								<Button
									type='submit'
									color='primary'
									icon='Send'
									isDisable={sendingPromo || !promoChatId.trim()}>
									{sendingPromo && <Spinner isSmall inButton isGrow />}
									Đăng ngay vào Kênh Telegram Khách
								</Button>
							</div>
						</form>
					</CardBody>
				</Card>
			</div>
		</>
	);
};

export default AdminSecurityAndBackupCards;
