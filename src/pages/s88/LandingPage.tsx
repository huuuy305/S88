import React, { useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import classNames from 'classnames';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import Card, { CardBody } from '../../components/bootstrap/Card';
import Button from '../../components/bootstrap/Button';
import Icon from '../../components/icon/Icon';
import Logo from '../../components/Logo';
import Input from '../../components/bootstrap/forms/Input';
import Spinner from '../../components/bootstrap/Spinner';
import useDarkMode from '../../hooks/useDarkMode';
import AuthContext from '../../contexts/authContext';
import BrandLogo, { inferResourceBrand } from '../../components/s88/BrandLogo';
import { CountryBadge, inferServiceOrigin } from '../../components/s88/CountryFlag';
import {
	apiRequest,
	formatCategoryDisplayName,
	formatNumber,
	formatPerUnitVnd,
	formatServiceDisplayName,
	formatVnd,
	IAnnouncement,
	IDepositBonusPromo,
	IResourceProduct,
	ISmmService,
	ITierInfo,
	PLATFORM_LIST,
} from '../../services/api';
import showNotification from '../../components/extras/showNotification';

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
	promo_bonus?: IDepositBonusPromo;
	announcements?: IAnnouncement[];
}

const DEMO_REVIEWS = [
	{
		name: 'Minh Quân',
		role: 'TikTok Shop • Hà Nội',
		initials: 'MQ',
		quote: 'Lên mắt live & view chỉ 30 giây, giao diện đẹp, xem trên điện thoại cực mượt.',
	},
	{
		name: 'Thảo Vy',
		role: 'Agency Truyền Thông • TP.HCM',
		initials: 'TV',
		quote: 'Giá sỉ đại lý cực cạnh tranh, quản lý đơn khách rõ ràng, bảo hành Refill 1 chạm.',
	},
	{
		name: 'Hoàng Nam',
		role: 'Creator & Shop Online • Đà Nẵng',
		initials: 'HN',
		quote: 'Vừa tăng tương tác MXH vừa mua Via/Proxy tải .TXT ngay trong 1 hệ thống.',
	},
];

const SHORT_FAQS = [
	{
		q: 'Đặt dịch vụ có cần mật khẩu tài khoản không?',
		a: 'Không. Chỉ cần dán link bài viết/video/kênh ở chế độ Công khai (Public), tuyệt đối an toàn.',
	},
	{
		q: 'Nạp tiền VietQR mất bao lâu thì vào ví?',
		a: 'Quét mã QR động tự điền sẵn số tiền & nội dung chuyển khoản, xử lý nhanh chóng 08:00 – 24:00 hằng ngày.',
	},
	{
		q: 'Gói có bảo hành (Refill) hoạt động ra sao?',
		a: 'Mọi gói có nhãn xanh "Có bảo hành" đều tích hợp nút Refill 1 chạm ngay tại trang Lịch sử đơn hàng.',
	},
	{
		q: 'Mua Tài Nguyên Số nhận hàng như thế nào?',
		a: 'Giao tự động ngay lập tức sau khi thanh toán, hỗ trợ Sao chép 1 chạm & tải file .TXT bất cứ lúc nào.',
	},
];

