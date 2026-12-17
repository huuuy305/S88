import React, { useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import classNames from 'classnames';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import Card, { CardBody, CardHeader, CardLabel, CardTitle } from '../../components/bootstrap/Card';
import Button from '../../components/bootstrap/Button';
import Icon from '../../components/icon/Icon';
import Logo from '../../components/Logo';
import Input from '../../components/bootstrap/forms/Input';
import Spinner from '../../components/bootstrap/Spinner';
import useDarkMode from '../../hooks/useDarkMode';
import AuthContext from '../../contexts/authContext';
import {
	apiRequest,
	formatNumber,
	formatPerUnitVnd,
	formatVnd,
	getPlatformMeta,
	IResourceProduct,
	ISmmService,
	ITierInfo,
	PLATFORM_LIST,
} from '../../services/api';

interface IPublicOverview {
	site: {
		name: string;
		tagline: string;
		hero_badge: string;
		hero_title: string;
		hero_highlight: string;
		hero_description: string;
		footer_text: string;
		provider_mode: string;
		support_zalo: string;
		support_telegram: string;
		support_facebook: string;
		support_hotline: string;
		support_hours: string;
	};
	stats: {
		services: number;
		resource_products?: number;
		resource_stock?: number;
		orders: number;
		users: number;
		uptime: string;
	};
	tiers: ITierInfo[];
	platforms: { platform: string; service_count: number; min_rate: number }[];
}

const DEMO_TESTIMONIALS = [
	{
		name: 'Nguyễn Minh Quân',
		role: 'Chủ shop TikTok Shop (Hà Nội)',
		avatar: 'MQ',
		quote: 'Từ ngày dùng S88 Social Media mình vừa kéo mắt livestream, view video vừa mua luôn tài nguyên kênh & proxy tại một chỗ. Nạp VietQR cực tiện, lên đơn 30 giây là chạy.',
	},
	{
		name: 'Trần Thảo Vy',
		role: 'Founder Agency Truyền Thông (TP.HCM)',
		avatar: 'TV',
		quote: 'Điểm cộng lớn nhất của S88 Social Media là giao diện hiện đại, xem trên điện thoại cực mượt, quản lý hàng chục đơn khách mỗi ngày rõ ràng tiến độ và có nút bảo hành 1 chạm.',
	},
	{
		name: 'Lê Hoàng Nam',
		role: 'Creator & Kinh doanh Online (Đà Nẵng)',
		avatar: 'HN',
		quote: 'Giá sỉ rất cạnh tranh vì hệ thống tối ưu nhiều nguồn server. Gói nào có bảo hành ghi chú minh bạch, đội ngũ hỗ trợ Zalo phản hồi nhanh ngay cả buổi tối.',
	},
];

const FAQ_ITEMS = [
	{
		q: 'Đặt dịch vụ tăng tương tác tại S88 Social Media có cần cung cấp mật khẩu tài khoản không?',
		a: 'Tuyệt đối KHÔNG. Bạn chỉ cần dán đường dẫn (Link) bài viết, video hoặc trang cá nhân ở chế độ Công khai (Public). S88 Social Media không bao giờ yêu cầu mật khẩu tài khoản mạng xã hội của bạn.',
	},
	{
		q: 'Nạp tiền qua mã VietQR mất bao lâu để được cộng vào ví?',
		a: 'Bạn chỉ cần quét mã VietQR trên trang Nạp tiền (đã tự động điền sẵn số tiền và nội dung chuyển khoản riêng). Hệ thống và quản trị viên xác nhận cực nhanh chỉ trong vài phút (hỗ trợ 08:00 – 24:00 hằng ngày).',
	},
	{
		q: 'Chính sách Bảo hành (Refill) cho các gói dịch vụ hoạt động thế nào?',
		a: 'Mọi gói có gắn nhãn màu xanh "Có bảo hành" đều được trang bị nút Bảo hành (Refill) ngay trong Lịch sử đơn hàng. Nếu tương tác tụt trong thời hạn bảo hành, bạn chỉ cần bấm Refill hoặc gửi mã đơn qua mục Hỗ trợ.',
	},
	{
		q: 'Mua Tài Nguyên Số (Tài khoản, Fanpage, Proxy, Công cụ AI...) nhận hàng ra sao?',
		a: 'Hệ thống giao hàng tự động 100% ngay sau khi thanh toán: toàn bộ dữ liệu bàn giao hiển thị tức thì kèm nút Sao chép 1 chạm và Tải file .TXT, đồng thời lưu vĩnh viễn trong mục Tài nguyên đã mua.',
	},
	{
		q: 'S88 Social Media có ưu đãi giá sỉ cho CTV, Đại lý và Agency không?',
		a: 'Có! Hệ thống tự động nâng cấp bậc theo tổng tiền nạp tích lũy: Cộng tác viên (-3%), Đại lý (-6%) và Nhà phân phối (-10%) áp dụng giảm giá tự động cho mọi đơn hàng & kho tài nguyên.',
	},
];

const LandingPage = () => {
	const { darkModeStatus, setDarkModeStatus } = useDarkMode();
	const { isAuthenticated, isAdmin } = useContext(AuthContext);
	const navigate = useNavigate();

	const [overview, setOverview] = useState<IPublicOverview | null>(null);
	const [services, setServices] = useState<ISmmService[]>([]);
	const [resources, setResources] = useState<IResourceProduct[]>([]);
	const [loading, setLoading] = useState<boolean>(true);

	// Navbar & Promo state
	const [showPromoBar, setShowPromoBar] = useState<boolean>(true);
	const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

	// Filters
	const [selectedPlatform, setSelectedPlatform] = useState<string>('all');
	const [selectedResCategory, setSelectedResCategory] = useState<string>('all');
	const [search, setSearch] = useState<string>('');
	const [refillOnly, setRefillOnly] = useState<boolean>(false);
	const [openFaqIdx, setOpenFaqIdx] = useState<number>(0);

	// Hero Quick Cost Estimator
	const [calcQty, setCalcQty] = useState<number>(1000);
	const [calcServiceId, setCalcServiceId] = useState<number>(0);

	useEffect(() => {
		let mounted = true;
		Promise.all([
			apiRequest<IPublicOverview>('/api/public/overview'),
			apiRequest<{ services: ISmmService[] }>('/api/services'),
			apiRequest<{ products: IResourceProduct[] }>('/api/resources/products'),
		])
			.then(([ov, svcRes, resProds]) => {
				if (!mounted) return;
				setOverview(ov);
				setServices(svcRes.services || []);
				setResources(resProds.products || []);
				if (svcRes.services && svcRes.services.length > 0) {
					setCalcServiceId(svcRes.services[0].id);
				}
			})
			.catch(() => {})
			.finally(() => {
				if (mounted) setLoading(false);
			});
		return () => {
			mounted = false;
		};
	}, []);

	const resourceCategories = useMemo(() => {
		const set = new Set<string>();
		resources.forEach((r) => set.add(r.category));
		return Array.from(set);
	}, [resources]);

	const filteredResources = useMemo(() => {
		if (selectedResCategory === 'all') return resources.slice(0, 6);
		return resources.filter((r) => r.category === selectedResCategory).slice(0, 6);
	}, [resources, selectedResCategory]);

	const filteredServices = useMemo(() => {
		const q = search.trim().toLowerCase();
		return services.filter((s) => {
			if (selectedPlatform !== 'all' && s.platform !== selectedPlatform) return false;
			if (refillOnly && !s.refill) return false;
			if (
				q &&
				!s.name.toLowerCase().includes(q) &&
				!s.category.toLowerCase().includes(q) &&
				!s.provider_service_id.toLowerCase().includes(q)
			) {
				return false;
			}
			return true;
		});
	}, [services, selectedPlatform, search, refillOnly]);

	const selectedCalcService = useMemo(
		() => services.find((s) => s.id === calcServiceId) || services[0] || null,
		[services, calcServiceId],
	);

	const estimatedCost = selectedCalcService
		? Math.round((selectedCalcService.effective_rate * Math.max(0, calcQty)) / 1000)
		: 0;

	const brandName = overview?.site.name || 'S88 Social Media';

	return (
		<PageWrapper
			isProtected={false}
			title='Hệ sinh thái Tăng Tương Tác MXH & Kho Tài Nguyên Số'>
			{/* Top Promo Announcement Ribbon */}
			{showPromoBar && (
				<div
					className='s88-promo-bar py-2 px-3'
					style={{ marginLeft: '-13px', marginRight: '-13px' }}>
					<div className='container d-flex align-items-center justify-content-between gap-2'>
						<div className='d-flex align-items-center gap-2 mx-auto text-center fw-semibold'>
							<Icon icon='Campaign' size='sm' />
							<span>
								<strong>{brandName}</strong> — Tự động 24/7 • Nạp VietQR nhanh chóng
								• Chiết khấu đại lý lên tới 10%
							</span>
						</div>
						<button
							type='button'
							className='btn btn-sm p-0 text-white opacity-75'
							aria-label='Đóng thông báo'
							onClick={() => setShowPromoBar(false)}>
							<Icon icon='Cancel' />
						</button>
					</div>
				</div>
			)}

			{/* Sticky Glassmorphic Responsive Navbar */}
			<nav
				className={classNames('sticky-top border-bottom py-2 py-md-3 s88-glass-nav', {
					'bg-white bg-opacity-90': !darkModeStatus,
					'bg-dark bg-opacity-90 border-secondary': darkModeStatus,
				})}
				style={{ marginLeft: '-13px', marginRight: '-13px' }}>
				<div className='container'>
					<div className='d-flex align-items-center justify-content-between gap-2'>
						<div
							role='presentation'
							className='cursor-pointer d-flex align-items-center'
							onClick={() => navigate('/')}>
							<Logo height={34} />
						</div>

						{/* Desktop Nav Links */}
						<div className='d-none d-lg-flex align-items-center gap-4 fw-semibold small'>
							<a href='#how-it-works' className='text-decoration-none text-reset'>
								Quy trình
							</a>
							<a href='#resources' className='text-decoration-none text-reset'>
								Kho Tài Nguyên
							</a>
							<a href='#pricing' className='text-decoration-none text-reset'>
								Bảng giá MXH
							</a>
							<a href='#testimonials' className='text-decoration-none text-reset'>
								Đánh giá
							</a>
							<a href='#faq' className='text-decoration-none text-reset'>
								Hỏi đáp (FAQ)
							</a>
							{/* [TẠM ẨN - Mở comment khi muốn hiện lại mục Cấp bậc & API V2]
							<a href='#tiers' className='text-decoration-none text-reset'>Cấp bậc đại lý</a>
							<a href='#api-section' className='text-decoration-none text-reset'>API V2</a>
							*/}
						</div>

						<div className='d-flex align-items-center gap-2'>
							<Button
								color={darkModeStatus ? 'dark' : 'light'}
								size='sm'
								icon={darkModeStatus ? 'DarkMode' : 'LightMode'}
								onClick={() => setDarkModeStatus(!darkModeStatus)}
								aria-label='Đổi chế độ Sáng/Tối'
							/>
							{isAuthenticated ? (
								<>
									{isAdmin && (
										<Button
											color='warning'
											isLight
											size='sm'
											icon='AdminPanelSettings'
											className='d-none d-sm-inline-flex'
											onClick={() => navigate('/admin')}>
											Admin
										</Button>
									)}
									<Button
										color='primary'
										size='sm'
										icon='Dashboard'
										onClick={() => navigate('/dashboard')}>
										Bảng điều khiển
									</Button>
								</>
							) : (
								<>
									<Button
										color='primary'
										isLight
										size='sm'
										icon='Login'
										className='d-none d-sm-inline-flex'
										onClick={() => navigate('/auth-pages/login')}>
										Đăng nhập
									</Button>
									<Button
										color='primary'
										size='sm'
										icon='PersonAdd'
										onClick={() => navigate('/auth-pages/sign-up')}>
										Đăng ký
									</Button>
								</>
							)}
							{/* Mobile Menu Toggle */}
							<Button
								color={darkModeStatus ? 'dark' : 'light'}
								size='sm'
								icon={mobileMenuOpen ? 'Cancel' : 'ListAlt'}
								className='d-lg-none'
								aria-label='Mở menu di động'
								onClick={() => setMobileMenuOpen((v) => !v)}
							/>
						</div>
					</div>

					{/* Mobile Collapse Navigation Drawer */}
					{mobileMenuOpen && (
						<div className='d-lg-none pt-3 pb-2 mt-2 border-top d-flex flex-column gap-2'>
							{[
								{ href: '#how-it-works', label: 'Quy trình 30 giây' },
								{ href: '#resources', label: 'Kho Tài Nguyên Số' },
								{ href: '#pricing', label: 'Bảng giá Dịch vụ MXH' },
								{ href: '#testimonials', label: 'Đánh giá khách hàng' },
								{ href: '#faq', label: 'Câu hỏi thường gặp (FAQ)' },
							].map((item) => (
								<a
									key={item.href}
									href={item.href}
									className='text-decoration-none text-reset fw-semibold py-1 px-2 rounded-2'
									onClick={() => setMobileMenuOpen(false)}>
									{item.label}
								</a>
							))}
							{!isAuthenticated && (
								<div className='d-flex gap-2 pt-2'>
									<Button
										color='primary'
										isLight
										className='flex-grow-1'
										icon='Login'
										onClick={() => navigate('/auth-pages/login')}>
										Đăng nhập
									</Button>
									<Button
										color='primary'
										className='flex-grow-1'
										icon='PersonAdd'
										onClick={() => navigate('/auth-pages/sign-up')}>
										Đăng ký ngay
									</Button>
								</div>
							)}
						</div>
					)}
				</div>
			</nav>

			{/* Hero Section with Mesh Gradient Backdrop */}
			<section
				className='s88-hero-bg py-4 py-lg-5'
				style={{ marginLeft: '-13px', marginRight: '-13px' }}>
				<div className='container py-3 py-lg-4'>
					<div className='row align-items-center g-4 g-lg-5'>
						<div className='col-lg-7'>
							<div className='d-inline-flex align-items-center gap-2 badge bg-l10-primary text-primary px-3 py-2 rounded-pill fw-semibold mb-3'>
								<span className='s88-pulse-dot' />
								<span className='text-wrap text-start'>
									{overview?.site.hero_badge ||
										'Hệ thống hoạt động 24/7 • Đa Nguồn API Giá Sỉ • Nạp tiền VietQR tức thì'}
								</span>
							</div>

							<h1 className='display-4 fw-bold lh-sm mb-3 s88-hero-title'>
								{overview?.site.hero_title || 'Bùng Nổ Tương Tác cùng'}{' '}
								<span className='s88-gradient-text'>
									{overview?.site.hero_highlight || 'S88 Social Media'}
								</span>
							</h1>

							<p className='lead text-muted mb-4 fs-6 fs-md-5'>
								{overview?.site.hero_description ||
									'Nền tảng S88 Social Media giúp chủ shop, creator và agency tăng Like, Follow, View, Mắt Livestream trên Facebook, TikTok, Instagram, YouTube, Telegram, Shopee và mua Kho Tài Nguyên Số tự động chỉ trong 30 giây.'}
							</p>

							<div className='d-flex flex-wrap gap-2 gap-sm-3 mb-4'>
								<Button
									color='primary'
									size='lg'
									icon='AddShoppingCart'
									className='px-4 py-3 fw-bold shadow'
									onClick={() =>
										navigate(
											isAuthenticated ? '/new-order' : '/auth-pages/sign-up',
										)
									}>
									{isAuthenticated ? 'Tạo đơn MXH ngay' : 'Bắt đầu miễn phí'}
								</Button>
								<Button
									color='info'
									isLight
									size='lg'
									icon='Storefront'
									tag='a'
									href='#resources'
									className='px-4 py-3 fw-bold'>
									Kho Tài Nguyên Số
								</Button>
							</div>

							{/* Horizontal Scroll Platform Chips */}
							<div className='s88-scroll-x mb-4'>
								{PLATFORM_LIST.filter((p) => p.key !== 'all').map((p) => (
									<span
										key={p.key}
										role='presentation'
										onClick={() => {
											setSelectedPlatform(p.key);
											document.getElementById('pricing')?.scrollIntoView({
												behavior: 'smooth',
											});
										}}
										className={classNames(
											'badge rounded-pill px-3 py-2 cursor-pointer d-inline-flex align-items-center',
											{
												'bg-white text-dark border shadow-sm':
													!darkModeStatus,
												'bg-dark text-light border border-secondary':
													darkModeStatus,
											},
										)}>
										<Icon
											icon={p.icon}
											size='sm'
											color={p.color}
											className='me-1'
										/>
										{p.label}
									</span>
								))}
							</div>

							{/* Live Trust Stats Grid */}
							<div className='row g-2 g-sm-3 pt-1'>
								<div className='col-6 col-sm-3'>
									<div
										className={classNames('p-3 rounded-3 border', {
											'bg-white bg-opacity-75': !darkModeStatus,
											'bg-dark border-secondary': darkModeStatus,
										})}>
										<div className='h4 fw-bold text-primary mb-0'>
											{formatNumber(overview?.stats.orders || 12484)}+
										</div>
										<div className='small text-muted'>Đơn đã xử lý</div>
									</div>
								</div>
								<div className='col-6 col-sm-3'>
									<div
										className={classNames('p-3 rounded-3 border', {
											'bg-white bg-opacity-75': !darkModeStatus,
											'bg-dark border-secondary': darkModeStatus,
										})}>
										<div className='h4 fw-bold text-success mb-0'>
											{overview?.stats.services || services.length || 25}+
										</div>
										<div className='small text-muted'>Server MXH</div>
									</div>
								</div>
								<div className='col-6 col-sm-3'>
									<div
										className={classNames('p-3 rounded-3 border', {
											'bg-white bg-opacity-75': !darkModeStatus,
											'bg-dark border-secondary': darkModeStatus,
										})}>
										<div className='h4 fw-bold text-info mb-0'>
											{formatNumber(overview?.stats.resource_stock || 138)}+
										</div>
										<div className='small text-muted'>Kho sẵn bán</div>
									</div>
								</div>
								<div className='col-6 col-sm-3'>
									<div
										className={classNames('p-3 rounded-3 border', {
											'bg-white bg-opacity-75': !darkModeStatus,
											'bg-dark border-secondary': darkModeStatus,
										})}>
										<div className='h4 fw-bold text-warning mb-0'>
											{overview?.stats.uptime || '99.9%'}
										</div>
										<div className='small text-muted'>Ổn định 24/7</div>
									</div>
								</div>
							</div>
						</div>

						{/* Right Interactive Quick Cost Estimator */}
						<div className='col-lg-5'>
							<Card shadow='lg' className='border-0 mb-0 s88-card-hover'>
								<CardHeader borderSize={1}>
									<CardLabel icon='Speed' iconColor='primary'>
										<CardTitle>Ước tính chi phí tức thì</CardTitle>
									</CardLabel>
									<span className='badge bg-l10-success text-success'>
										Giá sỉ
									</span>
								</CardHeader>
								<CardBody>
									<div className='mb-3'>
										<label
											htmlFor='hero-calc-service'
											className='form-label fw-semibold small'>
											Chọn dịch vụ muốn tham khảo
										</label>
										<select
											id='hero-calc-service'
											className='form-select'
											value={selectedCalcService?.id || ''}
											onChange={(e) =>
												setCalcServiceId(Number(e.target.value))
											}>
											{services.map((s) => (
												<option key={s.id} value={s.id}>
													[#{s.provider_service_id}] {s.name} (
													{formatVnd(s.effective_rate)}/1k)
												</option>
											))}
										</select>
									</div>

									<div className='mb-3'>
										<label
											htmlFor='hero-calc-qty'
											className='form-label fw-semibold small'>
											Số lượng dự kiến
										</label>
										<Input
											id='hero-calc-qty'
											type='number'
											min={selectedCalcService?.min_qty || 10}
											max={selectedCalcService?.max_qty || 1000000}
											value={calcQty}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setCalcQty(Number(e.target.value))
											}
										/>
										<div className='d-flex gap-2 mt-2 flex-wrap'>
											{[500, 1000, 5000, 10000].map((preset) => (
												<Button
													key={preset}
													size='sm'
													color='primary'
													isLight={calcQty !== preset}
													onClick={() => setCalcQty(preset)}>
													{formatNumber(preset)}
												</Button>
											))}
										</div>
									</div>

									<div
										className={classNames('p-3 rounded-3 mb-3', {
											'bg-l10-primary': !darkModeStatus,
											'bg-lo10-primary': darkModeStatus,
										})}>
										<div className='d-flex justify-content-between align-items-center mb-1 small'>
											<span className='text-muted'>Đơn giá niêm yết:</span>
											<span className='fw-semibold'>
												{formatVnd(
													selectedCalcService?.effective_rate || 0,
												)}{' '}
												/ 1.000{' '}
												<span className='text-muted'>
													(≈{' '}
													{formatPerUnitVnd(
														selectedCalcService?.effective_rate,
													)}{' '}
													/ lượt)
												</span>
											</span>
										</div>
										<div className='d-flex justify-content-between align-items-center'>
											<span className='fw-bold'>Tổng chi phí ước tính:</span>
											<span className='h4 fw-bold text-primary mb-0'>
												{formatVnd(estimatedCost)}
											</span>
										</div>
									</div>

									<Button
										color='primary'
										className='w-100 py-3 fw-bold'
										icon='ArrowForward'
										onClick={() =>
											navigate(
												isAuthenticated
													? `/new-order?service=${
															selectedCalcService?.id || ''
													  }`
													: '/auth-pages/login',
											)
										}>
										Đặt ngay gói này
									</Button>
									<div className='text-center small text-muted mt-3'>
										Demo nhanh: <strong>demo / demo123</strong> • Quản trị:{' '}
										<strong>admin / admin123</strong>
									</div>
								</CardBody>
							</Card>
						</div>
					</div>
				</div>
			</section>

			{/* 4-Step How It Works Section */}
			<section id='how-it-works' className='py-5'>
				<div className='container'>
					<div className='text-center mb-4 mb-md-5'>
						<span className='badge bg-l10-primary text-primary px-3 py-2 rounded-pill fw-semibold mb-2'>
							ĐƠN GIẢN – NHANH CHÓNG – TỰ ĐỘNG
						</span>
						<h2 className='fw-bold mb-2'>Bắt đầu cùng {brandName} chỉ trong 30 giây</h2>
						<p className='text-muted mb-0'>
							Tối ưu thao tác trên cả máy tính lẫn điện thoại, không cần kỹ thuật phức
							tạp.
						</p>
					</div>

					<div className='row g-3 g-md-4'>
						{[
							{
								step: '01',
								title: 'Tạo tài khoản miễn phí',
								desc: 'Đăng ký nhanh trong 15 giây, không cần cung cấp mật khẩu mạng xã hội cá nhân.',
							},
							{
								step: '02',
								title: 'Nạp tiền quét mã VietQR',
								desc: 'Quét mã QR động từ mọi App Ngân hàng, tự động điền sẵn số tiền & nội dung nạp.',
							},
							{
								step: '03',
								title: 'Chọn dịch vụ / Tài nguyên',
								desc: 'Đặt đơn tăng tương tác MXH hoặc mua tài nguyên số (Via, Kênh, Proxy, AI...) giao ngay.',
							},
							{
								step: '04',
								title: 'Theo dõi & Bảo hành 1 chạm',
								desc: 'Xem tiến độ trực tiếp theo thời gian thực, tải file .TXT và bấm Refill khi cần bảo hành.',
							},
						].map((item) => (
							<div className='col-sm-6 col-xl-3' key={item.step}>
								<Card stretch className='border-0 shadow-sm mb-0 s88-card-hover'>
									<CardBody className='p-4'>
										<div className='s88-step-num mb-3'>{item.step}</div>
										<h5 className='fw-bold mb-2'>{item.title}</h5>
										<p className='small text-muted mb-0'>{item.desc}</p>
									</CardBody>
								</Card>
							</div>
						))}
					</div>
				</div>
			</section>

			{/* Public Digital Resource Store Showcase with Category Filter */}
			<section id='resources' className='py-5'>
				<div className='container'>
					<div className='d-flex flex-wrap justify-content-between align-items-end gap-3 mb-4'>
						<div>
							<span className='badge bg-l10-info text-info px-3 py-2 rounded-pill fw-semibold mb-2'>
								GIAO HÀNG TỰ ĐỘNG 24/7
							</span>
							<h2 className='fw-bold mb-1'>Kho Tài Nguyên Số Sẵn Hàng</h2>
							<p className='text-muted mb-0'>
								Tài khoản MXH, Fanpage, Kênh TikTok, Proxy IPv4/IPv6, Công cụ AI &
								Email cổ — thanh toán xong nhận dữ liệu và tải <code>.TXT</code>{' '}
								ngay.
							</p>
						</div>
						<Button
							color='primary'
							icon='Storefront'
							onClick={() =>
								navigate(isAuthenticated ? '/resources' : '/auth-pages/login')
							}>
							Mở toàn bộ Kho ({resources.length})
						</Button>
					</div>

					{/* Category Filter Pills */}
					<div className='s88-scroll-x mb-4'>
						<Button
							size='sm'
							color={selectedResCategory === 'all' ? 'primary' : 'light'}
							isLight={selectedResCategory !== 'all'}
							onClick={() => setSelectedResCategory('all')}>
							Tất cả danh mục
						</Button>
						{resourceCategories.map((cat) => (
							<Button
								key={cat}
								size='sm'
								color={selectedResCategory === cat ? 'primary' : 'light'}
								isLight={selectedResCategory !== cat}
								onClick={() => setSelectedResCategory(cat)}>
								{cat}
							</Button>
						))}
					</div>

					<div className='row g-3 g-md-4'>
						{filteredResources.map((r) => (
							<div className='col-md-6 col-xl-4' key={r.id}>
								<Card stretch className='border-0 shadow-sm mb-0 s88-card-hover'>
									<CardBody className='d-flex flex-column justify-content-between'>
										<div>
											<div className='d-flex justify-content-between align-items-center gap-2 mb-2'>
												<span className='badge bg-l10-primary text-primary text-truncate'>
													{r.category}
												</span>
												<span
													className={`badge flex-shrink-0 ${
														(r.stock_count || 0) > 0
															? 'bg-l10-success text-success'
															: 'bg-l10-danger text-danger'
													}`}>
													Còn {formatNumber(r.stock_count)}
												</span>
											</div>
											<h5 className='fw-bold mb-2'>{r.name}</h5>
											<p className='small text-muted mb-2'>{r.description}</p>
											<div className='small text-success fw-semibold mb-3'>
												✓ {r.warranty}
											</div>
										</div>
										<div className='d-flex justify-content-between align-items-center pt-3 border-top'>
											<div>
												<div className='h4 fw-bold text-primary mb-0'>
													{formatVnd(r.effective_price || r.price)}
												</div>
												<div className='small text-muted'>
													Đã bán {formatNumber(r.sold_count)} •{' '}
													{r.country}
												</div>
											</div>
											<Button
												size='sm'
												color='primary'
												isLight
												icon='ShoppingCart'
												onClick={() =>
													navigate(
														isAuthenticated
															? '/resources'
															: '/auth-pages/login',
													)
												}>
												Mua ngay
											</Button>
										</div>
									</CardBody>
								</Card>
							</div>
						))}
					</div>
				</div>
			</section>

			{/* Public SMM Services Pricing Table (Desktop Table + Mobile Cards) */}
			<section id='pricing' className='py-5'>
				<div className='container'>
					<Card className='border-0 shadow'>
						<CardHeader borderSize={1}>
							<CardLabel icon='ListAlt' iconColor='primary'>
								<CardTitle>Bảng giá Dịch vụ MXH công khai</CardTitle>
							</CardLabel>
							<div className='d-flex align-items-center gap-2 flex-wrap w-100 w-md-auto'>
								<Input
									placeholder='Tìm gói dịch vụ, ID...'
									value={search}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setSearch(e.target.value)
									}
									style={{ minWidth: 200, flex: 1 }}
								/>
								<Button
									color='success'
									isLight={!refillOnly}
									size='sm'
									icon='Verified'
									onClick={() => setRefillOnly(!refillOnly)}>
									Có bảo hành
								</Button>
							</div>
						</CardHeader>
						<CardBody>
							{/* Horizontal Scroll Platform Pills */}
							<div className='s88-scroll-x mb-4'>
								{PLATFORM_LIST.map((p) => (
									<Button
										key={p.key}
										size='sm'
										color={selectedPlatform === p.key ? 'primary' : 'light'}
										isLight={selectedPlatform !== p.key}
										icon={p.icon}
										onClick={() => setSelectedPlatform(p.key)}>
										{p.label}
									</Button>
								))}
							</div>

							{loading ? (
								<div className='text-center py-5'>
									<Spinner color='primary' />
								</div>
							) : filteredServices.length === 0 ? (
								<div className='text-center py-5 text-muted'>
									Không tìm thấy dịch vụ phù hợp với bộ lọc hiện tại.
								</div>
							) : (
								<>
									{/* Desktop Table View */}
									<div className='table-responsive d-none d-md-block'>
										<table className='table table-modern table-hover align-middle mb-0'>
											<thead>
												<tr>
													<th>ID</th>
													<th>Nền tảng / Dịch vụ</th>
													<th>Giá niêm yết</th>
													<th>Min – Max</th>
													<th>Thời gian TB</th>
													<th>Bảo hành</th>
													<th className='text-end'>Thao tác</th>
												</tr>
											</thead>
											<tbody>
												{filteredServices.map((s) => {
													const pm = getPlatformMeta(s.platform);
													return (
														<tr key={s.id}>
															<td>
																<span className='badge bg-l10-primary text-primary fw-bold'>
																	#{s.provider_service_id}
																</span>
															</td>
															<td>
																<div className='d-flex align-items-center gap-2'>
																	<Icon
																		icon={pm.icon}
																		color={pm.color}
																		size='lg'
																	/>
																	<div>
																		<div className='fw-semibold'>
																			{s.name}
																		</div>
																		<div className='small text-muted'>
																			{s.category}
																		</div>
																	</div>
																</div>
															</td>
															<td>
																<div className='fw-bold text-primary'>
																	{formatVnd(s.effective_rate)} /
																	1k
																</div>
																<div className='small text-muted'>
																	≈{' '}
																	{formatPerUnitVnd(
																		s.effective_rate,
																	)}{' '}
																	/ lượt
																</div>
															</td>
															<td className='small text-muted'>
																{formatNumber(s.min_qty)} –{' '}
																{formatNumber(s.max_qty)}
															</td>
															<td className='small'>
																{s.average_time || '15 - 60 phút'}
															</td>
															<td>
																{s.refill ? (
																	<span className='badge bg-l10-success text-success'>
																		Có bảo hành
																	</span>
																) : (
																	<span className='badge bg-l10-light text-muted'>
																		Không BH
																	</span>
																)}
															</td>
															<td className='text-end'>
																<Button
																	size='sm'
																	color='primary'
																	isLight
																	icon='ShoppingCart'
																	onClick={() =>
																		navigate(
																			isAuthenticated
																				? `/new-order?service=${s.id}`
																				: '/auth-pages/login',
																		)
																	}>
																	Đặt ngay
																</Button>
															</td>
														</tr>
													);
												})}
											</tbody>
										</table>
									</div>

									{/* Mobile Responsive Card View */}
									<div className='d-md-none d-flex flex-column gap-3'>
										{filteredServices.map((s) => {
											const pm = getPlatformMeta(s.platform);
											return (
												<div
													key={s.id}
													className={classNames('p-3 rounded-3 border', {
														'bg-light': !darkModeStatus,
														'bg-dark border-secondary': darkModeStatus,
													})}>
													<div className='d-flex justify-content-between align-items-center mb-2'>
														<span className='badge bg-l10-primary text-primary fw-bold d-inline-flex align-items-center gap-1'>
															<Icon
																icon={pm.icon}
																size='sm'
																color={pm.color}
															/>
															#{s.provider_service_id}
														</span>
														{s.refill ? (
															<span className='badge bg-l10-success text-success'>
																Có bảo hành
															</span>
														) : (
															<span className='badge bg-l10-light text-muted'>
																Không BH
															</span>
														)}
													</div>
													<div className='fw-bold small mb-1'>
														{s.name}
													</div>
													<div className='small text-muted mb-2'>
														Min {formatNumber(s.min_qty)} – Max{' '}
														{formatNumber(s.max_qty)} • TB:{' '}
														{s.average_time}
													</div>
													<div className='d-flex justify-content-between align-items-center pt-2 border-top'>
														<div>
															<div className='fw-bold text-primary'>
																{formatVnd(s.effective_rate)} /
																1.000
															</div>
															<div className='small text-muted'>
																≈{' '}
																{formatPerUnitVnd(s.effective_rate)}{' '}
																/ lượt
															</div>
														</div>
														<Button
															size='sm'
															color='primary'
															icon='ShoppingCart'
															onClick={() =>
																navigate(
																	isAuthenticated
																		? `/new-order?service=${s.id}`
																		: '/auth-pages/login',
																)
															}>
															Đặt ngay
														</Button>
													</div>
												</div>
											);
										})}
									</div>
								</>
							)}
						</CardBody>
					</Card>
				</div>
			</section>

			{/* Brand Showcase & Customer Testimonials (S88 Social Media) */}
			<section id='testimonials' className='py-5'>
				<div className='container'>
					<div className='text-center mb-4 mb-md-5'>
						<span className='badge bg-l10-warning text-warning px-3 py-2 rounded-pill fw-semibold mb-2'>
							THƯƠNG HIỆU UY TÍN — {brandName.toUpperCase()}
						</span>
						<h2 className='fw-bold mb-2'>Khách hàng & Agency nói gì về {brandName}?</h2>
						<p className='text-muted mb-0'>
							Được tin dùng bởi hàng nghìn chủ shop bán hàng online, creator và đơn vị
							truyền thông.
						</p>
					</div>

					<div className='row g-4'>
						{DEMO_TESTIMONIALS.map((item) => (
							<div className='col-lg-4' key={item.name}>
								<Card stretch className='border-0 shadow-sm mb-0 s88-card-hover'>
									<CardBody className='p-4 d-flex flex-column justify-content-between'>
										<div>
											<div className='text-warning mb-2 d-flex gap-1'>
												{[1, 2, 3, 4, 5].map((star) => (
													<Icon
														key={star}
														icon='Star'
														size='sm'
														color='warning'
													/>
												))}
											</div>
											<p className='text-muted mb-4'>“{item.quote}”</p>
										</div>
										<div className='d-flex align-items-center gap-3 pt-3 border-top'>
											<div
												className='rounded-circle d-flex align-items-center justify-content-center fw-bold text-white flex-shrink-0'
												style={{
													width: 44,
													height: 44,
													background:
														'linear-gradient(135deg, #6c5dd3 0%, #4d69fa 100%)',
												}}>
												{item.avatar}
											</div>
											<div>
												<div className='fw-bold'>{item.name}</div>
												<div className='small text-muted'>{item.role}</div>
											</div>
										</div>
									</CardBody>
								</Card>
							</div>
						))}
					</div>
				</div>
			</section>

			{/* Interactive FAQ Accordion */}
			<section id='faq' className='py-5'>
				<div className='container'>
					<div className='row justify-content-center'>
						<div className='col-lg-9'>
							<div className='text-center mb-4'>
								<h2 className='fw-bold mb-2'>Câu hỏi thường gặp (FAQ)</h2>
								<p className='text-muted mb-0'>
									Giải đáp nhanh các thắc mắc về đặt đơn, bảo hành, nạp VietQR và
									Kho Tài Nguyên.
								</p>
							</div>
							<div className='d-flex flex-column gap-3'>
								{FAQ_ITEMS.map((item, idx) => {
									const isOpen = openFaqIdx === idx;
									return (
										<Card key={item.q} className='border-0 shadow-sm mb-0'>
											<CardBody className='p-3 p-md-4'>
												<div
													role='presentation'
													className='d-flex justify-content-between align-items-center gap-3 cursor-pointer'
													onClick={() =>
														setOpenFaqIdx(isOpen ? -1 : idx)
													}>
													<h6 className='fw-bold mb-0'>{item.q}</h6>
													<Icon
														icon={isOpen ? 'CheckCircle' : 'Add'}
														color={isOpen ? 'primary' : 'info'}
														size='lg'
													/>
												</div>
												{isOpen && (
													<div className='text-muted small pt-3 mt-3 border-top'>
														{item.a}
													</div>
												)}
											</CardBody>
										</Card>
									);
								})}
							</div>
						</div>
					</div>
				</div>
			</section>

			{/* Full-Width S88 Social Media Brand CTA Banner */}
			<section className='py-4'>
				<div className='container'>
					<div className='s88-gradient-banner rounded-3 p-4 p-md-5 text-center shadow-lg'>
						<h2 className='fw-bold text-white mb-2'>
							Sẵn sàng bứt phá tương tác cùng {brandName}?
						</h2>
						<p
							className='text-white text-opacity-75 mb-4 mx-auto'
							style={{ maxWidth: 640 }}>
							Tạo tài khoản miễn phí ngay hôm nay để trải nghiệm nền tảng tăng tương
							tác MXH đa nguồn giá sỉ & Kho Tài Nguyên Số giao tự động 24/7.
						</p>
						<div className='d-flex justify-content-center gap-3 flex-wrap'>
							<Button
								color='light'
								size='lg'
								icon='PersonAdd'
								className='fw-bold px-4'
								onClick={() =>
									navigate(isAuthenticated ? '/dashboard' : '/auth-pages/sign-up')
								}>
								{isAuthenticated ? 'Vào bảng điều khiển' : 'Đăng ký miễn phí ngay'}
							</Button>
							<Button
								color='dark'
								size='lg'
								icon='Login'
								className='fw-bold px-4'
								onClick={() =>
									navigate(isAuthenticated ? '/new-order' : '/auth-pages/login')
								}>
								{isAuthenticated ? 'Đặt đơn ngay' : 'Trải nghiệm tài khoản Demo'}
							</Button>
						</div>
					</div>
				</div>
			</section>

			{/* [TẠM ẨN - KHỐI CẤP BẬC ĐẠI LÝ & KẾT NỐI API V2 TRÊN LANDING PAGE]
			 * Giữ nguyên cấu trúc tham khảo, mở comment khi cần bật lại trên Landing Page:
			 * <section id='tiers' ...> ... overview?.tiers ... </section>
			 * <div id='api-section' ...> ... /api-docs ... </div>
			 */}

			{/* Multi-Column Brand Footer */}
			<footer className='py-5 border-top mt-5'>
				<div className='container'>
					<div className='row g-4 mb-4'>
						<div className='col-lg-5'>
							<Logo height={34} />
							<p className='small text-muted mt-3 mb-2'>
								{overview?.site.footer_text ||
									'S88 Social Media — Hệ sinh thái Dịch vụ Mạng Xã Hội & Kho Tài Nguyên Số tự động 24/7.'}
							</p>
							<div className='small text-muted'>
								Giờ làm việc:{' '}
								<strong>
									{overview?.site.support_hours || '08:00 - 24:00 hằng ngày'}
								</strong>
							</div>
						</div>
						<div className='col-6 col-lg-3'>
							<div className='fw-bold mb-2'>Điều hướng nhanh</div>
							<div className='d-flex flex-column gap-2 small'>
								<a href='#resources' className='text-decoration-none text-muted'>
									Kho Tài Nguyên Số
								</a>
								<a href='#pricing' className='text-decoration-none text-muted'>
									Bảng giá Dịch vụ MXH
								</a>
								<a href='#faq' className='text-decoration-none text-muted'>
									Câu hỏi thường gặp
								</a>
								<span
									role='presentation'
									className='text-warning fw-semibold cursor-pointer'
									onClick={() => navigate(isAdmin ? '/admin' : '/admin/login')}>
									Cổng quản trị Admin →
								</span>
							</div>
						</div>
						<div className='col-6 col-lg-4'>
							<div className='fw-bold mb-2'>Liên hệ CSKH 24/7</div>
							<div className='d-flex flex-column gap-2 small'>
								{overview?.site.support_hotline && (
									<div className='text-muted'>
										Hotline:{' '}
										<strong className='text-success'>
											{overview.site.support_hotline}
										</strong>
									</div>
								)}
								<div className='d-flex flex-wrap gap-2 mt-1'>
									{overview?.site.support_zalo && (
										<a
											href={overview.site.support_zalo}
											target='_blank'
											rel='noreferrer'
											className='btn btn-sm btn-light-info'>
											Zalo
										</a>
									)}
									{overview?.site.support_telegram && (
										<a
											href={overview.site.support_telegram}
											target='_blank'
											rel='noreferrer'
											className='btn btn-sm btn-light-primary'>
											Telegram
										</a>
									)}
									{overview?.site.support_facebook && (
										<a
											href={overview.site.support_facebook}
											target='_blank'
											rel='noreferrer'
											className='btn btn-sm btn-light-secondary'>
											Facebook
										</a>
									)}
								</div>
							</div>
						</div>
					</div>
					<div className='border-top pt-3 text-center text-muted small'>
						© {new Date().getFullYear()}{' '}
						<strong className='text-primary'>{brandName}</strong>. All rights reserved.
					</div>
				</div>
			</footer>
		</PageWrapper>
	);
};

export default LandingPage;
