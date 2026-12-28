import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import classNames from 'classnames';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import Icon from '../../components/icon/Icon';
import Logo from '../../components/Logo';
import Input from '../../components/bootstrap/forms/Input';
import Spinner from '../../components/bootstrap/Spinner';
import AuthContext from '../../contexts/authContext';
import useDarkMode from '../../hooks/useDarkMode';
import BrandLogo, { inferResourceBrand } from '../../components/s88/BrandLogo';
import { CountryBadge, inferServiceOrigin } from '../../components/s88/CountryFlag';
import UserAvatar from '../../components/s88/UserAvatar';
import AnniversaryCrest from '../../components/s88/AnniversaryCrest';
import PromoPercent3D from '../../components/s88/PromoPercent3D';
import LanguageToggleButton from '../../components/s88/LanguageToggleButton';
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

const MARQUEE_AWARDS = [
	{
		year: '6+ NĂM KINH NGHIỆM',
		title: 'Đồng Hành Bền Bỉ',
		desc: 'Phiên bản nâng cấp mới - nhanh và ổn định hơn',
	},
	{
		year: 'CHẤT LƯỢNG CAO',
		title: 'Tương Tác Chuẩn Thật',
		desc: 'Phân loại rõ gói Việt Nam & Quốc tế',
	},
	{
		year: 'BẢO HÀNH 1 CHẠM',
		title: 'Refill Tự Động',
		desc: 'Bù lượt tức thì ngay trong lịch sử đơn',
	},
	{
		year: 'CHÍNH SÁCH RÕ RÀNG',
		title: 'Tự Hoàn Tiền Đơn Lỗi',
		desc: 'Cộng lại số dư tự động khi server gián đoạn',
	},
	{
		year: 'DRIP-FEED',
		title: 'Chạy Nhỏ Giọt Tự Nhiên',
		desc: 'Chia đều theo khung giờ, an toàn cho kênh',
	},
	{
		year: 'GIAO SAU 1 GIÂY',
		title: 'Kho Tài Nguyên Sẵn Hàng',
		desc: 'Nhận dữ liệu & tải file .TXT ngay lập tức',
	},
	{
		year: 'BẢO MẬT ĐA LỚP',
		title: '2FA Email & Authenticator',
		desc: 'Cảnh báo đăng nhập thiết bị lạ tức thì',
	},
];

const PAYMENT_COL_A = [
	{ name: 'VietQR Tự Động', sub: 'Quét mã tự điền nội dung', accent: '#10b981', code: 'QR' },
	{ name: 'Vietcombank', sub: 'Chuyển khoản nhanh liên NH', accent: '#059669', code: 'VCB' },
	{ name: 'USDT TRC20', sub: 'Tỉ giá tự động + Thưởng', accent: '#14b8a6', code: 'TRC' },
	{ name: 'Ví MoMo', sub: 'Nạp tiện lợi trên di động', accent: '#ec4899', code: 'MM' },
	{ name: 'MB Bank', sub: 'Đối soát giao dịch tức thì', accent: '#3b82f6', code: 'MB' },
];

const PAYMENT_COL_B = [
	{ name: 'USDT BEP20', sub: 'Phí mạng lưới siêu thấp', accent: '#f59e0b', code: 'BEP' },
	{ name: 'Techcombank', sub: 'Miễn phí chuyển liên NH', accent: '#ef4444', code: 'TCB' },
	{ name: 'Giftcode S88', sub: 'Nhập mã cộng thẳng ví', accent: '#a855f7', code: 'GIFT' },
	{ name: '2FA Email/App', sub: 'Xác thực 2 lớp an toàn', accent: '#0ea5e9', code: '2FA' },
	{ name: 'Bảo hành Refill', sub: 'Bù lượt tự động 1 chạm', accent: '#22c55e', code: 'BH' },
];

const CLIENT_REVIEWS = [
	{
		name: 'Minh Quân',
		role: 'Chủ Shop TikTok • Hà Nội',
		avatar: '/assets/s88/avatars/user-av-1.jpg',
		rating: '5.0',
		quote: 'Mình chạy seeding bán hàng ở S88 mấy năm nay rồi. Ưng nhất là chế độ nhỏ giọt lên đều như người thật, video dễ vào đề xuất mà không lo bị bóp kênh.',
	},
	{
		name: 'Thu Hà',
		role: 'Quản lý Agency • TP.HCM',
		avatar: '/assets/s88/avatars/user-av-4.jpg',
		rating: '5.0',
		quote: 'Bên mình nhận dự án cho nhiều thương hiệu nên rất cần nơi làm việc rõ ràng. Ở S88 gói nào có bảo hành ghi rất cụ thể, bấm Refill một chạm là bù ngay.',
	},
	{
		name: 'Quốc Khánh',
		role: 'Team Leader MMO • Đà Nẵng',
		avatar: '/assets/s88/avatars/user-av-2.jpg',
		rating: '5.0',
		quote: 'Mua tài nguyên thanh toán xong tải file .TXT trong 1 giây không phải chờ duyệt tay. Có sẵn bộ công cụ miễn phí và hoa hồng giới thiệu 12% quá hợp lý.',
	},
	{
		name: 'Ngọc Ánh',
		role: 'Kinh doanh Mỹ phẩm • Hải Phòng',
		avatar: '/assets/s88/avatars/user-av-5.jpg',
		rating: '5.0',
		quote: 'Mỗi lần livestream hoặc ra bài bán hàng mới mình đều chạy tăng mắt và tương tác trên S88. Khách vào thấy bài sôi nổi là chốt đơn nhanh hơn hẳn.',
	},
	{
		name: 'Hoàng Nam',
		role: 'Chủ Web Con Đại Lý • Cần Thơ',
		avatar: '/assets/s88/avatars/av-5.jpg',
		rating: '5.0',
		quote: 'Thuê Web Con ở đây chỉ 299K/tháng mà đồng bộ sạch sẽ toàn bộ dịch vụ, tự chỉnh giá bán riêng. Hệ thống chạy tự động mượt nên gần như không mất công trực.',
	},
	{
		name: 'Lan Phương',
		role: 'Nhà sáng tạo nội dung • TP.HCM',
		avatar: '/assets/s88/avatars/user-av-3.jpg',
		rating: '5.0',
		quote: 'Giao diện mới dễ dùng hơn nhiều, tìm gói theo cờ Việt Nam hay Quốc tế cực nhanh. Thích nhất là tính năng lưu link khách quen đỡ phải copy đi copy lại.',
	},
	{
		name: 'Đức Anh',
		role: 'Chạy quảng cáo Facebook • Hà Nội',
		avatar: '/assets/s88/avatars/av-7.jpg',
		rating: '5.0',
		quote: 'Mình thường buff like và cảm xúc bài ads trước khi vít ngân sách. Tốc độ khởi chạy sau 30 giây rất đúng nhịp, gói bảo hành chạy ổn định và ít tụt.',
	},
	{
		name: 'Bảo Trâm',
		role: 'Chủ Thương hiệu Thời trang • Đà Lạt',
		avatar: '/assets/s88/avatars/av-8.jpg',
		rating: '5.0',
		quote: 'Đội ngũ hỗ trợ phản hồi rất nhanh và có tâm. Có lần mình dán nhầm link bài viết chưa mở công khai, hệ thống tự hoàn tiền về ví ngay không phải chờ lâu.',
	},
	{
		name: 'Tuấn Kiệt',
		role: 'Chủ kênh YouTube & Reels • Bình Dương',
		avatar: '/assets/s88/avatars/av-9.jpg',
		rating: '5.0',
		quote: 'Dùng API V2 kết nối thẳng vào hệ thống nội bộ của team hơn 2 năm nay. Chiết khấu cấp đại lý tốt, đối soát số dư rõ ràng từng đơn nên rất yên tâm.',
	},
];

const SHORT_FAQS = [
	{
		q: 'Sử dụng dịch vụ tại S88 Social Media có an toàn cho kênh Facebook, TikTok không?',
		a: 'Hoàn toàn an toàn. Bạn chỉ cần đăng nhập tài khoản trên hệ thống S88 và dán đường dẫn (Link) công khai của bài viết, video hoặc trang cá nhân cần tăng tương tác. S88 không bao giờ yêu cầu mật khẩu Facebook, TikTok hay quyền quản trị kênh của bạn.',
	},
	{
		q: 'Chính sách bảo hành (Refill) và xử lý khi đơn gặp lỗi hoạt động ra sao?',
		a: 'Các gói có gắn nhãn Bảo hành đều hỗ trợ nút Refill 1 chạm trực tiếp trong Lịch sử đơn hàng. Trường hợp đơn thiếu số lượng hoặc server tạm gián đoạn, hệ thống sẽ tự động cộng lại phần tiền tương ứng về ví của bạn.',
	},
	{
		q: 'Phiên bản nâng cấp mới của S88 Social Media có những tiện ích nổi bật nào?',
		a: 'Ngoài hệ thống đặt đơn tự động siêu tốc, bạn có sẵn Lưu Link Khách Quen, Chạy nhỏ giọt Drip-Feed, Kho Tài Nguyên giao trong 1 giây, Bảo mật 2FA (Email / Google Authenticator), Cảnh báo thiết bị lạ và bộ công cụ MMO miễn phí.',
	},
	{
		q: 'Tôi muốn hợp tác nhận hoa hồng 5 cấp hoặc mở Web Con thương hiệu riêng thì bắt đầu ra sao?',
		a: 'Chỉ cần tạo 1 tài khoản miễn phí trên S88 Social Media, bạn có ngay link giới thiệu hưởng hoa hồng 3% → 12% trọn đời, API Key V2 và cổng đăng ký Thuê Web Con đồng bộ toàn bộ dịch vụ.',
	},
];

const ArrowCircle: React.FC = () => (
	<span className='m4y-btn-arrow-circle' aria-hidden='true'>
		<Icon icon='ArrowForward' size='sm' />
	</span>
);

type S88IconName =
	| 'growth'
	| 'shield'
	| 'vault'
	| 'spark'
	| 'userPlus'
	| 'qr'
	| 'rocket'
	| 'award'
	| 'orders'
	| 'bolt'
	| 'refresh'
	| 'wallet'
	| 'users';

