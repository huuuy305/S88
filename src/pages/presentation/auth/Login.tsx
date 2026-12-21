import React, { FC, useContext, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import PropTypes from 'prop-types';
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

	// Smart referral code: auto-fills ONLY when coming from a ?ref= link (or saved ref), otherwise empty
	const [refCode, setRefCode] = useState<string>(() => {
		const fromUrl = (searchParams.get('ref') || '').trim();
		if (fromUrl) {
			localStorage.setItem('s88_ref_code', fromUrl);
			return fromUrl;
		}
		return localStorage.getItem('s88_ref_code') || '';
	});
	const [refFromLink, setRefFromLink] = useState<boolean>(() =>
		Boolean((searchParams.get('ref') || '').trim() || localStorage.getItem('s88_ref_code')),
	);

	// Login state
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
	const [acceptedTerms, setAcceptedTerms] = useState<boolean>(false);

	const regPwStrength = useMemo(() => getPasswordStrength(regPassword), [regPassword]);

	useEffect(() => {
		const urlRef = (searchParams.get('ref') || '').trim();
		if (urlRef) {
			localStorage.setItem('s88_ref_code', urlRef);
			setRefCode(urlRef);
			setRefFromLink(true);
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
				`Chào mừng ${user.full_name || user.username} quay lại S88!`,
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
		if (!acceptedTerms) {
			setErrorMsg('Vui lòng đọc và đánh dấu đồng ý với Điều khoản & Chính sách sử dụng.');
			return;
		}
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
				`Xin chào ${user.full_name}! Chào mừng đến với S88 Social Media.`,
				'success',
			);
			navigate('/dashboard', { replace: true });
		} catch (err: any) {
			setErrorMsg(err.message || 'Đăng ký thất bại.');
		} finally {
			setIsLoading(false);
		}
	};

	const handleDemoCustomerLogin = async () => {
		setSignUpMode(false);
		setForgotMode(false);
		setErrorMsg('');
		setIsLoading(true);
		try {
			const user = await login('demo', 'demo123');
			showNotification(
				'Đang xem bản trải nghiệm',
				`Bạn đang trải nghiệm giao diện với tài khoản mẫu @${user.username}.`,
				'success',
			);
			navigate('/dashboard', { replace: true });
		} catch (err: any) {
			setErrorMsg(err.message || 'Không thể vào tài khoản trải nghiệm.');
		} finally {
			setIsLoading(false);
		}
	};

	return (
		<PageWrapper
			isProtected={false}
			title={signUpMode ? 'Đăng ký — S88 Social Media' : 'Đăng nhập — S88 Social Media'}
			className='s88-fb-auth-shell'>
			<Page className='p-0'>
				<div className='s88-fb-auth-wrap d-flex flex-column justify-content-between min-vh-100'>
					{/* Top Minimal Utility Bar */}
					<div className='container py-3 d-flex justify-content-between align-items-center'>
						<Link
							to='/landing'
							className='text-decoration-none d-inline-flex align-items-center d-lg-none'>
							<Logo height={32} />
						</Link>
						<div className='d-flex align-items-center gap-2 ms-auto'>
							<Button
								color='light'
								isLight={!darkModeStatus}
								size='sm'
								className='border'
								icon={darkModeStatus ? 'DarkMode' : 'LightMode'}
								onClick={() => setDarkModeStatus(!darkModeStatus)}
								aria-label='Đổi chế độ sáng tối'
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

					{/* Facebook-Inspired Clean Unified-White Split Layout */}
					<div className='container my-auto py-4' style={{ maxWidth: 1020 }}>
						<div className='row g-4 g-lg-5 align-items-center justify-content-center'>
							{/* Left Column: Clean Brand Pitch on Unified Light Canvas */}
							<div className='col-lg-6 d-none d-lg-block pe-lg-4'>
								<Link
									to='/landing'
									className='text-decoration-none d-inline-block mb-3'>
									<Logo height={50} />
								</Link>
								<div className='mb-3'>
									<span className='badge bg-l10-primary text-primary px-3 py-2 rounded-pill fw-semibold'>
										sub88.vn • 6+ Năm Vận Hành Uy Tín
									</span>
								</div>
								<h1
									className='fw-bold mb-3'
									style={{
										fontSize: '1.85rem',
										lineHeight: 1.35,
										letterSpacing: '-0.02em',
									}}>
									S88 Social Media giúp bạn tăng tương tác MXH &amp; sở hữu tài
									nguyên số tự động 24/7.
								</h1>
								<p className='text-muted mb-4' style={{ fontSize: '0.95rem' }}>
									Hệ thống nâng cấp thế hệ mới — đặt đơn nhanh trong 30 giây, bảo
									hành minh bạch và bảo mật đa lớp 2FA.
								</p>

								<div className='d-flex align-items-center gap-4 pt-3 border-top'>
									<div>
										<div className='fw-bold fs-5 text-primary'>6+ Năm</div>
										<div className='small text-muted'>Vận hành ổn định</div>
									</div>
									<div className='vr opacity-25' />
									<div>
										<div className='fw-bold fs-5'>99.9%</div>
										<div className='small text-muted'>Tự động 24/7</div>
									</div>
									<div className='vr opacity-25' />
									<div>
										<div className='fw-bold fs-5 text-success'>VietQR</div>
										<div className='small text-muted'>Cộng ví tức thì</div>
									</div>
								</div>
							</div>

							{/* Right Column: Crisp Elevated White Form Card */}
							<div className='col-lg-6 d-flex justify-content-center justify-content-lg-end'>
								<div className='w-100' style={{ maxWidth: 436 }}>
									<div className='s88-fb-auth-card'>
										{forgotMode && (
											<div className='mb-3'>
												<h4 className='fw-bold mb-1'>Khôi phục mật khẩu</h4>
												<div className='small text-muted'>
													Nhập tài khoản hoặc email để nhận mã OTP 6 số.
												</div>
											</div>
										)}

										{signUpMode && !forgotMode && (
											<div className='mb-3 pb-2 border-bottom'>
												<h4 className='fw-bold mb-1'>Tạo tài khoản mới</h4>
												<div className='small text-muted'>
													Nhanh chóng và hoàn toàn miễn phí trên sub88.vn.
												</div>
											</div>
										)}

										{errorMsg && (
											<div className='alert alert-danger d-flex align-items-start gap-2 py-2 px-3 rounded-3 mb-3'>
												<Icon
													icon='ErrorOutline'
													className='flex-shrink-0 mt-1'
													size='sm'
												/>
												<span className='small fw-semibold'>
													{errorMsg}
												</span>
											</div>
										)}

										{/* FORGOT PASSWORD */}
										{forgotMode ? (
											forgotStep === 'request' ? (
												<form
													className='d-flex flex-column gap-3'
													onSubmit={handleRequestForgotOtp}>
													<div>
														<label
															htmlFor='forgot-identifier'
															className='s88-auth-label'>
															Tên đăng nhập hoặc Email
														</label>
														<Input
															id='forgot-identifier'
															placeholder='Nhập tên đăng nhập hoặc email'
															value={forgotIdentifier}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) =>
																setForgotIdentifier(e.target.value)
															}
															required
														/>
													</div>
													<Button
														type='submit'
														className='w-100 py-2 fw-bold s88-hero-btn-primary'
														style={{ minHeight: 44 }}
														isDisable={isLoading}>
														{isLoading && (
															<Spinner isSmall inButton isGrow />
														)}
														Gửi mã OTP về Email
													</Button>
													<div className='text-center'>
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
															Mã xác thực OTP (6 số)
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
														<div className='s88-input-wrap'>
															<Input
																id='reset-new-pass'
																type={
																	showResetPass
																		? 'text'
																		: 'password'
																}
																placeholder='Tối thiểu 6 ký tự'
																value={resetNewPass}
																onChange={(
																	e: React.ChangeEvent<HTMLInputElement>,
																) =>
																	setResetNewPass(e.target.value)
																}
																autoComplete='new-password'
																required
															/>
															<button
																type='button'
																className='s88-input-eye'
																aria-label='Hiện hoặc ẩn mật khẩu'
																onClick={() =>
																	setShowResetPass((v) => !v)
																}>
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
														className='w-100 py-2 fw-bold s88-hero-btn-primary'
														style={{ minHeight: 44 }}
														isDisable={isLoading}>
														{isLoading && (
															<Spinner isSmall inButton isGrow />
														)}
														Đặt lại mật khẩu mới
													</Button>
													<div className='d-flex justify-content-between'>
														<button
															type='button'
															className='btn btn-link btn-sm text-decoration-none text-muted fw-semibold p-0'
															onClick={() => {
																setForgotStep('request');
																setErrorMsg('');
															}}>
															← Gửi lại mã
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
											/* REGISTER FORM (With Smart Referral Field + Mandatory Terms Checkbox) */
											<form
												className='row g-3'
												onSubmit={handleRegisterSubmit}>
												<div className='col-sm-6'>
													<label
														htmlFor='reg-username'
														className='form-label s88-field-label'>
														<span>
															Tên đăng nhập{' '}
															<span className='text-danger'>*</span>
														</span>
													</label>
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

												<div className='col-sm-6'>
													<label
														htmlFor='reg-fullname'
														className='form-label s88-field-label'>
														<span>
															Họ và tên{' '}
															<span className='text-danger'>*</span>
														</span>
													</label>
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

												<div className='col-12'>
													<label
														htmlFor='reg-email'
														className='form-label s88-field-label'>
														<span>
															Địa chỉ Email{' '}
															<span className='text-danger'>*</span>
														</span>
													</label>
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
													<div className='s88-auth-hint'>
														<Icon icon='Lock' size='sm' /> Dùng để lấy
														lại mật khẩu, cố định sau khi đăng ký.
													</div>
												</div>

												<div className='col-sm-6'>
													<label
														htmlFor='reg-phone'
														className='form-label s88-field-label'>
														<span>SĐT / Zalo (tùy chọn)</span>
													</label>
													<Input
														id='reg-phone'
														placeholder='09xx xxx xxx'
														value={regPhone}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setRegPhone(e.target.value)}
													/>
												</div>

												<div className='col-sm-6'>
													<label
														htmlFor='reg-ref'
														className='form-label s88-field-label'>
														<span>Mã giới thiệu</span>
														{refFromLink && refCode && (
															<span className='badge bg-l10-success text-success'>
																Tự điền
															</span>
														)}
													</label>
													<Input
														id='reg-ref'
														placeholder='Nhập mã (nếu có)'
														value={refCode}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => {
															setRefCode(e.target.value);
															if (!e.target.value.trim()) {
																localStorage.removeItem(
																	's88_ref_code',
																);
																setRefFromLink(false);
															}
														}}
													/>
												</div>

												<div className='col-12'>
													<label
														htmlFor='reg-password'
														className='form-label s88-field-label'>
														<span>
															Mật khẩu{' '}
															<span className='text-danger'>*</span>
														</span>
													</label>
													<div className='s88-input-wrap'>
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
															onClick={() =>
																setShowRegPass((v) => !v)
															}>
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
																				lvl <=
																				regPwStrength.score
																					? regPwStrength.color
																					: 'rgba(148, 163, 184, 0.28)',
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

												{/* Mandatory Legal Terms Consent Checkbox */}
												<div className='col-12'>
													<div className='form-check d-flex align-items-start gap-2'>
														<input
															id='reg-accept-terms'
															type='checkbox'
															className='form-check-input mt-1 flex-shrink-0'
															checked={acceptedTerms}
															onChange={(e) =>
																setAcceptedTerms(e.target.checked)
															}
															required
														/>
														<label
															htmlFor='reg-accept-terms'
															className='form-check-label small text-muted'
															style={{ lineHeight: 1.5 }}>
															Tôi đã đọc và đồng ý tuân thủ{' '}
															<Link
																to='/terms'
																target='_blank'
																className='text-primary fw-semibold text-decoration-none'>
																Điều khoản &amp; Chính sách sử dụng
															</Link>{' '}
															của S88 Social Media (sub88.vn).
														</label>
													</div>
												</div>

												<div className='col-12'>
													<Button
														type='submit'
														className='w-100 fw-bold s88-hero-btn-primary'
														style={{ minHeight: 44 }}
														isDisable={isLoading || !acceptedTerms}>
														{isLoading && (
															<Spinner isSmall inButton isGrow />
														)}
														Đăng ký tài khoản
													</Button>
												</div>

												<div className='col-12 text-center pt-1'>
													<button
														type='button'
														className='btn btn-link btn-sm text-decoration-none fw-semibold'
														onClick={() => {
															setErrorMsg('');
															setSignUpMode(false);
														}}>
														Đã có tài khoản? Đăng nhập ngay
													</button>
												</div>
											</form>
										) : (
											/* CLEAN FACEBOOK-STYLE LOGIN FORM */
											<form
												className='d-flex flex-column gap-3'
												onSubmit={handleLoginSubmit}>
												<div>
													<Input
														id='login-username'
														placeholder='Tên đăng nhập hoặc Email'
														value={loginUsername}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setLoginUsername(e.target.value)}
														autoComplete='username'
														required
													/>
												</div>

												<div>
													<div className='s88-input-wrap'>
														<Input
															id='login-password'
															type={
																showLoginPass ? 'text' : 'password'
															}
															placeholder='Mật khẩu'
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
															onClick={() =>
																setShowLoginPass((v) => !v)
															}>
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
													className='w-100 fw-bold s88-hero-btn-primary'
													style={{ minHeight: 44 }}
													isDisable={isLoading}>
													{isLoading && (
														<Spinner isSmall inButton isGrow />
													)}
													{need2fa ? 'Xác thực & Đăng nhập' : 'Đăng nhập'}
												</Button>

												<div className='text-center'>
													<button
														type='button'
														className='btn btn-link btn-sm p-0 text-decoration-none text-primary fw-semibold'
														onClick={() => {
															setErrorMsg('');
															setForgotIdentifier(
																loginUsername.trim(),
															);
															setForgotStep('request');
															setForgotMode(true);
														}}>
														Quên mật khẩu?
													</button>
												</div>

												<div className='border-top pt-3 text-center'>
													<Button
														type='button'
														color='success'
														className='fw-bold px-4'
														style={{ minHeight: 42 }}
														onClick={() => {
															setErrorMsg('');
															setNeed2fa(false);
															setSignUpMode(true);
														}}>
														Tạo tài khoản mới
													</Button>
												</div>

												{/* Clean Customer-Only Demo Preview */}
												{modules.show_demo_login && (
													<div className='text-center pt-1'>
														<button
															type='button'
															disabled={isLoading}
															className='btn btn-link btn-sm p-0 text-decoration-none text-muted fw-semibold'
															onClick={handleDemoCustomerLogin}>
															Hoặc xem thử bản trải nghiệm (Khách mẫu)
															→
														</button>
													</div>
												)}
											</form>
										)}
									</div>

									<div className='text-center small text-muted mt-3'>
										<strong>S88 Social Media</strong> • Hệ thống tự động 24/7
										tại <strong>sub88.vn</strong>
									</div>
								</div>
							</div>
						</div>
					</div>

					{/* Bottom Minimal Legal Footer */}
					<div className='border-top py-3'>
						<div className='container d-flex flex-wrap justify-content-between align-items-center gap-2 small text-muted'>
							<span>© {new Date().getFullYear()} S88 Social Media (sub88.vn)</span>
							<div className='d-flex gap-3'>
								<Link to='/landing' className='text-decoration-none text-muted'>
									Trang chủ
								</Link>
								<Link to='/terms' className='text-decoration-none text-muted'>
									Điều khoản &amp; Chính sách sử dụng
								</Link>
							</div>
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
