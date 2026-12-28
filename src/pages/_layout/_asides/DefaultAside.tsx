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
			m.freeTools = financeAndSupportMenu.freeTools;
			m.tools = financeAndSupportMenu.tools;
		}
		m.tickets = financeAndSupportMenu.tickets;
		return m;
	}, [modules.tools]);

	return (
		<Aside>
			<AsideHead>
				<Brand asideStatus={asideStatus} setAsideStatus={setAsideStatus} />
			</AsideHead>
			<AsideBody>
				{asideStatus && currentUser && (
					<div className='px-2 mb-3'>
						<div
							role='presentation'
							onClick={() => navigate('/deposit')}
							className='s88-aside-wallet cursor-pointer'>
							<div className='s88-aside-wallet-label'>
								<Icon icon='AccountBalanceWallet' size='sm' />
								<span>Số dư ví</span>
							</div>
							<div
								className='s88-aside-wallet-amount s88-num'
								title={formatVnd(currentUser.balance)}>
								{formatVnd(currentUser.balance)}
							</div>
							<div className='s88-aside-wallet-tier'>
								<Icon icon='Stars' size='sm' />
								<span className='text-truncate'>{currentUser.tier_label}</span>
							</div>
							<div className='s88-aside-wallet-cta'>
								<span className='d-inline-flex align-items-center gap-1'>
									<Icon icon='QrCode2' size='sm' />
									<span>Nạp VietQR / USDT</span>
								</span>
								<Icon icon='ArrowForward' size='sm' />
							</div>
						</div>
					</div>
				)}

				<nav aria-label='aside-services'>
					<ul className='navigation'>
						<NavigationTitle>Dịch vụ &amp; Mua sắm</NavigationTitle>
					</ul>
				</nav>
				<Navigation menu={coreNavMenu} id='aside-dashboard' />
				<NavigationLine />

				<nav aria-label='aside-wallet'>
					<ul className='navigation'>
						<NavigationTitle>Ví tiền &amp; Hỗ trợ</NavigationTitle>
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
												Vào Trang Admin riêng →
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
