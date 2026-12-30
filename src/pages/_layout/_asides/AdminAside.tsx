import React, { useContext, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import Brand from '../../../layout/Brand/Brand';
import Navigation, { NavigationLine, NavigationTitle } from '../../../layout/Navigation/Navigation';
import User from '../../../layout/User/User';
import { adminCoreMenu, adminOperationsMenu } from '../../../menu';
import ThemeContext from '../../../contexts/themeContext';
import AuthContext from '../../../contexts/authContext';
import Aside, { AsideBody, AsideFoot, AsideHead } from '../../../layout/Aside/Aside';
import Icon from '../../../components/icon/Icon';

const AdminAside = () => {
	const { asideStatus, setAsideStatus } = useContext(ThemeContext);
	const { isAdmin } = useContext(AuthContext);
	const navigate = useNavigate();

	const coreMenu = useMemo(
		() => (isAdmin ? adminCoreMenu : { adminDashboard: adminCoreMenu.adminDashboard }),
		[isAdmin],
	);
	const opsMenu = useMemo(
		() =>
			isAdmin
				? adminOperationsMenu
				: {
						adminOrders: adminOperationsMenu.adminOrders,
						adminResources: adminOperationsMenu.adminResources,
						adminTickets: adminOperationsMenu.adminTickets,
				  },
		[isAdmin],
	);

	return (
		<Aside>
			<AsideHead>
				<Brand asideStatus={asideStatus} setAsideStatus={setAsideStatus} />
			</AsideHead>
			<AsideBody>
				{asideStatus && (
					<div className='px-2 mb-2'>
						<div className='s88-aside-admin-card'>
							<div
								className='d-flex align-items-center gap-2 fw-bold'
								style={{ color: '#fbbf24', fontSize: '0.78rem' }}>
								<Icon icon='AdminPanelSettings' size='sm' color='warning' />
								<span>{isAdmin ? 'S88 ADMIN STUDIO' : 'S88 CSKH SUPPORT'}</span>
							</div>
							<div
								className='text-white-50 mt-1'
								style={{ fontSize: '0.7rem', lineHeight: 1.35 }}>
								{isAdmin
									? 'Quản trị API, giá bán, đơn hàng & CMS.'
									: 'Xử lý đơn hàng, bảo hành & hỗ trợ khách.'}
							</div>
						</div>
					</div>
				)}

				<nav aria-label='admin-core-nav'>
					<ul className='navigation'>
						<NavigationTitle>
							{isAdmin ? 'Hệ thống & Nội dung Web' : 'Tổng quan CSKH'}
						</NavigationTitle>
					</ul>
				</nav>
				<Navigation menu={coreMenu} id='aside-admin-core' />
				<NavigationLine />

				<nav aria-label='admin-ops-nav'>
					<ul className='navigation'>
						<NavigationTitle>Kinh doanh & Vận hành</NavigationTitle>
					</ul>
				</nav>
				<Navigation menu={opsMenu} id='aside-admin-ops' />
			</AsideBody>

			<AsideFoot>
				<nav aria-label='admin-switch-client'>
					<div className='navigation'>
						<div
							role='presentation'
							className='navigation-item cursor-pointer'
							onClick={() => navigate('/dashboard')}>
							<span className='navigation-link navigation-link-pill'>
								<span className='navigation-link-info'>
									<Icon
										icon='SpaceDashboard'
										color='info'
										className='navigation-icon'
									/>
									<span className='navigation-text'>Mở giao diện Khách hàng</span>
								</span>
							</span>
						</div>
						<div
							role='presentation'
							className='navigation-item cursor-pointer'
							onClick={() => navigate('/landing')}>
							<span className='navigation-link navigation-link-pill'>
								<span className='navigation-link-info'>
									<Icon icon='Home' color='success' className='navigation-icon' />
									<span className='navigation-text'>Xem Trang chủ (Landing)</span>
								</span>
							</span>
						</div>
					</div>
				</nav>
				<User />
			</AsideFoot>
		</Aside>
	);
};

export default AdminAside;