const S88VectorIcon: React.FC<{ name: S88IconName; size?: number }> = ({ name, size = 22 }) => (
	<svg
		width={size}
		height={size}
		viewBox='0 0 24 24'
		fill='none'
		stroke='currentColor'
		strokeWidth={2}
		strokeLinecap='round'
		strokeLinejoin='round'
		aria-hidden='true'>
		{name === 'growth' && (
			<>
				<polyline points='22 7 13.5 15.5 8.5 10.5 2 17' />
				<polyline points='16 7 22 7 22 13' />
			</>
		)}
		{name === 'shield' && (
			<>
				<path d='M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' />
				<path d='m9 12 2 2 4-4' />
			</>
		)}
		{name === 'vault' && (
			<>
				<path d='M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z' />
				<path d='m3.3 7 8.7 5 8.7-5' />
				<path d='M12 22V12' />
			</>
		)}
		{name === 'spark' && (
			<>
				<path d='M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3z' />
				<path d='M19 3v4' />
				<path d='M21 5h-4' />
			</>
		)}
		{name === 'userPlus' && (
			<>
				<path d='M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' />
				<circle cx='9' cy='7' r='4' />
				<line x1='19' y1='8' x2='19' y2='14' />
				<line x1='22' y1='11' x2='16' y2='11' />
			</>
		)}
		{name === 'qr' && (
			<>
				<rect x='3' y='3' width='7' height='7' rx='1.5' />
				<rect x='14' y='3' width='7' height='7' rx='1.5' />
				<rect x='3' y='14' width='7' height='7' rx='1.5' />
				<path d='M14 14h3v3h-3z' />
				<path d='M19 19h2v2h-2z' />
				<path d='M14 20h3' />
				<path d='M20 14v3' />
			</>
		)}
		{name === 'rocket' && (
			<>
				<path d='M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z' />
				<path d='m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z' />
				<path d='M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0' />
				<path d='M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5' />
			</>
		)}
		{name === 'award' && (
			<>
				<circle cx='12' cy='8' r='6' />
				<path d='M15.477 12.89 17 22l-5-3-5 3 1.523-9.11' />
			</>
		)}
		{name === 'orders' && (
			<>
				<path d='M22 11.08V12a10 10 0 1 1-5.93-9.14' />
				<polyline points='22 4 12 14.01 9 11.01' />
			</>
		)}
		{name === 'bolt' && <polygon points='13 2 3 14 12 14 11 22 21 10 12 10 13 2' />}
		{name === 'refresh' && (
			<>
				<path d='M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8' />
				<path d='M21 3v5h-5' />
				<path d='M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16' />
				<path d='M8 16H3v5' />
			</>
		)}
		{name === 'wallet' && (
			<>
				<path d='M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1' />
				<path d='M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4' />
			</>
		)}
		{name === 'users' && (
			<>
				<path d='M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' />
				<circle cx='9' cy='7' r='4' />
				<path d='M22 21v-2a4 4 0 0 0-3-3.87' />
				<path d='M16 3.13a4 4 0 0 1 0 7.75' />
			</>
		)}
	</svg>
);

