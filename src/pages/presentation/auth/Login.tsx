import React, { FC, useContext, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import PropTypes from 'prop-types';
import PageWrapper from '../../../layout/PageWrapper/PageWrapper';
import Page from '../../../layout/Page/Page';
import Input from '../../../components/bootstrap/forms/Input';
import Logo from '../../../components/Logo';
import useDarkMode from '../../../hooks/useDarkMode';
import AuthContext from '../../../contexts/authContext';
import SiteConfigContext from '../../../contexts/siteConfigContext';
import Spinner from '../../../components/bootstrap/Spinner';
import Icon from '../../../components/icon/Icon';
import BrandLogo from '../../../components/s88/BrandLogo';
import AnniversaryCrest from '../../../components/s88/AnniversaryCrest';
import LanguageToggleButton from '../../../components/s88/LanguageToggleButton';
import showNotification from '../../../components/extras/showNotification';
import { apiRequest } from '../../../services/api';
import { TOUR_SEEN_KEY } from '../../../steps';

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
	const [refCheckStatus, setRefCheckStatus] = useState<'idle' | 'checking' | 'valid' | 'invalid'>(
		'idle',
	);
	const [refCheckMessage, setRefCheckMessage] = useState<string>('');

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

	// Live validate referral code against backend database whenever user types or arrives with ?ref=
	useEffect(() => {
		if (!signUpMode) return undefined;
		const trimmed = refCode.trim();
		if (!trimmed) {
			setRefCheckStatus('idle');
			setRefCheckMessage('');
			return undefined;
		}

		let cancelled = false;
		setRefCheckStatus('checking');
		setRefCheckMessage('Đang kiểm tra mã giới thiệu...');

		const timer = window.setTimeout(async () => {
			try {
				const res = await apiRequest<{
					valid: boolean;
					error?: string;
					referrer?: { username: string; full_name: string };
				}>(`/api/auth/check-referral?code=${encodeURIComponent(trimmed)}`, {
					token: null,
				});
				if (cancelled) return;
				if (res.valid && res.referrer) {
					setRefCheckStatus('valid');
					setRefCheckMessage(`Hợp lệ • Người giới thiệu: @${res.referrer.username}`);
				} else {
					setRefCheckStatus('invalid');
					setRefCheckMessage(res.error || 'Mã giới thiệu không tồn tại trên hệ thống.');
				}
			} catch (_err) {
				if (cancelled) return;
				setRefCheckStatus('invalid');
				setRefCheckMessage('Không thể xác minh mã giới thiệu lúc này.');
			}
		}, 360);

		return () => {
			cancelled = true;
			window.clearTimeout(timer);
		};
	}, [refCode, signUpMode]);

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
		const trimmedRef = refCode.trim();
		if (trimmedRef) {
			if (trimmedRef.toLowerCase() === regUsername.trim().toLowerCase()) {
				setRefCheckStatus('invalid');
				setRefCheckMessage('Không thể dùng tên đăng nhập của chính mình làm mã giới thiệu.');
				setErrorMsg('Bạn không thể tự sử dụng tên đăng nhập của mình làm mã giới thiệu.');
				return;
			}
			if (refCheckStatus === 'invalid') {
				setErrorMsg(
					refCheckMessage ||
						'Mã giới thiệu không tồn tại trên hệ thống. Vui lòng kiểm tra lại hoặc để trống.',
				);
				return;
			}
		}
		setIsLoading(true);
		try {
			const user = await register({
				username: regUsername.trim(),
				email: regEmail.trim(),
				full_name: regFullName.trim(),
				phone: regPhone.trim(),
				password: regPassword,
				ref: trimmedRef || undefined,
			});
			localStorage.removeItem('s88_ref_code');
			// Ensure brand-new account sees the Onboarding Tour cleanly first (before Promo Modal)
			localStorage.removeItem(TOUR_SEEN_KEY);
			showNotification(
				'Tạo tài khoản thành công',
				`Xin chào ${user.full_name}! Chào mừng đến với S88 Social Media.`,
				'success',
			);
			navigate('/dashboard', { replace: true });
		} catch (err: any) {
			const msg = err.message || 'Đăng ký thất bại.';
			if (msg.toLowerCase().includes('mã giới thiệu')) {
				setRefCheckStatus('invalid');
				setRefCheckMessage(msg);
			}
			setErrorMsg(msg);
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
			title={signUpMode ? 'Đăng ký - S88 Social Media' : 'Đăng nhập - S88 Social Media'}
			className='s88-lux-auth-shell'>
			<Page container={false} className='p-0 m-0 w-100'>
				<div className='s88-lux-split'>
					{/* LEFT FULL-BLEED VISUAL STAGE (Edge-to-edge, zero white side strips!) */}
					<div className='s88-lux-split-left d-none d-lg-flex flex-column justify-content-between'>
						<div className='s88-lux-orb is-1' aria-hidden='true' />
						<div className='s88-lux-orb is-2' aria-hidden='true' />

						{/* Top-Left Brand + Iconic 6+ Years Gold Laurel Crest */}
						<div className='position-relative d-flex align-items-center justify-content-between'>
							<Link
								to='/landing'
								className='text-decoration-none d-inline-flex align-items-center gap-3'>
								<Logo height={38} />
								<AnniversaryCrest yearsText='6+ Năm' variant='pill' />
							</Link>
						</div>

						{/* Center Visual Content (Crisp, natural copy - zero vertical bounce!) */}
						<div className='position-relative my-auto py-4' style={{ maxWidth: 540 }}>
							<h1
								className='s88-lux-headline mb-3'
								style={{ whiteSpace: 'pre-line' }}>
								{'Bứt Phá Tương Tác\n'}
								<span className='s88-gradient-text'>Nâng Tầm Thương Hiệu</span>
							</h1>

							<p
								className='text-muted mb-4'
								style={{ fontSize: '0.96rem', lineHeight: 1.65 }}>
								Nền tảng tăng tương tác mạng xã hội và kho tài nguyên số tự động
								dành cho nhà sáng tạo, chủ Shop và Agency
							</p>

							{/* Interactive Ecosystem Stage */}
							<div className='s88-lux-stage-2027'>
								<div className='s88-lux-preview-card is-2027'>
									<div className='d-flex align-items-center justify-content-between mb-3'>
										<div className='d-flex align-items-center gap-2'>
											<span className='s88-pulse-dot' />
											<span className='fw-bold small'>
												Hệ thống vận hành tự động
											</span>
										</div>
										<span className='badge bg-l10-success text-success rounded-pill'>
											Ổn định 99.9%
										</span>
									</div>

									<div className='d-flex flex-wrap gap-2 mb-3'>
										{[
											'facebook',
											'tiktok',
											'instagram',
											'youtube',
											'telegram',
											'shopee',
											'threads',
											'spotify',
										].map((b) => (
											<div key={b} className='s88-lux-plat-dot'>
												<BrandLogo brand={b} size={22} />
											</div>
										))}
									</div>

									<div className='row g-2 pt-3 border-top text-center'>
										<div className='col-4'>
											<div className='d-inline-flex align-items-center justify-content-center gap-2 fw-bold fs-5 text-primary'>
												<span className='s88-lux-stat-ico is-crimson'>
													<Icon icon='EmojiEvents' size='lg' />
												</span>
												<span>6+ Năm</span>
											</div>
											<div
												className='text-muted mt-1'
												style={{ fontSize: '0.74rem' }}>
												Kinh nghiệm vận hành
											</div>
										</div>
										<div className='col-4 border-start border-end'>
											<div className='d-inline-flex align-items-center justify-content-center gap-2 fw-bold fs-5'>
												<span className='s88-lux-stat-ico is-amber'>
													<Icon icon='Autorenew' size='lg' />
												</span>
												<span>Refill</span>
											</div>
											<div
												className='text-muted mt-1'
												style={{ fontSize: '0.74rem' }}>
												Bảo hành 1 chạm
											</div>
										</div>
										<div className='col-4'>
											<div className='d-inline-flex align-items-center justify-content-center gap-2 fw-bold fs-5 text-success'>
												<span className='s88-lux-stat-ico is-emerald'>
													<Icon icon='VerifiedUser' size='lg' />
												</span>
												<span>2FA</span>
											</div>
											<div
												className='text-muted mt-1'
												style={{ fontSize: '0.74rem' }}>
												Bảo mật đa lớp
											</div>
										</div>
									</div>
								</div>

								<div className='s88-lux-float-chip'>
									<span className='s88-lux-float-ico'>
										<Icon icon='VerifiedUser' size='lg' color='success' />
									</span>
									<span>
										Giải pháp xây dựng uy tín MXH - Đồng hành nâng tầm thương
										hiệu số bền vững
									</span>
								</div>
							</div>
						</div>

						{/* Bottom-Left Copyright */}
						<div className='position-relative small text-muted'>
							© {Math.max(2027, new Date().getFullYear())}{' '}
							<strong>S88 Social Media</strong> - Nền tảng tăng tương tác &amp; Tài
							nguyên số
						</div>
					</div>

					{/* RIGHT FULL-BLEED AUTH PANE (Edge-to-edge right panel!) */}
					<div className='s88-lux-split-right d-flex flex-column justify-content-between'>
						{/* Top Bar */}
						<div className='d-flex justify-content-between align-items-center gap-2'>
							<Link
								to='/landing'
								className='text-decoration-none d-inline-flex align-items-center d-lg-none'>
								<Logo height={34} />
							</Link>
							<div className='d-flex align-items-center gap-2 ms-auto'>
								<button
									type='button'
									className='s88-lux-top-btn'
									onClick={() => setDarkModeStatus(!darkModeStatus)}
									aria-label='Đổi chế độ sáng tối'>
									<Icon
										icon={darkModeStatus ? 'LightMode' : 'DarkMode'}
										size='sm'
									/>
									<span className='d-none d-sm-inline'>
										{darkModeStatus ? 'Nền trắng' : 'Nền tối'}
									</span>
								</button>
								<LanguageToggleButton variant='login' />
								<button
									type='button'
									className='s88-lux-top-btn'
									onClick={() => navigate('/landing')}>
									<Icon icon='Home' size='sm' />
									<span>Trang chủ</span>
								</button>
							</div>
						</div>

						{/* Top-Anchored Form Container (Zero vertical jump when toggling Login <-> Register!) */}
						<div
							className='s88-lux-form-anchor w-100 mx-auto'
							style={{ maxWidth: 440 }}>
							<div className='s88-lux-form-wrap'>
								{/* Crisp Header & Mode Switch */}
								{!forgotMode ? (
									<>
										<div className='s88-auth-switch mb-4'>
											<button
												type='button'
												className={`s88-auth-switch-btn ${
													!signUpMode ? 'is-active' : ''
												}`}
												onClick={() => {
													setErrorMsg('');
													setNeed2fa(false);
													setSignUpMode(false);
												}}>
												Đăng nhập
											</button>
											<button
												type='button'
												className={`s88-auth-switch-btn ${
													signUpMode ? 'is-active' : ''
												}`}
												onClick={() => {
													setErrorMsg('');
													setNeed2fa(false);
													setSignUpMode(true);
												}}>
												Tạo tài khoản
											</button>
										</div>
										<div className='mb-3'>
											<h3 className='fw-bold mb-1'>
												{signUpMode
													? 'Tạo tài khoản mới'
													: 'Chào mừng bạn quay lại'}
											</h3>
											<div className='small text-muted'>
												{signUpMode
													? 'Đăng ký miễn phí và bắt đầu trải nghiệm chỉ trong 15 giây'
													: 'Truy cập bảng điều khiển để đặt đơn và theo dõi tiến độ trực tiếp'}
											</div>
										</div>
									</>
								) : (
									<div className='mb-3'>
										<h3 className='fw-bold mb-1'>Khôi phục mật khẩu</h3>
										<div className='small text-muted'>
											Nhập tài khoản hoặc email để nhận mã OTP 6 số.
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
										<span className='small fw-semibold'>{errorMsg}</span>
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
											<button
												type='submit'
												disabled={isLoading}
												className='s88-cin-cta-btn is-sm w-100 justify-content-center py-3'>
												{isLoading && <Spinner isSmall inButton isGrow />}
												<span>Gửi mã OTP về Email</span>
											</button>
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
												<div className='s88-input-wrap has-icon'>
													<span className='s88-input-ico'>
														<Icon icon='Lock' size='sm' />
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
											<button
												type='submit'
												disabled={isLoading}
												className='s88-cin-cta-btn is-sm w-100 justify-content-center py-3'>
												{isLoading && <Spinner isSmall inButton isGrow />}
												<span>Đặt lại mật khẩu mới</span>
											</button>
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
									/* REGISTER FORM */
									<form className='row g-3' onSubmit={handleRegisterSubmit}>
										<div className='col-sm-6'>
											<label
												htmlFor='reg-username'
												className='form-label s88-field-label'>
												<span>
													Tên đăng nhập{' '}
													<span className='text-danger'>*</span>
												</span>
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
												className='form-label s88-field-label'>
												<span>
													Họ và tên <span className='text-danger'>*</span>
												</span>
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
											<label
												htmlFor='reg-email'
												className='form-label s88-field-label'>
												<span>
													Địa chỉ Email{' '}
													<span className='text-danger'>*</span>
												</span>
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
												<Icon icon='Lock' size='sm' /> Dùng nhận OTP lấy lại
												mật khẩu, cố định sau đăng ký.
											</div>
										</div>

										<div className='col-sm-6'>
											<label
												htmlFor='reg-phone'
												className='form-label s88-field-label'>
												<span>SĐT / Zalo (tùy chọn)</span>
											</label>
											<div className='s88-input-wrap has-icon'>
												<span className='s88-input-ico'>
													<Icon icon='PhoneIphone' size='sm' />
												</span>
												<Input
													id='reg-phone'
													placeholder='09xx xxx xxx'
													value={regPhone}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setRegPhone(e.target.value)}
												/>
											</div>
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
											<div className='s88-input-wrap has-icon'>
												<span className='s88-input-ico'>
													<Icon icon='CardGiftcard' size='sm' />
												</span>
												<Input
													id='reg-ref'
													placeholder='Nhập mã (nếu có)'
													className={
														refCheckStatus === 'invalid'
															? 'is-invalid'
															: refCheckStatus === 'valid'
															? 'is-valid'
															: ''
													}
													value={refCode}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => {
														setRefCode(e.target.value);
														if (!e.target.value.trim()) {
															localStorage.removeItem('s88_ref_code');
															setRefFromLink(false);
															setRefCheckStatus('idle');
															setRefCheckMessage('');
														}
													}}
												/>
											</div>
											{refCheckStatus !== 'idle' && refCheckMessage && (
												<div
													className={`d-flex align-items-center gap-1 mt-1 fw-semibold ${
														refCheckStatus === 'valid'
															? 'text-success'
															: refCheckStatus === 'invalid'
															? 'text-danger'
															: 'text-muted'
													}`}
													style={{ fontSize: '0.73rem', lineHeight: 1.35 }}>
													<Icon
														icon={
															refCheckStatus === 'valid'
																? 'CheckCircle'
																: refCheckStatus === 'invalid'
																? 'ErrorOutline'
																: 'AutoAwesome'
														}
														size='sm'
														className='flex-shrink-0'
													/>
													<span>{refCheckMessage}</span>
												</div>
											)}
										</div>

										<div className='col-12'>
											<label
												htmlFor='reg-password'
												className='form-label s88-field-label'>
												<span>
													Mật khẩu <span className='text-danger'>*</span>
												</span>
											</label>
											<div className='s88-input-wrap has-icon'>
												<span className='s88-input-ico'>
													<Icon icon='Lock' size='sm' />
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
											<div className='s88-lux-terms-check'>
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
													của S88 Social Media.
												</label>
											</div>
										</div>

										<div className='col-12'>
											<button
												type='submit'
												disabled={isLoading || !acceptedTerms}
												className='s88-cin-cta-btn is-sm w-100 justify-content-center py-3'>
												{isLoading && <Spinner isSmall inButton isGrow />}
												<span>Tạo tài khoản ngay</span>
												<Icon icon='ArrowForward' size='sm' />
											</button>
										</div>
									</form>
								) : (
									/* LUXURY CLEAN LOGIN FORM */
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
											<label
												htmlFor='login-password'
												className='s88-auth-label'>
												Mật khẩu
											</label>
											<div className='s88-input-wrap has-icon'>
												<span className='s88-input-ico'>
													<Icon icon='Lock' size='sm' />
												</span>
												<Input
													id='login-password'
													type={showLoginPass ? 'text' : 'password'}
													placeholder='Nhập mật khẩu'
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
											<div className='d-flex justify-content-end mt-2'>
												<button
													type='button'
													className='btn btn-link btn-sm p-0 text-decoration-none text-primary fw-semibold'
													onClick={() => {
														setErrorMsg('');
														setForgotIdentifier(loginUsername.trim());
														setForgotStep('request');
														setForgotMode(true);
													}}>
													Quên mật khẩu?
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

										<button
											type='submit'
											disabled={isLoading}
											className='s88-cin-cta-btn is-sm w-100 justify-content-center py-3'>
											{isLoading && <Spinner isSmall inButton isGrow />}
											<span>
												{need2fa
													? 'Xác thực & Đăng nhập'
													: 'Đăng nhập ngay'}
											</span>
											<Icon icon='ArrowForward' size='sm' />
										</button>

										{/* Customer-only Demo Preview Strip */}
										{modules.show_demo_login && (
											<div className='s88-lux-demo-strip mt-1'>
												<span className='small text-muted'>
													Trải nghiệm thử giao diện?
												</span>
												<button
													type='button'
													disabled={isLoading}
													className='btn btn-sm btn-light border fw-semibold rounded-pill px-3'
													onClick={handleDemoCustomerLogin}>
													<Icon
														icon='Bolt'
														size='sm'
														color='primary'
														className='me-1'
													/>
													Vào bản Demo
												</button>
											</div>
										)}
									</form>
								)}
							</div>
						</div>

						{/* Bottom-Right Links */}
						<div className='d-flex flex-wrap justify-content-between align-items-center gap-2 small text-muted pt-3 border-top'>
							<span className='d-lg-none'>
								© {Math.max(2027, new Date().getFullYear())}{' '}
								<strong>S88 Social Media</strong>
							</span>
							<span className='d-none d-lg-inline'>
								Bảo mật mã hóa TLS &amp; 2FA đa lớp
							</span>
							<div className='d-flex gap-3'>
								<Link to='/landing' className='text-decoration-none text-muted'>
									Trang chủ
								</Link>
								<Link to='/terms' className='text-decoration-none text-muted'>
									Điều khoản sử dụng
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
