import React, { lazy } from 'react';
import {
	adminPagesMenu,
	dashboardPagesMenu,
	demoPagesMenu,
	financeAndSupportMenu,
	resourcesStoreMenu,
} from '../menu';
import Login from '../pages/presentation/auth/Login';

// ==================== TRANG HOẠT ĐỘNG CHÍNH (S88) ====================
const LANDING_PAGE = lazy(() => import('../pages/s88/LandingPage'));
const TERMS_PAGE = lazy(() => import('../pages/s88/TermsPage'));
const USER_DASHBOARD = lazy(() => import('../pages/s88/UserDashboardPage'));
const NEW_ORDER = lazy(() => import('../pages/s88/NewOrderPage'));
const COMBOS = lazy(() => import('../pages/s88/CombosPage'));
const ORDERS = lazy(() => import('../pages/s88/OrdersPage'));
const VIP_SUBSCRIPTIONS = lazy(() => import('../pages/s88/VipSubscriptionsPage'));
const SOFTWARE_STORE = lazy(() => import('../pages/s88/SoftwareStorePage'));
const RESOURCES_STORE = lazy(() => import('../pages/s88/ResourcesStorePage'));
const MY_RESOURCES = lazy(() => import('../pages/s88/ResourceOrdersPage'));
const DEPOSIT = lazy(() => import('../pages/s88/DepositPage'));
const FREE_TOOLS = lazy(() => import('../pages/s88/FreeToolsPage'));
const TOOLS_AFFILIATE = lazy(() => import('../pages/s88/ToolsAndAffiliatePage'));
const SERVICE_UPDATES = lazy(() => import('../pages/s88/ServiceUpdatesPage'));
const LEADERBOARD = lazy(() => import('../pages/s88/LeaderboardPage'));
const TICKETS = lazy(() => import('../pages/s88/TicketsPage'));
const PROFILE = lazy(() => import('../pages/s88/ProfilePage'));

/* ============================================================================
 * [TẠM ẨN - CÁC TRANG MỞ RỘNG S88 ĐÃ CODE SẴN]
 * Mở comment bên dưới (và trong src/menu.ts) bất cứ lúc nào bạn muốn bật lại:
 *
 * const MASS_ORDER = lazy(() => import('../pages/s88/MassOrderPage'));   // Đặt nhiều đơn hàng loạt
 * const SERVICES = lazy(() => import('../pages/s88/ServicesPage'));      // Bảng giá dịch vụ tách riêng
 * const API_DOCS = lazy(() => import('../pages/s88/ApiDocsPage'));       // Tài liệu API V2 cho đại lý web con
 * ============================================================================ */

/* ============================================================================
 * [FACIT UI REFERENCE TEMPLATES - ĐÃ ẨN KHỎI GIAO DIỆN HIỂN THỊ]
 * Toàn bộ các trang ví dụ gốc của Facit vẫn được giữ nguyên file để làm kho
 * mẫu giao diện (Button, Form, Layout, Aside) khi phát triển tính năng mới:
 *
 * const FACIT_DASHBOARD = lazy(() => import('../pages/presentation/dashboard/DashboardPage'));
 * const FACIT_HEADER_SUBHEADER = lazy(() => import('../pages/presentation/page-layouts/HeaderAndSubheader'));
 * const FACIT_ONLY_HEADER = lazy(() => import('../pages/presentation/page-layouts/OnlyHeader'));
 * const FACIT_ONLY_SUBHEADER = lazy(() => import('../pages/presentation/page-layouts/OnlySubheader'));
 * const FACIT_ONLY_CONTENT = lazy(() => import('../pages/presentation/page-layouts/OnlyContent'));
 * const FACIT_BLANK = lazy(() => import('../pages/presentation/page-layouts/Blank'));
 * const FACIT_ASIDE = lazy(() => import('../pages/presentation/aside-types/DefaultAsidePage'));
 * const FACIT_MINIMIZE_ASIDE = lazy(() => import('../pages/presentation/aside-types/MinimizeAsidePage'));
 * ============================================================================ */

