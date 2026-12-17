export const dashboardPagesMenu = {
	dashboard: {
		id: 'dashboard',
		text: 'Tổng quan',
		path: 'dashboard',
		icon: 'Dashboard',
		subMenu: null,
	},
	newOrder: {
		id: 'newOrder',
		text: 'Tạo đơn MXH',
		path: 'new-order',
		icon: 'AddShoppingCart',
		subMenu: null,
	},
	combos: {
		id: 'combos',
		text: 'Combo 1 chạm & 0đ',
		path: 'combos',
		icon: 'AutoAwesome',
		subMenu: null,
	},
	orders: {
		id: 'orders',
		text: 'Lịch sử đơn MXH',
		path: 'orders',
		icon: 'ReceiptLong',
		subMenu: null,
	},
	vip: {
		id: 'vip',
		text: 'Gói VIP Tự động',
		path: 'vip',
		icon: 'WorkspacePremium',
		subMenu: null,
	},
	/* =========================================================================
	 * [TẠM ẨN - TÍNH NĂNG MỞ RỘNG SMM]
	 * Mở comment các mục bên dưới (và route tương ứng trong src/routes/contentRoutes.tsx)
	 * khi muốn hiển thị lại trên thanh điều hướng khách hàng:
	 *
	 * massOrder: {
	 * 	id: 'massOrder',
	 * 	text: 'Đặt nhiều đơn',
	 * 	path: 'mass-order',
	 * 	icon: 'PlaylistAdd',
	 * 	subMenu: null,
	 * },
	 * services: {
	 * 	id: 'services',
	 * 	text: 'Bảng giá dịch vụ',
	 * 	path: 'services',
	 * 	icon: 'ListAlt',
	 * 	subMenu: null,
	 * },
	 * ========================================================================= */
};

export const resourcesStoreMenu = {
	resources: {
		id: 'resources',
		text: 'Mua Tài Nguyên Số',
		path: 'resources',
		icon: 'Storefront',
		subMenu: null,
	},
	myResources: {
		id: 'myResources',
		text: 'Tài nguyên đã mua',
		path: 'my-resources',
		icon: 'ReceiptLong',
		subMenu: null,
	},
};

export const financeAndSupportMenu = {
	deposit: {
		id: 'deposit',
		text: 'Nạp tiền VietQR',
		path: 'deposit',
		icon: 'AccountBalanceWallet',
		subMenu: null,
	},
	tools: {
		id: 'tools',
		text: 'Tiện ích, Web Con & API',
		path: 'tools',
		icon: 'CardGiftcard',
		subMenu: null,
	},
	serviceUpdates: {
		id: 'serviceUpdates',
		text: 'Nhật ký & Sức khỏe SV',
		path: 'updates',
		icon: 'Timeline',
		subMenu: null,
	},
	tickets: {
		id: 'tickets',
		text: 'Hỗ trợ & Bảo hành',
		path: 'tickets',
		icon: 'SupportAgent',
		subMenu: null,
	},
	/* =========================================================================
	 * [TẠM ẨN - MỞ COMMENT KHI CẦN HIỂN THỊ TRÊN MENU]
	 * - apiDocs: Tài liệu API V2 cho đại lý web con (backend /api/v2 vẫn chạy sẵn)
	 * - profile: Hồ sơ tài khoản & cấp bậc (đã có sẵn khi bấm vào Avatar ở góc dưới Sidebar)
	 *
	 * apiDocs: {
	 * 	id: 'apiDocs',
	 * 	text: 'Tài liệu API V2',
	 * 	path: 'api-docs',
	 * 	icon: 'Code',
	 * 	subMenu: null,
	 * },
	 * profile: {
	 * 	id: 'profile',
	 * 	text: 'Tài khoản & Cấp bậc',
	 * 	path: 'profile',
	 * 	icon: 'ManageAccounts',
	 * 	subMenu: null,
	 * },
	 * ========================================================================= */
};