const LandingPage = () => {
	const { darkModeStatus, setDarkModeStatus } = useDarkMode();
	const { isAuthenticated, isAdmin } = useContext(AuthContext);
	const navigate = useNavigate();
	const [searchParams] = useSearchParams();

	useEffect(() => {
		const refCode = (searchParams.get('ref') || '').trim();
		if (refCode) {
			localStorage.setItem('s88_ref_code', refCode);
		}
	}, [searchParams]);

	const [overview, setOverview] = useState<IPublicOverview | null>(null);
	const [services, setServices] = useState<ISmmService[]>([]);
	const [resources, setResources] = useState<IResourceProduct[]>([]);
	const [loading, setLoading] = useState<boolean>(true);
	const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

	// Explorer tabs & filters
	const [catalogTab, setCatalogTab] = useState<'smm' | 'resources'>('smm');
	const [selectedPlatform, setSelectedPlatform] = useState<string>('all');
	const [selectedResCategory, setSelectedResCategory] = useState<string>('all');
	const [search, setSearch] = useState<string>('');
	const [refillOnly, setRefillOnly] = useState<boolean>(false);
	const [showAllServices, setShowAllServices] = useState<boolean>(false);
	const [openFaqIdx, setOpenFaqIdx] = useState<number>(0);
	const [promoBarDismissed, setPromoBarDismissed] = useState<boolean>(
		() => sessionStorage.getItem('s88_landing_promo_closed') === '1',
	);
	const [landingPromoIdx, setLandingPromoIdx] = useState<number>(0);

	// Compact Inline Cost Estimator
	const [calcServiceId, setCalcServiceId] = useState<number>(0);
	const [calcQty, setCalcQty] = useState<number>(1000);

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
		const q = search.trim().toLowerCase();
		return resources.filter((r) => {
			if (selectedResCategory !== 'all' && r.category !== selectedResCategory) return false;
			if (q && !r.name.toLowerCase().includes(q) && !r.category.toLowerCase().includes(q)) {
				return false;
			}
			return true;
		});
	}, [resources, selectedResCategory, search]);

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

	const visibleServices = showAllServices ? filteredServices : filteredServices.slice(0, 8);

	const selectedCalcService = useMemo(
		() => services.find((s) => s.id === calcServiceId) || services[0] || null,
		[services, calcServiceId],
	);

	const estimatedCost = selectedCalcService
		? Math.round((selectedCalcService.effective_rate * Math.max(0, calcQty)) / 1000)
		: 0;

	const brandName = overview?.site.name || 'S88 Social Media';
	const publicBase = process.env.PUBLIC_URL || '';
	const homeAnnouncements = useMemo(
		() => (overview?.announcements || []).filter((a) => Number(a.show_on_home ?? 1) === 1),
		[overview?.announcements],
	);
	const activeLandingPromo = homeAnnouncements[landingPromoIdx] || homeAnnouncements[0] || null;
	const hasLandingDepositBonus = Boolean(
		overview?.promo_bonus && overview.promo_bonus.effective_percent > 0,
	);

	return (
		<PageWrapper
			isProtected={false}
			title='Hệ sinh thái Tăng Tương Tác MXH & Kho Tài Nguyên Số'>
			{/* Sticky Minimal Glass Navbar */}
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
							<Logo height={38} />
						</div>

						{/* Minimal 4 Desktop Nav Links */}
						<div className='d-none d-lg-flex align-items-center gap-4 fw-semibold small'>
							<a href='#solutions' className='text-decoration-none text-reset'>
								Giải pháp
							</a>
							<a href='#catalog' className='text-decoration-none text-reset'>
								Bảng giá & Kho
							</a>
							<a href='#agency' className='text-decoration-none text-reset'>
								Đối tác
							</a>
							<a href='#faq' className='text-decoration-none text-reset'>
								Hỏi đáp
							</a>
						</div>

						<div className='d-flex align-items-center gap-2'>
							<Button
								color={darkModeStatus ? 'dark' : 'light'}
								size='sm'
								icon={darkModeStatus ? 'DarkMode' : 'LightMode'}
								onClick={() => setDarkModeStatus(!darkModeStatus)}
								aria-label='Đổi giao diện Sáng/Tối'
							/>
							{isAuthenticated ? (
								<>
									{isAdmin && (
										<Button
											color='dark'
											size='sm'
											icon='AdminPanelSettings'
											className='d-none d-sm-inline-flex'
											onClick={() => navigate('/admin')}>
											Admin Studio
										</Button>
									)}
									<Button
										className='s88-hero-btn-primary fw-semibold'
										size='sm'
										icon='Dashboard'
										onClick={() => navigate('/dashboard')}>
										Bảng điều khiển
									</Button>
								</>
							) : (
								<>
									<Button
										color='light'
										size='sm'
										className='d-none d-sm-inline-flex fw-semibold'
										onClick={() => navigate('/auth-pages/login')}>
										Đăng nhập
									</Button>
									<Button
										size='sm'
										className='s88-hero-btn-primary fw-bold px-3'
										onClick={() => navigate('/auth-pages/sign-up')}>
										Bắt đầu ngay
									</Button>
								</>
							)}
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

					{/* Mobile Collapse Menu */}
					{mobileMenuOpen && (
						<div className='d-lg-none pt-3 pb-2 mt-2 border-top d-flex flex-column gap-2'>
							{[
								{ href: '#solutions', label: 'Giải pháp truyền thông' },
								{ href: '#catalog', label: 'Bảng giá & Kho Tài Nguyên' },
								{ href: '#agency', label: 'Đối tác S88 Social Media' },
								{ href: '#faq', label: 'Câu hỏi thường gặp' },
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
										color='light'
										className='flex-grow-1 fw-semibold'
										onClick={() => navigate('/auth-pages/login')}>
										Đăng nhập
									</Button>
									<Button
										className='flex-grow-1 s88-hero-btn-primary fw-bold'
										onClick={() => navigate('/auth-pages/sign-up')}>
										Đăng ký ngay
									</Button>
								</div>
							)}
						</div>
					)}
				</div>
			</nav>

			{/* Compact Dismissible Promo & Service Announcement Strip */}
			{!promoBarDismissed && (activeLandingPromo || hasLandingDepositBonus) && (
				<div
					className='s88-landing-promo-strip py-2'
					style={{ marginLeft: '-13px', marginRight: '-13px' }}>
					<div className='container'>
						<div className='d-flex flex-wrap align-items-center justify-content-between gap-2'>
							<div className='d-flex align-items-center gap-2 flex-wrap min-w-0 flex-grow-1'>
								<span className='badge bg-warning text-dark fw-bold flex-shrink-0'>
									{activeLandingPromo?.badge_text ||
										(hasLandingDepositBonus
											? `THƯỞNG NẠP +${overview?.promo_bonus?.effective_percent}%`
											: 'KHUYẾN MÃI S88')}
								</span>
								<span className='small fw-semibold text-white text-truncate'>
									{activeLandingPromo?.title ||
										overview?.promo_bonus?.label ||
										'Khuyến mãi dịch vụ mạng xã hội mới nhất!'}
								</span>
								{activeLandingPromo?.promo_code && (
									<button
										type='button'
										className='s88-promo-code-chip py-0 px-2'
										style={{ fontSize: '0.74rem' }}
										onClick={() => {
											navigator.clipboard
												?.writeText(activeLandingPromo.promo_code || '')
												.catch(() => {});
											showNotification(
												'Đã sao chép mã ưu đãi',
												`Mã ${activeLandingPromo.promo_code} đã được sao chép!`,
												'success',
											);
										}}>
										<span>{activeLandingPromo.promo_code}</span>
										<Icon icon='ContentCopy' size='sm' />
									</button>
								)}
							</div>
							<div className='d-flex align-items-center gap-2 flex-shrink-0'>
								{homeAnnouncements.length > 1 && (
									<button
										type='button'
										className='btn btn-sm btn-outline-light py-0 px-2'
										style={{ fontSize: '0.72rem' }}
										onClick={() =>
											setLandingPromoIdx(
												(idx) => (idx + 1) % homeAnnouncements.length,
											)
										}>
										Tin tiếp ({landingPromoIdx + 1}/{homeAnnouncements.length})
									</button>
								)}
								<Button
									size='sm'
									color='warning'
									className='py-0 px-2 fw-bold'
									onClick={() => {
										const target =
											activeLandingPromo?.cta_url ||
											(hasLandingDepositBonus ? '/deposit' : '/new-order');
										if (!isAuthenticated && target.startsWith('/')) {
											navigate('/auth-pages/login');
										} else if (/^https?:\/\//i.test(target)) {
											window.open(target, '_blank', 'noopener,noreferrer');
										} else {
											navigate(target);
										}
									}}>
									{activeLandingPromo?.cta_label || 'Nhận ưu đãi →'}
								</Button>
								<button
									type='button'
									className='btn-close btn-close-white'
									style={{ fontSize: '0.68rem' }}
									aria-label='Tắt thanh khuyến mãi'
									onClick={() => {
										sessionStorage.setItem('s88_landing_promo_closed', '1');
										setPromoBarDismissed(true);
									}}
								/>
							</div>
						</div>
					</div>
				</div>
			)}

			{/* ================================================================
			 * 1. VISUAL-FIRST HERO SECTION (3D STUDIO SHOWCASE + MINIMAL COPY)
			 * ================================================================ */}
			<section
				className='s88-hero-bg py-4 py-lg-5'
				style={{ marginLeft: '-13px', marginRight: '-13px' }}>
				<div className='container py-2 py-lg-4'>
					<div className='row align-items-center g-4 g-lg-5'>
						{/* Left: Sharp, Concise Brand Pitch */}
						<div className='col-lg-5'>
							<div className='d-inline-flex align-items-center gap-2 px-3 py-1 rounded-pill border small fw-semibold mb-3'>
								<span className='s88-pulse-dot' />
								<span>Hệ thống S88 tự động 24/7 • Tốc độ cao</span>
							</div>

							<h1 className='display-4 fw-bold lh-sm mb-3 s88-hero-title'>
								{overview?.site.hero_title || 'Bùng Nổ Tương Tác cùng'}{' '}
								<span className='s88-gradient-text'>
									{overview?.site.hero_highlight || 'S88 Social Media'}
								</span>
							</h1>

							<p className='text-muted fs-6 mb-4'>
								Tăng Like, Follow, View, Mắt Livestream đa nền tảng và mua Kho Tài
								Nguyên Số giao tức thì trong 30 giây.
							</p>

							<div className='d-flex flex-wrap gap-2 gap-sm-3 mb-4'>
								<Button
									size='lg'
									icon='Bolt'
									className='s88-hero-btn-primary px-4 py-3 fw-bold'
									onClick={() =>
										navigate(
											isAuthenticated ? '/new-order' : '/auth-pages/sign-up',
										)
									}>
									{isAuthenticated ? 'Tạo đơn ngay' : 'Trải nghiệm miễn phí'}
								</Button>
								<Button
									color={darkModeStatus ? 'dark' : 'light'}
									size='lg'
									icon='ListAlt'
									tag='a'
									href='#catalog'
									className='px-4 py-3 fw-bold border'>
									Xem bảng giá
								</Button>
							</div>

							{/* Crisp 3-Metric Trust Bar */}
							<div className='d-flex align-items-center gap-4 pt-3 border-top flex-wrap'>
								<div>
									<div className='h4 fw-bold mb-0'>
										{formatNumber(overview?.stats.orders || 12484)}+
									</div>
									<div className='small text-muted'>Đơn đã xử lý</div>
								</div>
								<div className='vr opacity-25' />
								<div>
									<div className='h4 fw-bold mb-0'>
										{overview?.stats.services || services.length || 25}+
									</div>
									<div className='small text-muted'>Server MXH</div>
								</div>
								<div className='vr opacity-25' />
								<div>
									<div className='h4 fw-bold text-success mb-0'>
										{overview?.stats.uptime || '99.9%'}
									</div>
									<div className='small text-muted'>Vận hành 24/7</div>
								</div>
							</div>
						</div>

						{/* Right: Full-Bleed 3D Studio Visual + Floating Live Glass Cards */}
						<div className='col-lg-7'>
							<div className='s88-hero-stage'>
								<img
									src={`${publicBase}/assets/s88/hero-showcase.jpg`}
									alt='S88 Social Media — Hệ sinh thái tăng tương tác đa nền tảng 24/7'
									style={{ aspectRatio: '16 / 10' }}
								/>

								{/* Top-Right Floating Live Status Pill */}
								<div
									className='s88-float-chip d-none d-sm-flex align-items-center gap-2'
									style={{ top: 16, right: 16 }}>
									<span className='s88-pulse-dot' />
									<div className='lh-sm'>
										<div className='fw-bold small'>Hệ thống đang chạy</div>
										<div style={{ fontSize: '0.72rem', opacity: 0.8 }}>
											VietQR tức thì • Bảo hành Refill
										</div>
									</div>
								</div>

								{/* Bottom-Left Floating Brand Mark + Stock Pill */}
								<div
									className='s88-float-chip d-flex align-items-center gap-2'
									style={{ bottom: 16, left: 16 }}>
									<img
										src={`${publicBase}/assets/s88/s88-logo.png`}
										alt='S88 Icon'
										className='rounded-2'
										style={{ width: 34, height: 34, objectFit: 'cover' }}
									/>
									<div className='lh-sm'>
										<div className='fw-bold small'>{brandName}</div>
										<div style={{ fontSize: '0.72rem', opacity: 0.82 }}>
											Kho sẵn{' '}
											<strong>
												{formatNumber(
													overview?.stats.resource_stock || 138,
												)}
												+
											</strong>{' '}
											tài nguyên số
										</div>
									</div>
								</div>
							</div>

							{/* Interactive Platform Bar right underneath Hero Visual */}
							<div className='s88-scroll-x mt-3 justify-content-lg-center'>
								{PLATFORM_LIST.filter((p) => p.key !== 'all').map((p) => (
									<button
										key={p.key}
										type='button'
										onClick={() => {
											setCatalogTab('smm');
											setSelectedPlatform(p.key);
											document.getElementById('catalog')?.scrollIntoView({
												behavior: 'smooth',
											});
										}}
										className='s88-platform-chip is-sm'>
										<BrandLogo brand={p.key} size={20} />
										<span>{p.label}</span>
									</button>
								))}
							</div>
						</div>
					</div>
				</div>
			</section>

			{/* ================================================================
			 * 2. VISUAL BENTO SHOWCASE (2 INTERACTIVE PRODUCT STAGES, LOW TEXT)
			 * ================================================================ */}
			<section id='solutions' className='py-5'>
				<div className='container'>
					<div className='d-flex flex-wrap justify-content-between align-items-end gap-3 mb-4'>
						<div>
							<div className='s88-brand-tribar mb-2' />
							<h2 className='fw-bold mb-1'>
								Hai trụ cột tăng trưởng trong 1 nền tảng
							</h2>
							<p className='text-muted mb-0'>
								Trực quan – Minh bạch – Tự động hoàn toàn cho Shop, Creator &
								Agency.
							</p>
						</div>
					</div>

					<div className='row g-4'>
						{/* Bento 1: Live Social Growth Visual Stage */}
						<div className='col-lg-6'>
							<Card stretch className='border-0 shadow s88-bento-card mb-0'>
								<div className='s88-stage-dark d-flex flex-column justify-content-between'>
									<div className='d-flex justify-content-between align-items-center mb-3'>
										<span className='badge rounded-pill bg-danger bg-opacity-75 px-3 py-2'>
											● LIVE SOCIAL ENGINE
										</span>
										<span className='small text-white-50'>
											Hạ tầng S88 • Giá đại lý
										</span>
									</div>

									{/* Visual Mockup of Real-Time Running Social Orders */}
									<div className='d-flex flex-column gap-2 my-2'>
										{[
											{
												icon: 'MusicNote' as const,
												color: 'danger' as const,
												title: 'TikTok View & Follow Kênh',
												stat: '+10.000 lượt',
												badge: 'Hoàn thành',
												badgeCls: 'bg-success',
											},
											{
												icon: 'CustomFacebook' as const,
												color: 'info' as const,
												title: 'Facebook Like & Mắt Livestream',
												stat: '+2.500 tương tác',
												badge: 'Đang chạy 88%',
												badgeCls: 'bg-warning text-dark',
											},
											{
												icon: 'SmartDisplay' as const,
												color: 'danger' as const,
												title: 'YouTube • Instagram • Shopee',
												stat: 'Bảo hành 30D',
												badge: 'Refill 1 chạm',
												badgeCls: 'bg-info',
											},
										].map((row) => (
											<div
												key={row.title}
												className='s88-stage-row d-flex align-items-center justify-content-between gap-2'>
												<div className='d-flex align-items-center gap-2 min-w-0'>
													<Icon icon={row.icon} color={row.color} />
													<div className='min-w-0'>
														<div className='fw-bold small text-truncate'>
															{row.title}
														</div>
														<div
															className='text-white-50'
															style={{ fontSize: '0.74rem' }}>
															{row.stat}
														</div>
													</div>
												</div>
												<span
													className={`badge rounded-pill flex-shrink-0 ${row.badgeCls}`}>
													{row.badge}
												</span>
											</div>
										))}
									</div>
								</div>

								<CardBody className='p-4 d-flex flex-column justify-content-between'>
									<div>
										<h4 className='fw-bold mb-2'>
											Tăng Tương Tác Mạng Xã Hội 24/7
										</h4>
										<div className='d-flex flex-wrap gap-2 mb-3'>
											<span className='badge bg-light text-dark border px-2 py-2'>
												✓ Không cần mật khẩu
											</span>
											<span className='badge bg-light text-dark border px-2 py-2'>
												✓ Lên đơn 30 giây
											</span>
											<span className='badge bg-light text-dark border px-2 py-2'>
												✓ Bảo hành tự động
											</span>
										</div>
									</div>
									<div className='d-flex justify-content-between align-items-center pt-2 border-top'>
										<span className='small text-muted'>
											Giá chỉ từ{' '}
											<strong className='text-primary'>0,6 đ / lượt</strong>
										</span>
										<Button
											size='sm'
											color='primary'
											icon='ArrowForward'
											onClick={() =>
												navigate(
													isAuthenticated
														? '/new-order'
														: '/auth-pages/sign-up',
												)
											}>
											Đặt đơn MXH
										</Button>
									</div>
								</CardBody>
							</Card>
						</div>

						{/* Bento 2: Instant Digital Vault Visual Stage */}
						<div className='col-lg-6'>
							<Card stretch className='border-0 shadow s88-bento-card mb-0'>
								<div className='s88-stage-dark d-flex flex-column justify-content-between'>
									<div className='d-flex justify-content-between align-items-center mb-3'>
										<span className='badge rounded-pill bg-success bg-opacity-75 px-3 py-2'>
											⚡ INSTANT DELIVERY VAULT
										</span>
										<span className='small text-white-50'>
											Sẵn kho{' '}
											{formatNumber(overview?.stats.resource_stock || 138)}+
										</span>
									</div>

									{/* Visual Preview of Instant .TXT Delivery Terminal */}
									<div className='s88-stage-row my-2 font-monospace'>
										<div
											className='d-flex justify-content-between align-items-center pb-2 mb-2 border-bottom border-secondary'
											style={{ fontSize: '0.75rem' }}>
											<span className='text-warning fw-bold'>
												RES-884210.txt
											</span>
											<span className='badge bg-success'>
												✓ Giao sau 1 giây
											</span>
										</div>
										<div
											className='d-flex flex-column gap-1 text-white-50'
											style={{ fontSize: '0.74rem' }}>
											<div className='text-truncate'>
												<span className='text-info'>FB_VIA</span> |
												10008845*** | 2FA_OK | Bảo hành 24h
											</div>
											<div className='text-truncate'>
												<span className='text-warning'>TIKTOK</span> | Kênh
												1K+ Follow • Bật Live & Shop
											</div>
											<div className='text-truncate'>
												<span className='text-success'>PROXY</span> |
												103.142.26.**:8080 • IPv4 Private VN
											</div>
											<div className='text-truncate'>
												<span className='text-danger'>AI_PRO</span> | Canva
												Pro + CapCut Pro • Riêng tư 30D
											</div>
										</div>
									</div>
								</div>

								<CardBody className='p-4 d-flex flex-column justify-content-between'>
									<div>
										<h4 className='fw-bold mb-2'>
											Kho Tài Nguyên Số Giao Tức Thì
										</h4>
										<div className='d-flex flex-wrap gap-2 mb-3'>
											<span className='badge bg-light text-dark border px-2 py-2'>
												✓ Via • Fanpage • Kênh
											</span>
											<span className='badge bg-light text-dark border px-2 py-2'>
												✓ Proxy IPv4 / IPv6
											</span>
											<span className='badge bg-light text-dark border px-2 py-2'>
												✓ Copy &amp; Tải .TXT ngay
											</span>
										</div>
									</div>
									<div className='d-flex justify-content-between align-items-center pt-2 border-top'>
										<span className='small text-muted'>
											Đa dạng{' '}
											<strong className='text-info'>
												{resources.length || 8} danh mục
											</strong>{' '}
											sẵn bán
										</span>
										<Button
											size='sm'
											color='info'
											icon='Storefront'
											onClick={() =>
												navigate(
													isAuthenticated
														? '/resources'
														: '/auth-pages/login',
												)
											}>
											Mở Kho Tài Nguyên
										</Button>
									</div>
								</CardBody>
							</Card>
						</div>
					</div>

					{/* Compact 4-Step Visual Flow Strip (Minimalist — No Text Walls) */}
					<div className='row g-3 mt-4'>
						{[
							{ num: '01', icon: 'PersonAdd' as const, title: 'Đăng ký 15 giây' },
							{ num: '02', icon: 'QrCode2' as const, title: 'Quét mã VietQR' },
							{
								num: '03',
								icon: 'AddShoppingCart' as const,
								title: 'Chọn gói / Tài nguyên',
							},
							{ num: '04', icon: 'Verified' as const, title: 'Tự động & Bảo hành' },
						].map((step) => (
							<div className='col-6 col-lg-3' key={step.num}>
								<div
									className={classNames(
										'p-3 rounded-4 border d-flex align-items-center gap-3 h-100',
										{
											'bg-white shadow-sm': !darkModeStatus,
											'bg-dark border-secondary': darkModeStatus,
										},
									)}>
									<div className='s88-step-num flex-shrink-0'>{step.num}</div>
									<div className='fw-bold small'>{step.title}</div>
								</div>
							</div>
						))}
					</div>
				</div>
			</section>

			{/* ================================================================
			 * 3. UNIFIED INTERACTIVE CATALOG (TABBED: SMM PRICING & RESOURCES)
			 * ================================================================ */}
			<section id='catalog' className='py-4 py-lg-5'>
				<div className='container'>
					<Card className='border-0 shadow'>
						<CardBody className='p-3 p-md-4'>
							{/* Top Header: Segmented Switch + Search */}
							<div className='d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4'>
								<div className='s88-hub-bar'>
									<button
										type='button'
										className={classNames('s88-hub-tab', {
											active: catalogTab === 'smm',
										})}
										onClick={() => setCatalogTab('smm')}>
										<Icon icon='ListAlt' size='md' />
										<span>Bảng giá MXH ({services.length})</span>
									</button>
									<button
										type='button'
										className={classNames('s88-hub-tab', {
											active: catalogTab === 'resources',
										})}
										onClick={() => setCatalogTab('resources')}>
										<Icon icon='Storefront' size='md' />
										<span>Kho Tài Nguyên ({resources.length})</span>
									</button>
								</div>

								<div className='d-flex gap-2 align-items-center flex-wrap flex-grow-1 flex-lg-grow-0'>
									<Input
										placeholder={
											catalogTab === 'smm'
												? 'Tìm gói dịch vụ, mã ID...'
												: 'Tìm Via, Kênh TikTok, Proxy...'
										}
										value={search}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setSearch(e.target.value)
										}
										style={{ minWidth: 200, flex: 1 }}
									/>
									{catalogTab === 'smm' && (
										<Button
											size='sm'
											color='success'
											isLight={!refillOnly}
											icon='Verified'
											onClick={() => setRefillOnly(!refillOnly)}>
											Có BH
										</Button>
									)}
								</div>
							</div>

							{catalogTab === 'smm' ? (
								<>
									{/* Compact Inline Cost Estimator Bar */}
									{selectedCalcService && (
										<div
											className={classNames(
												'p-3 rounded-4 border mb-4 row g-2 align-items-center mx-0',
												{
													'bg-light': !darkModeStatus,
													'bg-dark border-secondary': darkModeStatus,
												},
											)}>
											<div className='col-lg-5'>
												<select
													aria-label='Chọn gói ước tính chi phí'
													className='form-select form-select-sm'
													value={selectedCalcService.id}
													onChange={(e) =>
														setCalcServiceId(Number(e.target.value))
													}>
													{services.map((s) => (
														<option key={s.id} value={s.id}>
															[#{s.provider_service_id}] {s.name}
														</option>
													))}
												</select>
											</div>
											<div className='col-6 col-lg-2'>
												<Input
													type='number'
													size='sm'
													aria-label='Số lượng dự kiến'
													min={selectedCalcService.min_qty}
													max={selectedCalcService.max_qty}
													value={calcQty}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setCalcQty(Number(e.target.value))}
												/>
											</div>
											<div className='col-6 col-lg-3 text-lg-end'>
												<div className='small text-muted lh-1'>
													Ước tính nhanh
												</div>
												<div className='fw-bold text-primary fs-5'>
													{formatVnd(estimatedCost)}
												</div>
											</div>
											<div className='col-12 col-lg-2'>
												<Button
													size='sm'
													color='primary'
													className='w-100 fw-bold'
													onClick={() =>
														navigate(
															isAuthenticated
																? `/new-order?service=${selectedCalcService.id}`
																: '/auth-pages/login',
														)
													}>
													Đặt gói này →
												</Button>
											</div>
										</div>
									)}

									{/* Platform Pills */}
									<div className='s88-scroll-x mb-3'>
										{PLATFORM_LIST.map((p) => (
											<button
												key={p.key}
												type='button'
												className={classNames('s88-platform-chip is-sm', {
													'is-active': selectedPlatform === p.key,
												})}
												onClick={() => setSelectedPlatform(p.key)}>
												<BrandLogo brand={p.key} size={20} />
												<span>{p.label}</span>
											</button>
										))}
									</div>

									{loading ? (
										<div className='text-center py-5'>
											<Spinner color='primary' />
										</div>
									) : filteredServices.length === 0 ? (
										<div className='text-center py-5 text-muted'>
											Không tìm thấy gói dịch vụ phù hợp.
										</div>
									) : (
										<>
											{/* Desktop Table */}
											<div className='table-responsive d-none d-md-block'>
												<table className='table table-modern table-hover align-middle mb-0'>
													<thead>
														<tr>
															<th>ID</th>
															<th>Dịch vụ</th>
															<th>Đơn giá</th>
															<th>Min – Max</th>
															<th>Bảo hành</th>
															<th className='text-end'>Đặt đơn</th>
														</tr>
													</thead>
													<tbody>
														{visibleServices.map((s) => {
															const origin = inferServiceOrigin(s);
															return (
																<tr key={s.id}>
																	<td>
																		<span className='badge bg-l10-primary text-primary fw-bold'>
																			#{s.provider_service_id}
																		</span>
																	</td>
																	<td>
																		<div className='d-flex align-items-center gap-2'>
																			<BrandLogo
																				brand={s.platform}
																				size={24}
																			/>
																			<div>
																				<div className='fw-semibold d-flex align-items-center gap-2 flex-wrap'>
																					<span>
																						{formatServiceDisplayName(
																							s.name,
																						)}
																					</span>
																					<CountryBadge
																						code={
																							origin.code
																						}
																						compact
																					/>
																				</div>
																				<div className='small text-muted'>
																					{formatCategoryDisplayName(
																						s.category,
																					)}
																				</div>
																			</div>
																		</div>
																	</td>
																	<td>
																		<div className='fw-bold text-primary'>
																			{formatVnd(
																				s.effective_rate,
																			)}{' '}
																			/ 1k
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
																	<td>
																		{s.refill ? (
																			<span className='badge bg-l10-success text-success'>
																				Có BH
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

											{/* Mobile Cards */}
											<div className='d-md-none d-flex flex-column gap-3'>
												{visibleServices.map((s) => {
													const origin = inferServiceOrigin(s);
													return (
														<div
															key={s.id}
															className={classNames(
																'p-3 rounded-3 border',
																{
																	'bg-light': !darkModeStatus,
																	'bg-dark border-secondary':
																		darkModeStatus,
																},
															)}>
															<div className='d-flex justify-content-between align-items-center mb-1 gap-2'>
																<span className='d-inline-flex align-items-center gap-2 flex-wrap'>
																	<BrandLogo
																		brand={s.platform}
																		size={20}
																	/>
																	<span className='badge bg-l10-primary text-primary fw-bold'>
																		#{s.provider_service_id}
																	</span>
																	<CountryBadge
																		code={origin.code}
																		compact
																	/>
																</span>
																{s.refill && (
																	<span className='badge bg-l10-success text-success'>
																		Có BH
																	</span>
																)}
															</div>
															<div className='fw-bold small mb-2'>
																{formatServiceDisplayName(s.name)}
															</div>
															<div className='d-flex justify-content-between align-items-center pt-2 border-top'>
																<div>
																	<div className='fw-bold text-primary'>
																		{formatVnd(
																			s.effective_rate,
																		)}{' '}
																		/ 1k
																	</div>
																	<div className='small text-muted'>
																		≈{' '}
																		{formatPerUnitVnd(
																			s.effective_rate,
																		)}{' '}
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

											{filteredServices.length > 8 && (
												<div className='text-center mt-4'>
													<Button
														color='primary'
														isLight
														onClick={() =>
															setShowAllServices(!showAllServices)
														}>
														{showAllServices
															? 'Thu gọn danh sách'
															: `Xem thêm tất cả ${filteredServices.length} dịch vụ`}
													</Button>
												</div>
											)}
										</>
									)}
								</>
							) : (
								<>
									{/* Resources Category Filter */}
									<div className='s88-scroll-x mb-4'>
										<Button
											size='sm'
											color={selectedResCategory === 'all' ? 'info' : 'light'}
											isLight={selectedResCategory !== 'all'}
											onClick={() => setSelectedResCategory('all')}>
											Tất cả
										</Button>
										{resourceCategories.map((cat) => (
											<Button
												key={cat}
												size='sm'
												color={
													selectedResCategory === cat ? 'info' : 'light'
												}
												isLight={selectedResCategory !== cat}
												onClick={() => setSelectedResCategory(cat)}>
												{cat}
											</Button>
										))}
									</div>

									<div className='row g-3'>
										{filteredResources.map((r) => (
											<div className='col-md-6 col-xl-4' key={r.id}>
												<div
													className={classNames(
														'p-3 rounded-4 border h-100 d-flex flex-column justify-content-between s88-card-hover',
														{
															'bg-white': !darkModeStatus,
															'bg-dark border-secondary':
																darkModeStatus,
														},
													)}>
													<div>
														<div className='d-flex justify-content-between align-items-center gap-2 mb-2'>
															<div className='d-flex align-items-center gap-2 min-w-0'>
																<BrandLogo
																	brand={inferResourceBrand(r)}
																	size={28}
																/>
																<span className='badge bg-l10-info text-info text-truncate'>
																	{r.category}
																</span>
															</div>
															<span
																className={`badge flex-shrink-0 ${
																	(r.stock_count || 0) > 0
																		? 'bg-l10-success text-success'
																		: 'bg-l10-danger text-danger'
																}`}>
																Còn {formatNumber(r.stock_count)}
															</span>
														</div>
														<h6 className='fw-bold mb-2'>{r.name}</h6>
														<div className='d-flex align-items-center gap-2 flex-wrap mb-3'>
															<CountryBadge
																code={r.country}
																compact
															/>
															<span className='small text-success fw-semibold'>
																✓ {r.warranty}
															</span>
														</div>
													</div>
													<div className='d-flex justify-content-between align-items-center pt-2 border-top'>
														<div>
															<div className='h5 fw-bold text-primary mb-0'>
																{formatVnd(
																	r.effective_price || r.price,
																)}
															</div>
															<div className='small text-muted'>
																Đã bán {formatNumber(r.sold_count)}
															</div>
														</div>
														<Button
															size='sm'
															color='primary'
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
												</div>
											</div>
										))}
									</div>
								</>
							)}
						</CardBody>
					</Card>
				</div>
			</section>

			{/* ================================================================
			 * 4. CINEMATIC BRAND SHOWCASE BANNER (WITH OFFICIAL 3D S88 LOGO)
			 * ================================================================ */}
			<section id='agency' className='py-4 py-lg-5'>
				<div className='container'>
					<div className='s88-campaign-banner'>
						<img
							src={`${publicBase}/assets/s88/hero-showcase.jpg`}
							alt='S88 Social Media Brand Campaign'
							className='s88-campaign-bg'
						/>
						<div className='s88-campaign-overlay p-4 p-md-5'>
							<div className='row align-items-center g-4'>
								<div className='col-md-auto text-center text-md-start'>
									<div className='s88-logo-medallion mx-auto'>
										<img
											src={`${publicBase}/assets/s88/s88-logo.png`}
											alt='S88 Social Media Official Emblem'
										/>
									</div>
								</div>
								<div className='col-md text-center text-md-start'>
									<div className='s88-brand-tribar mb-2 mx-auto mx-md-0' />
									<h2 className='fw-bold text-white mb-2'>
										Đồng hành bứt phá cùng {brandName}
									</h2>
									<div className='d-flex flex-wrap justify-content-center justify-content-md-start gap-2 mb-4'>
										<span className='badge bg-white bg-opacity-10 text-white px-3 py-2 fw-semibold'>
											★ Chiết khấu đại lý tới 10%
										</span>
										<span className='badge bg-white bg-opacity-10 text-white px-3 py-2 fw-semibold'>
											⚡ Hạ tầng S88 tốc độ cao
										</span>
										<span className='badge bg-white bg-opacity-10 text-white px-3 py-2 fw-semibold'>
											🛡 CSKH 24/7
										</span>
									</div>
									<div className='d-flex flex-wrap justify-content-center justify-content-md-start gap-2'>
										<Button
											size='lg'
											icon='PersonAdd'
											className='s88-hero-btn-primary fw-bold px-4'
											onClick={() =>
												navigate(
													isAuthenticated
														? '/dashboard'
														: '/auth-pages/sign-up',
												)
											}>
											{isAuthenticated
												? 'Vào bảng điều khiển'
												: 'Tạo tài khoản miễn phí'}
										</Button>
										<Button
											color='light'
											size='lg'
											icon='Login'
											className='fw-bold px-4'
											onClick={() =>
												navigate(
													isAuthenticated
														? '/new-order'
														: '/auth-pages/login',
												)
											}>
											{isAuthenticated
												? 'Tạo đơn ngay'
												: 'Dùng thử Demo (demo / demo123)'}
										</Button>
									</div>
								</div>
							</div>
						</div>
					</div>
				</div>
			</section>

			{/* ================================================================
			 * 5. COMPACT SOCIAL PROOF + CONCISE FAQ
			 * ================================================================ */}
			<section id='faq' className='py-4 py-lg-5'>
				<div className='container'>
					<div className='row g-4 align-items-start'>
						{/* Left: 3 Crisp Reviews */}
						<div className='col-lg-5'>
							<div className='s88-brand-tribar mb-2' />
							<h3 className='fw-bold mb-3'>Khách hàng tin dùng {brandName}</h3>
							<div className='d-flex flex-column gap-3'>
								{DEMO_REVIEWS.map((r) => (
									<Card key={r.name} className='border-0 shadow-sm mb-0'>
										<CardBody className='p-3'>
											<div className='d-flex align-items-center gap-3 mb-2'>
												<div
													className='rounded-circle d-flex align-items-center justify-content-center fw-bold text-white flex-shrink-0'
													style={{
														width: 38,
														height: 38,
														background:
															'linear-gradient(135deg, #1e7c8c 0%, #e53935 100%)',
													}}>
													{r.initials}
												</div>
												<div className='min-w-0'>
													<div className='fw-bold small'>{r.name}</div>
													<div className='small text-muted text-truncate'>
														{r.role}
													</div>
												</div>
												<div className='ms-auto text-warning small text-nowrap'>
													★★★★★
												</div>
											</div>
											<div className='small text-muted'>“{r.quote}”</div>
										</CardBody>
									</Card>
								))}
							</div>
						</div>

						{/* Right: Concise 4-Item FAQ */}
						<div className='col-lg-7'>
							<div className='s88-brand-tribar mb-2' />
							<h3 className='fw-bold mb-3'>Câu hỏi thường gặp</h3>
							<div className='d-flex flex-column gap-2'>
								{SHORT_FAQS.map((item, idx) => {
									const isOpen = openFaqIdx === idx;
									return (
										<Card key={item.q} className='border-0 shadow-sm mb-0'>
											<CardBody className='p-3'>
												<div
													role='presentation'
													className='d-flex justify-content-between align-items-center gap-3 cursor-pointer'
													onClick={() =>
														setOpenFaqIdx(isOpen ? -1 : idx)
													}>
													<div className='fw-bold small'>{item.q}</div>
													<Icon
														icon={isOpen ? 'CheckCircle' : 'Add'}
														color={isOpen ? 'primary' : 'info'}
													/>
												</div>
												{isOpen && (
													<div className='text-muted small pt-2 mt-2 border-top'>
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

			{/* Clean Minimal Brand Footer */}
			<footer className='py-4 py-md-5 border-top mt-4'>
				<div className='container'>
					<div className='row g-4 align-items-center mb-3'>
						<div className='col-lg-5'>
							<Logo height={36} />
							<div className='small text-muted mt-2'>
								{overview?.site.footer_text ||
									'S88 Social Media — Hệ sinh thái Dịch vụ MXH & Kho Tài Nguyên Số 24/7.'}
							</div>
						</div>
						<div className='col-6 col-lg-3 small d-flex flex-column gap-1'>
							<a href='#solutions' className='text-decoration-none text-muted'>
								Giải pháp
							</a>
							<a href='#catalog' className='text-decoration-none text-muted'>
								Bảng giá & Kho Tài Nguyên
							</a>
							<span
								role='presentation'
								className='text-warning fw-semibold cursor-pointer'
								onClick={() => navigate(isAdmin ? '/admin' : '/admin/login')}>
								Cổng quản trị Admin →
							</span>
						</div>
						<div className='col-6 col-lg-4 small'>
							<div className='text-muted mb-2'>
								Hotline:{' '}
								<strong className='text-success'>
									{overview?.site.support_hotline || '0988 888 888'}
								</strong>{' '}
								• {overview?.site.support_hours || '08:00 - 24:00'}
							</div>
							<div className='d-flex flex-wrap gap-2'>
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
					<div className='border-top pt-3 text-center text-muted small'>
						© {new Date().getFullYear()} <strong>{brandName}</strong>. All rights
						reserved.
					</div>
				</div>
			</footer>
		</PageWrapper>
	);
};

export default LandingPage;
