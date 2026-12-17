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
	const { login, logout, isAuthenticated, isAdmin } = useContext(AuthContext);
	const navigate = useNavigate();

	const [username, setUsername] = useState<string>('admin');
	const [password, setPassword] = useState<string>('admin123');
	const [loading, setLoading] = useState<boolean>(false);
	const [errorMsg, setErrorMsg] = useState<string>('');

	useEffect(() => {
		if (isAuthenticated && isAdmin) {
			navigate('/admin', { replace: true });
		}
	}, [isAuthenticated, isAdmin, navigate]);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setErrorMsg('');
		setLoading(true);
		try {
			const user = await login(username.trim(), password);
			if (user.role !== 'admin') {
				logout();
				setErrorMsg('Tài khoản này không có quyền Quản trị viên (Admin).');
				return;
			}
			showNotification(
				'Đăng nhập Quản trị thành công',
				'Chào mừng quay lại S88 Admin Portal!',
				'success',
			);
			navigate('/admin', { replace: true });
		} catch (err: any) {
			setErrorMsg(err.message || 'Đăng nhập quản trị thất bại.');
		} finally {
			setLoading(false);
		}
	};

	return (
		<PageWrapper isProtected={false} title='Đăng nhập Quản trị (Admin)' className='bg-dark'>
			<Page className='p-0'>
				<div
					className='row align-items-center justify-content-center py-4 mx-0 px-2'
					style={{ minHeight: '100vh' }}>
					<div className='col-xl-4 col-lg-5 col-md-7 col-sm-10'>
						<Card className='border-0 shadow-lg'>
							<CardBody className='p-4 p-sm-5'>
								<div className='text-center mb-4'>
									<Link
										to='/'
										className='text-decoration-none d-inline-block mb-3'>
										<Logo height={40} />
									</Link>
									<div>
										<span className='badge bg-warning text-dark px-3 py-2 rounded-pill fw-bold'>
											<Icon
												icon='AdminPanelSettings'
												size='sm'
												className='me-1'
											/>
											S88 SOCIAL MEDIA — ADMIN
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
									<div className='col-12 mt-3'>
										<Button
											type='submit'
											color='warning'
											size='lg'
											icon='Security'
											className='w-100 py-3 fw-bold text-dark'
											isDisable={loading}>
											{loading && <Spinner isSmall inButton isGrow />}
											Đăng nhập Admin Portal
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