// ==================== TRANG QUẢN TRỊ ADMIN RIÊNG ====================
const ADMIN_LOGIN = lazy(() => import('../pages/s88/admin/AdminLoginPage'));
const ADMIN_DASHBOARD = lazy(() => import('../pages/s88/admin/AdminDashboardPage'));
const ADMIN_CMS = lazy(() => import('../pages/s88/admin/AdminCmsPage'));
const ADMIN_PROVIDER = lazy(() => import('../pages/s88/admin/AdminProviderPage'));
const ADMIN_RESOURCES = lazy(() => import('../pages/s88/admin/AdminResourcesPage'));
const ADMIN_SERVICES = lazy(() => import('../pages/s88/admin/AdminServicesPage'));
const ADMIN_ORDERS = lazy(() => import('../pages/s88/admin/AdminOrdersPage'));
const ADMIN_USERS = lazy(() => import('../pages/s88/admin/AdminUsersPage'));
const ADMIN_TICKETS = lazy(() => import('../pages/s88/admin/AdminTicketsPage'));

const PAGE_404 = lazy(() => import('../pages/presentation/auth/Page404'));

const contents = [
	// Public Landing & Auth (Mặc định trang gốc '/' luôn mở Landing Page trước!)
	{ path: '/', element: <LANDING_PAGE /> },
	{ path: demoPagesMenu.landing.path, element: <LANDING_PAGE /> },
	{ path: 'terms', element: <TERMS_PAGE /> },
	{ path: demoPagesMenu.login.path, element: <Login /> },
	{ path: 'login', element: <Login /> },
	{ path: demoPagesMenu.signUp.path, element: <Login isSignUp /> },
	{ path: 'register', element: <Login isSignUp /> },
	{ path: demoPagesMenu.adminLogin.path, element: <ADMIN_LOGIN /> },
	{ path: demoPagesMenu.page404.path, element: <PAGE_404 /> },

	// User Portal (Cấu trúc tinh gọn - mọi sub-module vẫn truy cập trực tiếp qua URL/Tab)
	{ path: dashboardPagesMenu.dashboard.path, element: <USER_DASHBOARD /> },
	{ path: dashboardPagesMenu.newOrder.path, element: <NEW_ORDER /> },
	{ path: 'combos', element: <COMBOS /> },
	{ path: dashboardPagesMenu.orders.path, element: <ORDERS /> },
	{ path: 'vip', element: <VIP_SUBSCRIPTIONS /> },
	{ path: dashboardPagesMenu.software.path, element: <SOFTWARE_STORE /> },
	{ path: resourcesStoreMenu.resources.path, element: <RESOURCES_STORE /> },
	{ path: resourcesStoreMenu.myResources.path, element: <MY_RESOURCES /> },
	{ path: financeAndSupportMenu.deposit.path, element: <DEPOSIT /> },
	{ path: financeAndSupportMenu.freeTools.path, element: <FREE_TOOLS /> },
	{ path: financeAndSupportMenu.tools.path, element: <TOOLS_AFFILIATE /> },
	{ path: 'updates', element: <SERVICE_UPDATES /> },
	{ path: 'leaderboard', element: <LEADERBOARD /> },
	{ path: financeAndSupportMenu.tickets.path, element: <TICKETS /> },
	{ path: 'profile', element: <PROFILE /> },

	// [TẠM ẨN - Mở comment 3 route dưới đây khi muốn bật lại tính năng mở rộng]
	// { path: 'mass-order', element: <MASS_ORDER /> },
	// { path: 'services', element: <SERVICES /> },
	// { path: 'api-docs', element: <API_DOCS /> },

	// Dedicated Admin Portal
	{ path: adminPagesMenu.adminDashboard.path, element: <ADMIN_DASHBOARD /> },
	{ path: adminPagesMenu.adminCms.path, element: <ADMIN_CMS /> },
	{ path: adminPagesMenu.adminProvider.path, element: <ADMIN_PROVIDER /> },
	{ path: adminPagesMenu.adminResources.path, element: <ADMIN_RESOURCES /> },
	{ path: adminPagesMenu.adminServices.path, element: <ADMIN_SERVICES /> },
	{ path: adminPagesMenu.adminOrders.path, element: <ADMIN_ORDERS /> },
	{ path: adminPagesMenu.adminUsers.path, element: <ADMIN_USERS /> },
	{ path: adminPagesMenu.adminTickets.path, element: <ADMIN_TICKETS /> },
];

export default contents;