const LandingPage = () => {
	const { isAuthenticated, isAdmin } = useContext(AuthContext);
	const { darkModeStatus } = useDarkMode();
	const navigate = useNavigate();
	const [searchParams] = useSearchParams();
	const rootRef = useRef<HTMLDivElement | null>(null);

	useEffect(() => {
		const refCode = (searchParams.get('ref') || '').trim();
		if (refCode) localStorage.setItem('s88_ref_code', refCode);
	}, [searchParams]);

	const [overview, setOverview] = useState<IPublicOverview | null>(null);
	const [services, setServices] = useState<ISmmService[]>([]);
	const [resources, setResources] = useState<IResourceProduct[]>([]);
	const [loading, setLoading] = useState<boolean>(true);
	const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

	// Dynamic Banner Hero Slider (3 interactive slides with 6s auto-advance + touch swipe)
	const [heroSlide, setHeroSlide] = useState<number>(0);
	const [heroPaused, setHeroPaused] = useState<boolean>(false);
	const touchStartXRef = useRef<number | null>(null);

	// Catalog explorer state
	const [catalogTab, setCatalogTab] = useState<'smm' | 'resources'>('smm');
	const [selectedPlatform, setSelectedPlatform] = useState<string>('all');
	const [selectedResCategory, setSelectedResCategory] = useState<string>('all');
	const [search, setSearch] = useState<string>('');
	const [refillOnly, setRefillOnly] = useState<boolean>(false);
	const [showAllServices, setShowAllServices] = useState<boolean>(false);
	const [openFaqIdx, setOpenFaqIdx] = useState<number>(0);

	// Quick Cost Estimator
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

	// Hero 3-slide auto-rotation (3.5s per slide - snappy & lively rhythm)
	useEffect(() => {
		if (heroPaused) return undefined;
		const t = window.setInterval(() => {
			setHeroSlide((s) => (s + 1) % 3);
		}, 3500);
		return () => window.clearInterval(t);
	}, [heroPaused]);

	// Scroll Reveal Observer (triggers entrance choreography on every widget!)
	useEffect(() => {
		const root = rootRef.current;
		if (!root) return undefined;
		const items = Array.from(root.querySelectorAll('.m4y-reveal'));
		if (typeof IntersectionObserver === 'undefined') {
			items.forEach((el) => el.classList.add('is-visible'));
			return undefined;
		}
		const io = new IntersectionObserver(
			(entries) => {
				entries.forEach((entry) => {
					if (entry.isIntersecting) {
						entry.target.classList.add('is-visible');
						io.unobserve(entry.target);
					}
				});
			},
			{ threshold: 0.1, rootMargin: '0px 0px -24px 0px' },
		);
		items.forEach((el) => io.observe(el));
		return () => io.disconnect();
	}, [loading]);

	const brandName = overview?.site.name || 'S88 Social Media';
	const yearsExp = overview?.site.landing_years_exp || '6+ Năm';
	const publicBase = process.env.PUBLIC_URL || '';
	const heroImgSrc =
		(overview?.site.hero_image || '').trim() || `${publicBase}/assets/s88/hero-showcase.jpg`;

	const heroSlides = useMemo(
		() => [
			{
				eyebrow:
					overview?.site.hero_badge || 'S88 SOCIAL MEDIA • GIẢI PHÁP TĂNG TƯƠNG TÁC SỐ',
				title: overview?.site.hero_title
					? `${overview.site.hero_title} ${overview.site.hero_highlight || brandName}`
					: 'Bứt Phá Tương Tác\nNâng Tầm Thương Hiệu',
				desc:
					overview?.site.hero_description ||
					'Giúp bài viết, video và livestream trên Facebook, TikTok, Instagram nổi bật chỉ sau 30 giây - tương tác lên đều tự nhiên, an toàn cho kênh của bạn',
				ctaLabel: isAuthenticated ? 'Vào Bảng Điều Khiển' : 'Dùng Thử Miễn Phí',
				ctaAction: () => navigate(isAuthenticated ? '/dashboard' : '/auth-pages/sign-up'),
				accent: 'crimson',
				metricA: {
					val: yearsExp,
					lbl: 'Kinh nghiệm vận hành',
					ico: 'award' as S88IconName,
				},
				metricB: {
					val: `${formatNumber(overview?.stats.orders || 12484)}+`,
					lbl: 'Đơn hàng hoàn tất',
					ico: 'orders' as S88IconName,
				},
				metricC: {
					val: '99.9%',
					lbl: 'Hệ thống tự động',
					ico: 'bolt' as S88IconName,
				},
			},
			{
				eyebrow:
					overview?.site.hero_slide2_badge || 'BẢO HÀNH RÕ RÀNG • ĐỒNG HÀNH LÂU DÀI',
				title:
					overview?.site.hero_slide2_title ||
					'Chạy Đủ Số - Bảo Hành Thật\nAn Tâm Từng Đơn Hàng',
				desc:
					overview?.site.hero_slide2_desc ||
					'Công khai tốc độ và thời hạn bảo hành ngay trước khi đặt - tụt là bấm Refill bù lượt chỉ 1 chạm, tự động hoàn tiền nếu đơn phát sinh lỗi',
				ctaLabel: 'Xem Gói Có Bảo Hành',
				ctaAction: () => {
					setCatalogTab('smm');
					setRefillOnly(true);
					document.getElementById('platforms')?.scrollIntoView({ behavior: 'smooth' });
				},
				accent: 'amber',
				metricA: {
					val: '1 Chạm',
					lbl: 'Bảo hành bù lượt',
					ico: 'refresh' as S88IconName,
				},
				metricB: {
					val: 'Tự Động',
					lbl: 'Hoàn tiền đơn lỗi',
					ico: 'wallet' as S88IconName,
				},
				metricC: {
					val: '99.9%',
					lbl: 'Hệ thống tự động',
					ico: 'bolt' as S88IconName,
				},
			},
			{
				eyebrow:
					overview?.site.hero_slide3_badge || 'ĐẶC QUYỀN ĐỐI TÁC • WEB CON & AFFILIATE',
				title:
					overview?.site.hero_slide3_title ||
					'Bán Hàng Nhàn Hơn\nThu Nhập Tăng Đều Mỗi Tháng',
				desc:
					overview?.site.hero_slide3_desc ||
					'Kho tài nguyên sẵn hàng giao sau 1 giây, mở Web Con thương hiệu riêng chỉ 299K/tháng và nhận hoa hồng giới thiệu tới 12% trọn đời',
				ctaLabel: 'Trở Thành Đối Tác',
				ctaAction: () =>
					document.getElementById('partnership')?.scrollIntoView({ behavior: 'smooth' }),
				accent: 'teal',
				metricA: {
					val: `${formatNumber(overview?.stats.resource_stock || 138)}+`,
					lbl: 'Tài nguyên sẵn kho',
					ico: 'vault' as S88IconName,
				},
				metricB: {
					val: '3% → 12%',
					lbl: 'Hoa hồng 5 cấp',
					ico: 'users' as S88IconName,
				},
				metricC: {
					val: '99.9%',
					lbl: 'Hệ thống tự động',
					ico: 'bolt' as S88IconName,
				},
			},
		],
		[overview, yearsExp, brandName, isAuthenticated, navigate],
	);

	const activeSlide = heroSlides[heroSlide] || heroSlides[0];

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

	const visibleServices = showAllServices ? filteredServices : filteredServices.slice(0, 7);

	const selectedCalcService = useMemo(
		() => services.find((s) => s.id === calcServiceId) || services[0] || null,
		[services, calcServiceId],
	);

	const estimatedCost = selectedCalcService
		? Math.round((selectedCalcService.effective_rate * Math.max(0, calcQty)) / 1000)
		: 0;

	const bonusPct = overview?.promo_bonus?.effective_percent || 0;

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

	const maxDiscountPct = Math.max(10, ...tiers.map((t) => Number(t.discountPercent || 0)));

	const landingAffLevels = overview?.affiliate_levels?.length
		? overview.affiliate_levels.slice(0, 5)
		: [
				{
					level: 1,
					key: 'starter',
					name: 'Khởi đầu',
					percent: 3,
					min_active_refs: 0,
					min_f1_deposited: 0,
					badge_color: 'secondary',
				},
				{
					level: 2,
					key: 'connector',
					name: 'Kết nối',
					percent: 5,
					min_active_refs: 3,
					min_f1_deposited: 2000000,
					badge_color: 'info',
				},
				{
					level: 3,
					key: 'partner',
					name: 'Cộng tác',
					percent: 7,
					min_active_refs: 10,
					min_f1_deposited: 10000000,
					badge_color: 'success',
				},
				{
					level: 4,
					key: 'ambassador',
					name: 'Đại sứ',
					percent: 9,
					min_active_refs: 25,
					min_f1_deposited: 35000000,
					badge_color: 'danger',
				},
				{
					level: 5,
					key: 'diamond',
					name: 'Kim Cương',
					percent: 12,
					min_active_refs: 60,
					min_f1_deposited: 100000000,
					badge_color: 'warning',
				},
		  ];

	const maxAffPct = Math.max(12, ...landingAffLevels.map((lv) => Number(lv.percent || 0)));

	const childPanelPriceK = Math.round((overview?.child_panel_price_monthly || 299000) / 1000);

	const affRankIcons = ['FlashOn', 'Share', 'Stars', 'MilitaryTech', 'EmojiEvents'];
	const tierRankIcons = ['PersonOutline', 'StarHalf', 'Stars', 'EmojiEvents'];

	return (
		<PageWrapper
			isProtected={false}
			className='m4y-page-shell'
			title={`${brandName} - Nền tảng Tăng Tương Tác & Tài Nguyên Số`}>
			<div ref={rootRef} className={classNames('m4y-root', { 'is-light': !darkModeStatus })}>
				{/* ================================================================
				 * 0. FLOATING GLASS NAVBAR (Exact 40px aligned controls)
				 * ================================================================ */}
				<header className='m4y-navbar sticky-top'>
					<div className='container-xxl px-3 px-lg-5 h-100 d-flex align-items-center justify-content-between gap-2 gap-xl-3'>
						<div
							role='presentation'
							className='cursor-pointer d-flex align-items-center gap-2 flex-shrink-0'
							onClick={() => navigate('/')}>
							<Logo height={35} />
							<AnniversaryCrest
								yearsText={yearsExp}
								variant='pill'
								className='d-none d-sm-inline-flex'
							/>
						</div>

						<nav className='d-none d-lg-flex align-items-center m4y-nav-links'>
							<a href='#masonry'>Dịch vụ</a>
							<a href='#steps'>Cách bắt đầu</a>
							<a href='#promotions'>Ưu đãi</a>
							<a href='#partnership'>Đối tác</a>
							<a href='#platforms'>Nền tảng &amp; Giá</a>
							<Link to='/terms'>Điều khoản</Link>
						</nav>

						<div className='d-flex align-items-center gap-2 flex-shrink-0'>
							<LanguageToggleButton variant='landing' includeAppearance />
							{isAuthenticated ? (
								<>
									{isAdmin && (
										<button
											type='button'
											className='m4y-btn-ghost is-sm d-none d-sm-inline-flex'
											onClick={() => navigate('/admin')}>
											Admin Studio
										</button>
									)}
									<button
										type='button'
										className='m4y-btn-white is-sm'
										onClick={() => navigate('/dashboard')}>
										<span>Bảng điều khiển</span>
										<ArrowCircle />
									</button>
								</>
							) : (
								<>
									<button
										type='button'
										className='m4y-btn-ghost is-sm d-none d-sm-inline-flex'
										onClick={() => navigate('/auth-pages/login')}>
										Đăng nhập
									</button>
									<button
										type='button'
										className='m4y-btn-white is-sm'
										onClick={() => navigate('/auth-pages/sign-up')}>
										<span>Tạo Tài Khoản</span>
										<ArrowCircle />
									</button>
								</>
							)}
							<button
								type='button'
								className='m4y-icon-btn d-lg-none'
								aria-label='Menu'
								onClick={() => setMobileMenuOpen((v) => !v)}>
								<Icon icon={mobileMenuOpen ? 'Close' : 'Menu'} size='sm' />
							</button>
						</div>
					</div>

					{mobileMenuOpen && (
						<div className='m4y-mobile-drawer d-lg-none px-4 pb-4 pt-2'>
							<div className='d-flex flex-column gap-2 mb-3'>
								{[
									{ href: '#masonry', label: 'Dịch vụ & Kho Tài Nguyên' },
									{ href: '#steps', label: '3 bước bắt đầu' },
									{ href: '#promotions', label: 'Ưu đãi đặc biệt' },
									{ href: '#partnership', label: `Đối tác & Hoa hồng ${maxAffPct}%` },
									{ href: '#platforms', label: 'Nền tảng & Bảng giá live' },
								].map((l) => (
									<a
										key={l.href}
										href={l.href}
										className='m4y-mobile-link'
										onClick={() => setMobileMenuOpen(false)}>
										{l.label}
									</a>
								))}
								<Link to='/terms' className='m4y-mobile-link'>
									Điều khoản &amp; Pháp lý
								</Link>
							</div>
							{!isAuthenticated && (
								<div className='d-flex gap-2'>
									<button
										type='button'
										className='m4y-btn-ghost is-sm flex-grow-1 justify-content-center'
										onClick={() => navigate('/auth-pages/login')}>
										Đăng nhập
									</button>
									<button
										type='button'
										className='m4y-btn-white is-sm flex-grow-1 justify-content-center'
										onClick={() => navigate('/auth-pages/sign-up')}>
										<span>Tạo Tài Khoản</span>
									</button>
								</div>
							)}
						</div>
					)}
				</header>

				{/* ================================================================
				 * 1. DYNAMIC BANNER - SILKY HORIZONTAL SLIDER + MORPHING DOTS
				 * ================================================================ */}
				<section
					className={`m4y-dynamic-banner is-accent-${activeSlide.accent}`}
					onMouseEnter={() => setHeroPaused(true)}
					onMouseLeave={() => setHeroPaused(false)}
					onTouchStart={(e) => {
						touchStartXRef.current = e.touches[0]?.clientX ?? null;
					}}
					onTouchEnd={(e) => {
						if (touchStartXRef.current === null) return;
						const delta = (e.changedTouches[0]?.clientX ?? 0) - touchStartXRef.current;
						touchStartXRef.current = null;
						if (Math.abs(delta) > 45) {
							setHeroSlide((s) =>
								delta < 0
									? (s + 1) % heroSlides.length
									: (s - 1 + heroSlides.length) % heroSlides.length,
							);
						}
					}}>
					{/* Background Ambient Visual Layer (Smooth Ken Burns, no hard flash) */}
					<div className='m4y-banner-bg-layer' aria-hidden='true'>
						<img src={heroImgSrc} alt='' className='m4y-banner-bg-img' />
						<div className='m4y-banner-bg-scrim' />
						<div className='m4y-banner-orb is-primary' />
						<div className='m4y-banner-orb is-secondary' />
					</div>

					<div
						className='container-fluid px-3 px-sm-4 px-lg-5 position-relative m4y-banner-inner mx-auto'
						style={{ maxWidth: 1480 }}>
						<div className='row align-items-center g-4 g-xl-5 w-100 mx-0'>
							{/* Silky GPU Horizontal Track Slider (Zero jump, exact Markets4you feel!) */}
							<div className='col-lg-6 px-0 pe-lg-4'>
								<div className='m4y-hero-viewport'>
									<div
										className='m4y-hero-track'
										style={{
											transform: `translate3d(-${heroSlide * 100}%, 0, 0)`,
										}}>
										{heroSlides.map((sl, idx) => (
											<div
												key={sl.eyebrow}
												className={classNames('m4y-hero-slide', {
													'is-active': heroSlide === idx,
												})}>
												<div className='m4y-slide-eyebrow mb-3'>
													<span className='m4y-green-dot' />
													<span>{sl.eyebrow}</span>
												</div>

												<h1
													className='m4y-hero-title mb-3'
													style={{ whiteSpace: 'pre-line' }}>
													{sl.title}
												</h1>

												<p className='m4y-hero-desc mb-4'>{sl.desc}</p>

												<div className='d-flex flex-wrap align-items-center gap-3 mb-4 m4y-hero-actions'>
													<button
														type='button'
														className='m4y-btn-white'
														onClick={sl.ctaAction}>
														<span>{sl.ctaLabel}</span>
														<ArrowCircle />
													</button>
													<a
														href='#platforms'
														className='m4y-btn-ghost is-lg'>
														Xem bảng giá
													</a>
												</div>

												{/* Prominent Sculpted KPI Cards with Vector Icons */}
												<div className='m4y-hero-kpi-grid'>
													<div className='m4y-hero-kpi-card is-gold'>
														<div className='m4y-hero-kpi-head'>
															<span className='m4y-hero-kpi-ico is-gold'>
																<S88VectorIcon
																	name={sl.metricA.ico}
																	size={17}
																/>
															</span>
															<div className='m4y-hero-kpi-val s88-num'>
																{sl.metricA.val}
															</div>
														</div>
														<div className='m4y-hero-kpi-lbl'>
															{sl.metricA.lbl}
														</div>
													</div>
													<div className='m4y-hero-kpi-card is-crimson'>
														<div className='m4y-hero-kpi-head'>
															<span className='m4y-hero-kpi-ico is-crimson'>
																<S88VectorIcon
																	name={sl.metricB.ico}
																	size={17}
																/>
															</span>
															<div className='m4y-hero-kpi-val s88-num'>
																{sl.metricB.val}
															</div>
														</div>
														<div className='m4y-hero-kpi-lbl'>
															{sl.metricB.lbl}
														</div>
													</div>
													<div className='m4y-hero-kpi-card is-emerald'>
														<div className='m4y-hero-kpi-head'>
															<span className='m4y-hero-kpi-ico is-emerald'>
																<S88VectorIcon
																	name={sl.metricC.ico}
																	size={17}
																/>
															</span>
															<div className='m4y-hero-kpi-val s88-num'>
																{sl.metricC.val}
															</div>
														</div>
														<div className='m4y-hero-kpi-lbl'>
															{sl.metricC.lbl}
														</div>
													</div>
												</div>
											</div>
										))}
									</div>
								</div>
							</div>

							{/* Right Wider Floating 3D Motion Showcase Card (Stretches cleanly toward edge!) */}
							<div className='col-lg-6 d-none d-lg-block px-0 ps-lg-3'>
								<div className='m4y-hero-visual-stack'>
									<div className='m4y-hero-main-card'>
										<img src={heroImgSrc} alt={brandName} />
										<div className='m4y-hero-card-shine' />
									</div>

									{/* Iconic Sculpted 6+ Years Anniversary Crest */}
									<div className='m4y-hero-crest-float'>
										<AnniversaryCrest yearsText={yearsExp} variant='medal' />
									</div>

									<div className='m4y-float-pill is-bottom'>
										<span className='m4y-green-dot' />
										<div>
											<div className='fw-bold m4y-ink small'>
												Khởi chạy tự động sau 30 giây
											</div>
											<div className='m4y-micro-sub'>
												Bảo hành Refill 1 chạm - Hỗ trợ tận tâm
											</div>
										</div>
									</div>
								</div>
							</div>
						</div>

						{/* EXACT Markets4you Centered Morphing Dot-to-Pill Pagination */}
						<div
							className='m4y-hero-dots'
							role='tablist'
							aria-label='Chuyển slide giới thiệu'>
							{heroSlides.map((sl, idx) => (
								<button
									key={sl.eyebrow}
									type='button'
									role='tab'
									aria-selected={heroSlide === idx}
									aria-label={`Slide ${idx + 1}`}
									className={classNames('m4y-dot-pill', {
										'is-active': heroSlide === idx,
										'is-paused': heroPaused,
									})}
									onClick={() => setHeroSlide(idx)}>
									<span className='m4y-dot-pill-fill' />
								</button>
							))}
						</div>
					</div>
				</section>

				{/* ================================================================
				 * 2. INFINITE MARQUEE WIDGET - LAUREL AWARDS & MILESTONES RIBBON
				 * ================================================================ */}
				<section className='m4y-marquee-section'>
					<div className='m4y-marquee-fade is-left' aria-hidden='true' />
					<div className='m4y-marquee-fade is-right' aria-hidden='true' />
					<div className='m4y-marquee-track'>
						{[...MARQUEE_AWARDS, ...MARQUEE_AWARDS].map((aw, idx) => (
							<div className='m4y-marquee-item' key={`${aw.title}-${idx}`}>
								<span className='m4y-laurel' aria-hidden='true'>
									✦
								</span>
								<div>
									<div className='m4y-marquee-year'>{aw.year}</div>
									<div className='m4y-marquee-title'>{aw.title}</div>
									<div className='m4y-marquee-desc'>{aw.desc}</div>
								</div>
							</div>
						))}
					</div>
				</section>

				{/* ================================================================
				 * 3. MASONRY BENTO SHOWCASE - BẢN SẮC & CHẤT LƯỢNG S88
				 * ================================================================ */}
				<section id='masonry' className='m4y-section'>
					<div className='container-xxl px-3 px-lg-5'>
						<div className='m4y-section-head m4y-reveal'>
							<h2 className='m4y-h2'>
								Vì sao chủ <span className='text-nowrap'>Shop &amp; Agency</span>
								<br className='d-none d-md-inline' /> luôn chọn gắn bó với S88?
							</h2>
							<p className='m4y-sub'>
								Không chạy theo số lượng ảo kém chất lượng -{' '}
								<strong>{brandName}</strong> tập trung vào tốc độ ổn định, bảo hành
								rõ ràng và trải nghiệm đặt đơn nhàn nhất
							</p>
						</div>

						<div className='row g-4'>
							{/* Big Left Feature Masonry Card */}
							<div className='col-lg-6 m4y-reveal'>
								<div className='m4y-masonry-card is-tall is-glow-red h-100'>
									<div>
										<div className='d-flex align-items-center justify-content-between gap-2 mb-3'>
											<span className='m4y-chip-tag'>DỊCH VỤ CHỌN LỌC</span>
											<span className='m4y-card-icon-box is-red'>
												<S88VectorIcon name='growth' />
											</span>
										</div>
										<h3 className='m4y-card-h3 mb-2'>
											Lên đều như người thật - An toàn cho kênh của bạn
										</h3>
										<p className='m4y-card-p mb-4'>
											Bạn chủ động chọn gói Việt Nam hay Quốc tế, gói Tiết
											kiệm hay Cao cấp kéo đề xuất trên Facebook, TikTok,
											Instagram, YouTube, Telegram, Shopee &amp; Threads. Kết
											hợp chia nhỏ đơn theo giờ (Drip-Feed) để kênh tăng
											trưởng tự nhiên mà chỉ cần dán đường dẫn công khai.
										</p>
										<div className='d-flex flex-wrap gap-2 mb-4'>
											{PLATFORM_LIST.filter((p) => p.key !== 'all').map(
												(p) => (
													<button
														key={p.key}
														type='button'
														className='m4y-plat-pill'
														onClick={() => {
															setCatalogTab('smm');
															setSelectedPlatform(p.key);
															document
																.getElementById('platforms')
																?.scrollIntoView({
																	behavior: 'smooth',
																});
														}}>
														<BrandLogo brand={p.key} size={18} />
														<span>{p.label}</span>
													</button>
												),
											)}
										</div>
									</div>

									<div className='d-flex flex-wrap align-items-center justify-content-between gap-3 pt-3 m4y-divider-top'>
										<div>
											<div className='small m4y-muted'>Giá chỉ từ</div>
											<div className='fs-4 fw-bold m4y-ink'>
												495 đ / 1.000 lượt
											</div>
										</div>
										<button
											type='button'
											className='m4y-btn-white is-sm'
											onClick={() =>
												navigate(
													isAuthenticated
														? '/new-order'
														: '/auth-pages/sign-up',
												)
											}>
											<span>Đặt đơn ngay</span>
											<ArrowCircle />
										</button>
									</div>
								</div>
							</div>

							{/* Right Stacked Masonry Cards */}
							<div className='col-lg-6 d-flex flex-column gap-4'>
								<div className='m4y-masonry-card is-glow-green m4y-reveal is-d1'>
									<div className='d-flex justify-content-between align-items-start gap-3'>
										<div>
											<div className='d-flex align-items-center justify-content-between gap-2 mb-2'>
												<span className='m4y-chip-tag is-green'>
													BẢO HÀNH MINH BẠCH
												</span>
												<span className='m4y-card-icon-box is-green'>
													<S88VectorIcon name='shield' />
												</span>
											</div>
											<h3 className='m4y-card-h3 mb-2'>
												Theo dõi rõ từng lượt - Bảo hành chủ động 1 chạm
											</h3>
											<p className='m4y-card-p mb-3'>
												Hiển thị trực tiếp số lượng trước và sau khi chạy
												ngay trên hệ thống. Có tụt trong hạn bảo hành chỉ
												cần bấm Refill 1 chạm, đơn lỗi hệ thống tự động hoàn
												tiền lại về ví.
											</p>
											<div className='d-flex flex-wrap gap-2'>
												<span className='m4y-soft-badge'>
													✓ Chỉ cần dán link công khai
												</span>
												<span className='m4y-soft-badge'>
													✓ Refill 1 chạm
												</span>
												<span className='m4y-soft-badge'>
													✓ Hoàn tiền đơn lỗi
												</span>
											</div>
										</div>
									</div>
								</div>

								<div className='row g-4 flex-grow-1'>
									<div className='col-sm-6 m4y-reveal is-d2'>
										<div className='m4y-masonry-card is-glow-cyan h-100 d-flex flex-column justify-content-between'>
											<div>
												<div className='d-flex align-items-center justify-content-between gap-2 mb-3'>
													<span className='m4y-chip-tag is-cyan'>
														KHO TÀI NGUYÊN SẴN
													</span>
													<span className='m4y-card-icon-box is-cyan'>
														<S88VectorIcon name='vault' />
													</span>
												</div>
												<h4 className='m4y-card-h4 m4y-ink mb-2'>
													Mua là có ngay - Xuất file .TXT sau 1 giây
												</h4>
												<p className='m4y-card-p mb-3'>
													Via, Clone, Proxy và tài khoản số luôn có sẵn
													hàng. Thanh toán xong nhận dữ liệu ngay, không
													phải chờ duyệt tay.
												</p>
											</div>
											<button
												type='button'
												className='m4y-btn-ghost is-sm w-100 justify-content-between'
												onClick={() => {
													setCatalogTab('resources');
													document
														.getElementById('platforms')
														?.scrollIntoView({ behavior: 'smooth' });
												}}>
												<span>Xem kho hàng</span>
												<Icon icon='ArrowForward' size='sm' />
											</button>
										</div>
									</div>
									<div className='col-sm-6 m4y-reveal is-d3'>
										<div className='m4y-masonry-card is-cta-accent h-100 d-flex flex-column justify-content-between'>
											<div>
												<div className='d-flex align-items-center justify-content-between gap-2 mb-3'>
													<span className='m4y-chip-tag is-gold'>
														TIỆN ÍCH ĐỘC QUYỀN
													</span>
													<span className='m4y-card-icon-box is-gold'>
														<S88VectorIcon name='spark' />
													</span>
												</div>
												<h4 className='m4y-card-h4 m4y-ink mb-2'>
													Nhanh hơn cho người chạy đơn mỗi ngày
												</h4>
												<p className='m4y-card-p mb-3'>
													Lưu sẵn link khách quen, bảo mật 2FA chống mất
													tài khoản và dùng miễn phí bộ công cụ MMO ngay
													trên hệ thống.
												</p>
											</div>
											<button
												type='button'
												className='m4y-btn-white is-sm w-100 justify-content-between'
												onClick={() =>
													navigate(
														isAuthenticated
															? '/new-order'
															: '/auth-pages/sign-up',
													)
												}>
												<span>Trải nghiệm ngay</span>
												<ArrowCircle />
											</button>
										</div>
									</div>
								</div>
							</div>
						</div>
					</div>
				</section>

				{/* ================================================================
				 * 4. MASONRY EXTENDED - 3 SIMPLE STEPS TO START WITH S88
				 * ================================================================ */}
				<section id='steps' className='m4y-section'>
					<div className='container-xxl px-3 px-lg-5'>
						<div className='m4y-section-head m4y-reveal'>
							<h2 className='m4y-h2'>Bắt đầu chạy đơn đầu tiên chỉ trong 1 phút</h2>
						</div>

						<div className='row g-4 mb-5'>
							{[
								{
									num: '01',
									ico: 'userPlus' as S88IconName,
									title: 'Tạo tài khoản',
									desc: 'Đăng ký miễn phí trong 15 giây, không cần thủ tục rườm rà',
								},
								{
									num: '02',
									ico: 'qr' as S88IconName,
									title: 'Nạp tiền nhanh',
									desc: 'Quét mã VietQR, ví MoMo hoặc USDT - linh hoạt từ 10.000đ',
								},
								{
									num: '03',
									ico: 'rocket' as S88IconName,
									title: 'Dán link & Chạy',
									desc: 'Chọn gói phù hợp, dán link bài viết và xem tương tác tăng ngay',
								},
							].map((st, idx) => (
								<div
									className='col-lg-4 m4y-reveal'
									style={{ transitionDelay: `${idx * 100}ms` }}
									key={st.num}>
									<div className='m4y-step-card h-100'>
										<div className='m4y-step-bg-num'>{st.num}</div>
										<div className='d-flex align-items-center gap-2 mb-3'>
											<span className='m4y-step-ico'>
												<S88VectorIcon name={st.ico} size={20} />
											</span>
											<span className='m4y-step-badge'>Bước {st.num}</span>
										</div>
										<h3 className='m4y-step-title mb-2'>{st.title}</h3>
										<p className='m4y-card-p mb-0'>{st.desc}</p>
									</div>
								</div>
							))}
						</div>

						{/* Full-Width Editorial CTA Strip */}
						<div className='m4y-cta-strip m4y-reveal'>
							<div>
								<h3 className='fw-bold m4y-ink mb-1'>
									Bắt đầu hành trình tăng trưởng của bạn ngay hôm nay
								</h3>
								<div className='small m4y-muted'>
									Miễn phí đăng ký • Tự động giảm giá tới {maxDiscountPct}% theo
									tổng nạp
								</div>
							</div>
							<button
								type='button'
								className='m4y-btn-white flex-shrink-0'
								onClick={() =>
									navigate(isAuthenticated ? '/new-order' : '/auth-pages/sign-up')
								}>
								<span>{isAuthenticated ? 'Tạo đơn ngay' : 'Tạo Tài Khoản'}</span>
								<ArrowCircle />
							</button>
						</div>
					</div>
				</section>

				{/* ================================================================
				 * 5. PROMOTIONS WIDGET - RADIANT BONUS & TIER SPOTLIGHT
				 * ================================================================ */}
				<section id='promotions' className='m4y-section'>
					<div className='container-xxl px-3 px-lg-5'>
						<div className='m4y-section-head m4y-reveal'>
							<h2 className='m4y-h2'>
								{overview?.site.promo_section_title ||
									'Các ưu đãi đặc biệt cho thành công của bạn'}
							</h2>
						</div>

						{/* Signature Radiant Promo Card (Markets4you Thưởng Nạp 100% style) */}
						<div className='m4y-promo-hero-card m4y-reveal mb-4'>
							<div className='row align-items-center g-4'>
								<div className='col-lg-7'>
									<span className='m4y-chip-tag is-gold mb-3'>
										ƯU ĐÃI THÀNH VIÊN &amp; ĐẠI LÝ
									</span>
									<h3 className='m4y-promo-h3 mb-3'>
										{bonusPct > 0
											? `Thưởng Nạp Tiền +${bonusPct}% & Chiết Khấu Trọn Đời`
											: `Ưu Đãi Chiết Khấu Tới ${maxDiscountPct}% Theo Cấp Bậc`}
									</h3>
									<div className='d-flex flex-wrap gap-2 mb-3'>
										<span className='m4y-promo-pill'>Chiết khấu tự động</span>
										<span className='m4y-promo-pill'>Điểm danh nhận quà</span>
										<span className='m4y-promo-pill'>Đua Top nhận thưởng</span>
										<span className='m4y-promo-pill'>Mã giảm giá định kỳ</span>
									</div>
									<p className='m4y-card-p mb-4' style={{ maxWidth: 560 }}>
										{overview?.site.promo_section_desc ||
											'Tối ưu chi phí quảng bá mỗi ngày với bảng giá giảm tự động theo tổng nạp, quà điểm danh hằng ngày và giải thưởng Đua Top hàng tháng.'}
									</p>
									<button
										type='button'
										className='m4y-btn-white'
										onClick={() =>
											navigate(
												isAuthenticated
													? '/deposit'
													: '/auth-pages/sign-up',
											)
										}>
										<span>Nhận ưu đãi ngay</span>
										<ArrowCircle />
									</button>
								</div>
								<div className='col-lg-5'>
									<div className='m4y-promo-pct-stage'>
										<span className='m4y-promo-eyebrow'>
											{bonusPct > 0
												? 'THƯỞNG NẠP TỰ ĐỘNG'
												: 'CHIẾT KHẤU TỐI ĐA'}
										</span>
										<PromoPercent3D
											value={bonusPct > 0 ? bonusPct : maxDiscountPct}
											showPlus={bonusPct > 0}
										/>
										<div className='m4y-promo-pct-sub'>
											{bonusPct > 0
												? 'Tự động cộng thưởng khi nạp VietQR'
												: 'Ưu đãi Nhà Phân Phối trọn đời'}
										</div>
										<div className='m4y-promo-mini-ladder'>
											{tiers.slice(0, 4).map((t, i) => (
												<span
													key={t.key}
													className={classNames('m4y-promo-step-pill', {
														'is-max': i === tiers.length - 1,
													})}>
													{t.discountPercent > 0
														? `-${t.discountPercent}%`
														: '0%'}
												</span>
											))}
										</div>
										<div className='m4y-promo-pct-foot'>
											<span>Áp dụng mọi dịch vụ</span>
											<span>•</span>
											<span>Nâng hạng tự động</span>
										</div>
									</div>
								</div>
							</div>
						</div>

						{/* 4 Account Tier Cards with VIP SVG Avatar Frames */}
						<div className='row g-4'>
							{tiers.map((t, idx) => (
								<div
									className='col-sm-6 col-xl-3 m4y-reveal'
									style={{ transitionDelay: `${idx * 80}ms` }}
									key={t.key}>
									<div
										className={classNames(
											'm4y-tier-card h-100',
											`is-tier-${idx}`,
											{
												'is-featured':
													t.key === 'agency' || t.key === 'npp',
											},
										)}>
										<div className='d-flex flex-column h-100'>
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
													size={48}
													showTierRing
												/>
												<span className='m4y-tier-rank-tag d-inline-flex align-items-center gap-1'>
													<Icon
														icon={
															tierRankIcons[
																Math.min(
																	idx,
																	tierRankIcons.length - 1,
																)
															]
														}
														size='sm'
													/>
													<span>
														{idx === tiers.length - 1
															? 'TOP VIP'
															: `Hạng #${idx + 1}`}
													</span>
												</span>
											</div>
											<h5 className='fw-bold m4y-ink mb-1'>{t.label}</h5>
											<div className='small m4y-muted mb-3'>
												Tổng nạp:{' '}
												<strong className='m4y-ink'>
													{formatVnd(t.minDeposit)}
												</strong>
											</div>
											<div className='m4y-tier-pct-box mb-3'>
												<div className='d-flex align-items-baseline justify-content-between gap-2'>
													<span className='m4y-tier-pct s88-num'>
														-{t.discountPercent}%
													</span>
													<span className='m4y-tier-pct-pill'>
														{t.discountPercent > 0
															? 'Giảm trực tiếp'
															: 'Giá tiêu chuẩn'}
													</span>
												</div>
												<div className='m4y-tier-meter mt-2'>
													<span
														className='m4y-tier-meter-fill'
														style={{
															width: `${Math.max(
																14,
																Math.min(
																	100,
																	(t.discountPercent /
																		Math.max(
																			1,
																			maxDiscountPct,
																		)) *
																		100,
																),
															)}%`,
														}}
													/>
												</div>
											</div>
											<div className='small m4y-muted mt-auto'>
												Áp dụng tự động trên toàn bộ dịch vụ &amp; mở khóa
												khung Avatar VIP riêng.
											</div>
										</div>
									</div>
								</div>
							))}
						</div>
					</div>
				</section>

				{/* ================================================================
				 * 6. PARTNERSHIP WIDGET - 5-LEVEL AFFILIATE (3% -> 12%)
				 * ================================================================ */}
				<section id='partnership' className='m4y-section'>
					<div className='container-xxl px-3 px-lg-5'>
						<div className='m4y-partner-shell m4y-reveal'>
							<div className='row g-4 align-items-center mb-5'>
								<div className='col-lg-7'>
									<span className='m4y-chip-tag is-gold mb-3'>
										CHƯƠNG TRÌNH ĐỐI TÁC AFFILIATE 5 CẤP
									</span>
									<h2 className='m4y-h2 mb-3'>
										Hợp tác với chúng tôi để đạt được mục tiêu của bạn
									</h2>
									<div className='d-flex align-items-center gap-3 flex-wrap'>
										<div className='m4y-avatar-stack'>
											{[1, 4, 2, 5, 3].map((n, i) => (
												<img
													key={n}
													src={`${publicBase}/assets/s88/avatars/user-av-${n}.jpg`}
													alt={`Đối tác S88 ${i + 1}`}
													className='m4y-stack-av-img'
													style={{ zIndex: 6 - i }}
												/>
											))}
											<span className='m4y-stack-av is-count'>+5K</span>
										</div>
										<div className='fw-bold m4y-ink'>
											Hơn{' '}
											{formatNumber(
												Math.max(5840, (overview?.stats.users || 0) + 5200),
											)}
											+ thành viên &amp; đối tác đang đồng hành
										</div>
									</div>
								</div>
								<div className='col-lg-5 text-lg-end'>
									<button
										type='button'
										className='m4y-btn-white'
										onClick={() =>
											navigate(
												isAuthenticated ? '/tools' : '/auth-pages/sign-up',
											)
										}>
										<span>Trở thành Đối tác (Tới {maxAffPct}%)</span>
										<ArrowCircle />
									</button>
								</div>
							</div>

							{/* 3 Partner Steps (Exact Markets4you: Đăng ký -> Chia sẻ -> Kiếm thêm) */}
							<div className='row g-4 mb-4'>
								{[
									{
										n: '01',
										t: 'Đăng ký',
										d: 'Tạo tài khoản miễn phí và nhận ngay liên kết giới thiệu riêng',
									},
									{
										n: '02',
										t: 'Chia sẻ',
										d: 'Gửi link lên Facebook, TikTok, nhóm MMO hoặc trực tiếp cho khách',
									},
									{
										n: '03',
										t: `Nhận tới ${maxAffPct}%`,
										d: `Hoa hồng tự động nâng 5 cấp (${landingAffLevels[0].percent}% → ${maxAffPct}%) vào Ví Hoa hồng riêng (+${
											overview?.affiliate_wallet_bonus_percent ?? 5
										}% đổi ví hoặc rút ngân hàng), kèm +${
											overview?.affiliate_f1_bonus_percent ?? 5
										}% ưu đãi nạp đầu cho F1 & Điểm đổi quà`,
									},
								].map((s) => (
									<div className='col-md-4' key={s.n}>
										<div className='m4y-partner-step h-100'>
											<div className='m4y-partner-step-num'>{s.n}</div>
											<h4 className='fw-bold m4y-ink mt-2 mb-2'>{s.t}</h4>
											<p className='m4y-card-p mb-0'>{s.d}</p>
										</div>
									</div>
								))}
							</div>

							{/* 5-Level Escalating Visual Showcase (Dynamic from Admin) */}
							<div className='row row-cols-2 row-cols-md-3 row-cols-lg-5 g-3'>
								{landingAffLevels.map((lv, idx) => {
									const isTop = idx === landingAffLevels.length - 1;
									const fill = Math.max(
										20,
										Math.min(
											100,
											Math.round((lv.percent / Math.max(1, maxAffPct)) * 100),
										),
									);
									const reqText =
										lv.level === 1 ? 'Mở sẵn' : `Từ ${lv.min_active_refs} F1`;
									return (
										<div className='col' key={lv.key || lv.level}>
											<div
												className={classNames(
													'm4y-lv-chip h-100',
													`is-lv-${Math.min(5, idx + 1)}`,
													{ 'is-top': isTop },
												)}>
												<div className='d-flex align-items-center justify-content-between w-100 mb-3'>
													<span className='m4y-lv-emblem'>
														<Icon
															icon={
																affRankIcons[
																	Math.min(
																		idx,
																		affRankIcons.length - 1,
																	)
																]
															}
															size='sm'
														/>
													</span>
													{isTop ? (
														<span className='m4y-lv-max-badge'>
															<Icon icon='EmojiEvents' size='sm' />
															<span>MAX</span>
														</span>
													) : (
														<span className='m4y-lv-code'>
															LV.{lv.level}
														</span>
													)}
												</div>
												<span className='m4y-lv-pct s88-num'>
													{lv.percent}%
												</span>
												<div className='d-flex align-items-center justify-content-between w-100 mt-1'>
													<span className='m4y-lv-name'>{lv.name}</span>
													<span className='m4y-lv-req'>{reqText}</span>
												</div>
												<div className='m4y-lv-bar mt-2'>
													<span
														className='m4y-lv-bar-fill'
														style={{ width: `${fill}%` }}
													/>
												</div>
											</div>
										</div>
									);
								})}
							</div>
						</div>
					</div>
				</section>

				{/* ================================================================
				 * 7. PLATFORMS WIDGET ("Một tài khoản cho nhiều nền tảng" + LIVE PRICES)
				 * ================================================================ */}
				<section id='platforms' className='m4y-section'>
					<div className='container-xxl px-3 px-lg-5'>
						<div className='m4y-section-head m4y-reveal'>
							<h2 className='m4y-h2'>Một tài khoản cho mọi nền tảng</h2>
							<p className='m4y-sub'>
								Tra cứu bảng giá trực tiếp, mở Web Con mang thương hiệu riêng hoặc
								tích hợp API V2 tự động.
							</p>
						</div>

						{/* Full-Width Platform Card 1: Interactive Live Price & Stock Explorer */}
						<div className='m4y-platform-big-card mb-4 m4y-reveal'>
							<div className='d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3'>
								<div>
									<div className='d-flex align-items-center gap-2 mb-2'>
										<span className='m4y-chip-tag is-live'>
											<span className='s88-pulse-dot' />
											<span>BẢNG GIÁ TRỰC TIẾP</span>
										</span>
									</div>
									<h3 className='fw-bold m4y-ink mb-0'>
										Bảng Giá Dịch Vụ Trực Tiếp
									</h3>
									<p className='small m4y-muted mb-0 mt-1'>
										Tra cứu đơn giá theo nền tảng &amp; ước tính chi phí ngay
										tức thì
									</p>
								</div>
								<div className='m4y-dark-switch'>
									<button
										type='button'
										className={classNames('m4y-dark-switch-btn', {
											'is-active': catalogTab === 'smm',
										})}
										onClick={() => setCatalogTab('smm')}>
										Dịch vụ MXH ({services.length})
									</button>
									<button
										type='button'
										className={classNames('m4y-dark-switch-btn', {
											'is-active': catalogTab === 'resources',
										})}
										onClick={() => setCatalogTab('resources')}>
										Kho Tài Nguyên ({resources.length})
									</button>
								</div>
							</div>

							{/* Inline Quick Cost Estimator (Signature Obsidian-Glass Terminal) */}
							{catalogTab === 'smm' && services.length > 0 && (
								<div className='m4y-dark-calc mb-3'>
									<div className='row g-3 align-items-end'>
										<div className='col-lg-5'>
											<label
												htmlFor='m4y-calc-svc'
												className='form-label m4y-calc-label'>
												Ước tính nhanh chi phí dịch vụ
											</label>
											<select
												id='m4y-calc-svc'
												className='form-select m4y-calc-input'
												value={calcServiceId}
												onChange={(e) =>
													setCalcServiceId(Number(e.target.value))
												}>
												{services.slice(0, 35).map((s) => {
													const cleanName = formatServiceDisplayName(
														s.name,
													);
													const shortName =
														cleanName.length > 42
															? `${cleanName.slice(0, 42)}…`
															: cleanName;
													return (
														<option key={s.id} value={s.id}>
															#{s.provider_service_id} • {shortName} (
															{formatVnd(s.effective_rate)}/1k)
														</option>
													);
												})}
											</select>
										</div>
										<div className='col-sm-5 col-lg-3'>
											<label
												htmlFor='m4y-calc-qty'
												className='form-label m4y-calc-label'>
												Số lượng dự kiến
											</label>
											<Input
												id='m4y-calc-qty'
												type='number'
												className='m4y-calc-input'
												min={100}
												step={100}
												value={calcQty}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setCalcQty(Number(e.target.value))}
											/>
										</div>
										<div className='col-sm-7 col-lg-4 d-flex align-items-center justify-content-between gap-2'>
											<div>
												<div className='m4y-calc-label mb-0'>
													Chi phí ước tính
												</div>
												<div className='m4y-calc-price s88-num'>
													{formatVnd(estimatedCost)}
												</div>
											</div>
											<button
												type='button'
												className='m4y-calc-cta flex-shrink-0'
												onClick={() =>
													navigate(
														isAuthenticated
															? '/new-order'
															: '/auth-pages/sign-up',
													)
												}>
												<span>Đặt ngay</span>
												<Icon icon='ArrowForward' size='sm' />
											</button>
										</div>
									</div>
								</div>
							)}

							{/* Compact Platform Dock + Search Toolbar */}
							<div className='m4y-plat-toolbar mb-3'>
								<div className='m4y-plat-dock'>
									{catalogTab === 'smm' ? (
										PLATFORM_LIST.map((p) => (
											<button
												key={p.key}
												type='button'
												className={classNames('m4y-plat-pill', {
													'is-active': selectedPlatform === p.key,
												})}
												onClick={() => setSelectedPlatform(p.key)}>
												<BrandLogo brand={p.key} size={16} />
												<span>{p.label}</span>
											</button>
										))
									) : (
										<>
											{resourceCategories.map((c) => (
												<button
													key={c}
													type='button'
													className={classNames('m4y-plat-pill', {
														'is-active': selectedResCategory === c,
													})}
													onClick={() => setSelectedResCategory(c)}>
													{c}
												</button>
											))}
											<button
												type='button'
												className={classNames('m4y-plat-pill', {
													'is-active': selectedResCategory === 'all',
												})}
												onClick={() => setSelectedResCategory('all')}>
												Tất cả
											</button>
										</>
									)}
								</div>
								<div className='m4y-plat-search'>
									<Input
										className='m4y-dark-input'
										placeholder={
											catalogTab === 'smm'
												? 'Tìm dịch vụ, mã ID...'
												: 'Tìm Via, Proxy, Tài khoản...'
										}
										value={search}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setSearch(e.target.value)
										}
									/>
									{catalogTab === 'smm' && (
										<button
											type='button'
											className={classNames(
												'm4y-plat-pill flex-shrink-0 px-3',
												{ 'is-active': refillOnly },
											)}
											onClick={() => setRefillOnly((v) => !v)}>
											<Icon icon='VerifiedUser' size='sm' />
											<span>Có BH</span>
										</button>
									)}
								</div>
							</div>

							{loading ? (
								<div className='text-center py-5'>
									<Spinner color={darkModeStatus ? 'light' : 'dark'} />
								</div>
							) : catalogTab === 'smm' ? (
								<>
									<div className='table-responsive'>
										<table className='table m4y-dark-table align-middle mb-0'>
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
																<span className='m4y-soft-badge'>
																	#{s.provider_service_id}
																</span>
															</td>
															<td>
																<div className='d-flex align-items-center gap-2'>
																	<BrandLogo
																		brand={s.platform}
																		size={22}
																	/>
																	<div>
																		<div className='fw-bold m4y-ink small d-flex align-items-center gap-2 flex-wrap'>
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
																			className='m4y-muted'
																			style={{
																				fontSize: '0.73rem',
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
																<div className='fw-bold text-success s88-num'>
																	{formatVnd(s.effective_rate)}
																</div>
																<div
																	className='m4y-muted'
																	style={{ fontSize: '0.72rem' }}>
																	≈{' '}
																	{formatPerUnitVnd(
																		s.effective_rate,
																	)}
																</div>
															</td>
															<td className='small m4y-muted s88-num'>
																{formatNumber(s.min_qty)} –{' '}
																{formatNumber(s.max_qty)}
															</td>
															<td>
																{s.refill ? (
																	<span className='m4y-chip-tag is-green'>
																		Có BH
																	</span>
																) : (
																	<span className='small m4y-muted'>
																		Tiêu chuẩn
																	</span>
																)}
															</td>
															<td className='text-end'>
																<button
																	type='button'
																	className='m4y-btn-ghost is-xs'
																	onClick={() =>
																		navigate(
																			isAuthenticated
																				? '/new-order'
																				: '/auth-pages/sign-up',
																		)
																	}>
																	Đặt ngay
																</button>
															</td>
														</tr>
													);
												})}
											</tbody>
										</table>
									</div>

									{filteredServices.length > 7 && (
										<div className='text-center mt-3'>
											<button
												type='button'
												className='m4y-btn-ghost is-sm'
												onClick={() => setShowAllServices((v) => !v)}>
												{showAllServices
													? 'Thu gọn bảng giá'
													: `Xem toàn bộ ${filteredServices.length} dịch vụ`}
											</button>
										</div>
									)}
								</>
							) : (
								<div className='row g-3'>
									{filteredResources.slice(0, 8).map((r) => (
										<div className='col-md-6 col-xl-3' key={r.id}>
											<div className='m4y-dark-res-card h-100'>
												<div>
													<div className='d-flex align-items-center justify-content-between gap-2 mb-2'>
														<BrandLogo
															brand={inferResourceBrand(r)}
															size={26}
														/>
														<span className='m4y-chip-tag is-green'>
															Sẵn {formatNumber(r.stock_count || 0)}
														</span>
													</div>
													<div className='fw-bold m4y-ink small mb-1'>
														{r.name}
													</div>
													<div
														className='m4y-muted mb-3'
														style={{ fontSize: '0.74rem' }}>
														{r.category} • {r.warranty}
													</div>
												</div>
												<div className='d-flex justify-content-between align-items-center pt-2 m4y-divider-top'>
													<span className='fw-bold m4y-ink s88-num'>
														{formatVnd(r.price)}
													</span>
													<button
														type='button'
														className='m4y-btn-ghost is-xs'
														onClick={() =>
															navigate(
																isAuthenticated
																	? '/resources'
																	: '/auth-pages/sign-up',
															)
														}>
														Mua
													</button>
												</div>
											</div>
										</div>
									))}
								</div>
							)}
						</div>

						{/* 2 Side-by-Side Platform Cards (Exact Markets4you MT4/MT5 Grid) */}
						<div className='row g-4'>
							<div className='col-xl-6 m4y-reveal'>
								<div className='m4y-platform-sub-card is-webcon h-100'>
									<div>
										<span className='m4y-chip-tag is-gold mb-3'>
											CHILD PANEL • CHỈ {childPanelPriceK}K / THÁNG
										</span>
										<h3 className='m4y-card-h3 mb-2'>
											Thuê Web Con thương hiệu riêng
										</h3>
										<p className='m4y-card-p mb-4'>
											Mở website kinh doanh mang tên miền &amp; logo riêng của
											bạn, tự cài đặt biên lợi nhuận và đồng bộ toàn bộ dịch
											vụ từ S88 Social Media mà không cần biết lập trình.
										</p>
									</div>
									<button
										type='button'
										className='m4y-btn-white is-sm'
										onClick={() =>
											navigate(
												isAuthenticated ? '/tools' : '/auth-pages/sign-up',
											)
										}>
										<span>Đăng ký Web Con</span>
										<ArrowCircle />
									</button>
								</div>
							</div>

							<div className='col-xl-6 m4y-reveal is-d1'>
								<div className='m4y-platform-sub-card is-api h-100'>
									<div>
										<span className='m4y-chip-tag is-cyan mb-3'>
											JSON API V2 &amp; TIỆN ÍCH MMO MIỄN PHÍ
										</span>
										<h3 className='m4y-card-h3 mb-2'>
											API Chuẩn Đại Lý &amp; Tiện Ích MMO
										</h3>
										<p className='m4y-card-p mb-4'>
											Tích hợp trực tiếp vào tool nuôi nick hoặc web đại lý
											với tốc độ phản hồi tức thì, kèm bộ công cụ 2FA, tách
											UID, tạo mật khẩu &amp; mã QR miễn phí 100%.
										</p>
									</div>
									<button
										type='button'
										className='m4y-btn-white is-sm'
										onClick={() =>
											navigate(
												isAuthenticated ? '/tools' : '/auth-pages/sign-up',
											)
										}>
										<span>Mở tài liệu API &amp; Công cụ</span>
										<ArrowCircle />
									</button>
								</div>
							</div>
						</div>
					</div>
				</section>

				{/* ================================================================
				 * 8. DEPOSIT-WITHDRAWAL BANNER - DUAL VERTICAL ANIMATED CARD COLUMNS!
				 *    (EXACT SIGNATURE MARKETS4YOU ANIMATION!)
				 * ================================================================ */}
				<section className='m4y-section'>
					<div className='container-xxl px-3 px-lg-5'>
						<div className='m4y-deposit-banner m4y-reveal'>
							<div className='row align-items-center g-4'>
								<div className='col-lg-6 p-4 p-lg-5'>
									<span className='m4y-chip-tag is-green mb-3'>
										THANH TOÁN NHANH &amp; BẢO MẬT
									</span>
									<h2 className='m4y-h2 mb-3'>
										Tận hưởng tính năng nạp tiền &amp; đối soát liền mạch
									</h2>
									<p className='m4y-card-p mb-4'>
										Hỗ trợ đa ngân hàng VietQR, ví điện tử MoMo và cổng Crypto
										USDT (TRC20 / BEP20). Sổ cái minh bạch 100%, nạp tối thiểu
										từ 10.000 đ.
									</p>
									<button
										type='button'
										className='m4y-btn-white'
										onClick={() =>
											navigate(
												isAuthenticated
													? '/deposit'
													: '/auth-pages/sign-up',
											)
										}>
										<span>Xem cổng nạp tiền</span>
										<ArrowCircle />
									</button>
								</div>

								{/* Dual Opposite-Scrolling Vertical Animated Payment Card Columns */}
								<div className='col-lg-6'>
									<div className='m4y-vcard-viewport'>
										<div className='m4y-vcard-fade is-top' aria-hidden='true' />
										<div
											className='m4y-vcard-fade is-bottom'
											aria-hidden='true'
										/>
										<div className='m4y-vcard-grid'>
											<div className='m4y-vcard-col is-down'>
												{[...PAYMENT_COL_A, ...PAYMENT_COL_A].map(
													(pm, i) => (
														<div
															className='m4y-vcard-item'
															key={`a-${pm.name}-${i}`}>
															<span
																className='m4y-vcard-ico'
																style={{
																	backgroundColor: `${pm.accent}22`,
																	color: pm.accent,
																}}>
																{pm.code}
															</span>
															<div>
																<div className='fw-bold m4y-ink small'>
																	{pm.name}
																</div>
																<div className='m4y-micro-sub'>
																	{pm.sub}
																</div>
															</div>
														</div>
													),
												)}
											</div>
											<div className='m4y-vcard-col is-up'>
												{[...PAYMENT_COL_B, ...PAYMENT_COL_B].map(
													(pm, i) => (
														<div
															className='m4y-vcard-item'
															key={`b-${pm.name}-${i}`}>
															<span
																className='m4y-vcard-ico'
																style={{
																	backgroundColor: `${pm.accent}22`,
																	color: pm.accent,
																}}>
																{pm.code}
															</span>
															<div>
																<div className='fw-bold m4y-ink small'>
																	{pm.name}
																</div>
																<div className='m4y-micro-sub'>
																	{pm.sub}
																</div>
															</div>
														</div>
													),
												)}
											</div>
										</div>
									</div>
								</div>
							</div>
						</div>
					</div>
				</section>

				{/* ================================================================
				 * 9. CLIENT REVIEWS + FAQ
				 * ================================================================ */}
				<section id='reviews' className='m4y-section'>
					<div className='container-xxl px-3 px-lg-5'>
						{/* Full-Width 2-Column Executive Heritage Showcase */}
						<div className='m4y-heritage-banner m4y-reveal mb-5'>
							<div className='m4y-heritage-left'>
								<div className='d-flex align-items-center gap-3 mb-3 flex-wrap'>
									{/^\s*6\+?\s*(năm|years?)?\s*$/i.test(yearsExp) ? (
										<img
											src={`${publicBase}/assets/s88/crest-6plus.png?v=1`}
											alt={`${yearsExp} phát triển`}
											className='m4y-heritage-emblem-img'
										/>
									) : (
										<AnniversaryCrest yearsText={yearsExp} variant='pill' />
									)}
									<div>
										<span className='m4y-heritage-eyebrow'>
											HÀNH TRÌNH PHÁT TRIỂN • S88 SOCIAL MEDIA
										</span>
										<div className='m4y-heritage-sub-kicker'>
											Nền tảng tăng tương tác &amp; tài nguyên số bền vững
										</div>
									</div>
								</div>

								<h2 className='m4y-heritage-title mb-3'>
									Hơn {yearsExp.replace(/năm/i, '').trim()} năm đồng hành cùng
									cộng đồng kinh doanh online Việt Nam
								</h2>
								<p className='m4y-heritage-desc mb-4'>
									Từ những chủ Shop mới khởi đầu đến các Agency chạy hàng nghìn
									đơn mỗi ngày - S88 luôn đặt sự ổn định, minh bạch và trách nhiệm
									bảo hành lên hàng đầu.
								</p>
								<div className='d-flex flex-wrap gap-2'>
									<span className='m4y-heritage-tag'>
										<Icon icon='Bolt' size='sm' />
										<span>Đặt đơn tự động</span>
									</span>
									<span className='m4y-heritage-tag'>
										<Icon icon='VerifiedUser' size='sm' />
										<span>Bảo hành Refill 1 chạm</span>
									</span>
									<span className='m4y-heritage-tag'>
										<Icon icon='SupportAgent' size='sm' />
										<span>Hỗ trợ tận tâm</span>
									</span>
								</div>
							</div>

							<div className='m4y-heritage-stats'>
								<div className='m4y-heritage-stat is-wide'>
									<div className='d-flex align-items-center justify-content-between gap-3 flex-wrap'>
										<div>
											<div className='m4y-heritage-stat-num s88-num'>
												{formatNumber(
													Math.max(
														5840,
														(overview?.stats.users || 0) + 5200,
													),
												)}
												+
											</div>
											<div className='m4y-heritage-stat-lbl'>
												Thành viên, chủ Shop &amp; Agency đang đồng hành
											</div>
										</div>
										<div className='m4y-avatar-stack'>
											{[1, 4, 2, 5, 3].map((n, i) => (
												<img
													key={n}
													src={`${publicBase}/assets/s88/avatars/user-av-${n}.jpg`}
													alt={`Thành viên S88 ${i + 1}`}
													className='m4y-stack-av-img'
													style={{ zIndex: 6 - i }}
												/>
											))}
										</div>
									</div>
								</div>

								<div className='m4y-heritage-stat'>
									<div className='m4y-heritage-stat-num is-emerald s88-num'>
										99.9%
									</div>
									<div className='m4y-heritage-stat-lbl'>
										Vận hành ổn định tự động
									</div>
								</div>

								<div className='m4y-heritage-stat'>
									<div className='m4y-heritage-stat-num is-amber s88-num'>
										4.9 / 5.0
									</div>
									<div className='m4y-heritage-stat-lbl'>
										Đánh giá hài lòng từ khách hàng
									</div>
								</div>
							</div>
						</div>

						{/* 9 Verified Customer Reviews - Smooth Auto-Scrolling Horizontal Carousel */}
						<div className='m4y-reviews-carousel mb-5 m4y-reveal'>
							<div className='m4y-reviews-fade is-left' aria-hidden='true' />
							<div className='m4y-reviews-fade is-right' aria-hidden='true' />
							<div className='m4y-reviews-track'>
								{[...CLIENT_REVIEWS, ...CLIENT_REVIEWS].map((r, idx) => (
									<div
										className='m4y-review-card is-slide'
										key={`${r.name}-${idx}`}>
										<div className='d-flex align-items-center justify-content-between mb-3'>
											<div className='text-warning'>★★★★★</div>
											<span className='m4y-soft-badge'>{r.rating} / 5.0</span>
										</div>
										<p className='m4y-card-p mb-4'>“{r.quote}”</p>
										<div className='d-flex align-items-center gap-3 mt-auto pt-3 m4y-divider-top'>
											<img
												src={`${publicBase}${r.avatar}`}
												alt={r.name}
												className='m4y-review-av-img'
											/>
											<div>
												<div className='fw-bold m4y-ink small'>
													{r.name}
												</div>
												<div className='m4y-micro-sub'>{r.role}</div>
											</div>
										</div>
									</div>
								))}
							</div>
						</div>

						{/* Interactive FAQ */}
						<div className='mx-auto m4y-reveal' style={{ maxWidth: 860 }}>
							<h3 className='fw-bold m4y-ink text-center mb-4'>Câu hỏi thường gặp</h3>
							<div className='d-flex flex-column gap-2'>
								{(overview?.site.faqs && overview.site.faqs.length > 0
									? overview.site.faqs
									: SHORT_FAQS
								).map((item, idx) => {
									const isOpen = openFaqIdx === idx;
									return (
										<div
											key={item.q}
											className={classNames('m4y-faq-item', {
												'is-open': isOpen,
											})}>
											<div
												role='presentation'
												className='d-flex justify-content-between align-items-center gap-3 cursor-pointer'
												onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}>
												<span className='fw-bold m4y-ink small'>
													{item.q}
												</span>
												<Icon
													icon={isOpen ? 'Remove' : 'Add'}
													color={
														isOpen
															? 'warning'
															: darkModeStatus
															? 'light'
															: 'dark'
													}
												/>
											</div>
											{isOpen && (
												<div className='m4y-card-p pt-3 mt-3 m4y-divider-top'>
													{item.a}
												</div>
											)}
										</div>
									);
								})}
							</div>
						</div>
					</div>
				</section>

				{/* ================================================================
				 * 10. FINAL CTA ("Bạn đã sẵn sàng để bắt đầu?") + INSTITUTIONAL FOOTER
				 * ================================================================ */}
				<section className='m4y-final-cta'>
					<div className='container-xxl px-3 px-lg-5 text-center m4y-reveal'>
						<h2 className='m4y-final-h2 mb-3'>Bạn đã sẵn sàng để bắt đầu?</h2>
						<p className='m4y-sub mx-auto mb-4' style={{ maxWidth: 540 }}>
							Mở tài khoản miễn phí để trải nghiệm chất lượng dịch vụ, bảo hành tự
							động và phiên bản nâng cấp toàn diện của <strong>{brandName}</strong>.
						</p>
						<div className='d-flex justify-content-center flex-wrap gap-3'>
							<button
								type='button'
								className='m4y-btn-white'
								onClick={() =>
									navigate(isAuthenticated ? '/dashboard' : '/auth-pages/sign-up')
								}>
								<span>
									{isAuthenticated ? 'Vào Bảng Điều Khiển' : 'Tạo Tài Khoản Ngay'}
								</span>
								<ArrowCircle />
							</button>
							<button
								type='button'
								className='m4y-btn-ghost is-lg'
								onClick={() => navigate('/auth-pages/login')}>
								Đăng nhập
							</button>
						</div>
					</div>
				</section>

				<footer className='m4y-footer'>
					<div className='container-xxl px-3 px-lg-5'>
						<div className='row g-4 mb-4'>
							<div className='col-lg-5'>
								<Logo height={36} />
								<p className='m4y-card-p mt-3' style={{ maxWidth: 420 }}>
									{overview?.site.footer_text ||
										`${brandName} - Nền tảng tăng tương tác Mạng Xã Hội và Kho Tài Nguyên Số tự động dành cho nhà sáng tạo, chủ Shop và Agency Việt Nam.`}
								</p>
							</div>
							<div className='col-6 col-lg-3 small d-flex flex-column gap-2'>
								<div className='fw-bold m4y-ink mb-1'>Khám phá</div>
								<a href='#masonry' className='m4y-footer-link'>
									Dịch vụ &amp; Kho hàng
								</a>
								<a href='#promotions' className='m4y-footer-link'>
									Ưu đãi &amp; Cấp bậc
								</a>
								<a href='#partnership' className='m4y-footer-link'>
									Hoa hồng Đối tác 5 cấp
								</a>
								<Link to='/terms' className='m4y-footer-link m4y-ink fw-semibold'>
									Điều khoản &amp; Pháp lý
								</Link>
							</div>
							<div className='col-6 col-lg-4 small'>
								<div className='fw-bold m4y-ink mb-2'>Hỗ trợ trực tuyến</div>
								<div className='m4y-muted mb-3'>
									Hotline:{' '}
									<strong className='m4y-ink'>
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
											className='m4y-btn-ghost is-xs'>
											Zalo
										</a>
									)}
									{overview?.site.support_telegram && (
										<a
											href={overview.site.support_telegram}
											target='_blank'
											rel='noreferrer'
											className='m4y-btn-ghost is-xs'>
											Telegram
										</a>
									)}
									{overview?.site.support_facebook && (
										<a
											href={overview.site.support_facebook}
											target='_blank'
											rel='noreferrer'
											className='m4y-btn-ghost is-xs'>
											Facebook
										</a>
									)}
								</div>
							</div>
						</div>

						<div className='m4y-legal-box mb-4'>
							<strong>Tuyên bố tuân thủ pháp lý:</strong>{' '}
							{overview?.site.legal_disclaimer ||
								`${brandName} là nền tảng trung gian kỹ thuật độc lập, không trực thuộc Meta (Facebook/Instagram), TikTok, Google (YouTube), Telegram hay Shopee. Người dùng chịu hoàn toàn trách nhiệm pháp lý đối với nội dung và mục đích sử dụng theo Luật An ninh mạng và quy định của pháp luật Việt Nam.`}{' '}
							Đọc đầy đủ tại{' '}
							<Link to='/terms' className='m4y-ink fw-semibold'>
								Điều khoản &amp; Chính sách sử dụng
							</Link>
							.
						</div>

						<div className='text-center m4y-muted small pt-3 m4y-divider-top'>
							© {Math.max(2027, new Date().getFullYear())}{' '}
							<strong className='m4y-ink'>{brandName}</strong> - {yearsExp} phát triển
							cùng cộng đồng kinh doanh số
						</div>
					</div>
				</footer>
			</div>
		</PageWrapper>
	);
};

export default LandingPage;
