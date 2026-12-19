import React, { useContext, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PageWrapper from '../../../layout/PageWrapper/PageWrapper';
import Page from '../../../layout/Page/Page';
import Card, { CardBody } from '../../../components/bootstrap/Card';
import FormGroup from '../../../components/bootstrap/forms/FormGroup';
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

	const [username, setUsername] = useState<string>('admin');
	const [password, setPassword] = useState<string>('admin123');
	const [need2fa, setNeed2fa] = useState<boolean>(false);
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
				setErrorMsg(
					err.message ||
						'Tài khoản Admin đã bật 2FA. Nhập mã 6 số từ Google Authenticator để tiếp tục.',
				);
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
				<div
					className='row align-items-center justify-content-center py-4 mx-0 px-2'
					style={{
						minHeight: '100vh',
						background:
							'radial-gradient(circle at 20% 18%, rgba(217, 45, 32, 0.24), transparent 42%), radial-gradient(circle at 82% 80%, rgba(14, 116, 144, 0.2), transparent 46%), linear-gradient(155deg, #0b1120 0%, #0f172a 55%, #111827 100%)',
					}}>
					<div className='col-xl-4 col-lg-5 col-md-7 col-sm-10'>
						<Card className='border-0 shadow-lg overflow-hidden'>
							<div className='s88-tribar' />
							<CardBody className='p-4 p-sm-5'>
								<div className='text-center mb-4'>
									<Link
										to='/'
										className='text-decoration-none d-inline-block mb-3'>
										<Logo height={42} />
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
										Cổng quản trị riêng biệt dành cho chủ hệ thống S88 Social
										Media
									</div>
								</div>

								{errorMsg && (
									<div className='alert alert-danger py-2 px-3 small fw-semibold d-flex align-items-center'>
										<Icon icon='Error' className='me-2 flex-shrink-0' />
										<span>{errorMsg}</span>
									</div>
								)}

								<form onSubmit={handleSubmit} className='row g-3'>
									<div className='col-12'>
										<FormGroup
											id='admin-username'
											isFloating
											label='Tài khoản Admin'>
											<Input
												value={username}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setUsername(e.target.value)}
												required
											/>
										</FormGroup>
									</div>
									<div className='col-12'>
										<FormGroup
											id='admin-password'
											isFloating
											label='Mật khẩu quản trị'>
											<Input
												type='password'
												value={password}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setPassword(e.target.value)}
												required
											/>
										</FormGroup>
									</div>
									{need2fa && (
										<div className='col-12'>
											<FormGroup
												id='admin-2fa'
												isFloating
												label='Mã 2FA (6 số Google Authenticator)'>
												<Input
													value={totpCode}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setTotpCode(e.target.value.slice(0, 6))}
													required
												/>
											</FormGroup>
										</div>
									)}
									<div className='col-12 mt-3'>
										<Button
											type='submit'
											color='primary'
											size='lg'
											icon='Security'
											className='w-100 py-3 fw-bold'
											isDisable={loading}>
											{loading && <Spinner isSmall inButton isGrow />}
											Đăng nhập Admin Studio
										</Button>
									</div>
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
							</CardBody>
						</Card>
					</div>
				</div>
			</Page>
		</PageWrapper>
	);
};

export default AdminLoginPage;
