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
						isLight
						icon='AddShoppingCart'
						className='d-none d-md-inline-flex'
						onClick={() => navigate('/new-order')}>
						Tạo đơn MXH
					</Button>
					<Button
						color='info'
						isLight
						icon='Storefront'
						className='d-none d-md-inline-flex'
						onClick={() => navigate('/resources')}>
						Mua Tài Nguyên
					</Button>
					{/* [TẠM ẨN - Đã có nút nạp khi bấm trực tiếp vào Số dư ví bên phải]
					<Button
						color='success'
						isLight
						icon='QrCode2'
						onClick={() => navigate('/deposit')}>
						Nạp VietQR
					</Button>
					*/}
					{isAdmin && (
						<Button
							color='warning'
							isLight
							icon='AdminPanelSettings'
							onClick={() => navigate('/admin')}>
							Admin Portal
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
								className='d-flex align-items-center px-2 px-sm-3 py-1 py-sm-2 rounded-pill cursor-pointer'
								style={{
									backgroundColor: darkModeStatus
										? 'rgba(70,188,170,0.16)'
										: 'rgba(108,93,211,0.1)',
								}}>
								<Icon
									icon='AccountBalanceWallet'
									color='primary'
									className='me-1 me-sm-2'
								/>
								<div className='lh-1'>
									<div
										className='small text-muted d-none d-sm-block'
										style={{ fontSize: '0.7rem' }}>
										Số dư ví ({currentUser.tier_label})
									</div>
									<div className='fw-bold text-primary small'>
										{formatVnd(currentUser.balance)}
									</div>
								</div>
							</div>
						</div>
					)}

					{/* [TẠM ẨN - Nút mở nhanh trang Bảng giá tách riêng]
					<div className='col-auto'>
						<Popovers trigger='hover' desc='Xem bảng giá dịch vụ'>
							<Button
								{...styledBtn}
								icon='ListAlt'
								onClick={() => navigate('/services')}
								aria-label='Bảng giá dịch vụ'
							/>
						</Popovers>
					</div>
					*/}

					<div className='col-auto' data-tour='s88-tour-trigger'>
						<Popovers trigger='hover' desc='Xem hướng dẫn thao tác từng bước'>
							<Button
								color='info'
								isLight
								icon='Tour'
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
