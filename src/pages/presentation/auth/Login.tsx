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
			const user = await login(loginUsername.trim(), loginPassword);
			showNotification(
				'Đăng nhập thành công',
				`Chào mừng ${user.full_name || user.username} quay lại hệ thống S88!`,
				'success',
			);
			navigate(user.role === 'admin' ? '/admin' : '/dashboard', { replace: true });
		} catch (err: any) {
			setErrorMsg(err.message || 'Đăng nhập thất bại.');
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

	return (
		<PageWrapper
			isProtected={false}
			title={signUpMode ? 'Đăng ký tài khoản' : 'Đăng nhập'}
			className={classNames({
				'bg-l25-primary': !darkModeStatus && !signUpMode,
				'bg-l25-info': !darkModeStatus && signUpMode,
				'bg-dark': darkModeStatus,
			})}>
			<Page className='p-0'>
				<div
					className='row align-items-center justify-content-center py-4 mx-0 px-2'
					style={{ minHeight: '100vh' }}>
					<div className='col-xl-4 col-lg-6 col-md-8 col-sm-10 shadow-3d-container'>
						<Card className='shadow-3d-dark border-0'>
							<CardBody className='p-4 p-sm-5'>
								<div className='d-flex justify-content-between align-items-center mb-4'>
									<Link to='/' className='text-decoration-none'>
										<Logo height={38} />
									</Link>
									<div className='d-flex gap-2'>
										<Button
											color={darkModeStatus ? 'dark' : 'light'}
											icon={darkModeStatus ? 'DarkMode' : 'LightMode'}
											onClick={() => setDarkModeStatus(!darkModeStatus)}
											aria-label='Đổi giao diện sáng tối'
										/>
										<Button
											color='primary'
											isLight
											icon='Home'
											onClick={() => navigate('/landing')}>
											Trang chủ
										</Button>
									</div>
								</div>

								<div
									className={classNames('rounded-3 p-2 mb-4', {
										'bg-l10-dark': !darkModeStatus,
										'bg-dark': darkModeStatus,
									})}>
									<div className='row row-cols-2 g-2'>
										<div className='col'>
											<Button
												color='primary'
												isLight={signUpMode}
												className='rounded-2 w-100 fw-semibold'
												size='lg'
												onClick={() => {
													setErrorMsg('');
													setSignUpMode(false);
												}}>
												Đăng nhập
											</Button>
										</div>
										<div className='col'>
											<Button
												color='info'
												isLight={!signUpMode}
												className='rounded-2 w-100 fw-semibold'
												size='lg'
												onClick={() => {
													setErrorMsg('');
													setSignUpMode(true);
												}}>
												Đăng ký
											</Button>
										</div>
									</div>
								</div>

								<div className='text-center mb-4'>
									<h2 className='fw-bold mb-1'>
										{signUpMode
											? 'Tạo tài khoản S88 Social Media'
											: 'Chào mừng trở lại!'}
									</h2>
									<div className='text-muted'>
										{signUpMode
											? 'Đăng ký miễn phí trong 15 giây để tăng tương tác MXH & mua tài nguyên số.'
											: 'Đăng nhập S88 Social Media để đặt đơn, mua tài nguyên & nạp VietQR.'}
									</div>
								</div>

								{signUpMode && refCode && (
									<div className='alert alert-success d-flex align-items-center justify-content-between py-2 px-3 rounded-3 mb-3'>
										<div className='d-flex align-items-center gap-2 small'>
											<Icon icon='CardGiftcard' className='flex-shrink-0' />
											<span>
												Đăng ký qua lời mời của <strong>@{refCode}</strong>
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

								{signUpMode ? (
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
												color='info'
												className='w-100 py-3 fw-bold'
												isDisable={isLoading}>
												{isLoading && <Spinner isSmall inButton isGrow />}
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
										<div className='col-12 mt-4'>
											<Button
												type='submit'
												color='primary'
												className='w-100 py-3 fw-bold'
												isDisable={isLoading}>
												{isLoading && <Spinner isSmall inButton isGrow />}
												Đăng nhập hệ thống
											</Button>
										</div>
									</form>
								)}

								{modules.show_demo_login && (
									<>
										<hr className='my-4' />

										<div
											className={classNames('p-3 rounded-3', {
												'bg-l10-primary': !darkModeStatus,
												'bg-lo10-primary': darkModeStatus,
											})}>
											<div className='small fw-bold text-primary mb-2 d-flex align-items-center'>
												<Icon icon='Bolt' size='sm' className='me-1' />
												Đăng nhập nhanh tài khoản trải nghiệm:
											</div>
											<div className='row g-2'>
												<div className='col-6'>
													<Button
														color='primary'
														isOutline
														size='sm'
														className='w-100'
														isDisable={isLoading}
														onClick={() =>
															quickLogin('demo', 'demo123')
														}>
														Khách Demo (demo)
													</Button>
												</div>
												<div className='col-6'>
													<Button
														color='warning'
														isOutline
														size='sm'
														className='w-100'
														isDisable={isLoading}
														onClick={() =>
															quickLogin('admin', 'admin123')
														}>
														Quản trị (admin)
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
