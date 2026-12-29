import React, { useContext } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTour } from '@reactour/tour';
import Header, { HeaderLeft, HeaderRight } from '../../../layout/Header/Header';
import Button from '../../../components/bootstrap/Button';
import useDarkMode from '../../../hooks/useDarkMode';
import Icon from '../../../components/icon/Icon';
import AuthContext from '../../../contexts/authContext';
import Popovers from '../../../components/bootstrap/Popovers';
import LanguageToggleButton from '../../../components/s88/LanguageToggleButton';
import { formatVnd } from '../../../services/api';

const DashboardHeader = () => {
	const { darkModeStatus } = useDarkMode();
	const { currentUser, isAdmin } = useContext(AuthContext);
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
					<span data-tour='s88-btn-new-order' className='d-none d-md-inline-flex'>
						<Button
							color='light'
							isLight={!darkModeStatus}
							icon='AddShoppingCart'
							className='border fw-semibold s88-hdr-btn'
							onClick={() => navigate('/new-order')}>
							Dịch vụ MXH
						</Button>
					</span>
					<Button
						color='light'
						isLight={!darkModeStatus}
						icon='Storefront'
						className='d-none d-md-inline-flex border fw-semibold s88-hdr-btn'
						onClick={() => navigate('/resources')}>
						Kho Tài Nguyên
					</Button>
					<Button
						color='light'
						isLight={!darkModeStatus}
						icon='AutoAwesome'
						className='d-none d-lg-inline-flex border fw-semibold s88-hdr-btn'
						onClick={() => navigate('/software')}>
						Phần mềm &amp; AI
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
										Số dư chính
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

					<div data-tour='s88-appearance-trigger'>
						<LanguageToggleButton variant='header' />
					</div>
				</div>
			</HeaderRight>
		</Header>
	);
};

export default DashboardHeader;
