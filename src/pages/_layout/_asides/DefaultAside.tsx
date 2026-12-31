import React, { useContext, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Brand from '../../../layout/Brand/Brand';
import Navigation, { NavigationLine, NavigationTitle } from '../../../layout/Navigation/Navigation';
import User from '../../../layout/User/User';
import { dashboardPagesMenu, financeAndSupportMenu } from '../../../menu';
import ThemeContext from '../../../contexts/themeContext';
import AuthContext from '../../../contexts/authContext';
import SiteConfigContext from '../../../contexts/siteConfigContext';
import Aside, { AsideBody, AsideFoot, AsideHead } from '../../../layout/Aside/Aside';
import Icon from '../../../components/icon/Icon';
import { formatVnd } from '../../../services/api';

const DefaultAside = () => {
	const { asideStatus, setAsideStatus } = useContext(ThemeContext);
	const { currentUser, isStaff } = useContext(AuthContext);
	const { modules } = useContext(SiteConfigContext);
	const navigate = useNavigate();

	const coreNavMenu = useMemo(() => {
		const m: Record<string, any> = {
			dashboard: dashboardPagesMenu.dashboard,
			newOrder: dashboardPagesMenu.newOrder,
		};
		if (modules.resources) {
			m.resources = dashboardPagesMenu.resources;
			m.software = dashboardPagesMenu.software;
		}
		m.orders = dashboardPagesMenu.orders;
		if (modules.leaderboard) {
			m.leaderboard = dashboardPagesMenu.leaderboard;
		}
		return m;
	}, [modules.resources, modules.leaderboard]);

	const financeNavMenu = useMemo(() => {
		const m: Record<string, any> = {
			deposit: financeAndSupportMenu.deposit,
		};
		if (modules.tools) {
			m.tools = financeAndSupportMenu.tools;
			m.freeTools = financeAndSupportMenu.freeTools;
		}
		return m;
	}, [modules.tools]);

	return (
		<Aside>
			<AsideHead>
				<Brand asideStatus={asideStatus} setAsideStatus={setAsideStatus} />
			</AsideHead>
			{asideStatus && currentUser && (
				<div className='s88-aside-wallet-fixed'>
					<div
						role='presentation'
						onClick={() => navigate('/deposit')}
						className='s88-aside-wallet cursor-pointer'>
						<svg
							className='s88-aside-wallet-art'
							viewBox='0 0 240 124'
							preserveAspectRatio='xMaxYMid slice'
							fill='none'
							aria-hidden='true'>
							<path
								d='M-10 112 C56 88, 120 114, 178 60 C206 34, 224 24, 250 10'
								stroke='rgba(246, 221, 160, 0.24)'
								strokeWidth='1'
							/>
							<path
								d='M10 126 C78 98, 134 120, 194 70 C218 46, 234 40, 252 26'
								stroke='rgba(246, 221, 160, 0.14)'
								strokeWidth='0.85'
							/>
							<circle
								cx='212'
								cy='22'
								r='48'
								stroke='rgba(246, 221, 160, 0.11)'
								strokeWidth='0.85'
							/>
						</svg>
						<div className='s88-aside-wallet-head'>
							<div className='s88-aside-wallet-label'>
								<span className='s88-aside-wallet-ico'>
									<Icon icon='AccountBalanceWallet' size='sm' />
								</span>
								<span>Số dư ví</span>
							</div>
							<span
								className='s88-aside-wallet-chip'
								aria-hidden='true'
								title='Ví thanh toán S88'>
								<svg width='24' height='17' viewBox='0 0 24 17' fill='none'>
									<rect
										x='0.6'
										y='0.6'
										width='22.8'
										height='15.8'
										rx='3.4'
										fill='rgba(246, 214, 138, 0.12)'
										stroke='currentColor'
										strokeOpacity='0.62'
										strokeWidth='1'
									/>
									<path
										d='M8 1V16M16 1V16M1 6.2H8M16 6.2H23M1 11H8M16 11H23'
										stroke='currentColor'
										strokeOpacity='0.48'
										strokeWidth='0.9'
									/>
								</svg>
							</span>
						</div>
						<div
							className='s88-aside-wallet-amount s88-num'
							title={formatVnd(currentUser.balance)}>
							{formatVnd(currentUser.balance)}
						</div>
						<div className='s88-aside-wallet-cta'>
							<span className='d-inline-flex align-items-center gap-1'>
								<Icon icon='QrCode2' size='sm' />
								<span>Nạp VietQR / USDT</span>
							</span>
							<span className='s88-aside-wallet-arrow' aria-hidden='true'>
								<Icon icon='ArrowForward' size='sm' />
							</span>
						</div>
					</div>
				</div>
			)}
			<AsideBody>

				<nav aria-label='aside-services'>
					<ul className='navigation'>
						<NavigationTitle>Dịch Vụ</NavigationTitle>
					</ul>
				</nav>
				<Navigation menu={coreNavMenu} id='aside-dashboard' />
				<NavigationLine />

				<nav aria-label='aside-wallet'>
					<ul className='navigation'>
						<NavigationTitle>Tài Khoản &amp; Tiện Ích</NavigationTitle>
					</ul>
				</nav>
				<Navigation menu={financeNavMenu} id='aside-finance' />

				{isStaff && (
					<>
						<NavigationLine />
						<nav aria-label='aside-admin-portal-btn'>
							<div className='navigation'>
								<div
									role='presentation'
									className='navigation-item cursor-pointer'
									onClick={() => navigate('/admin')}>
									<span className='navigation-link navigation-link-pill bg-lo10-warning'>
										<span className='navigation-link-info'>
											<Icon
												icon='AdminPanelSettings'
												color='warning'
												className='navigation-icon'
											/>
											<span className='navigation-text text-warning fw-bold'>
												Trang Quản trị →
											</span>
										</span>
									</span>
								</div>
							</div>
						</nav>
					</>
				)}
			</AsideBody>
			<AsideFoot>
				{/* [TẠM ẨN - Mở comment nếu muốn hiện link Xem Trang giới thiệu ở chân Sidebar]
				<nav aria-label='aside-landing-link'>
					<div className='navigation'>
						<div
							role='presentation'
							className='navigation-item cursor-pointer'
							onClick={() => navigate('/landing')}>
							<span className='navigation-link navigation-link-pill'>
								<span className='navigation-link-info'>
									<Icon icon='Home' color='info' className='navigation-icon' />
									<span className='navigation-text'>Xem Trang giới thiệu</span>
								</span>
							</span>
						</div>
					</div>
				</nav>
				*/}
				<User />
			</AsideFoot>
		</Aside>
	);
};

export default DefaultAside;