export const adminCoreMenu = {
	adminDashboard: {
		id: 'adminDashboard',
		text: 'Quản trị tổng quan',
		path: 'admin',
		icon: 'AdminPanelSettings',
		subMenu: null,
	},
	adminCms: {
		id: 'adminCms',
		text: 'Giao diện & Nội dung (CMS)',
		path: 'admin/cms',
		icon: 'Edit',
		subMenu: null,
	},
	adminProvider: {
		id: 'adminProvider',
		text: 'Đa Nguồn API & VietQR',
		path: 'admin/provider',
		icon: 'SyncAlt',
		subMenu: null,
	},
};

export const adminOperationsMenu = {
	adminResources: {
		id: 'adminResources',
		text: 'Kho Tài Nguyên Số',
		path: 'admin/resources',
		icon: 'Storefront',
		subMenu: null,
	},
	adminServices: {
		id: 'adminServices',
		text: 'Quản lý dịch vụ SMM',
		path: 'admin/services',
		icon: 'Tune',
		subMenu: null,
	},
	adminOrders: {
		id: 'adminOrders',
		text: 'Quản lý đơn hàng',
		path: 'admin/orders',
		icon: 'Assignment',
		subMenu: null,
	},
	adminUsers: {
		id: 'adminUsers',
		text: 'Thành viên & Duyệt nạp',
		path: 'admin/users',
		icon: 'People',
		subMenu: null,
	},
	adminTickets: {
		id: 'adminTickets',
		text: 'Hỗ trợ & Bảo hành',
		path: 'admin/tickets',
		icon: 'SupportAgent',
		subMenu: null,
	},
};

export const adminPagesMenu = {
	...adminCoreMenu,
	...adminOperationsMenu,
};

export const demoPagesMenu = {
	landing: {
		id: 'landing',
		text: 'Trang giới thiệu',
		path: 'landing',
		icon: 'Home',
	},
	login: {
		id: 'login',
		text: 'Đăng nhập',
		path: 'auth-pages/login',
		icon: 'Login',
	},
	signUp: {
		id: 'signUp',
		text: 'Đăng ký',
		path: 'auth-pages/sign-up',
		icon: 'PersonAdd',
	},
	adminLogin: {
		id: 'adminLogin',
		text: 'Đăng nhập Admin',
		path: 'admin/login',
		icon: 'AdminPanelSettings',
	},
	page404: {
		id: 'Page404',
		text: '404 Page',
		path: 'auth-pages/404',
		icon: 'ReportGmailerrorred',
	},
};

/* ============================================================================
 * [FACIT REFERENCE TEMPLATE - KHÔNG HIỂN THỊ TRÊN GIAO DIỆN]
 * Giữ lại export này để các file giao diện mẫu gốc của Facit trong
 * src/pages/presentation/page-layouts/ và src/pages/presentation/aside-types/
 * vẫn còn nguyên mẫu tham khảo khi cần xây thêm trang mới về sau.
 * ============================================================================ */
export const pageLayoutTypesPagesMenu = {
	blank: { id: 'blank', text: 'Blank', path: 'page-layouts/blank', icon: 'Public' },
	pageLayout: {
		id: 'pageLayout',
		text: 'Page Layout',
		path: 'page-layouts',
		icon: 'Public',
		subMenu: {
			headerAndSubheader: {
				id: 'h1',
				text: 'H1',
				path: 'page-layouts/header-and-subheader',
				icon: 'Public',
			},
			onlyHeader: {
				id: 'h2',
				text: 'H2',
				path: 'page-layouts/only-header',
				icon: 'Public',
			},
			onlySubheader: {
				id: 'h3',
				text: 'H3',
				path: 'page-layouts/only-subheader',
				icon: 'Public',
			},
			onlyContent: {
				id: 'h4',
				text: 'H4',
				path: 'page-layouts/only-content',
				icon: 'Public',
			},
		},
	},
	asideTypes: {
		id: 'asideTypes',
		text: 'Aside Types',
		path: 'aside-types',
		icon: 'Public',
		subMenu: {
			defaultAside: {
				id: 'a1',
				text: 'A1',
				path: 'aside-types/default-aside',
				icon: 'Public',
			},
			minimizeAside: {
				id: 'a2',
				text: 'A2',
				path: 'aside-types/minimize-aside',
				icon: 'Public',
			},
		},
	},
};
