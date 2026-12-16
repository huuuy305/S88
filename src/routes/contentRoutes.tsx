import React, { lazy, useContext } from 'react';
import { Navigate } from 'react-router-dom';
import { adminPagesMenu, dashboardPagesMenu, demoPagesMenu, financeAndSupportMenu } from '../menu';
import Login from '../pages/presentation/auth/Login';
import AuthContext from '../contexts/authContext';

const LANDING_PAGE = lazy(() => import('../pages/s88/LandingPage'));
const USER_DASHBOARD = lazy(() => import('../pages/s88/UserDashboardPage'));
const NEW_ORDER = lazy(() => import('../pages/s88/NewOrderPage'));
const MASS_ORDER = lazy(() => import('../pages/s88/MassOrderPage'));
const ORDERS = lazy(() => import('../pages/s88/OrdersPage'));
const SERVICES = lazy(() => import('../pages/s88/ServicesPage'));
const DEPOSIT = lazy(() => import('../pages/s88/DepositPage'));
const TICKETS = lazy(() => import('../pages/s88/TicketsPage'));
const API_DOCS = lazy(() => import('../pages/s88/ApiDocsPage'));
const PROFILE = lazy(() => import('../pages/s88/ProfilePage'));

const ADMIN_DASHBOARD = lazy(() => import('../pages/s88/admin/AdminDashboardPage'));
const ADMIN_PROVIDER = lazy(() => import('../pages/s88/admin/AdminProviderPage'));
const ADMIN_SERVICES = lazy(() => import('../pages/s88/admin/AdminServicesPage'));
const ADMIN_ORDERS = lazy(() => import('../pages/s88/admin/AdminOrdersPage'));
const ADMIN_USERS = lazy(() => import('../pages/s88/admin/AdminUsersPage'));

const PAGE_404 = lazy(() => import('../pages/presentation/auth/Page404'));

const HomeGate = () => {
	const { isAuthenticated, isAuthLoading } = useContext(AuthContext);
	if (!isAuthLoading && isAuthenticated) {
		return <Navigate to='/dashboard' replace />;
	}
	return <LANDING_PAGE />;
};

const contents = [
	// Public Landing & Auth
	{ path: '/', element: <HomeGate /> },
	{ path: demoPagesMenu.landing.path, element: <LANDING_PAGE /> },
	{ path: demoPagesMenu.login.path, element: <Login /> },
	{ path: 'login', element: <Login /> },
	{ path: demoPagesMenu.signUp.path, element: <Login isSignUp /> },
	{ path: 'register', element: <Login isSignUp /> },
	{ path: demoPagesMenu.page404.path, element: <PAGE_404 /> },

	// User Portal
	{ path: dashboardPagesMenu.dashboard.path, element: <USER_DASHBOARD /> },
	{ path: dashboardPagesMenu.newOrder.path, element: <NEW_ORDER /> },
	{ path: dashboardPagesMenu.massOrder.path, element: <MASS_ORDER /> },
	{ path: dashboardPagesMenu.orders.path, element: <ORDERS /> },
	{ path: dashboardPagesMenu.services.path, element: <SERVICES /> },
	{ path: financeAndSupportMenu.deposit.path, element: <DEPOSIT /> },
	{ path: financeAndSupportMenu.tickets.path, element: <TICKETS /> },
	{ path: financeAndSupportMenu.apiDocs.path, element: <API_DOCS /> },
	{ path: financeAndSupportMenu.profile.path, element: <PROFILE /> },

	// Admin Portal
	{ path: adminPagesMenu.adminDashboard.path, element: <ADMIN_DASHBOARD /> },
	{ path: adminPagesMenu.adminProvider.path, element: <ADMIN_PROVIDER /> },
	{ path: adminPagesMenu.adminServices.path, element: <ADMIN_SERVICES /> },
	{ path: adminPagesMenu.adminOrders.path, element: <ADMIN_ORDERS /> },
	{ path: adminPagesMenu.adminUsers.path, element: <ADMIN_USERS /> },
];

export default contents;
