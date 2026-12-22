import React, { useContext } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTour } from '@reactour/tour';
import Header, { HeaderLeft, HeaderRight } from '../../../layout/Header/Header';
import Button from '../../../components/bootstrap/Button';
import useDarkMode from '../../../hooks/useDarkMode';
import Icon from '../../../components/icon/Icon';
import AuthContext from '../../../contexts/authContext';
import AppearanceContext from '../../../contexts/appearanceContext';
import Popovers from '../../../components/bootstrap/Popovers';
import LanguageToggleButton from '../../../components/s88/LanguageToggleButton';
import { formatVnd } from '../../../services/api';

const DashboardHeader = () => {
	const { darkModeStatus, setDarkModeStatus } = useDarkMode();
	const { currentUser, isAdmin } = useContext(AuthContext);
	const { settings: appearance, openSettingsModal } = useContext(AppearanceContext);
	const navigate = useNavigate();
	const location = useLocation();
	const { setIsOpen, setCurrentStep } = useTour();

	const handleStartTour = () => {
		const openTourCleanly = () => {
			window.scrollTo({ top: 0, behavior: 'smooth' });
			window.setTimeout(() => {
				setCurrentStep(0);
				setIsOpen(true);
			}, 180);
		};
		if (location.pathname !== '/dashboard') {
			navigate('/dashboard');
			window.setTimeout(openTourCleanly, 420);
		} else {
			openTourCleanly();
		}
	};

	return (
		<Header>
			<HeaderLeft>
				<div className='d-flex align-items-center gap-2 flex-wrap'>
					<Button
						color='light'
						isLight={!darkModeStatus}
						icon='AddShoppingCart'
						className='d-none d-md-inline-flex border fw-semibold s88-hdr-btn'
						onClick={() => navigate('/new-order')}>
						Tạo đơn MXH
					</Button>
					<Button
						color='light'
						isLight={!darkModeStatus}
						icon='Storefront'
						className='d-none d-md-inline-flex border fw-semibold s88-hdr-btn'
						onClick={() => navigate('/resources')}>
						Kho Tài Nguyên
					</Button>
					{isAdmin && (
						<Button
							color='dark'
							isLight={!darkModeStatus}
							icon='AdminPanelSettings'
							className='fw-semibold s88-hdr-btn'
							onClick={() => navigate('/admin')}>
							Admin Studio
						</Button>
					)}
				</div>
			</HeaderLeft>

			<HeaderRight>
				<div className='d-flex align-items-center gap-2'>
					{currentUser && (
						<div data-tour='s88-wallet-pill'>
							<button
								type='button'
								onClick={() => navigate('/deposit')}
								className={`s88-hdr-wallet ${darkModeStatus ? 'is-dark' : ''}`}
								title='Bấm để nạp VietQR / USDT'>
								<span className='s88-hdr-wallet-ico'>
									<Icon icon='AccountBalanceWallet' size='sm' />
								</span>
								<span className='s88-hdr-wallet-info'>
									<span className='s88-hdr-wallet-sub d-none d-sm-block'>
										Ví S88 • {currentUser.tier_label}
									</span>
									<span className='s88-hdr-wallet-val s88-num'>
										{formatVnd(currentUser.balance)}
									</span>
								</span>
							</button>
						</div>
					)}

					<div data-tour='s88-tour-trigger'>
						<Popovers trigger='hover' desc='Xem hướng dẫn thao tác nhanh'>
							<button
								type='button'
								className={`s88-hdr-pill-btn ${darkModeStatus ? 'is-dark' : ''}`}
								onClick={handleStartTour}
								aria-label='Hướng dẫn thao tác'>
								<Icon icon='HelpOutline' size='sm' />
								<span className='d-none d-sm-inline'>Hướng dẫn</span>
							</button>
						</Popovers>
					</div>

					<LanguageToggleButton variant='header' />

					<div data-tour='s88-appearance-trigger'>
						<Popovers
							trigger='hover'
							desc='Hiệu ứng giao diện theo mùa (Tết, Noel, Trung Thu...)'>
							<button
								type='button'
								className={`s88-hdr-icon-btn position-relative ${
									darkModeStatus ? 'is-dark' : ''
								}`}
								onClick={openSettingsModal}
								aria-label='Hiệu ứng giao diện'>
								<Icon icon='AutoAwesome' size='sm' />
								{appearance.effect !== 'default' && (
									<span className='s88-hdr-effect-dot' aria-hidden='true' />
								)}
							</button>
						</Popovers>
					</div>

					<div data-tour='s88-dark-mode'>
						<Popovers
							trigger='hover'
							desc={
								darkModeStatus ? 'Chuyển giao diện Sáng' : 'Chuyển giao diện Tối'
							}>
							<button
								type='button'
								className={`s88-hdr-icon-btn ${darkModeStatus ? 'is-dark' : ''}`}
								onClick={() => setDarkModeStatus(!darkModeStatus)}
								aria-label='Đổi chế độ sáng tối'>
								<Icon icon={darkModeStatus ? 'LightMode' : 'DarkMode'} size='sm' />
							</button>
						</Popovers>
					</div>
				</div>
			</HeaderRight>
		</Header>
	);
};

export default DashboardHeader;
