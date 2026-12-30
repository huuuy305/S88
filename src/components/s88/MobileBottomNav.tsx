import React, { useContext, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import classNames from 'classnames';
import Icon from '../icon/Icon';
import AuthContext from '../../contexts/authContext';
import SiteConfigContext from '../../contexts/siteConfigContext';
import { TIcons } from '../../type/icons-type';

interface IMobileNavItem {
	path: string;
	label: string;
	icon: TIcons;
}

const CUSTOMER_MOBILE_TABS: IMobileNavItem[] = [
	{ path: '/dashboard', label: 'Tổng quan', icon: 'SpaceDashboard' },
	{ path: '/new-order', label: 'Đơn MXH', icon: 'AddShoppingCart' },
	{ path: '/resources', label: 'Tài nguyên', icon: 'Inventory2' },
	{ path: '/deposit', label: 'Nạp QR', icon: 'QrCode2' },
	{ path: '/orders', label: 'Lịch sử', icon: 'ReceiptLong' },
];

const MobileBottomNav = () => {
	const { isAuthenticated } = useContext(AuthContext);
	const { modules } = useContext(SiteConfigContext);
	const location = useLocation();

	const tabs = CUSTOMER_MOBILE_TABS.filter((t) => t.path !== '/resources' || modules.resources);

	const shouldShow =
		isAuthenticated &&
		location.pathname !== '/' &&
		!location.pathname.startsWith('/landing') &&
		!location.pathname.startsWith('/admin') &&
		!location.pathname.startsWith('/auth-pages') &&
		location.pathname !== '/login' &&
		location.pathname !== '/register';

	useEffect(() => {
		document.body.classList.toggle('s88-mobile-nav-visible', shouldShow);
		return () => {
			document.body.classList.remove('s88-mobile-nav-visible');
		};
	}, [shouldShow]);

	if (!shouldShow) return null;

	return (
		<nav className='s88-mobile-bottom-nav d-md-none' aria-label='Điều hướng nhanh di động'>
			{tabs.map((tab) => {
				const isActive =
					location.pathname === tab.path ||
					(tab.path === '/new-order' &&
						(location.pathname === '/combos' || location.pathname === '/vip')) ||
					(tab.path === '/orders' && location.pathname === '/my-resources');
				return (
					<Link
						key={tab.path}
						to={tab.path}
						className={classNames('s88-mobile-nav-item', { active: isActive })}>
						<Icon icon={tab.icon} size='lg' />
						<span>{tab.label}</span>
					</Link>
				);
			})}
		</nav>
	);
};

export default MobileBottomNav;
