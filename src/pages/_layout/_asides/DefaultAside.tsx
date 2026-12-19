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
		return m;
	}, [modules.resources]);

	const financeNavMenu = useMemo(() => {
		const m: Record<string, any> = {
			deposit: financeAndSupportMenu.deposit,
		};
		if (modules.tools) {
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
					<div className='px-3 mb-3'>
						<div
							role='presentation'
							onClick={() => navigate('/deposit')}
							className='s88-aside-wallet cursor-pointer'>
							<div className='d-flex align-items-center justify-content-between mb-1'>
								<span
									className='text-white-50 fw-semibold text-uppercase'
									style={{ fontSize: '0.68rem', letterSpacing: '0.06em' }}>
									Số dư khả dụng
								</span>
								<span
									className='badge rounded-pill'
									style={{
										backgroundColor: 'rgba(245, 158, 11, 0.2)',
										color: '#fbbf24',
										fontSize: '0.68rem',
									}}>
									{currentUser.tier_label}
								</span>
							</div>
							<div className='fs-5 fw-bold text-white s88-num'>
								{formatVnd(currentUser.balance)}
							</div>
							<div
								className='mt-2 d-flex align-items-center justify-content-between pt-2'
								style={{
									borderTop: '1px solid rgba(148, 163, 184, 0.14)',
									fontSize: '0.76rem',
									color: '#38bdf8',
								}}>
								<span className='d-inline-flex align-items-center fw-semibold'>
									<Icon icon='AccountBalanceWallet' size='sm' className='me-1' />
									Nạp VietQR / USDT
								</span>
								<span style={{ color: '#f87171', fontWeight: 700 }}>+ Nạp</span>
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
