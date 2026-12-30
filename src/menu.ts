export const dashboardPagesMenu = {
	dashboard: {
		id: 'dashboard',
		text: 'Tổng Quan',
		path: 'dashboard',
		icon: 'SpaceDashboard',
		subMenu: null,
	},
	newOrder: {
		id: 'newOrder',
		text: 'Dịch Vụ MXH',
		path: 'new-order',
		icon: 'AddShoppingCart',
		subMenu: null,
	},
	resources: {
		id: 'resources',
		text: 'Kho Tài Nguyên',
		path: 'resources',
		icon: 'Inventory2',
		subMenu: null,
	},
	software: {
		id: 'software',
		text: 'Phần Mềm & AI',
		path: 'software',
		icon: 'Memory',
		subMenu: null,
	},
	orders: {
		id: 'orders',
		text: 'Lịch Sử Đơn Hàng',
		path: 'orders',
		icon: 'ReceiptLong',
		subMenu: null,
	},
	leaderboard: {
		id: 'leaderboard',
		text: 'Bảng Xếp Hạng',
		path: 'leaderboard',
		icon: 'EmojiEvents',
		subMenu: null,
	},
	/* =========================================================================
	 * [TINH GỌN SIDEBAR]
	 * - Combo 1 chạm & 0đ (/combos) và Gói VIP Tự động (/vip) đã gộp thành Tab
	 *   chuyển 1 chạm ngay trong trang Đặt dịch vụ MXH (/new-order).
	 * - Tài nguyên đã mua (/my-resources) đã gộp thành Tab ngay trong Lịch sử (/orders).
	 * - Các trang mở rộng khác (mass-order, services) vẫn giữ nguyên code sẵn sàng bật lại.
	 * ========================================================================= */
};

export const resourcesStoreMenu = {
	resources: {
		id: 'resources',
		text: 'Kho Tài Nguyên Số',
		path: 'resources',
		icon: 'Inventory2',
		subMenu: null,
	},
	myResources: {
		id: 'myResources',
		text: 'Tài nguyên đã mua',
		path: 'my-resources',
		icon: 'ShoppingBag',
		subMenu: null,
	},
};

export const financeAndSupportMenu = {
	deposit: {
		id: 'deposit',
		text: 'Nạp & Rút Tiền',
		path: 'deposit',
		icon: 'AccountBalanceWallet',
		subMenu: null,
	},
	tools: {
		id: 'tools',
		text: 'Phòng Đối Tác',
		path: 'tools',
		icon: 'BusinessCenter',
		subMenu: null,
	},
	freeTools: {
		id: 'freeTools',
		text: 'Tiện Ích MMO',
		path: 'free-tools',
		icon: 'Handyman',
		subMenu: null,
	},
	tickets: {
		id: 'tickets',
		text: 'Hỗ Trợ',
		path: 'tickets',
		icon: 'SupportAgent',
		subMenu: null,
	},
	/* =========================================================================
	 * [TINH GỌN SIDEBAR]
	 * - Hỗ trợ (/tickets) mở nhanh từ nút Hỗ trợ nổi ở góc màn hình (không hiện trên Sidebar).
	 * - Nhật ký & Sức khỏe Server (/updates) mở nhanh ngay từ thanh Hỗ trợ & Đặt đơn.
	 * - Hồ sơ tài khoản (/profile) bấm trực tiếp vào Avatar góc dưới Sidebar.
	 * ========================================================================= */
};

export const adminCoreMenu = {
	adminDashboard: {
		id: 'adminDashboard',
		text: 'Quản Trị Tổng Quan',
		path: 'admin',
		icon: 'AdminPanelSettings',
		subMenu: null,
	},
	adminCms: {
		id: 'adminCms',
		text: 'Giao Diện & Nội Dung (CMS)',
		path: 'admin/cms',
		icon: 'DesignServices',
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
		icon: 'Inventory2',
		subMenu: null,
	},
	adminServices: {
		id: 'adminServices',
		text: 'Quản Lý Dịch Vụ SMM',
		path: 'admin/services',
		icon: 'Tune',
		subMenu: null,
	},
	adminOrders: {
		id: 'adminOrders',
		text: 'Quản Lý Đơn Hàng',
		path: 'admin/orders',
		icon: 'Assignment',
		subMenu: null,
	},
	adminUsers: {
		id: 'adminUsers',
		text: 'Thành Viên & Duyệt Nạp',
		path: 'admin/users',
		icon: 'People',
		subMenu: null,
	},
	adminTickets: {
		id: 'adminTickets',
		text: 'Hỗ Trợ & Bảo Hành',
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
