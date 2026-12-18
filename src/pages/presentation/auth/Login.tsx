import React, { FC, useContext, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import PageWrapper from '../../../layout/PageWrapper/PageWrapper';
import Page from '../../../layout/Page/Page';
import Card, { CardBody } from '../../../components/bootstrap/Card';
import FormGroup from '../../../components/bootstrap/forms/FormGroup';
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

	// Login state
	const [loginUsername, setLoginUsername] = useState<string>('demo');
	const [loginPassword, setLoginPassword] = useState<string>('demo123');
	const [need2fa, setNeed2fa] = useState<boolean>(false);
	const [totpCode, setTotpCode] = useState<string>('');

	// Forgot / Reset Password OTP state
	const [forgotMode, setForgotMode] = useState<boolean>(false);
	const [forgotStep, setForgotStep] = useState<'request' | 'confirm'>('request');
	const [forgotIdentifier, setForgotIdentifier] = useState<string>('');
	const [forgotInfoMsg, setForgotInfoMsg] = useState<string>('');
	const [resetOtp, setResetOtp] = useState<string>('');
	const [resetNewPass, setResetNewPass] = useState<string>('');

	// Sign-up state
	const [regUsername, setRegUsername] = useState<string>('');
	const [regEmail, setRegEmail] = useState<string>('');
	const [regFullName, setRegFullName] = useState<string>('');
	const [regPhone, setRegPhone] = useState<string>('');
	const [regPassword, setRegPassword] = useState<string>('');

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
				setErrorMsg(
					err.message ||
						'Tài khoản đã bật 2FA. Vui lòng nhập mã 6 số từ Google Authenticator.',
				);
			} else {
				setErrorMsg(err.message || 'Đăng nhập thất bại.');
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
		setLoginUsername(u);
		setLoginPassword(p);
		setSignUpMode(false);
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
				<div className='row g-0 mx-0' style={{ minHeight: '100vh' }}>
					{/* Left Studio Brand Panel (Desktop) */}
					<div className='col-lg-5 d-none d-lg-flex flex-column justify-content-between p-5 s88-auth-brand-panel'>
						<div>
							<Link to='/' className='text-decoration-none text-white'>
								<Logo height={40} />
							</Link>
						</div>

						<div className='my-auto py-4'>
							<div className='s88-logo-medallion mb-4'>
								<img
									src={`${publicBase}/assets/s88/s88-logo.png`}
									alt='S88 Social Media'
								/>
							</div>
							<div className='s88-brand-tribar mb-3' />
							<h1 className='fw-bold text-white mb-3' style={{ fontSize: '2.1rem' }}>
								Hệ sinh thái tăng trưởng MXH &amp; Tài nguyên số chuẩn 24/7
							</h1>
							<p className='text-white-50 mb-4'>
								Hạ tầng máy chủ S88 tốc độ cao, tự động cân bằng tải 24/7 và nạp
								tiền VietQR / USDT cộng ví tức thì.
							</p>

							<div className='d-flex flex-column gap-2'>
								{[
									{
										icon: 'Bolt' as const,
										title: '40+ Server LIVE đa nền tảng',
										desc: 'Facebook, TikTok, Instagram, YouTube, Telegram, Shopee, Spotify...',
									},
									{
										icon: 'Verified' as const,
										title: 'Giám sát 24/7 & Bảo hành 1 chạm',
										desc: 'Hệ thống S88 tự giám sát máy chủ 24/7, báo trạng thái minh bạch & Refill tự động.',
									},
									{
										icon: 'QrCode2' as const,
										title: 'Nạp VietQR & USDT tự động',
										desc: 'Chiết khấu đại lý lên tới 10%, hoa hồng giới thiệu 5% trọn đời.',
									},
								].map((item) => (
									<div
										key={item.title}
										className='s88-stage-row d-flex align-items-start gap-3'>
										<Icon
											icon={item.icon}
											size='lg'
											color='warning'
											className='flex-shrink-0 mt-1'
										/>
										<div>
											<div className='fw-bold small text-white'>
												{item.title}
											</div>
											<div
												className='text-white-50'
												style={{ fontSize: '0.78rem' }}>
												{item.desc}
											</div>
										</div>
									</div>
								))}
							</div>
						</div>

						<div className='small text-white-50 d-flex justify-content-between align-items-center pt-3 border-top border-secondary border-opacity-25'>
							<span>© S88 Social Media</span>
							<span>Uptime 99.9% • API V2 Ready</span>
						</div>
					</div>

					{/* Right Clean Auth Form */}
					<div className='col-lg-7 d-flex align-items-center justify-content-center p-3 p-sm-4 p-lg-5'>
						<div className='w-100' style={{ maxWidth: 460 }}>
							<div className='d-flex justify-content-between align-items-center mb-4'>
								<Link to='/' className='text-decoration-none d-lg-none'>
									<Logo height={36} />
								</Link>
								<div className='d-flex gap-2 ms-auto'>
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
										className='border'
										icon='Home'
										onClick={() => navigate('/landing')}>
										Trang chủ
									</Button>
								</div>
							</div>

							<Card className='mb-0'>
								<CardBody className='p-4 p-sm-5'>
									{/* Segmented Switch */}
									<div
										className='s88-hub-bar w-100 mb-4 d-grid'
										style={{ gridTemplateColumns: '1fr 1fr' }}>
										<button
											type='button'
											className={classNames(
												's88-hub-tab justify-content-center py-2',
												{ active: !signUpMode && !forgotMode },
											)}
											onClick={() => {
												setErrorMsg('');
												setForgotMode(false);
												setSignUpMode(false);
											}}>
											Đăng nhập
										</button>
										<button
											type='button'
											className={classNames(
												's88-hub-tab justify-content-center py-2',
												{ active: signUpMode && !forgotMode },
											)}
											onClick={() => {
												setErrorMsg('');
												setForgotMode(false);
												setSignUpMode(true);
											}}>
											Tạo tài khoản
										</button>
									</div>

									<div className='mb-4'>
										<h2 className='fw-bold mb-1 fs-3'>
											{forgotMode
												? 'Khôi phục mật khẩu'
												: signUpMode
												? 'Đăng ký S88 Social Media'
												: 'Chào mừng trở lại'}
										</h2>
										<div className='text-muted small'>
											{forgotMode
												? 'Nhập tài khoản hoặc email đã đăng ký để nhận mã OTP 6 số đặt lại mật khẩu mới.'
												: signUpMode
												? 'Khởi tạo miễn phí trong 15 giây để đặt dịch vụ MXH & mua tài nguyên số.'
												: 'Đăng nhập để quản lý đơn hàng, số dư ví và nhận ưu đãi cấp bậc.'}
										</div>
									</div>

									{signUpMode && refCode && (
										<div className='alert alert-success d-flex align-items-center justify-content-between py-2 px-3 rounded-3 mb-3'>
											<div className='d-flex align-items-center gap-2 small'>
												<Icon
													icon='CardGiftcard'
													className='flex-shrink-0'
												/>
												<span>
													Lời mời từ <strong>@{refCode}</strong>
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
										<div className='alert alert-danger d-flex align-items-center py-2 px-3 rounded-3 mb-4'>
											<Icon icon='Error' className='me-2 flex-shrink-0' />
											<span className='small fw-semibold'>{errorMsg}</span>
										</div>
									)}

									{forgotMode ? (
										forgotStep === 'request' ? (
											<form
												className='row g-3'
												onSubmit={handleRequestForgotOtp}>
												<div className='col-12'>
													<FormGroup
														id='forgot-identifier'
														isFloating
														label='Tên đăng nhập hoặc Email đã đăng ký'>
														<Input
															value={forgotIdentifier}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) =>
																setForgotIdentifier(e.target.value)
															}
															required
														/>
													</FormGroup>
												</div>
												<div className='col-12 mt-3'>
													<Button
														type='submit'
														className='w-100 py-3 fw-bold s88-hero-btn-primary'
														isDisable={isLoading}>
														{isLoading && (
															<Spinner isSmall inButton isGrow />
														)}
														Gửi mã OTP 6 số
													</Button>
												</div>
												<div className='col-12 text-center'>
													<Button
														type='button'
														size='sm'
														color='light'
														onClick={() => {
															setForgotMode(false);
															setErrorMsg('');
														}}>
														← Quay lại Đăng nhập
													</Button>
												</div>
											</form>
										) : (
											<form
												className='row g-3'
												onSubmit={handleConfirmResetPassword}>
												{forgotInfoMsg && (
													<div className='col-12'>
														<div className='alert alert-info py-2 px-3 small mb-0'>
															{forgotInfoMsg}
														</div>
													</div>
												)}
												<div className='col-12'>
													<FormGroup
														id='reset-otp'
														isFloating
														label='Mã xác thực OTP (6 chữ số)'>
														<Input
															value={resetOtp}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) =>
																setResetOtp(
																	e.target.value.slice(0, 6),
																)
															}
															required
														/>
													</FormGroup>
												</div>
												<div className='col-12'>
													<FormGroup
														id='reset-new-pass'
														isFloating
														label='Mật khẩu mới (tối thiểu 6 ký tự)'>
														<Input
															type='password'
															value={resetNewPass}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) => setResetNewPass(e.target.value)}
															autoComplete='new-password'
															required
														/>
													</FormGroup>
												</div>
												<div className='col-12 mt-3'>
													<Button
														type='submit'
														className='w-100 py-3 fw-bold s88-hero-btn-primary'
														isDisable={isLoading}>
														{isLoading && (
															<Spinner isSmall inButton isGrow />
														)}
														Xác nhận đổi mật khẩu mới
													</Button>
												</div>
												<div className='col-12 d-flex justify-content-between'>
													<Button
														type='button'
														size='sm'
														color='light'
														onClick={() => {
															setForgotStep('request');
															setErrorMsg('');
														}}>
														← Gửi lại mã
													</Button>
													<Button
														type='button'
														size='sm'
														color='light'
														onClick={() => {
															setForgotMode(false);
															setErrorMsg('');
														}}>
														Quay lại Đăng nhập
													</Button>
												</div>
											</form>
										)
									) : signUpMode ? (
										<form className='row g-3' onSubmit={handleRegisterSubmit}>
											<div className='col-12'>
												<FormGroup
													id='reg-username'
													isFloating
													label='Tên đăng nhập (vd: huy305)'>
													<Input
														value={regUsername}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setRegUsername(e.target.value)}
														autoComplete='username'
														required
													/>
												</FormGroup>
											</div>
											<div className='col-12'>
												<FormGroup
													id='reg-fullname'
													isFloating
													label='Họ và tên'>
													<Input
														value={regFullName}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setRegFullName(e.target.value)}
														required
													/>
												</FormGroup>
											</div>
											<div className='col-12'>
												<FormGroup
													id='reg-email'
													isFloating
													label='Địa chỉ Email'>
													<Input
														type='email'
														value={regEmail}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setRegEmail(e.target.value)}
														autoComplete='email'
														required
													/>
												</FormGroup>
											</div>
											<div className='col-12'>
												<FormGroup
													id='reg-phone'
													isFloating
													label='Số điện thoại / Zalo (tùy chọn)'>
													<Input
														value={regPhone}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setRegPhone(e.target.value)}
													/>
												</FormGroup>
											</div>
											<div className='col-12'>
												<FormGroup
													id='reg-password'
													isFloating
													label='Mật khẩu (tối thiểu 6 ký tự)'>
													<Input
														type='password'
														value={regPassword}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setRegPassword(e.target.value)}
														autoComplete='new-password'
														required
													/>
												</FormGroup>
											</div>
											<div className='col-12 mt-4'>
												<Button
													type='submit'
													className='w-100 py-3 fw-bold s88-hero-btn-primary'
													isDisable={isLoading}>
													{isLoading && (
														<Spinner isSmall inButton isGrow />
													)}
													Tạo tài khoản ngay
												</Button>
											</div>
										</form>
									) : (
										<form className='row g-3' onSubmit={handleLoginSubmit}>
											<div className='col-12'>
												<FormGroup
													id='login-username'
													isFloating
													label='Tên đăng nhập hoặc Email'>
													<Input
														value={loginUsername}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setLoginUsername(e.target.value)}
														autoComplete='username'
														required
													/>
												</FormGroup>
											</div>
											<div className='col-12'>
												<FormGroup
													id='login-password'
													isFloating
													label='Mật khẩu'>
													<Input
														type='password'
														value={loginPassword}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setLoginPassword(e.target.value)}
														autoComplete='current-password'
														required
													/>
												</FormGroup>
											</div>
											{need2fa && (
												<div className='col-12'>
													<FormGroup
														id='login-2fa'
														isFloating
														label='Mã xác thực 2FA (6 số Google Authenticator)'>
														<Input
															value={totpCode}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) =>
																setTotpCode(
																	e.target.value.slice(0, 6),
																)
															}
															required
														/>
													</FormGroup>
												</div>
											)}
											<div className='col-12 text-end'>
												<button
													type='button'
													className='btn btn-link btn-sm p-0 text-decoration-none text-muted fw-semibold'
													onClick={() => {
														setErrorMsg('');
														setForgotIdentifier(
															loginUsername === 'demo'
																? ''
																: loginUsername,
														);
														setForgotStep('request');
														setForgotMode(true);
													}}>
													Quên mật khẩu?
												</button>
											</div>
											<div className='col-12 mt-2'>
												<Button
													type='submit'
													className='w-100 py-3 fw-bold s88-hero-btn-primary'
													isDisable={isLoading}>
													{isLoading && (
														<Spinner isSmall inButton isGrow />
													)}
													Đăng nhập hệ thống
												</Button>
											</div>
										</form>
									)}

									{modules.show_demo_login && (
										<>
											<hr className='my-4' />
											<div
												className='p-3 rounded-3 border'
												style={{
													backgroundColor: darkModeStatus
														? 'rgba(255,255,255,0.03)'
														: '#f8fafc',
												}}>
												<div className='small fw-bold text-muted mb-2 d-flex align-items-center'>
													<Icon
														icon='Bolt'
														size='sm'
														color='primary'
														className='me-1'
													/>
													Đăng nhập nhanh trải nghiệm:
												</div>
												<div className='row g-2'>
													<div className='col-6'>
														<Button
															color='dark'
															isOutline={!darkModeStatus}
															size='sm'
															className='w-100 fw-semibold'
															isDisable={isLoading}
															onClick={() =>
																quickLogin('demo', 'demo123')
															}>
															Khách Demo
														</Button>
													</div>
													<div className='col-6'>
														<Button
															color='primary'
															isOutline
															size='sm'
															className='w-100 fw-semibold'
															isDisable={isLoading}
															onClick={() =>
																quickLogin('admin', 'admin123')
															}>
															Quản trị Admin
														</Button>
													</div>
												</div>
											</div>
										</>
									)}
								</CardBody>
							</Card>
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
