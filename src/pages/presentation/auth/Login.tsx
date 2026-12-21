import React, { FC, useContext, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import PageWrapper from '../../../layout/PageWrapper/PageWrapper';
import Page from '../../../layout/Page/Page';
import Input from '../../../components/bootstrap/forms/Input';
import Button from '../../../components/bootstrap/Button';
import Logo from '../../../components/Logo';
import useDarkMode from '../../../hooks/useDarkMode';
import AuthContext from '../../../contexts/authContext';
import SiteConfigContext from '../../../contexts/siteConfigContext';
import Spinner from '../../../components/bootstrap/Spinner';
import Icon from '../../../components/icon/Icon';
import showNotification from '../../../components/extras/showNotification';
import { apiRequest } from '../../../services/api';

interface ILoginProps {
	isSignUp?: boolean;
}

const getPasswordStrength = (pw: string): { score: number; label: string; color: string } => {
	if (!pw) return { score: 0, label: '', color: '' };
	let score = 0;
	if (pw.length >= 6) score += 1;
	if (pw.length >= 10) score += 1;
	if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
	if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 1;

	if (score <= 1) return { score: 1, label: 'Yếu', color: '#ef4444' };
	if (score === 2) return { score: 2, label: 'Trung bình', color: '#f59e0b' };
	if (score === 3) return { score: 3, label: 'Khá tốt', color: '#0ea5e9' };
	return { score: 4, label: 'Mạnh', color: '#10b981' };
};

const Login: FC<ILoginProps> = ({ isSignUp }) => {
	const { login, register, isAuthenticated, isAdmin } = useContext(AuthContext);
	const { modules } = useContext(SiteConfigContext);
	const { darkModeStatus, setDarkModeStatus } = useDarkMode();
	const navigate = useNavigate();
	const [searchParams] = useSearchParams();

	const [signUpMode, setSignUpMode] = useState<boolean>(
		Boolean(isSignUp) || Boolean(searchParams.get('ref')),
	);
	const [isLoading, setIsLoading] = useState<boolean>(false);
	const [errorMsg, setErrorMsg] = useState<string>('');
	const [refCode, setRefCode] = useState<string>(() => {
		const fromUrl = (searchParams.get('ref') || '').trim();
		if (fromUrl) {
			localStorage.setItem('s88_ref_code', fromUrl);
			return fromUrl;
		}
		return localStorage.getItem('s88_ref_code') || '';
	});

	// Login state (never pre-fill hardcoded credentials)
	const [loginUsername, setLoginUsername] = useState<string>('');
	const [loginPassword, setLoginPassword] = useState<string>('');
	const [showLoginPass, setShowLoginPass] = useState<boolean>(false);
	const [need2fa, setNeed2fa] = useState<boolean>(false);
	const [twofaMethod, setTwofaMethod] = useState<'totp' | 'email'>('totp');
	const [masked2faEmail, setMasked2faEmail] = useState<string>('');
	const [totpCode, setTotpCode] = useState<string>('');

	// Forgot / Reset Password OTP state
	const [forgotMode, setForgotMode] = useState<boolean>(false);
	const [forgotStep, setForgotStep] = useState<'request' | 'confirm'>('request');
	const [forgotIdentifier, setForgotIdentifier] = useState<string>('');
	const [forgotInfoMsg, setForgotInfoMsg] = useState<string>('');
	const [resetOtp, setResetOtp] = useState<string>('');
	const [resetNewPass, setResetNewPass] = useState<string>('');
	const [showResetPass, setShowResetPass] = useState<boolean>(false);

	// Sign-up state
	const [regUsername, setRegUsername] = useState<string>('');
	const [regEmail, setRegEmail] = useState<string>('');
	const [regFullName, setRegFullName] = useState<string>('');
	const [regPhone, setRegPhone] = useState<string>('');
	const [regPassword, setRegPassword] = useState<string>('');
	const [showRegPass, setShowRegPass] = useState<boolean>(false);

	const regPwStrength = useMemo(() => getPasswordStrength(regPassword), [regPassword]);

	useEffect(() => {
		const urlRef = (searchParams.get('ref') || '').trim();
		if (urlRef) {
			localStorage.setItem('s88_ref_code', urlRef);
			setRefCode(urlRef);
			setSignUpMode(true);
		} else {
			setSignUpMode(Boolean(isSignUp));
		}
	}, [isSignUp, searchParams]);

	useEffect(() => {
		if (isAuthenticated) {
			navigate(isAdmin ? '/admin' : '/dashboard', { replace: true });
		}
	}, [isAuthenticated, isAdmin, navigate]);

	const handleLoginSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setErrorMsg('');
		if (!loginUsername.trim() || !loginPassword) {
			setErrorMsg('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
			return;
		}
		setIsLoading(true);
		try {
			const user = await login(
				loginUsername.trim(),
				loginPassword,
				need2fa ? totpCode.trim() : undefined,
			);
			showNotification(
				'Đăng nhập thành công',
				`Chào mừng ${user.full_name || user.username} quay lại hệ thống S88!`,
				'success',
			);
			navigate(user.role === 'admin' ? '/admin' : '/dashboard', { replace: true });
		} catch (err: any) {
			if (err.requires2fa) {
				setNeed2fa(true);
				setTwofaMethod(err.twofaMethod === 'email' ? 'email' : 'totp');
				if (err.maskedEmail) setMasked2faEmail(err.maskedEmail);
				setErrorMsg(err.message || 'Vui lòng nhập mã xác thực 6 số để hoàn tất đăng nhập.');
			} else {
				setErrorMsg(err.message || 'Đăng nhập thất bại.');
			}
		} finally {
			setIsLoading(false);
		}
	};

	const handleResend2faEmail = async () => {
		setErrorMsg('');
		setIsLoading(true);
		try {
			await login(loginUsername.trim(), loginPassword, undefined, { resend2faEmail: true });
		} catch (err: any) {
			if (err.requires2fa) {
				showNotification('Đã gửi lại mã', err.message, 'info');
			} else {
				setErrorMsg(err.message || 'Không thể gửi lại mã.');
			}
		} finally {
			setIsLoading(false);
		}
	};

	const handleRequestForgotOtp = async (e: React.FormEvent) => {
		e.preventDefault();
		setErrorMsg('');
		setForgotInfoMsg('');
		if (!forgotIdentifier.trim()) {
			setErrorMsg('Vui lòng nhập Tên đăng nhập hoặc Email đã đăng ký.');
			return;
		}
		setIsLoading(true);
		try {
			const res = await apiRequest<{ ok: boolean; message: string }>(
				'/api/auth/forgot-password',
				{
					method: 'POST',
					body: { identifier: forgotIdentifier.trim() },
					token: null,
				},
			);
			setForgotInfoMsg(res.message);
			setForgotStep('confirm');
		} catch (err: any) {
			setErrorMsg(err.message || 'Không thể gửi mã OTP khôi phục.');
		} finally {
			setIsLoading(false);
		}
	};

	const handleConfirmResetPassword = async (e: React.FormEvent) => {
		e.preventDefault();
		setErrorMsg('');
		setIsLoading(true);
		try {
			const res = await apiRequest<{ ok: boolean; message: string }>(
				'/api/auth/reset-password',
				{
					method: 'POST',
					body: {
						identifier: forgotIdentifier.trim(),
						otp: resetOtp.trim(),
						new_password: resetNewPass,
					},
					token: null,
				},
			);
			showNotification('Đặt lại mật khẩu thành công', res.message, 'success');
			setLoginUsername(forgotIdentifier.trim());
			setLoginPassword('');
			setForgotMode(false);
			setForgotStep('request');
			setResetOtp('');
			setResetNewPass('');
			setForgotInfoMsg('');
		} catch (err: any) {
			setErrorMsg(err.message || 'Mã OTP không chính xác hoặc đã hết hạn.');
		} finally {
			setIsLoading(false);
		}
	};

	const handleRegisterSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setErrorMsg('');
		if (regPassword.length < 6) {
			setErrorMsg('Mật khẩu cần có tối thiểu 6 ký tự.');
			return;
		}
		setIsLoading(true);
		try {
			const user = await register({
				username: regUsername.trim(),
				email: regEmail.trim(),
				full_name: regFullName.trim(),
				phone: regPhone.trim(),
				password: regPassword,
				ref: refCode.trim() || undefined,
			});
			localStorage.removeItem('s88_ref_code');
			showNotification(
				'Tạo tài khoản thành công',
				`Xin chào ${user.full_name}! Bạn đã sẵn sàng đặt đơn trên S88.`,
				'success',
			);
			navigate('/dashboard', { replace: true });
		} catch (err: any) {
			setErrorMsg(err.message || 'Đăng ký thất bại.');
		} finally {
			setIsLoading(false);
		}
	};

	const quickLogin = async (u: string, p: string) => {
		setSignUpMode(false);
		setForgotMode(false);
		setErrorMsg('');
		setIsLoading(true);
		try {
			const user = await login(u, p);
			showNotification(
				'Đăng nhập nhanh thành công',
				`Đang truy cập bằng tài khoản ${user.username} (${
					user.role === 'admin' ? 'Quản trị viên' : 'Khách hàng'
				}).`,
				'success',
			);
			navigate(user.role === 'admin' ? '/admin' : '/dashboard', { replace: true });
		} catch (err: any) {
			setErrorMsg(err.message || 'Lỗi đăng nhập nhanh.');
		} finally {
			setIsLoading(false);
		}
	};

	const publicBase = process.env.PUBLIC_URL || '';

	return (
		<PageWrapper
			isProtected={false}
			title={signUpMode ? 'Đăng ký tài khoản' : 'Đăng nhập'}
			className='s88-auth-shell'>
			<Page className='p-0'>
				<div className='row g-0 mx-0 s88-auth-grid'>
					{/* Left Brand Showcase Panel (Desktop) */}
					<div className='col-lg-5 d-none d-lg-flex flex-column justify-content-between p-5 s88-auth-showcase'>
						<div className='d-flex align-items-center justify-content-between'>
							<Link to='/' className='text-decoration-none text-white'>
								<Logo height={38} />
							</Link>
							<span className='s88-auth-live-pill'>
								<span className='s88-auth-live-dot' />
								Hệ thống hoạt động 24/7
							</span>
						</div>

						<div className='my-auto py-4'>
							<div className='d-flex align-items-center gap-3 mb-4'>
								<div className='s88-auth-emblem'>
									<img
										src={`${publicBase}/assets/s88/s88-logo.png`}
										alt='S88 Social Media'
									/>
								</div>
								<div>
									<div
										className='text-uppercase fw-bold'
										style={{
											fontSize: '0.7rem',
											letterSpacing: '0.14em',
											color: '#fca5a5',
										}}>
										S88 SOCIAL MEDIA
									</div>
									<div className='text-white-50 small'>
										Nền tảng Dịch vụ MXH &amp; Tài nguyên số
									</div>
								</div>
							</div>

							<h1
								className='fw-bold text-white mb-3'
								style={{ fontSize: '1.95rem', lineHeight: 1.25 }}>
								Dịch vụ MXH &amp; Tài nguyên số tự động 24/7
							</h1>
							<p className='text-white-50 mb-4' style={{ fontSize: '0.92rem' }}>
								Đặt đơn Facebook, TikTok, Instagram, YouTube, Telegram và mua tài
								nguyên số nhanh gọn trên một nền tảng duy nhất.
							</p>

							<div className='d-flex flex-column gap-3 mb-4'>
								{[
									{
										icon: 'Bolt' as const,
										tint: 'rgba(245, 158, 11, 0.18)',
										color: '#fbbf24',
										title: 'Đa server ổn định & Bảo hành 1 chạm',
										desc: 'Minh bạch trạng thái từng gói, tự động xử lý và bảo hành trực tiếp trên đơn.',
									},
									{
										icon: 'Inventory2' as const,
										tint: 'rgba(14, 165, 233, 0.18)',
										color: '#38bdf8',
										title: 'Kho Tài Nguyên giao ngay tức thì',
										desc: 'Nhận dữ liệu và tải file ngay sau khi thanh toán.',
									},
									{
										icon: 'VerifiedUser' as const,
										tint: 'rgba(16, 185, 129, 0.18)',
										color: '#34d399',
										title: 'Bảo mật 2FA & Cảnh báo đăng nhập lạ',
										desc: 'Hỗ trợ Google Authenticator, OTP Email và nạp VietQR tiện lợi.',
									},
								].map((item) => (
									<div key={item.title} className='s88-auth-feature'>
										<div
											className='s88-auth-feature-ico'
											style={{ background: item.tint, color: item.color }}>
											<Icon icon={item.icon} size='lg' />
										</div>
										<div>
											<div className='fw-bold small text-white'>
												{item.title}
											</div>
											<div
												className='text-white-50 mt-1'
												style={{ fontSize: '0.78rem', lineHeight: 1.45 }}>
												{item.desc}
											</div>
										</div>
									</div>
								))}
							</div>

							<div className='row g-2 pt-2'>
								{[
									{ val: '99.9%', lbl: 'Ổn định hệ thống' },
									{ val: '24/7', lbl: 'Xử lý tự động' },
									{ val: '10%', lbl: 'Chiết khấu ĐL' },
								].map((m) => (
									<div className='col-4' key={m.lbl}>
										<div className='s88-auth-metric'>
											<div className='fw-bold text-white fs-5'>{m.val}</div>
											<div
												className='text-white-50'
												style={{ fontSize: '0.72rem' }}>
												{m.lbl}
											</div>
										</div>
									</div>
								))}
							</div>
						</div>

						<div className='small text-white-50 d-flex justify-content-between align-items-center pt-3 border-top border-secondary border-opacity-25'>
							<span>© S88 Social Media</span>
							<span>API V2 • Bảo mật SSL/2FA</span>
						</div>
					</div>

					{/* Right Modern Auth Form Panel */}
					<div className='col-lg-7 d-flex flex-column justify-content-between p-3 p-sm-4 p-lg-5 s88-auth-form-stage'>
						{/* Top Bar */}
						<div className='d-flex justify-content-between align-items-center w-100'>
							<Link to='/' className='text-decoration-none d-lg-none'>
								<Logo height={34} />
							</Link>
							<div className='d-flex align-items-center gap-2 ms-auto'>
								<Button
									color='light'
									isLight={!darkModeStatus}
									size='sm'
									className='border'
									icon={darkModeStatus ? 'DarkMode' : 'LightMode'}
									onClick={() => setDarkModeStatus(!darkModeStatus)}
									aria-label='Đổi giao diện sáng tối'
								/>
								<Button
									color='light'
									isLight={!darkModeStatus}
									size='sm'
									className='border fw-semibold'
									icon='Home'
									onClick={() => navigate('/landing')}>
									Trang chủ
								</Button>
							</div>
						</div>

						{/* Centered Form Card */}
						<div className='my-auto py-4 mx-auto w-100' style={{ maxWidth: 468 }}>
							<div className='s88-auth-card'>
								{/* Segmented Switch */}
								{!forgotMode && (
									<div className='s88-auth-switch mb-4'>
										<button
											type='button'
											className={classNames('s88-auth-switch-btn', {
												'is-active': !signUpMode,
											})}
											onClick={() => {
												setErrorMsg('');
												setNeed2fa(false);
												setSignUpMode(false);
											}}>
											Đăng nhập
										</button>
										<button
											type='button'
											className={classNames('s88-auth-switch-btn', {
												'is-active': signUpMode,
											})}
											onClick={() => {
												setErrorMsg('');
												setNeed2fa(false);
												setSignUpMode(true);
											}}>
											Tạo tài khoản
										</button>
									</div>
								)}

								<div className='mb-4'>
									<h2 className='fw-bold mb-1 fs-3'>
										{forgotMode
											? 'Khôi phục mật khẩu'
											: signUpMode
											? 'Tạo tài khoản mới'
											: 'Đăng nhập hệ thống'}
									</h2>
									<div className='text-muted small'>
										{forgotMode
											? 'Nhập tên đăng nhập hoặc email để nhận mã OTP 6 số.'
											: signUpMode
											? 'Đăng ký nhanh để đặt dịch vụ MXH & mua tài nguyên số.'
											: 'Nhập tài khoản để quản lý đơn hàng và ví S88.'}
									</div>
								</div>

								{signUpMode && refCode && (
									<div className='alert alert-success d-flex align-items-center justify-content-between py-2 px-3 rounded-3 mb-3'>
										<div className='d-flex align-items-center gap-2 small'>
											<Icon icon='CardGiftcard' className='flex-shrink-0' />
											<span>
												Mã giới thiệu từ <strong>@{refCode}</strong>
											</span>
										</div>
										<Button
											size='sm'
											color='light'
											onClick={() => {
												localStorage.removeItem('s88_ref_code');
												setRefCode('');
											}}>
											Bỏ
										</Button>
									</div>
								)}

								{errorMsg && (
									<div className='alert alert-danger d-flex align-items-start gap-2 py-2 px-3 rounded-3 mb-3'>
										<Icon
											icon='ErrorOutline'
											className='flex-shrink-0 mt-1'
											size='sm'
										/>
										<span className='small fw-semibold'>{errorMsg}</span>
									</div>
								)}

								{/* FORGOT PASSWORD FLOW */}
								{forgotMode ? (
									forgotStep === 'request' ? (
										<form
											className='d-flex flex-column gap-3'
											onSubmit={handleRequestForgotOtp}>
											<div>
												<label
													htmlFor='forgot-identifier'
													className='s88-auth-label'>
													Tên đăng nhập hoặc Email đã đăng ký
												</label>
												<div className='s88-input-wrap has-icon'>
													<span className='s88-input-ico'>
														<Icon icon='MailOutline' size='sm' />
													</span>
													<Input
														id='forgot-identifier'
														placeholder='Nhập tên đăng nhập hoặc email'
														value={forgotIdentifier}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setForgotIdentifier(e.target.value)}
														required
													/>
												</div>
											</div>
											<Button
												type='submit'
												className='w-100 py-3 fw-bold s88-hero-btn-primary mt-1'
												isDisable={isLoading}>
												{isLoading && <Spinner isSmall inButton isGrow />}
												Gửi mã OTP 6 số về Email
											</Button>
											<div className='text-center mt-1'>
												<button
													type='button'
													className='btn btn-link btn-sm text-decoration-none text-muted fw-semibold'
													onClick={() => {
														setForgotMode(false);
														setErrorMsg('');
													}}>
													← Quay lại Đăng nhập
												</button>
											</div>
										</form>
									) : (
										<form
											className='d-flex flex-column gap-3'
											onSubmit={handleConfirmResetPassword}>
											{forgotInfoMsg && (
												<div className='alert alert-info py-2 px-3 small mb-0 rounded-3'>
													{forgotInfoMsg}
												</div>
											)}
											<div>
												<label
													htmlFor='reset-otp'
													className='s88-auth-label'>
													Mã xác thực OTP (6 chữ số)
												</label>
												<Input
													id='reset-otp'
													inputMode='numeric'
													placeholder='000000'
													className='font-monospace fw-bold fs-5 text-center'
													style={{ letterSpacing: '0.3em' }}
													value={resetOtp}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) =>
														setResetOtp(
															e.target.value
																.replace(/\D/g, '')
																.slice(0, 6),
														)
													}
													required
												/>
											</div>
											<div>
												<label
													htmlFor='reset-new-pass'
													className='s88-auth-label'>
													Mật khẩu mới
												</label>
												<div className='s88-input-wrap has-icon'>
													<span className='s88-input-ico'>
														<Icon icon='LockOutline' size='sm' />
													</span>
													<Input
														id='reset-new-pass'
														type={showResetPass ? 'text' : 'password'}
														placeholder='Tối thiểu 6 ký tự'
														value={resetNewPass}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setResetNewPass(e.target.value)}
														autoComplete='new-password'
														required
													/>
													<button
														type='button'
														className='s88-input-eye'
														aria-label='Hiện hoặc ẩn mật khẩu'
														onClick={() => setShowResetPass((v) => !v)}>
														<Icon
															icon={
																showResetPass
																	? 'VisibilityOff'
																	: 'Visibility'
															}
															size='sm'
														/>
													</button>
												</div>
											</div>
											<Button
												type='submit'
												className='w-100 py-3 fw-bold s88-hero-btn-primary mt-1'
												isDisable={isLoading}>
												{isLoading && <Spinner isSmall inButton isGrow />}
												Xác nhận đổi mật khẩu mới
											</Button>
											<div className='d-flex justify-content-between mt-1'>
												<button
													type='button'
													className='btn btn-link btn-sm text-decoration-none text-muted fw-semibold p-0'
													onClick={() => {
														setForgotStep('request');
														setErrorMsg('');
													}}>
													← Gửi lại mã OTP
												</button>
												<button
													type='button'
													className='btn btn-link btn-sm text-decoration-none text-primary fw-semibold p-0'
													onClick={() => {
														setForgotMode(false);
														setErrorMsg('');
													}}>
													Quay lại Đăng nhập
												</button>
											</div>
										</form>
									)
								) : signUpMode ? (
									/* REGISTER FORM */
									<form className='row g-3' onSubmit={handleRegisterSubmit}>
										<div className='col-sm-6'>
											<label
												htmlFor='reg-username'
												className='s88-auth-label'>
												Tên đăng nhập <span className='text-danger'>*</span>
											</label>
											<div className='s88-input-wrap has-icon'>
												<span className='s88-input-ico'>
													<Icon icon='AlternateEmail' size='sm' />
												</span>
												<Input
													id='reg-username'
													placeholder='vd: nguyenvana88'
													value={regUsername}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setRegUsername(e.target.value)}
													autoComplete='username'
													required
												/>
											</div>
										</div>

										<div className='col-sm-6'>
											<label
												htmlFor='reg-fullname'
												className='s88-auth-label'>
												Họ và tên <span className='text-danger'>*</span>
											</label>
											<div className='s88-input-wrap has-icon'>
												<span className='s88-input-ico'>
													<Icon icon='PersonOutline' size='sm' />
												</span>
												<Input
													id='reg-fullname'
													placeholder='vd: Nguyễn Văn An'
													value={regFullName}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setRegFullName(e.target.value)}
													required
												/>
											</div>
										</div>

										<div className='col-12'>
											<label htmlFor='reg-email' className='s88-auth-label'>
												Địa chỉ Email <span className='text-danger'>*</span>
											</label>
											<div className='s88-input-wrap has-icon'>
												<span className='s88-input-ico'>
													<Icon icon='MailOutline' size='sm' />
												</span>
												<Input
													id='reg-email'
													type='email'
													placeholder='vd: name@gmail.com'
													value={regEmail}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setRegEmail(e.target.value)}
													autoComplete='email'
													required
												/>
											</div>
											<div className='s88-auth-hint'>
												<Icon icon='Lock' size='sm' /> Dùng để nhận OTP lấy
												lại mật khẩu, cố định sau khi đăng ký.
											</div>
										</div>

										<div className='col-12'>
											<label htmlFor='reg-phone' className='s88-auth-label'>
												Số điện thoại / Zalo{' '}
												<span className='text-muted fw-normal'>
													(tùy chọn)
												</span>
											</label>
											<div className='s88-input-wrap has-icon'>
												<span className='s88-input-ico'>
													<Icon icon='PhoneIphone' size='sm' />
												</span>
												<Input
													id='reg-phone'
													placeholder='vd: 09xx xxx xxx'
													value={regPhone}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setRegPhone(e.target.value)}
												/>
											</div>
										</div>

										<div className='col-12'>
											<label
												htmlFor='reg-password'
												className='s88-auth-label'>
												Mật khẩu <span className='text-danger'>*</span>
											</label>
											<div className='s88-input-wrap has-icon'>
												<span className='s88-input-ico'>
													<Icon icon='LockOutline' size='sm' />
												</span>
												<Input
													id='reg-password'
													type={showRegPass ? 'text' : 'password'}
													placeholder='Tối thiểu 6 ký tự'
													value={regPassword}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setRegPassword(e.target.value)}
													autoComplete='new-password'
													required
												/>
												<button
													type='button'
													className='s88-input-eye'
													aria-label='Hiện hoặc ẩn mật khẩu'
													onClick={() => setShowRegPass((v) => !v)}>
													<Icon
														icon={
															showRegPass
																? 'VisibilityOff'
																: 'Visibility'
														}
														size='sm'
													/>
												</button>
											</div>
											{regPassword.length > 0 && (
												<div className='d-flex align-items-center gap-2 mt-2'>
													<div className='d-flex gap-1 flex-grow-1'>
														{[1, 2, 3, 4].map((lvl) => (
															<div
																key={lvl}
																style={{
																	height: 4,
																	flex: 1,
																	borderRadius: 999,
																	backgroundColor:
																		lvl <= regPwStrength.score
																			? regPwStrength.color
																			: 'rgba(148, 163, 184, 0.28)',
																	transition:
																		'background-color 0.2s ease',
																}}
															/>
														))}
													</div>
													<span
														className='fw-semibold'
														style={{
															fontSize: '0.73rem',
															color: regPwStrength.color,
														}}>
														{regPwStrength.label}
													</span>
												</div>
											)}
										</div>

										<div className='col-12 mt-3'>
											<Button
												type='submit'
												className='w-100 py-3 fw-bold s88-hero-btn-primary'
												isDisable={isLoading}>
												{isLoading && <Spinner isSmall inButton isGrow />}
												Tạo tài khoản ngay
											</Button>
										</div>
									</form>
								) : (
									/* LOGIN FORM */
									<form
										className='d-flex flex-column gap-3'
										onSubmit={handleLoginSubmit}>
										<div>
											<label
												htmlFor='login-username'
												className='s88-auth-label'>
												Tên đăng nhập hoặc Email
											</label>
											<div className='s88-input-wrap has-icon'>
												<span className='s88-input-ico'>
													<Icon icon='PersonOutline' size='sm' />
												</span>
												<Input
													id='login-username'
													placeholder='Nhập tên đăng nhập hoặc email'
													value={loginUsername}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setLoginUsername(e.target.value)}
													autoComplete='username'
													required
												/>
											</div>
										</div>

										<div>
											<div className='d-flex justify-content-between align-items-center mb-1'>
												<label
													htmlFor='login-password'
													className='s88-auth-label mb-0'>
													Mật khẩu
												</label>
												<button
													type='button'
													className='btn btn-link btn-sm p-0 text-decoration-none text-primary fw-semibold'
													style={{ fontSize: '0.78rem' }}
													onClick={() => {
														setErrorMsg('');
														setForgotIdentifier(loginUsername.trim());
														setForgotStep('request');
														setForgotMode(true);
													}}>
													Quên mật khẩu?
												</button>
											</div>
											<div className='s88-input-wrap has-icon'>
												<span className='s88-input-ico'>
													<Icon icon='LockOutline' size='sm' />
												</span>
												<Input
													id='login-password'
													type={showLoginPass ? 'text' : 'password'}
													placeholder='Nhập mật khẩu của bạn'
													value={loginPassword}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setLoginPassword(e.target.value)}
													autoComplete='current-password'
													required
												/>
												<button
													type='button'
													className='s88-input-eye'
													aria-label='Hiện hoặc ẩn mật khẩu'
													onClick={() => setShowLoginPass((v) => !v)}>
													<Icon
														icon={
															showLoginPass
																? 'VisibilityOff'
																: 'Visibility'
														}
														size='sm'
													/>
												</button>
											</div>
										</div>

										{need2fa && (
											<div className='s88-2fa-login-box'>
												<div className='d-flex justify-content-between align-items-center gap-2 mb-1'>
													<label
														htmlFor='login-2fa'
														className='s88-auth-label mb-0 d-flex align-items-center gap-1 text-success'>
														<Icon
															icon={
																twofaMethod === 'email'
																	? 'MailOutline'
																	: 'PhonelinkLock'
															}
															size='sm'
														/>
														{twofaMethod === 'email'
															? `Mã 6 số từ Email ${
																	masked2faEmail
																		? `(${masked2faEmail})`
																		: ''
															  }`
															: 'Mã 6 số Google Authenticator'}
													</label>
													{twofaMethod === 'email' && (
														<button
															type='button'
															className='btn btn-link btn-sm p-0 text-decoration-none fw-semibold'
															disabled={isLoading}
															onClick={handleResend2faEmail}>
															Gửi lại mã
														</button>
													)}
												</div>
												<Input
													id='login-2fa'
													inputMode='numeric'
													placeholder='000000'
													className='font-monospace fw-bold fs-5 text-center'
													style={{ letterSpacing: '0.32em' }}
													value={totpCode}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) =>
														setTotpCode(
															e.target.value
																.replace(/\D/g, '')
																.slice(0, 6),
														)
													}
													required
												/>
											</div>
										)}

										<Button
											type='submit'
											className='w-100 py-3 fw-bold s88-hero-btn-primary mt-1'
											isDisable={isLoading}>
											{isLoading && <Spinner isSmall inButton isGrow />}
											{need2fa ? 'Xác thực & Đăng nhập' : 'Đăng nhập ngay'}
										</Button>
									</form>
								)}

								{/* Optional Demo Quick-Login (controlled from Admin System Settings) */}
								{modules.show_demo_login && !forgotMode && (
									<div className='s88-auth-demo-box mt-4'>
										<div className='small fw-bold text-muted mb-2 d-flex align-items-center gap-1'>
											<Icon icon='Bolt' size='sm' color='primary' />
											<span>Trải nghiệm nhanh (chế độ Demo):</span>
										</div>
										<div className='row g-2'>
											<div className='col-6'>
												<Button
													color='dark'
													isOutline={!darkModeStatus}
													size='sm'
													className='w-100 fw-semibold'
													isDisable={isLoading}
													onClick={() => quickLogin('demo', 'demo123')}>
													Khách hàng mẫu
												</Button>
											</div>
											<div className='col-6'>
												<Button
													color='primary'
													isOutline
													size='sm'
													className='w-100 fw-semibold'
													isDisable={isLoading}
													onClick={() => quickLogin('admin', 'admin123')}>
													Quản trị Admin
												</Button>
											</div>
										</div>
									</div>
								)}
							</div>
						</div>

						{/* Footer Note */}
						<div className='text-center small text-muted'>
							Bảo vệ bởi hệ thống mã hóa mật khẩu &amp; xác thực 2FA S88 Social Media
						</div>
					</div>
				</div>
			</Page>
		</PageWrapper>
	);
};

Login.propTypes = {
	isSignUp: PropTypes.bool,
};
Login.defaultProps = {
	isSignUp: false,
};

export default Login;
