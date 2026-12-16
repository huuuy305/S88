import React, { useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import Brand from '../../../layout/Brand/Brand';
import Navigation, { NavigationLine, NavigationTitle } from '../../../layout/Navigation/Navigation';
import User from '../../../layout/User/User';
import { adminCoreMenu, adminOperationsMenu } from '../../../menu';
import ThemeContext from '../../../contexts/themeContext';
import Aside, { AsideBody, AsideFoot, AsideHead } from '../../../layout/Aside/Aside';
import Icon from '../../../components/icon/Icon';

const AdminAside = () => {
	const { asideStatus, setAsideStatus } = useContext(ThemeContext);
	const navigate = useNavigate();

	return (
		<Aside>
			<AsideHead>
				<Brand asideStatus={asideStatus} setAsideStatus={setAsideStatus} />
			</AsideHead>
			<AsideBody>
				{asideStatus && (
					<div className='px-3 mb-3'>
						<div
							className='p-3 rounded-3'
							style={{
								background:
									'linear-gradient(135deg, rgba(255,207,82,0.22) 0%, rgba(243,84,33,0.18) 100%)',
								border: '1px solid rgba(255,207,82,0.4)',
							}}>
							<div className='d-flex align-items-center gap-2 text-warning fw-bold mb-1'>
								<Icon icon='AdminPanelSettings' size='lg' color='warning' />
								<span>S88 ADMIN PORTAL</span>
							</div>
							<div className='small text-white-50'>
								Trang quản trị riêng — cập nhật toàn bộ giao diện, giá bán, API &
								đơn hàng.
							</div>
						</div>
					</div>
				)}

				<nav aria-label='admin-core-nav'>
					<ul className='navigation'>
						<NavigationTitle>Hệ thống & Nội dung Web</NavigationTitle>
					</ul>
				</nav>
				<Navigation menu={adminCoreMenu} id='aside-admin-core' />
				<NavigationLine />

				<nav aria-label='admin-ops-nav'>
					<ul className='navigation'>
						<NavigationTitle>Kinh doanh & Vận hành</NavigationTitle>
					</ul>
				</nav>
				<Navigation menu={adminOperationsMenu} id='aside-admin-ops' />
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
										icon='Dashboard'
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
