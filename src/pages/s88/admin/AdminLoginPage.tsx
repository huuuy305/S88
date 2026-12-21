import React, { useContext, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PageWrapper from '../../../layout/PageWrapper/PageWrapper';
import Page from '../../../layout/Page/Page';
import Input from '../../../components/bootstrap/forms/Input';
import Button from '../../../components/bootstrap/Button';
import Logo from '../../../components/Logo';
import Icon from '../../../components/icon/Icon';
import Spinner from '../../../components/bootstrap/Spinner';
import showNotification from '../../../components/extras/showNotification';
import AuthContext from '../../../contexts/authContext';

const AdminLoginPage = () => {
	const { login, logout, isAuthenticated, isStaff } = useContext(AuthContext);
	const navigate = useNavigate();

	const [username, setUsername] = useState<string>('');
	const [password, setPassword] = useState<string>('');
	const [showPass, setShowPass] = useState<boolean>(false);
	const [need2fa, setNeed2fa] = useState<boolean>(false);
	const [twofaMethod, setTwofaMethod] = useState<'totp' | 'email'>('totp');
	const [masked2faEmail, setMasked2faEmail] = useState<string>('');
	const [totpCode, setTotpCode] = useState<string>('');
	const [loading, setLoading] = useState<boolean>(false);
	const [errorMsg, setErrorMsg] = useState<string>('');

	useEffect(() => {
		if (isAuthenticated && isStaff) {
			navigate('/admin', { replace: true });
		}
	}, [isAuthenticated, isStaff, navigate]);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setErrorMsg('');
		if (!username.trim() || !password) {
			setErrorMsg('Vui lòng nhập đầy đủ tài khoản và mật khẩu quản trị.');
			return;
		}
		setLoading(true);
		try {
			const user = await login(
				username.trim(),
				password,
				need2fa ? totpCode.trim() : undefined,
			);
			if (!['admin', 'support'].includes(user.role)) {
				logout();
				setErrorMsg('Tài khoản này không có quyền Quản trị viên (Admin / CSKH Support).');
				return;
			}
			showNotification(
				'Đăng nhập Quản trị thành công',
				user.role === 'support'
					? 'Chào mừng Nhân viên CSKH (Support) vào hệ thống S88!'
					: 'Chào mừng quay lại S88 Admin Studio!',
				'success',
			);
			navigate('/admin', { replace: true });
		} catch (err: any) {
			if (err.requires2fa) {
				setNeed2fa(true);
				setTwofaMethod(err.twofaMethod === 'email' ? 'email' : 'totp');
				if (err.maskedEmail) setMasked2faEmail(err.maskedEmail);
				setErrorMsg(err.message || 'Nhập mã xác thực 6 số để tiếp tục đăng nhập Quản trị.');
			} else {
				setErrorMsg(err.message || 'Đăng nhập quản trị thất bại.');
			}
		} finally {
			setLoading(false);
		}
	};

	return (
		<PageWrapper isProtected={false} title='Đăng nhập Quản trị (Admin)'>
			<Page className='p-0'>
				<div className='s88-admin-login-bg d-flex align-items-center justify-content-center p-3'>
					<div className='w-100' style={{ maxWidth: 440 }}>
						<div className='s88-auth-card'>
							<div className='text-center mb-4'>
								<Link to='/' className='text-decoration-none d-inline-block mb-3'>
									<Logo height={40} />
								</Link>
								<div>
									<span className='badge bg-dark text-white px-3 py-2 rounded-pill fw-semibold'>
										<Icon
											icon='AdminPanelSettings'
											size='sm'
											color='warning'
											className='me-1'
										/>
										S88 ADMIN STUDIO
									</span>
								</div>
								<h3 className='fw-bold mt-3 mb-1'>Đăng nhập Quản trị viên</h3>
								<div className='small text-muted'>
									Cổng điều hành riêng dành cho Quản trị viên &amp; CSKH S88
								</div>
							</div>

							{errorMsg && (
								<div className='alert alert-danger py-2 px-3 small fw-semibold d-flex align-items-start gap-2 rounded-3 mb-3'>
									<Icon
										icon='ErrorOutline'
										size='sm'
										className='flex-shrink-0 mt-1'
									/>
									<span>{errorMsg}</span>
								</div>
							)}

							<form onSubmit={handleSubmit} className='d-flex flex-column gap-3'>
								<div>
									<label htmlFor='admin-username' className='s88-auth-label'>
										Tài khoản quản trị
									</label>
									<div className='s88-input-wrap has-icon'>
										<span className='s88-input-ico'>
											<Icon icon='AdminPanelSettings' size='sm' />
										</span>
										<Input
											id='admin-username'
											placeholder='Nhập tên đăng nhập Admin'
											value={username}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setUsername(e.target.value)
											}
											autoComplete='username'
											required
										/>
									</div>
								</div>

								<div>
									<label htmlFor='admin-password' className='s88-auth-label'>
										Mật khẩu quản trị
									</label>
									<div className='s88-input-wrap has-icon'>
										<span className='s88-input-ico'>
											<Icon icon='LockOutline' size='sm' />
										</span>
										<Input
											id='admin-password'
											type={showPass ? 'text' : 'password'}
											placeholder='Nhập mật khẩu'
											value={password}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setPassword(e.target.value)
											}
											autoComplete='current-password'
											required
										/>
										<button
											type='button'
											className='s88-input-eye'
											aria-label='Hiện hoặc ẩn mật khẩu'
											onClick={() => setShowPass((v) => !v)}>
											<Icon
												icon={showPass ? 'VisibilityOff' : 'Visibility'}
												size='sm'
											/>
										</button>
									</div>
								</div>

								{need2fa && (
									<div className='s88-2fa-login-box'>
										<label
											htmlFor='admin-2fa'
											className='s88-auth-label d-flex align-items-center gap-1 text-success'>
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
														masked2faEmail ? `(${masked2faEmail})` : ''
												  }`
												: 'Mã bảo mật 2FA (Google Authenticator)'}
										</label>
										<Input
											id='admin-2fa'
											inputMode='numeric'
											placeholder='000000'
											className='font-monospace fw-bold fs-5 text-center'
											style={{ letterSpacing: '0.32em' }}
											value={totpCode}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setTotpCode(
													e.target.value.replace(/\D/g, '').slice(0, 6),
												)
											}
											required
										/>
									</div>
								)}

								<Button
									type='submit'
									className='w-100 py-3 fw-bold s88-hero-btn-primary mt-1'
									isDisable={loading}>
									{loading && <Spinner isSmall inButton isGrow />}
									<Icon icon='Security' size='sm' className='me-2' />
									Đăng nhập Admin Studio
								</Button>
							</form>

							<div className='text-center mt-4 pt-3 border-top d-flex justify-content-between small'>
								<Link to='/' className='text-decoration-none text-muted'>
									← Về Trang chủ
								</Link>
								<Link
									to='/auth-pages/login'
									className='text-decoration-none text-primary fw-semibold'>
									Đăng nhập Khách hàng →
								</Link>
							</div>
						</div>
					</div>
				</div>
			</Page>
		</PageWrapper>
	);
};

export default AdminLoginPage;
