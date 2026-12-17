import React, { useContext } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTour } from '@reactour/tour';
import Header, { HeaderLeft, HeaderRight } from '../../../layout/Header/Header';
import Button, { IButtonProps } from '../../../components/bootstrap/Button';
import useDarkMode from '../../../hooks/useDarkMode';
import Icon from '../../../components/icon/Icon';
import AuthContext from '../../../contexts/authContext';
import Popovers from '../../../components/bootstrap/Popovers';
import { formatVnd } from '../../../services/api';

const DashboardHeader = () => {
	const { darkModeStatus, setDarkModeStatus } = useDarkMode();
	const { currentUser, isAdmin } = useContext(AuthContext);
	const navigate = useNavigate();
	const location = useLocation();
	const { setIsOpen, setCurrentStep } = useTour();

	const handleStartTour = () => {
		if (location.pathname !== '/dashboard') {
			navigate('/dashboard');
			window.setTimeout(() => {
				setCurrentStep(0);
				setIsOpen(true);
			}, 450);
		} else {
			setCurrentStep(0);
			setIsOpen(true);
		}
	};

	const styledBtn: IButtonProps = {
		color: darkModeStatus ? 'dark' : 'light',
		hoverShadow: 'default',
		isLight: !darkModeStatus,
		size: 'lg',
	};

	return (
		<Header>
			<HeaderLeft>
				<div className='d-flex align-items-center gap-2 flex-wrap'>
					<Button
						color='primary'
						icon='AddShoppingCart'
						size='sm'
						className='d-none d-md-inline-flex fw-semibold px-3'
						onClick={() => navigate('/new-order')}>
						Tạo đơn MXH
					</Button>
					<Button
						color='light'
						isLight
						icon='Storefront'
						size='sm'
						className='d-none d-md-inline-flex border'
						onClick={() => navigate('/resources')}>
						Kho Tài Nguyên
					</Button>
					{isAdmin && (
						<Button
							color='dark'
							isLight={!darkModeStatus}
							icon='AdminPanelSettings'
							size='sm'
							onClick={() => navigate('/admin')}>
							Admin Studio
						</Button>
					)}
				</div>
			</HeaderLeft>

			<HeaderRight>
				<div className='row g-2 align-items-center'>
					{currentUser && (
						<div className='col-auto' data-tour='s88-wallet-pill'>
							<div
								role='presentation'
								onClick={() => navigate('/deposit')}
								className='d-flex align-items-center px-2 px-sm-3 py-1 rounded-pill cursor-pointer border'
								style={{
									backgroundColor: darkModeStatus ? '#1e293b' : '#f8fafc',
									borderColor: darkModeStatus
										? 'rgba(148,163,184,0.2)'
										: '#e2e8f0',
								}}>
								<Icon
									icon='AccountBalanceWallet'
									color='primary'
									className='me-1 me-sm-2'
								/>
								<div className='lh-1'>
									<div
										className='text-muted d-none d-sm-block'
										style={{ fontSize: '0.66rem', fontWeight: 600 }}>
										Ví S88 • {currentUser.tier_label}
									</div>
									<div className='fw-bold text-dark small s88-num'>
										<span className={darkModeStatus ? 'text-white' : ''}>
											{formatVnd(currentUser.balance)}
										</span>
									</div>
								</div>
							</div>
						</div>
					)}

					<div className='col-auto' data-tour='s88-tour-trigger'>
						<Popovers trigger='hover' desc='Xem hướng dẫn thao tác từng bước'>
							<Button
								color='light'
								isLight={!darkModeStatus}
								size='sm'
								icon='Tour'
								className='border'
								onClick={handleStartTour}
								aria-label='Hướng dẫn thao tác'>
								<span className='d-none d-sm-inline'>Hướng dẫn</span>
							</Button>
						</Popovers>
					</div>

					<div className='col-auto' data-tour='s88-dark-mode'>
						<Popovers
							trigger='hover'
							desc={
								darkModeStatus ? 'Chuyển giao diện Sáng' : 'Chuyển giao diện Tối'
							}>
							<Button
								// eslint-disable-next-line react/jsx-props-no-spreading
								{...styledBtn}
								size='sm'
								icon={darkModeStatus ? 'DarkMode' : 'LightMode'}
								onClick={() => setDarkModeStatus(!darkModeStatus)}
								aria-label='Toggle dark mode'
							/>
						</Popovers>
					</div>
				</div>
			</HeaderRight>
		</Header>
	);
};

export default DashboardHeader;
