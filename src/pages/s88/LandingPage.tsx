import React, { useContext, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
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
import UserAvatar from '../../components/s88/UserAvatar';
import {
	apiRequest,
	formatCategoryDisplayName,
	formatNumber,
	formatPerUnitVnd,
	formatServiceDisplayName,
	formatVnd,
	IPublicOverview,
	IResourceProduct,
	ISmmService,
	PLATFORM_LIST,
} from '../../services/api';
import showNotification from '../../components/extras/showNotification';

const DEMO_REVIEWS = [
	{
		name: 'Minh Quân',
		role: 'Chủ Shop TikTok • Hà Nội',
		initials: 'MQ',
		quote: 'Mình dùng từ hồi bản cũ đến giờ hơn 4 năm. Bản nâng cấp mới giao diện gọn, đặt đơn nhanh, nạp VietQR cộng tiền rất mượt.',
	},
	{
		name: 'Thu Hà',
		role: 'Social Media Agency • TP.HCM',
		initials: 'TH',
		quote: 'Rất thích phần bảng giá chiết khấu theo cấp bậc và API V2 ổn định. Đẩy hàng trăm đơn cho khách mỗi ngày đều mượt mà.',
	},
	{
		name: 'Quốc Khánh',
		role: 'MMO & Digital Partner • Đà Nẵng',
		initials: 'QK',
		quote: 'Kho tài nguyên số có sẵn hàng giao ngay kèm file .txt, lại có cả bộ công cụ 2FA miễn phí và hoa hồng 5 cấp rất đáng hợp tác.',
	},
];

const SHORT_FAQS = [
	{
		q: 'Đặt dịch vụ trên sub88.vn có cần cung cấp mật khẩu tài khoản MXH không?',
		a: 'Tuyệt đối KHÔNG. Hệ thống chỉ cần đường dẫn (Link) bài viết, video hoặc trang cá nhân ở chế độ Công khai (Public) để xử lý tự động 100%.',
	},
	{
		q: 'Nạp tiền qua VietQR hoặc USDT mất bao lâu để cộng số dư?',
		a: 'Bạn chỉ cần quét mã VietQR hoặc chuyển khoản đúng nội dung hiển thị tại trang Nạp tiền. Hệ thống hỗ trợ nạp tự động và duyệt nhanh 24/7.',
	},
	{
		q: 'Chính sách bảo hành (Refill) hoạt động như thế nào?',
		a: 'Mọi gói có gắn nhãn Bảo hành đều hỗ trợ nút Refill trực tiếp trên đơn hàng. Nếu số lượng tụt dưới mốc mục tiêu trong thời hạn bảo hành, hệ thống tự động bù lượt.',
	},
	{
		q: 'Tôi muốn làm đại lý, hưởng hoa hồng hoặc mở Web Con riêng thì bắt đầu từ đâu?',
		a: 'Chỉ cần tạo 1 tài khoản miễn phí trên sub88.vn. Bạn sẽ có sẵn link giới thiệu hưởng hoa hồng 5 cấp (tới 12%), API Key V2 và mục đăng ký Thuê Web Con mang thương hiệu riêng.',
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

	// Catalog explorer state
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

	// Inline quick cost estimator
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
	const siteDomain = overview?.site.domain || 'sub88.vn';
	const yearsExp = overview?.site.landing_years_exp || '6+ Năm';
	const publicBase = process.env.PUBLIC_URL || '';
	const heroImgSrc =
		(overview?.site.hero_image || '').trim() || `${publicBase}/assets/s88/hero-showcase.jpg`;

	const homeAnnouncements = useMemo(
		() => (overview?.announcements || []).filter((a) => Number(a.show_on_home ?? 1) === 1),
		[overview?.announcements],
	);
	const activeLandingPromo = homeAnnouncements[landingPromoIdx] || homeAnnouncements[0] || null;
	const hasLandingDepositBonus = Boolean(
		overview?.promo_bonus && overview.promo_bonus.effective_percent > 0,
	);

	const tiers = overview?.tiers?.length
		? overview.tiers
		: [
				{
					key: 'member',
					label: 'Thành viên',
					discountPercent: 0,
					minDeposit: 0,
					color: 'secondary' as const,
				},
				{
					key: 'ctv',
					label: 'Cộng tác viên',
					discountPercent: 3,
					minDeposit: 1000000,
					color: 'info' as const,
				},
				{
					key: 'agency',
					label: 'Đại lý',
					discountPercent: 6,
					minDeposit: 5000000,
					color: 'primary' as const,
				},
				{
					key: 'npp',
					label: 'Nhà phân phối',
					discountPercent: 10,
					minDeposit: 20000000,
					color: 'warning' as const,
				},
		  ];

	return (
		<PageWrapper
			isProtected={false}
			title={`${brandName} (${siteDomain}) — Hệ sinh thái MXH & Tài nguyên số`}>
			{/* ================================================================
			 * 0. STICKY FINTECH NAVBAR
			 * ================================================================ */}
			<nav
				className='sticky-top border-bottom py-2 py-md-3 s88-m4y-nav'
				style={{ marginLeft: '-13px', marginRight: '-13px' }}>
				<div className='container'>
					<div className='d-flex align-items-center justify-content-between gap-2'>
						<div
							role='presentation'
							className='cursor-pointer d-flex align-items-center gap-2'
							onClick={() => navigate('/')}>
							<Logo height={36} />
							<span className='badge bg-l10-primary text-primary d-none d-md-inline-flex rounded-pill fw-bold'>
								{siteDomain}
							</span>
						</div>

						<div className='d-none d-lg-flex align-items-center gap-4 fw-semibold small'>
							<a href='#pillars' className='text-decoration-none text-reset'>
								Giải pháp
							</a>
							<a href='#catalog' className='text-decoration-none text-reset'>
								Bảng giá &amp; Kho
							</a>
							<a href='#tiers' className='text-decoration-none text-reset'>
								Cấp bậc
							</a>
							<a href='#partners' className='text-decoration-none text-reset'>
								Đối tác
							</a>
							<Link to='/terms' className='text-decoration-none text-reset'>
								Điều khoản
							</Link>
						</div>

						<div className='d-flex align-items-center gap-2'>
							<Button
								color='light'
								isLight={!darkModeStatus}
								size='sm'
								className='border'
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
										className='s88-hero-btn-primary fw-semibold rounded-pill px-3'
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
										isLight={!darkModeStatus}
										size='sm'
										className='d-none d-sm-inline-flex fw-semibold border rounded-pill px-3'
										onClick={() => navigate('/auth-pages/login')}>
										Đăng nhập
									</Button>
									<Button
										size='sm'
										className='s88-hero-btn-primary fw-bold rounded-pill px-3'
										onClick={() => navigate('/auth-pages/sign-up')}>
										Mở tài khoản
									</Button>
								</>
							)}
							<Button
								color='light'
								isLight={!darkModeStatus}
								size='sm'
								icon={mobileMenuOpen ? 'Cancel' : 'ListAlt'}
								className='d-lg-none border'
								aria-label='Mở menu di động'
								onClick={() => setMobileMenuOpen((v) => !v)}
							/>
						</div>
					</div>

					{mobileMenuOpen && (
						<div className='d-lg-none pt-3 pb-2 mt-2 border-top d-flex flex-column gap-2'>
							{[
								{ href: '#pillars', label: 'Giải pháp dịch vụ' },
								{ href: '#catalog', label: 'Bảng giá & Kho Tài Nguyên' },
								{ href: '#tiers', label: 'Cấp bậc & Chiết khấu' },
								{ href: '#partners', label: 'Đối tác & Hoa hồng' },
							].map((item) => (
								<a
									key={item.href}
									href={item.href}
									className='text-decoration-none text-reset fw-semibold py-1 px-2'
									onClick={() => setMobileMenuOpen(false)}>
									{item.label}
								</a>
							))}
							<Link
								to='/terms'
								className='text-decoration-none text-reset fw-semibold py-1 px-2'>
								Điều khoản &amp; Chính sách
							</Link>
							{!isAuthenticated && (
								<div className='d-flex gap-2 pt-2'>
									<Button
										color='light'
										className='flex-grow-1 fw-semibold border'
										onClick={() => navigate('/auth-pages/login')}>
										Đăng nhập
									</Button>
									<Button
										className='flex-grow-1 s88-hero-btn-primary fw-bold'
										onClick={() => navigate('/auth-pages/sign-up')}>
										Mở tài khoản
									</Button>
								</div>
							)}
						</div>
					)}
				</div>
			</nav>

			{/* Compact Dismissible Promo Bar */}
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
										'Ưu đãi mới nhất trên sub88.vn!'}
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
												activeLandingPromo.promo_code || '',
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
									{activeLandingPromo?.cta_label || 'Xem ngay →'}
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
			 * 1. MARKETS4YOU-INSPIRED EXECUTIVE FINTECH HERO (CMS EDITABLE)
			 * ================================================================ */}
			<section
				className='s88-m4y-hero py-5'
				style={{ marginLeft: '-13px', marginRight: '-13px' }}>
				<div className='container py-lg-4'>
					<div className='row align-items-center g-4 g-lg-5'>
						<div className='col-lg-6'>
							<div className='d-inline-flex align-items-center gap-2 px-3 py-1 rounded-pill s88-m4y-eyebrow mb-3'>
								<span className='s88-pulse-dot' />
								<span>
									{overview?.site.hero_badge ||
										`${siteDomain} • ${yearsExp} Vận Hành Uy Tín • Phiên Bản Mới`}
								</span>
							</div>

							<h1 className='s88-m4y-h1 mb-3'>
								{overview?.site.hero_title || 'Nền tảng Tăng Tương Tác cùng'}{' '}
								<span className='s88-gradient-text'>
									{overview?.site.hero_highlight || brandName}
								</span>
							</h1>

							<p
								className='text-muted mb-4'
								style={{ fontSize: '1.02rem', lineHeight: 1.65, maxWidth: 540 }}>
								{overview?.site.hero_description ||
									`Hơn 6 năm đồng hành cùng hàng nghìn chủ shop, creator và đại lý trên ${siteDomain} — nâng cấp toàn diện hệ thống tự động 24/7, bảng giá minh bạch và bảo mật đa lớp.`}
							</p>

							<div className='d-flex flex-wrap gap-3 mb-4'>
								<Button
									size='lg'
									icon='Bolt'
									className='s88-hero-btn-primary rounded-pill px-4 py-3 fw-bold'
									onClick={() =>
										navigate(
											isAuthenticated ? '/new-order' : '/auth-pages/sign-up',
										)
									}>
									{isAuthenticated ? 'Vào đặt đơn ngay' : 'Mở tài khoản miễn phí'}
								</Button>
								<Button
									color='light'
									isLight={!darkModeStatus}
									size='lg'
									icon='ListAlt'
									tag='a'
									href='#catalog'
									className='rounded-pill px-4 py-3 fw-bold border'>
									Xem bảng giá thực tế
								</Button>
							</div>

							<div className='d-flex flex-wrap align-items-center gap-3 small text-muted'>
								<span className='d-inline-flex align-items-center gap-1'>
									<Icon icon='VerifiedUser' size='sm' color='success' />
									Không cần mật khẩu MXH
								</span>
								<span className='d-inline-flex align-items-center gap-1'>
									<Icon icon='Bolt' size='sm' color='warning' />
									Xử lý tự động 24/7
								</span>
								<span className='d-inline-flex align-items-center gap-1'>
									<Icon icon='QrCode2' size='sm' color='info' />
									VietQR &amp; USDT
								</span>
							</div>
						</div>

						<div className='col-lg-6'>
							<div className='s88-m4y-hero-visual'>
								<img
									src={heroImgSrc}
									alt={`${brandName} (${siteDomain})`}
									className='w-100 d-block'
									style={{ aspectRatio: '16 / 10', objectFit: 'cover' }}
								/>
								<div
									className='s88-float-chip d-none d-sm-flex align-items-center gap-2'
									style={{ top: 16, right: 16 }}>
									<span className='s88-pulse-dot' />
									<div className='lh-sm'>
										<div className='fw-bold small'>
											{siteDomain} • Phiên bản mới
										</div>
										<div style={{ fontSize: '0.72rem', opacity: 0.85 }}>
											{yearsExp} vận hành ổn định
										</div>
									</div>
								</div>
								<div
									className='s88-float-chip d-flex align-items-center gap-2'
									style={{ bottom: 16, left: 16 }}>
									<img
										src={`${publicBase}/assets/s88/s88-logo.png`}
										alt='S88'
										className='rounded-2'
										style={{ width: 32, height: 32, objectFit: 'cover' }}
									/>
									<div className='lh-sm'>
										<div className='fw-bold small'>{brandName}</div>
										<div style={{ fontSize: '0.72rem', opacity: 0.85 }}>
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
						</div>
					</div>

					{/* Institutional 4-Column Trust & Heritage Strip */}
					<div className='s88-m4y-trust-strip mt-5'>
						<div className='row g-3 text-center text-sm-start'>
							{[
								{
									val: yearsExp,
									lbl: 'Kinh nghiệm vận hành',
									sub: 'Tin cậy từ 2020',
									cls: 'text-primary',
								},
								{
									val: `${formatNumber(overview?.stats.orders || 12484)}+`,
									lbl: 'Đơn hàng hoàn tất',
									sub: 'Xử lý tự động liên tục',
									cls: '',
								},
								{
									val: `${overview?.stats.services || services.length || 70}+`,
									lbl: 'Server đa nền tảng',
									sub: 'Việt Nam & Quốc tế',
									cls: '',
								},
								{
									val: overview?.stats.uptime || '99.9%',
									lbl: 'Độ ổn định hệ thống',
									sub: 'Hỗ trợ CSKH hằng ngày',
									cls: 'text-success',
								},
							].map((m) => (
								<div className='col-6 col-lg-3' key={m.lbl}>
									<div className='s88-m4y-trust-item'>
										<div className={`fs-3 fw-bold ${m.cls}`}>{m.val}</div>
										<div className='fw-bold small mt-1'>{m.lbl}</div>
										<div className='text-muted' style={{ fontSize: '0.75rem' }}>
											{m.sub}
										</div>
									</div>
								</div>
							))}
						</div>
					</div>
				</div>
			</section>

			{/* ================================================================
			 * 2. MULTI-PLATFORM BAR + 4 CORE FINTECH PILLARS
			 * ================================================================ */}
			<section id='pillars' className='py-5'>
				<div className='container'>
					<div className='text-center mx-auto mb-4' style={{ maxWidth: 680 }}>
						<span className='badge bg-l10-primary text-primary rounded-pill px-3 py-2 fw-semibold mb-2'>
							Hệ sinh thái toàn diện
						</span>
						<h2 className='fw-bold mb-2'>Mọi công cụ tăng trưởng trên một nền tảng</h2>
						<p className='text-muted mb-0'>
							Kết nối trực tiếp đa nền tảng mạng xã hội, kho tài nguyên giao tức thì
							và hạ tầng đại lý chuyên nghiệp.
						</p>
					</div>

					{/* Clickable Platform Ecosystem Strip */}
					<div className='d-flex flex-wrap justify-content-center gap-2 mb-5'>
						{PLATFORM_LIST.filter((p) => p.key !== 'all').map((p) => (
							<button
								key={p.key}
								type='button'
								onClick={() => {
									setCatalogTab('smm');
									setSelectedPlatform(p.key);
									document
										.getElementById('catalog')
										?.scrollIntoView({ behavior: 'smooth' });
								}}
								className='s88-platform-chip is-sm'>
								<BrandLogo brand={p.key} size={20} />
								<span>{p.label}</span>
							</button>
						))}
					</div>

					{/* 4 Clean Pillar Cards */}
					<div className='row g-4'>
						{[
							{
								icon: 'Bolt',
								color: 'primary',
								title: 'Dịch vụ MXH 24/7',
								desc: 'Tăng Like, Follow, View, Mắt Livestream Facebook, TikTok, Instagram, YouTube, Telegram, Shopee tốc độ cao.',
								cta: 'Đặt đơn ngay',
								to: isAuthenticated ? '/new-order' : '/auth-pages/sign-up',
							},
							{
								icon: 'Storefront',
								color: 'info',
								title: 'Kho Tài Nguyên Số',
								desc: 'Via, Clone, Kênh, Proxy IPv4/IPv6 và tài khoản công cụ số sẵn kho — giao tự động & tải file .txt ngay.',
								cta: 'Xem kho hàng',
								to: isAuthenticated ? '/resources' : '/auth-pages/sign-up',
							},
							{
								icon: 'Public',
								color: 'warning',
								title: 'Web Con & API V2',
								desc: 'Mở website thương hiệu riêng hoặc tích hợp API JSON chuẩn đại lý — tự đặt giá bán và ăn chênh lệch.',
								cta: 'Khám phá Đại lý',
								to: isAuthenticated ? '/tools' : '/auth-pages/sign-up',
							},
							{
								icon: 'VerifiedUser',
								color: 'success',
								title: 'Bảo mật & Minh bạch',
								desc: 'Bảo vệ tài khoản bằng 2FA (Email/App), cảnh báo đăng nhập lạ, lịch sử sổ cái rõ ràng từng đồng.',
								cta: 'Xem Điều khoản',
								to: '/terms',
							},
						].map((p) => (
							<div className='col-md-6 col-xl-3' key={p.title}>
								<Card stretch className='s88-m4y-pillar-card mb-0'>
									<CardBody className='p-4 d-flex flex-column justify-content-between'>
										<div>
											<div
												className={`s88-m4y-pillar-ico bg-l10-${p.color} text-${p.color} mb-3`}>
												<Icon icon={p.icon as any} size='lg' />
											</div>
											<h5 className='fw-bold mb-2'>{p.title}</h5>
											<p
												className='small text-muted mb-3'
												style={{ lineHeight: 1.6 }}>
												{p.desc}
											</p>
										</div>
										<button
											type='button'
											className='btn btn-link p-0 text-decoration-none fw-bold small text-primary text-start'
											onClick={() => navigate(p.to)}>
											{p.cta} →
										</button>
									</CardBody>
								</Card>
							</div>
						))}
					</div>
				</div>
			</section>

			{/* ================================================================
			 * 3. LIVE TRANSPARENT PRICE & STOCK CATALOG
			 * ================================================================ */}
			<section
				id='catalog'
				className='py-5 s88-m4y-soft-band'
				style={{ marginLeft: '-13px', marginRight: '-13px' }}>
				<div className='container'>
					<div className='d-flex flex-wrap justify-content-between align-items-end gap-3 mb-4'>
						<div>
							<span className='badge bg-l10-info text-info rounded-pill px-3 py-2 fw-semibold mb-2'>
								Minh bạch 100%
							</span>
							<h2 className='fw-bold mb-1'>Bảng giá dịch vụ &amp; Kho tài nguyên</h2>
							<div className='small text-muted'>
								Cập nhật trực tiếp từ hệ thống — giá tự động giảm thêm tới 10% theo
								cấp bậc thành viên.
							</div>
						</div>
						<div className='s88-pill-switch'>
							<button
								type='button'
								className={classNames('s88-pill-switch-btn', {
									'is-active': catalogTab === 'smm',
								})}
								onClick={() => setCatalogTab('smm')}>
								Dịch vụ MXH ({services.length})
							</button>
							<button
								type='button'
								className={classNames('s88-pill-switch-btn', {
									'is-active': catalogTab === 'resources',
								})}
								onClick={() => setCatalogTab('resources')}>
								Kho Tài Nguyên ({resources.length})
							</button>
						</div>
					</div>

					{/* Quick Cost Estimator Bar */}
					{catalogTab === 'smm' && services.length > 0 && (
						<Card className='mb-4'>
							<CardBody className='p-3 p-md-4'>
								<div className='row g-3 align-items-end'>
									<div className='col-lg-5'>
										<label
											htmlFor='lp-calc-svc'
											className='form-label s88-field-label'>
											<span>Ước tính nhanh chi phí dịch vụ</span>
										</label>
										<select
											id='lp-calc-svc'
											className='form-select'
											value={calcServiceId}
											onChange={(e) =>
												setCalcServiceId(Number(e.target.value))
											}>
											{services.slice(0, 30).map((s) => (
												<option key={s.id} value={s.id}>
													#{s.provider_service_id} —{' '}
													{formatServiceDisplayName(s.name)} (
													{formatVnd(s.effective_rate)}/1k)
												</option>
											))}
										</select>
									</div>
									<div className='col-sm-6 col-lg-3'>
										<label
											htmlFor='lp-calc-qty'
											className='form-label s88-field-label'>
											<span>Số lượng dự kiến</span>
										</label>
										<Input
											id='lp-calc-qty'
											type='number'
											min={100}
											step={100}
											value={calcQty}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setCalcQty(Number(e.target.value))
											}
										/>
									</div>
									<div className='col-sm-6 col-lg-4 d-flex align-items-center justify-content-between gap-2'>
										<div>
											<div className='small text-muted'>Chi phí ước tính</div>
											<div className='fs-4 fw-bold text-primary s88-num'>
												{formatVnd(estimatedCost)}
											</div>
										</div>
										<Button
											className='s88-hero-btn-primary fw-bold rounded-pill px-4'
											onClick={() =>
												navigate(
													isAuthenticated
														? '/new-order'
														: '/auth-pages/sign-up',
												)
											}>
											Đặt ngay
										</Button>
									</div>
								</div>
							</CardBody>
						</Card>
					)}

					<Card className='mb-0'>
						<CardBody className='p-3 p-md-4'>
							{/* Filter Row */}
							<div className='row g-2 align-items-center mb-3'>
								<div className='col-lg-7'>
									<div className='d-flex flex-wrap gap-2'>
										{catalogTab === 'smm' ? (
											PLATFORM_LIST.map((p) => (
												<button
													key={p.key}
													type='button'
													className={classNames(
														's88-platform-chip is-sm',
														{
															'is-active': selectedPlatform === p.key,
														},
													)}
													onClick={() => setSelectedPlatform(p.key)}>
													<BrandLogo brand={p.key} size={18} />
													<span>{p.label}</span>
												</button>
											))
										) : (
											<>
												{resourceCategories.map((c) => (
													<Button
														key={c}
														size='sm'
														color={
															selectedResCategory === c
																? 'dark'
																: 'light'
														}
														className={
															selectedResCategory !== c
																? 'border'
																: ''
														}
														onClick={() => setSelectedResCategory(c)}>
														{c}
													</Button>
												))}
												<Button
													size='sm'
													color={
														selectedResCategory === 'all'
															? 'dark'
															: 'light'
													}
													className={
														selectedResCategory !== 'all'
															? 'border'
															: ''
													}
													onClick={() => setSelectedResCategory('all')}>
													Tất cả
												</Button>
											</>
										)}
									</div>
								</div>
								<div className='col-lg-5 d-flex gap-2'>
									<Input
										placeholder={
											catalogTab === 'smm'
												? 'Tìm gói dịch vụ, mã ID...'
												: 'Tìm Via, Proxy, Tài khoản...'
										}
										value={search}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setSearch(e.target.value)
										}
									/>
									{catalogTab === 'smm' && (
										<Button
											color={refillOnly ? 'success' : 'light'}
											isLight={!refillOnly}
											className='border flex-shrink-0 fw-semibold'
											icon='Verified'
											onClick={() => setRefillOnly((v) => !v)}>
											Có BH
										</Button>
									)}
								</div>
							</div>

							{loading ? (
								<div className='text-center py-5'>
									<Spinner color='primary' />
								</div>
							) : catalogTab === 'smm' ? (
								<>
									<div className='table-responsive'>
										<table className='table table-modern table-hover align-middle mb-0'>
											<thead>
												<tr>
													<th>Mã</th>
													<th>Dịch vụ</th>
													<th>Đơn giá / 1k</th>
													<th>Min – Max</th>
													<th>Bảo hành</th>
													<th className='text-end'>Thao tác</th>
												</tr>
											</thead>
											<tbody>
												{visibleServices.map((s) => {
													const origin = inferServiceOrigin(s);
													return (
														<tr key={s.id}>
															<td>
																<span className='badge bg-dark text-white'>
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
																		<div className='fw-bold small d-flex align-items-center gap-2 flex-wrap'>
																			<span>
																				{formatServiceDisplayName(
																					s.name,
																				)}
																			</span>
																			<CountryBadge
																				code={origin.code}
																				compact
																			/>
																		</div>
																		<div
																			className='text-muted'
																			style={{
																				fontSize: '0.75rem',
																			}}>
																			{formatCategoryDisplayName(
																				s.category,
																			)}{' '}
																			• TB {s.average_time}
																		</div>
																	</div>
																</div>
															</td>
															<td>
																<div className='fw-bold text-primary s88-num'>
																	{formatVnd(s.effective_rate)}
																</div>
																<div
																	className='text-muted'
																	style={{ fontSize: '0.72rem' }}>
																	≈{' '}
																	{formatPerUnitVnd(
																		s.effective_rate,
																	)}
																</div>
															</td>
															<td className='small text-muted s88-num'>
																{formatNumber(s.min_qty)} –{' '}
																{formatNumber(s.max_qty)}
															</td>
															<td>
																{s.refill ? (
																	<span className='badge bg-l10-success text-success'>
																		Có BH
																	</span>
																) : (
																	<span className='badge bg-light text-muted border'>
																		Tiêu chuẩn
																	</span>
																)}
															</td>
															<td className='text-end'>
																<Button
																	size='sm'
																	color='primary'
																	isLight
																	onClick={() =>
																		navigate(
																			isAuthenticated
																				? '/new-order'
																				: '/auth-pages/sign-up',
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

									{filteredServices.length > 8 && (
										<div className='text-center mt-3'>
											<Button
												size='sm'
												color='light'
												className='border fw-semibold rounded-pill px-4'
												onClick={() => setShowAllServices((v) => !v)}>
												{showAllServices
													? 'Thu gọn bảng giá'
													: `Xem toàn bộ ${filteredServices.length} gói dịch vụ`}
											</Button>
										</div>
									)}
								</>
							) : (
								<div className='row g-3'>
									{filteredResources.slice(0, 8).map((r) => (
										<div className='col-md-6 col-xl-3' key={r.id}>
											<div className='p-3 rounded-3 border h-100 d-flex flex-column justify-content-between'>
												<div>
													<div className='d-flex align-items-center justify-content-between gap-2 mb-2'>
														<BrandLogo
															brand={inferResourceBrand(r)}
															size={26}
														/>
														<span className='badge bg-l10-success text-success'>
															Sẵn {formatNumber(r.stock_count || 0)}
														</span>
													</div>
													<div className='fw-bold small mb-1'>
														{r.name}
													</div>
													<div
														className='text-muted mb-2'
														style={{ fontSize: '0.75rem' }}>
														{r.category} • {r.warranty}
													</div>
												</div>
												<div className='d-flex justify-content-between align-items-center pt-2 border-top'>
													<span className='fw-bold text-primary s88-num'>
														{formatVnd(r.price)}
													</span>
													<Button
														size='sm'
														color='primary'
														isLight
														onClick={() =>
															navigate(
																isAuthenticated
																	? '/resources'
																	: '/auth-pages/sign-up',
															)
														}>
														Mua ngay
													</Button>
												</div>
											</div>
										</div>
									))}
								</div>
							)}
						</CardBody>
					</Card>
				</div>
			</section>

			{/* ================================================================
			 * 4. ACCOUNT TIER COMPARISON (MARKETS4YOU ACCOUNT-TYPE STYLE)
			 * ================================================================ */}
			<section id='tiers' className='py-5'>
				<div className='container'>
					<div className='text-center mx-auto mb-4' style={{ maxWidth: 660 }}>
						<span className='badge bg-l10-warning text-warning rounded-pill px-3 py-2 fw-semibold mb-2'>
							Tự động nâng hạng theo tổng nạp
						</span>
						<h2 className='fw-bold mb-2'>
							Cấp bậc Thành viên &amp; Chiết khấu trọn đời
						</h2>
						<p className='text-muted mb-0'>
							Tổng nạp tích lũy tự động mở khóa chiết khấu sâu hơn cùng khung Avatar
							VIP nhận diện riêng trên hệ thống.
						</p>
					</div>

					<div className='row g-4'>
						{tiers.map((t, idx) => {
							const featured = t.key === 'agency' || t.key === 'npp';
							return (
								<div className='col-sm-6 col-xl-3' key={t.key}>
									<Card
										stretch
										className={classNames('s88-m4y-tier-card mb-0', {
											'is-featured': featured,
										})}>
										<CardBody className='p-4 d-flex flex-column justify-content-between'>
											<div>
												<div className='d-flex align-items-center justify-content-between mb-3'>
													<UserAvatar
														user={{
															full_name: t.label,
															username: t.key,
															tier: t.key,
															total_deposited: Math.max(
																10000,
																t.minDeposit,
															),
														}}
														size={44}
														showTierRing
													/>
													{t.key === 'npp' && (
														<span className='badge bg-warning text-dark rounded-pill'>
															VIP Cao Nhất
														</span>
													)}
													{t.key === 'agency' && (
														<span className='badge bg-primary text-white rounded-pill'>
															Phổ biến
														</span>
													)}
												</div>
												<h5 className='fw-bold mb-1'>{t.label}</h5>
												<div className='small text-muted mb-3'>
													Mốc nạp:{' '}
													<strong>{formatVnd(t.minDeposit)}</strong>
												</div>
												<div className='display-6 fw-bold text-primary mb-3'>
													-{t.discountPercent}%
												</div>
												<ul className='list-unstyled small text-muted d-flex flex-column gap-2 mb-4'>
													<li className='d-flex align-items-center gap-2'>
														<Icon
															icon='CheckCircle'
															size='sm'
															color='success'
														/>
														Giảm tự động mọi đơn MXH
													</li>
													<li className='d-flex align-items-center gap-2'>
														<Icon
															icon='CheckCircle'
															size='sm'
															color='success'
														/>
														Khung Avatar VIP hạng #{idx + 1}
													</li>
													<li className='d-flex align-items-center gap-2'>
														<Icon
															icon='CheckCircle'
															size='sm'
															color='success'
														/>
														{idx >= 2
															? 'Ưu tiên hỗ trợ & API V2 tốc độ cao'
															: 'Hỗ trợ bảo hành 1 chạm 24/7'}
													</li>
												</ul>
											</div>
											<Button
												className={
													featured
														? 'w-100 s88-hero-btn-primary fw-bold rounded-pill'
														: 'w-100 border fw-semibold rounded-pill'
												}
												color={featured ? 'primary' : 'light'}
												onClick={() =>
													navigate(
														isAuthenticated
															? '/deposit'
															: '/auth-pages/sign-up',
													)
												}>
												{isAuthenticated
													? 'Nâng hạng ngay'
													: 'Mở tài khoản'}
											</Button>
										</CardBody>
									</Card>
								</div>
							);
						})}
					</div>

					{/* 3-Step Onboarding + Payment Methods Strip */}
					<div className='s88-m4y-steps mt-5'>
						<div className='row g-4 align-items-center'>
							{[
								{
									num: '01',
									title: 'Đăng ký miễn phí',
									desc: 'Tạo tài khoản sub88.vn trong 15 giây, bảo mật 2FA tùy chọn.',
								},
								{
									num: '02',
									title: 'Nạp VietQR / USDT',
									desc: 'Chuyển khoản quét mã VietQR hoặc USDT TRC20/BEP20 tiện lợi.',
								},
								{
									num: '03',
									title: 'Tự động xử lý 24/7',
									desc: 'Chọn dịch vụ hoặc kho tài nguyên, theo dõi tiến độ trực tiếp.',
								},
							].map((st) => (
								<div className='col-md-4' key={st.num}>
									<div className='d-flex align-items-start gap-3'>
										<div className='s88-m4y-step-num'>{st.num}</div>
										<div>
											<div className='fw-bold mb-1'>{st.title}</div>
											<div className='small text-muted'>{st.desc}</div>
										</div>
									</div>
								</div>
							))}
						</div>
					</div>
				</div>
			</section>

			{/* ================================================================
			 * 5. DARK OBSIDIAN PARTNER / AFFILIATE 5-LEVEL & CHILD PANEL BAND
			 * ================================================================ */}
			<section
				id='partners'
				className='py-5 s88-m4y-dark-band'
				style={{ marginLeft: '-13px', marginRight: '-13px' }}>
				<div className='container py-lg-3'>
					<div className='row g-4 align-items-center'>
						<div className='col-lg-6'>
							<span className='badge bg-warning text-dark rounded-pill px-3 py-2 fw-bold mb-3'>
								Chương trình Đối tác &amp; Nhà đầu tư
							</span>
							<h2 className='fw-bold text-white mb-3' style={{ fontSize: '2rem' }}>
								Kiếm thu nhập thụ động tới{' '}
								<span style={{ color: '#fbbf24' }}>12% hoa hồng</span> hoặc sở hữu
								Web Con riêng
							</h2>
							<p className='text-white-50 mb-4' style={{ lineHeight: 1.65 }}>
								Dù bạn là cộng tác viên chia sẻ link giới thiệu (5 cấp bậc tăng dần
								từ 3% → 12%) hay nhà đầu tư muốn mở website bán dịch vụ thương hiệu
								riêng, {brandName} đều có sẵn hạ tầng tự động 100%.
							</p>
							<div className='d-flex flex-wrap gap-3'>
								<Button
									size='lg'
									className='s88-hero-btn-primary rounded-pill px-4 fw-bold'
									onClick={() =>
										navigate(isAuthenticated ? '/tools' : '/auth-pages/sign-up')
									}>
									Tham gia Đối tác ngay
								</Button>
								<Button
									color='light'
									size='lg'
									className='rounded-pill px-4 fw-semibold'
									onClick={() => navigate('/terms')}>
									Chính sách hợp tác
								</Button>
							</div>
						</div>

						<div className='col-lg-6'>
							<div className='row g-3'>
								{[
									{
										tag: 'AFFILIATE 5 CẤP',
										val: '3% → 12%',
										desc: 'Tự động nâng cấp theo F1 nạp tiền thật — cộng thẳng ví chính.',
									},
									{
										tag: 'THUÊ WEB CON',
										val: '299K / tháng',
										desc: 'Tên miền & logo riêng, tự đặt giá bán và đồng bộ kho S88.',
									},
									{
										tag: 'API V2 JSON',
										val: 'Realtime',
										desc: 'Tích hợp đặt đơn MXH & mua tài nguyên trực tiếp vào tool/web.',
									},
									{
										tag: '6 CÔNG CỤ MMO',
										val: 'Miễn phí 100%',
										desc: 'Lấy mã 2FA, tách UID/định dạng, tạo mật khẩu mạnh & mã QR.',
									},
								].map((box) => (
									<div className='col-sm-6' key={box.tag}>
										<div className='s88-m4y-dark-card h-100'>
											<div
												className='fw-bold text-uppercase mb-1'
												style={{
													fontSize: '0.7rem',
													letterSpacing: '0.08em',
													color: '#fca5a5',
												}}>
												{box.tag}
											</div>
											<div className='fs-4 fw-bold text-white mb-2'>
												{box.val}
											</div>
											<div className='small text-white-50'>{box.desc}</div>
										</div>
									</div>
								))}
							</div>
						</div>
					</div>
				</div>
			</section>

			{/* ================================================================
			 * 6. SOCIAL PROOF + FAQ
			 * ================================================================ */}
			<section id='faq' className='py-5'>
				<div className='container'>
					<div className='row g-4 align-items-start'>
						<div className='col-lg-5'>
							<h3 className='fw-bold mb-3'>Khách hàng đồng hành cùng {siteDomain}</h3>
							<div className='d-flex flex-column gap-3'>
								{DEMO_REVIEWS.map((r) => (
									<Card key={r.name} className='mb-0'>
										<CardBody className='p-3'>
											<div className='d-flex align-items-center gap-3 mb-2'>
												<div
													className='rounded-circle d-flex align-items-center justify-content-center fw-bold text-white flex-shrink-0'
													style={{
														width: 38,
														height: 38,
														background:
															'linear-gradient(135deg, #0f172a 0%, #d92d20 100%)',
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

						<div className='col-lg-7'>
							<h3 className='fw-bold mb-3'>Câu hỏi thường gặp</h3>
							<div className='d-flex flex-column gap-2'>
								{SHORT_FAQS.map((item, idx) => {
									const isOpen = openFaqIdx === idx;
									return (
										<Card key={item.q} className='mb-0'>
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

			{/* ================================================================
			 * 7. INSTITUTIONAL FOOTER WITH LEGAL COMPLIANCE DISCLAIMER
			 * ================================================================ */}
			<footer
				className='py-5 border-top'
				style={{ marginLeft: '-13px', marginRight: '-13px' }}>
				<div className='container'>
					<div className='row g-4 mb-4'>
						<div className='col-lg-5'>
							<Logo height={36} />
							<div className='small text-muted mt-2' style={{ maxWidth: 400 }}>
								{overview?.site.footer_text ||
									`${brandName} (${siteDomain}) — ${yearsExp} vận hành hệ sinh thái dịch vụ MXH & Kho Tài Nguyên Số tự động 24/7.`}
							</div>
						</div>
						<div className='col-6 col-lg-3 small d-flex flex-column gap-2'>
							<div className='fw-bold text-body'>Điều hướng</div>
							<a href='#pillars' className='text-decoration-none text-muted'>
								Giải pháp dịch vụ
							</a>
							<a href='#catalog' className='text-decoration-none text-muted'>
								Bảng giá &amp; Kho Tài Nguyên
							</a>
							<a href='#tiers' className='text-decoration-none text-muted'>
								Cấp bậc thành viên
							</a>
							<Link
								to='/terms'
								className='text-decoration-none text-primary fw-semibold'>
								Điều khoản &amp; Chính sách sử dụng
							</Link>
						</div>
						<div className='col-6 col-lg-4 small'>
							<div className='fw-bold text-body mb-2'>Hỗ trợ trực tuyến</div>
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
										className='btn btn-sm btn-light border'>
										Zalo
									</a>
								)}
								{overview?.site.support_telegram && (
									<a
										href={overview.site.support_telegram}
										target='_blank'
										rel='noreferrer'
										className='btn btn-sm btn-light border'>
										Telegram
									</a>
								)}
								{overview?.site.support_facebook && (
									<a
										href={overview.site.support_facebook}
										target='_blank'
										rel='noreferrer'
										className='btn btn-sm btn-light border'>
										Facebook
									</a>
								)}
							</div>
						</div>
					</div>

					{/* Legal & Compliance Disclaimer Strip (Markets4you-style institutional transparency) */}
					<div
						className='p-3 rounded-3 border bg-light small text-muted mb-3'
						style={{ fontSize: '0.78rem', lineHeight: 1.6 }}>
						<strong>Tuyên bố tuân thủ pháp lý:</strong> {brandName} ({siteDomain}) là
						nền tảng trung gian công nghệ độc lập, không trực thuộc bất kỳ mạng xã hội
						thứ ba nào. Người dùng chịu hoàn toàn trách nhiệm pháp lý đối với nội dung
						và mục đích sử dụng theo Luật An ninh mạng Việt Nam và pháp luật quốc tế.
						Vui lòng đọc kỹ{' '}
						<Link to='/terms' className='text-primary fw-semibold text-decoration-none'>
							Điều khoản &amp; Chính sách sử dụng
						</Link>{' '}
						trước khi giao dịch.
					</div>

					<div className='text-center text-muted small'>
						© {new Date().getFullYear()} <strong>{brandName}</strong> ({siteDomain}) •{' '}
						{yearsExp} vận hành uy tín.
					</div>
				</div>
			</footer>
		</PageWrapper>
	);
};

export default LandingPage;
