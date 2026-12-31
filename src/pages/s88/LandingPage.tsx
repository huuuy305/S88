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
import UserAvatar, { TAvatarRank } from '../../components/s88/UserAvatar';
import { RANK_TOTEM_META, RankTotemGlyph } from '../../components/s88/RankTotemArt';
import AnniversaryCrest from '../../components/s88/AnniversaryCrest';
import PromoPercent3D from '../../components/s88/PromoPercent3D';
import PaymentBrandLogo, { TPaymentLogoId } from '../../components/s88/PaymentBrandLogo';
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
		year: '6+ NĂM PHÁT TRIỂN',
		title: 'Đồng Hành Bền Bỉ',
		desc: 'Nâng cấp toàn diện giao diện & tốc độ xử lý',
	},
	{
		year: 'MXH ĐA NỀN TẢNG',
		title: 'Tương Tác Chuẩn Thật',
		desc: 'Phân tách rõ gói Việt Nam, Quốc tế & Combo 1 chạm',
	},
	{
		year: 'PHẦN MỀM & AI BẢN QUYỀN',
		title: 'ChatGPT, Claude, Canva',
		desc: 'Tài khoản có hạn dùng rõ ràng, bảo hành trọn gói',
	},
	{
		year: 'BẢO HÀNH 1 CHẠM',
		title: 'Refill Tự Động',
		desc: 'Bù lượt trực tiếp, tự hoàn tiền đơn lỗi về ví',
	},
	{
		year: 'ĐUA TOP THÁNG',
		title: 'MXH • Tài Nguyên • Phần mềm AI',
		desc: 'Vinh danh & cộng thưởng đầu tháng minh bạch',
	},
	{
		year: 'KHO QUÀ TÍCH ĐIỂM',
		title: 'iPhone 18 Pro Max & VIP',
		desc: 'Tích điểm F1 đổi công nghệ hoặc Thẻ Ví S88 tức thì',
	},
	{
		year: 'HOA HỒNG 5 CẤP',
		title: 'Tới 15% Trọn Đời',
		desc: 'Tặng +5% nạp đầu cho F1, rút ngân hàng linh hoạt',
	},
	{
		year: 'BẢO MẬT ĐA LỚP',
		title: '2FA Email & Authenticator',
		desc: 'Cảnh báo thiết bị lạ & tuân thủ NĐ 147/2024',
	},
];

const DEFAULT_REWARD_SHOWCASE = [
	{
		id: 101,
		slug: 'gold-1-cay',
		name: 'Hoàng Kim Đại Lộc - 1 Cây 24K',
		description: 'Vàng miếng 1 lượng 24K nguyên vỉ, hóa đơn kiểm định chính hãng.',
		points_cost: 28000,
		stock_remaining: 3,
		badge_text: 'GOLD 24K',
		image_url: '/assets/s88/rewards/gold-1-cay.jpg',
		wallet_credit_amount: 0,
	},
	{
		id: 1,
		slug: 'iphone-pro-max',
		name: 'iPhone 18 Pro Max 256GB',
		description: 'Chính hãng VN/A nguyên seal, bảo hành 12 tháng.',
		points_cost: 10000,
		stock_remaining: 5,
		badge_text: 'VIP',
		image_url: '/assets/s88/rewards/iphone-pro-max.jpg',
		wallet_credit_amount: 0,
	},
	{
		id: 2,
		slug: 'jbl-speaker',
		name: 'Loa JBL PartyBox Club 120',
		description: 'Công suất 160W, đèn LED trình diễn, pin rời 12 giờ.',
		points_cost: 4200,
		stock_remaining: 12,
		badge_text: 'VIP',
		image_url: '/assets/s88/rewards/jbl-speaker.jpg',
		wallet_credit_amount: 0,
	},
	{
		id: 102,
		slug: 'gold-1-chi',
		name: 'Phú Quý Kim Hoàn - 1 Chỉ 24K',
		description: 'Nhẫn tròn trơn 1 chỉ vàng 24K hộp nhung sang trọng.',
		points_cost: 3600,
		stock_remaining: 15,
		badge_text: 'GOLD 24K',
		image_url: '/assets/s88/rewards/gold-1-chi.jpg',
		wallet_credit_amount: 0,
	},
	{
		id: 3,
		slug: 'airpods-pro',
		name: 'AirPods Pro Gen 3',
		description: 'Chống ồn chủ động thế hệ mới, hộp sạc MagSafe.',
		points_cost: 2400,
		stock_remaining: 18,
		badge_text: 'VIP',
		image_url: '/assets/s88/rewards/airpods-pro.jpg',
		wallet_credit_amount: 0,
	},
	{
		id: 105,
		slug: 'gold-5-phan',
		name: 'Ngũ Phúc Kim Bảo - Nửa Chỉ 24K',
		description: '0.5 Chỉ Vàng 24K nguyên vỉ sang trọng, có kiểm định.',
		points_cost: 1950,
		stock_remaining: 20,
		badge_text: 'GOLD 24K',
		image_url: '/assets/s88/rewards/gold-5-phan.jpg',
		wallet_credit_amount: 0,
	},
	{
		id: 104,
		slug: 'gold-3-phan',
		name: 'Tam Tài Kim Lộc - 3 Phân 24K',
		description: '0.3 Chỉ Vàng 24K ép vỉ tinh xảo - mốc tăng tốc hấp dẫn.',
		points_cost: 1250,
		stock_remaining: 25,
		badge_text: 'GOLD 24K',
		image_url: '/assets/s88/rewards/gold-3-phan.jpg',
		wallet_credit_amount: 0,
	},
	{
		id: 103,
		slug: 'gold-1-phan',
		name: 'Tiểu Kim Cát - 1 Phân 24K',
		description: 'Miếng vàng mini 0.1 chỉ 24K ép vỉ tinh xảo - mở lộc đầu tay.',
		points_cost: 550,
		stock_remaining: 30,
		badge_text: 'GOLD 24K',
		image_url: '/assets/s88/rewards/gold-1-phan.jpg',
		wallet_credit_amount: 0,
	},
	{
		id: 4,
		slug: 's88-jacket',
		name: 'Áo Khoác Bomber S88 Limited',
		description: 'Đen nhám phiên bản giới hạn, thêu nổi biểu tượng S88.',
		points_cost: 450,
		stock_remaining: 50,
		badge_text: 'Giới hạn',
		image_url: '/assets/s88/rewards/s88-jacket.jpg',
		wallet_credit_amount: 0,
	},
	{
		id: 5,
		slug: 's88-backpack',
		name: 'Ba Lô Laptop 16" S88 Pro',
		description: 'Vải trượt nước cao cấp, chống sốc 16 inch, cổng USB.',
		points_cost: 400,
		stock_remaining: 45,
		badge_text: '',
		image_url: '/assets/s88/rewards/s88-backpack.jpg',
		wallet_credit_amount: 0,
	},
	{
		id: 6,
		slug: 's88-powerbank',
		name: 'Sạc Dự Phòng 20.000mAh 20W S88',
		description: 'Sạc nhanh PD 20W, màn hình LED hiển thị % pin.',
		points_cost: 320,
		stock_remaining: 60,
		badge_text: '',
		image_url: '/assets/s88/rewards/s88-powerbank.jpg',
		wallet_credit_amount: 0,
	},
	{
		id: 7,
		slug: 'quick-wallet-200k',
		name: 'Thẻ Ví S88 200.000đ',
		description: 'Cộng trực tiếp 200.000đ vào Ví S88 ngay sau khi đổi.',
		points_cost: 150,
		stock_remaining: 500,
		badge_text: 'Tự động',
		image_url: '/assets/s88/rewards/s88-voucher-200k.jpg',
		wallet_credit_amount: 200000,
	},
	{
		id: 8,
		slug: 'quick-wallet-100k',
		name: 'Thẻ Ví S88 100.000đ',
		description: 'Cộng trực tiếp 100.000đ vào Ví S88, dùng mọi dịch vụ.',
		points_cost: 80,
		stock_remaining: 500,
		badge_text: 'Tự động',
		image_url: '/assets/s88/rewards/s88-voucher-100k.jpg',
		wallet_credit_amount: 100000,
	},
];

const TIER_FRAME_META: Record<string, { frameLabel: string; accent: string }> = {
	member: { frameLabel: RANK_TOTEM_META.member.roleTitle, accent: '#059669' },
	ctv: { frameLabel: RANK_TOTEM_META.ctv.roleTitle, accent: '#2563eb' },
	agency: { frameLabel: RANK_TOTEM_META.agency.roleTitle, accent: '#be123c' },
	npp: { frameLabel: RANK_TOTEM_META.npp.roleTitle, accent: '#f5c451' },
};

const isAiPremiumProduct = (r: IResourceProduct): boolean =>
	r.group_slug === 'premium' ||
	/chatgpt|claude|gemini|cursor|openai|canva|capcut|netflix|spotify|youtube premium|adobe|windows|office|vpn|\bai\b/i.test(
		`${r.category || ''} ${r.name || ''}`,
	);

const PAYMENT_COL_A: { name: string; sub: string; logoId: TPaymentLogoId }[] = [
	{ name: 'VietQR Tự Động', sub: 'Quét mã tự điền nội dung', logoId: 'vietqr' },
	{ name: 'Vietcombank', sub: 'Chuyển khoản nhanh liên NH', logoId: 'vcb' },
	{ name: 'MB Bank', sub: 'Đối soát giao dịch tức thì', logoId: 'mb' },
	{ name: 'BIDV', sub: 'Hỗ trợ quét QR 24/7', logoId: 'bidv' },
	{ name: 'VPBank', sub: 'Cộng số dư tự động', logoId: 'vpb' },
	{ name: 'Ví MoMo', sub: 'Nạp tiện lợi trên di động', logoId: 'momo' },
	{ name: 'USDT TRC20', sub: 'Tỉ giá Binance P2P trực tiếp', logoId: 'usdt-trc20' },
];

const PAYMENT_COL_B: { name: string; sub: string; logoId: TPaymentLogoId }[] = [
	{ name: 'Techcombank', sub: 'Miễn phí chuyển liên NH', logoId: 'tcb' },
	{ name: 'Ngân hàng ACB', sub: 'Xử lý giao dịch siêu tốc', logoId: 'acb' },
	{ name: 'VietinBank', sub: 'Chuyển nhanh Napas 247', logoId: 'icb' },
	{ name: 'TPBank', sub: 'Quét mã VietQR tức thì', logoId: 'tpb' },
	{ name: 'ZaloPay', sub: 'Thanh toán nhanh 1 chạm', logoId: 'zalopay' },
	{ name: 'VNPay QR', sub: 'Liên kết 40+ ngân hàng VN', logoId: 'vnpay' },
	{ name: 'USDT BEP20', sub: 'Phí mạng lưới siêu thấp', logoId: 'usdt-bep20' },
];

const CLIENT_REVIEWS = [
	{
		name: 'Minh Quân',
		role: 'Chủ Shop TikTok • Hà Nội',
		avatar: '/assets/s88/avatars/user-av-6.jpg',
		rating: '5.0',
		quote: 'Mình chạy seeding bán hàng ở S88 mấy năm nay rồi. Ưng nhất là chế độ nhỏ giọt lên đều như người thật, video dễ vào đề xuất mà không lo bị bóp kênh.',
	},
	{
		name: 'Thu Hà',
		role: 'Chủ Tiệm Nail & Beauty • TP.HCM',
		avatar: '/assets/s88/avatars/user-av-10.jpg',
		rating: '5.0',
		quote: 'Bên mình làm dịch vụ làm đẹp nên rất cần trang fanpage uy tín. Ở S88 gói nào có bảo hành ghi rất cụ thể, bấm Refill một chạm là bù ngay.',
	},
	{
		name: 'Khánh Tiến',
		role: 'Team Leader Kinh Doanh • Đà Nẵng',
		avatar: '/assets/s88/avatars/user-av-14.jpg',
		rating: '5.0',
		quote: 'Mua tài nguyên với ChatGPT Plus xong nhận thông tin và tải file .TXT trong 1 giây không cần chờ duyệt. Hoa hồng giới thiệu 5 cấp tới 15% cộng thêm điểm đổi quà quá hợp lý.',
	},
	{
		name: 'Ngọc Ánh',
		role: 'Chủ Shop Hoa Tươi • Hải Phòng',
		avatar: '/assets/s88/avatars/user-av-7.jpg',
		rating: '5.0',
		quote: 'Mỗi lần ra mẫu hoa mới hay chạy livestream mình đều chạy Combo 1 chạm và tăng tương tác trên S88. Khách vào thấy bài sôi nổi là chốt đơn nhanh hơn hẳn.',
	},
	{
		name: 'Chị Thanh Hương',
		role: 'Chủ Cửa Hàng Mẹ & Bé • Cần Thơ',
		avatar: '/assets/s88/avatars/user-av-8.jpg',
		rating: '5.0',
		quote: 'Mình không rành kỹ thuật nhưng giao diện S88 rất dễ bấm, nạp VietQR chục giây là cộng tiền. Đặt đơn cho fanpage cửa hàng nhẹ nhàng, đội ngũ hỗ trợ chỉ rất nhiệt tình.',
	},
	{
		name: 'Lan Phương',
		role: 'Quản lý Studio Làm Đẹp • TP.HCM',
		avatar: '/assets/s88/avatars/user-av-11.jpg',
		rating: '5.0',
		quote: 'Giao diện mới dễ dùng hơn nhiều, tìm gói theo cờ Việt Nam hay Quốc tế cực nhanh. Thích nhất là tính năng lưu link khách quen đỡ phải copy đi copy lại.',
	},
	{
		name: 'Đức Anh',
		role: 'Chạy quảng cáo Facebook • Hà Nội',
		avatar: '/assets/s88/avatars/user-av-1.jpg',
		rating: '5.0',
		quote: 'Mình thường buff like và cảm xúc bài ads trước khi vít ngân sách. Tốc độ khởi chạy sau 30 giây rất đúng nhịp, gói bảo hành chạy ổn định và ít tụt.',
	},
	{
		name: 'Bảo Trâm',
		role: 'Nhà sáng tạo nội dung • Đà Lạt',
		avatar: '/assets/s88/avatars/user-av-12.jpg',
		rating: '5.0',
		quote: 'Đội ngũ hỗ trợ phản hồi rất nhanh và có tâm. Có lần mình dán nhầm link bài viết chưa mở công khai, hệ thống tự hoàn tiền về ví ngay không phải chờ lâu.',
	},
	{
		name: 'Thảo Vy',
		role: 'Chủ Thương hiệu Mỹ phẩm • Bình Dương',
		avatar: '/assets/s88/avatars/user-av-9.jpg',
		rating: '5.0',
		quote: 'Mua gói Canva Pro với CapCut Pro cho team dựng video tiết kiệm được khối chi phí, hạn dùng rõ ràng và có nhắc gia hạn ngay trong trang tài khoản.',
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
		q: 'Hệ sinh thái S88 chia thành những mảng sản phẩm nào để tôi dễ chọn mua?',
		a: 'S88 phân tách rõ 3 khu mua sắm chuyên biệt: (1) Dịch vụ MXH (tăng tương tác, Combo 1 chạm, VIP Tự động), (2) Kho Tài Nguyên MMO (Via, Clone, BM, Proxy, Mail giao file .TXT sau 1 giây), và (3) Phần mềm & AI Bản quyền (ChatGPT Plus, Claude Pro, Cursor, Gemini, Canva Pro, Adobe, Netflix 4K, Windows/Office có hạn dùng & bảo hành trọn gói).',
	},
	{
		q: 'Cấp bậc VIP, Đua Top tháng và Kho Quà Tích Điểm hoạt động thế nào?',
		a: 'Tổng nạp tích lũy tự động nâng 4 hạng VIP (chiết khấu tới 10%, xét duy trì nhẹ nhàng chỉ 20% mỗi 6 tháng vào 01/01 & 01/07). Ngoài ra có Điểm danh hằng ngày, Đua Top tháng vinh danh từng mảng dịch vụ (Dịch vụ MXH, Kho Tài Nguyên MMO, Phần mềm & AI Bản quyền) và tích điểm F1 đổi iPhone 18 Pro Max, Loa JBL, AirPods Pro Gen 3 hoặc Thẻ Ví S88.',
	},
	{
		q: 'Tôi muốn hợp tác nhận hoa hồng 5 cấp hoặc mở Web Con thương hiệu riêng thì bắt đầu ra sao?',
		a: 'Chỉ cần tạo 1 tài khoản miễn phí trên S88 Social Media, bạn có ngay link giới thiệu hưởng hoa hồng 1 cấp trực tiếp 5% → 15% trọn đời (tặng thêm +5% ưu đãi nạp đầu cho F1, quy đổi về Ví chính nhận thêm +2% hoặc rút ngân hàng), API Key V2 và cổng đăng ký Thuê Web Con đồng bộ toàn bộ dịch vụ.',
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

	// Dynamic Banner Hero Slider (3 interactive slides — continuous auto-advance even on hover)
	const [heroSlide, setHeroSlide] = useState<number>(0);
	const touchStartXRef = useRef<number | null>(null);
	const heroCardRef = useRef<HTMLDivElement | null>(null);
	const tiltRafRef = useRef<number>(0);

	// Catalog explorer state (3 live verticals: SMM / AI & Premium / Digital Resources)
	const [catalogTab, setCatalogTab] = useState<'smm' | 'ai' | 'resources'>('smm');
	const [selectedPlatform, setSelectedPlatform] = useState<string>('all');
	const [selectedResCategory, setSelectedResCategory] = useState<string>('all');
	const [search, setSearch] = useState<string>('');
	const [refillOnly, setRefillOnly] = useState<boolean>(false);
	const [showAllServices, setShowAllServices] = useState<boolean>(false);
	const [openFaqIdx, setOpenFaqIdx] = useState<number>(-1);

	// Quick Cost Estimator
	const [calcServiceId, setCalcServiceId] = useState<number>(0);
	const [calcQty, setCalcQty] = useState<number>(1000);

	// 120fps zero-re-render 3D perspective mouse-tilt on hero visual card
	const handleHeroCardMove = (e: React.MouseEvent<HTMLDivElement>) => {
		const el = heroCardRef.current;
		if (!el) return;
		const rect = el.getBoundingClientRect();
		const px = (e.clientX - rect.left) / rect.width;
		const py = (e.clientY - rect.top) / rect.height;
		const rx = (0.5 - py) * 7.5;
		const ry = (px - 0.5) * 9.5;
		if (tiltRafRef.current) window.cancelAnimationFrame(tiltRafRef.current);
		tiltRafRef.current = window.requestAnimationFrame(() => {
			el.style.setProperty('--tilt-x', `${rx.toFixed(2)}deg`);
			el.style.setProperty('--tilt-y', `${ry.toFixed(2)}deg`);
			el.style.setProperty('--glare-x', `${(px * 100).toFixed(1)}%`);
			el.style.setProperty('--glare-y', `${(py * 100).toFixed(1)}%`);
		});
	};

	const handleHeroCardLeave = () => {
		const el = heroCardRef.current;
		if (!el) return;
		if (tiltRafRef.current) window.cancelAnimationFrame(tiltRafRef.current);
		el.style.setProperty('--tilt-x', '1.5deg');
		el.style.setProperty('--tilt-y', '-4deg');
		el.style.setProperty('--glare-x', '25%');
		el.style.setProperty('--glare-y', '20%');
	};

	// 120fps interactive pointer spotlight glow on bento/reward/race cards
	const handleSpotlightMove = (e: React.MouseEvent<HTMLElement>) => {
		const target = e.currentTarget;
		const rect = target.getBoundingClientRect();
		target.style.setProperty('--spot-x', `${Math.round(e.clientX - rect.left)}px`);
		target.style.setProperty('--spot-y', `${Math.round(e.clientY - rect.top)}px`);
	};

	useEffect(() => {
		return () => {
			if (tiltRafRef.current) window.cancelAnimationFrame(tiltRafRef.current);
		};
	}, []);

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

	// Hero 3-slide continuous auto-rotation (keeps swiping even when mouse hovers; resets cleanly on manual pick)
	useEffect(() => {
		const t = window.setTimeout(() => {
			setHeroSlide((s) => (s + 1) % 3);
		}, 4800);
		return () => window.clearTimeout(t);
	}, [heroSlide]);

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
	const tierRetentionPct = overview?.tier_retention_percent ?? 20;
	const checkinDaily = overview?.checkin_daily_reward ?? 100;

	const rewardGiftsList = useMemo(
		() =>
			overview?.reward_gifts && overview.reward_gifts.length > 0
				? overview.reward_gifts
				: DEFAULT_REWARD_SHOWCASE,
		[overview],
	);

	const landingAffLevels = useMemo(
		() =>
			overview?.affiliate_levels?.length
				? overview.affiliate_levels.slice(0, 5)
				: [
						{
							level: 1,
							key: 'starter',
							name: 'Khởi đầu',
							percent: 5,
							min_active_refs: 0,
							min_f1_deposited: 0,
							badge_color: 'secondary',
						},
						{
							level: 2,
							key: 'connector',
							name: 'Kết nối',
							percent: 8,
							min_active_refs: 3,
							min_f1_deposited: 2000000,
							badge_color: 'info',
						},
						{
							level: 3,
							key: 'partner',
							name: 'Cộng tác',
							percent: 10,
							min_active_refs: 8,
							min_f1_deposited: 10000000,
							badge_color: 'success',
						},
						{
							level: 4,
							key: 'ambassador',
							name: 'Đại sứ',
							percent: 12,
							min_active_refs: 20,
							min_f1_deposited: 50000000,
							badge_color: 'danger',
						},
						{
							level: 5,
							key: 'diamond',
							name: 'Kim Cương',
							percent: 15,
							min_active_refs: 40,
							min_f1_deposited: 150000000,
							badge_color: 'warning',
						},
				  ],
		[overview],
	);

	const maxAffPct = Math.max(15, ...landingAffLevels.map((lv) => Number(lv.percent || 0)));
	const minAffPct = landingAffLevels[0]?.percent ?? 5;
	const childPanelPriceK = Math.round((overview?.child_panel_price_monthly || 299000) / 1000);

	const heroSlides = useMemo(
		() => [
			{
				eyebrow:
					overview?.site.hero_badge || 'S88 SOCIAL MEDIA • HỆ SINH THÁI MXH & TÀI NGUYÊN SỐ',
				title: overview?.site.hero_title
					? `${overview.site.hero_title} ${overview.site.hero_highlight || brandName}`
					: 'Bứt Phá Tương Tác\nNâng Tầm Thương Hiệu',
				desc:
					overview?.site.hero_description ||
					'Tăng tương tác Facebook, TikTok, Instagram, YouTube tự nhiên chỉ sau 30 giây - kết hợp Kho Tài Nguyên & Tài khoản AI bản quyền giao tự động 1 giây',
				ctaLabel: isAuthenticated ? 'Vào Bảng Điều Khiển' : 'Dùng Thử Miễn Phí',
				ctaAction: () => navigate(isAuthenticated ? '/dashboard' : '/auth-pages/sign-up'),
				accent: 'crimson',
				imageSrc: heroImgSrc,
				imagePos: 'center center',
				floatTitle: 'Khởi chạy tự động sau 30 giây',
				floatSub: 'Drip-Feed nhỏ giọt • Combo 1 chạm • Lưu link khách quen',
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
					overview?.site.hero_slide2_badge || 'BẢO HÀNH THẬT • KHO AI & TÀI NGUYÊN SỐ',
				title:
					overview?.site.hero_slide2_title ||
					'Chạy Đủ Số - Bảo Hành Thật\nTài Khoản AI Giao 1 Giây',
				desc:
					overview?.site.hero_slide2_desc ||
					'Công khai tốc độ & thời hạn bảo hành ngay trước khi đặt - Refill bù lượt 1 chạm, tự hoàn tiền đơn lỗi; sẵn ChatGPT Plus, Claude Pro, Canva Pro, Netflix 4K & Proxy sạch',
				ctaLabel: 'Khám Phá Kho AI & Bảo Hành',
				ctaAction: () => {
					setCatalogTab('ai');
					setSelectedResCategory('all');
					document.getElementById('platforms')?.scrollIntoView({ behavior: 'smooth' });
				},
				accent: 'amber',
				imageSrc: `${publicBase}/assets/s88/hero-shield-vault.jpg`,
				imagePos: 'center center',
				floatTitle: 'Bảo hành 1 chạm & Giao file .TXT 1 giây',
				floatSub: 'ChatGPT Plus • Claude Pro • Canva Pro • Proxy sạch',
				metricA: {
					val: '1 Chạm',
					lbl: 'Bảo hành bù lượt',
					ico: 'refresh' as S88IconName,
				},
				metricB: {
					val: '1 Giây',
					lbl: 'Giao tài khoản AI/Số',
					ico: 'vault' as S88IconName,
				},
				metricC: {
					val: '2FA',
					lbl: 'Bảo mật đa lớp',
					ico: 'shield' as S88IconName,
				},
			},
			{
				eyebrow:
					overview?.site.hero_slide3_badge ||
					`ĐẶC QUYỀN ĐỐI TÁC • AFFILIATE ${maxAffPct}% & KHO QUÀ VIP`,
				title:
					overview?.site.hero_slide3_title ||
					'Mở Rộng Doanh Thu\nSăn Quà Công Nghệ Đỉnh Cao',
				desc:
					overview?.site.hero_slide3_desc ||
					`Hoa hồng giới thiệu 5 cấp tới ${maxAffPct}% trọn đời, tặng +${
						overview?.affiliate_f1_bonus_percent ?? 5
					}% nạp đầu cho F1, tích điểm đổi iPhone 18 Pro Max, AirPods Pro Gen 3 & thuê Web Con chỉ ${childPanelPriceK}K/tháng`,
				ctaLabel: 'Xem Kho Quà & Đối Tác',
				ctaAction: () =>
					document.getElementById('rewards')?.scrollIntoView({ behavior: 'smooth' }),
				accent: 'teal',
				imageSrc: `${publicBase}/assets/s88/rewards/quest-hero-banner.jpg?v=13`,
				imagePos: '78% center',
				floatTitle: 'Kho Quà Công Nghệ VIP & Đua Top Tháng',
				floatSub: `Hoa hồng tới ${maxAffPct}% • Tích điểm đổi quà không trừ hoa hồng`,
				metricA: {
					val: `${minAffPct}% → ${maxAffPct}%`,
					lbl: 'Hoa hồng 5 cấp',
					ico: 'users' as S88IconName,
				},
				metricB: {
					val: `${rewardGiftsList.length}+ Quà`,
					lbl: 'Công nghệ & Thẻ ví',
					ico: 'spark' as S88IconName,
				},
				metricC: {
					val: `${childPanelPriceK}K/th`,
					lbl: 'Thuê Web Con riêng',
					ico: 'rocket' as S88IconName,
				},
			},
		],
		[
			overview,
			yearsExp,
			brandName,
			isAuthenticated,
			navigate,
			heroImgSrc,
			publicBase,
			maxAffPct,
			minAffPct,
			childPanelPriceK,
			rewardGiftsList.length,
		],
	);

	const activeSlide = heroSlides[heroSlide] || heroSlides[0];

	const aiResources = useMemo(
		() => resources.filter((r) => isAiPremiumProduct(r)),
		[resources],
	);

	const digitalResources = useMemo(
		() => resources.filter((r) => !isAiPremiumProduct(r)),
		[resources],
	);

	const activeResourcePool = catalogTab === 'ai' ? aiResources : digitalResources;

	const resourceCategories = useMemo(() => {
		const set = new Set<string>();
		activeResourcePool.forEach((r) => set.add(r.category));
		return Array.from(set);
	}, [activeResourcePool]);

	const filteredResources = useMemo(() => {
		const q = search.trim().toLowerCase();
		return activeResourcePool.filter((r) => {
			if (selectedResCategory !== 'all' && r.category !== selectedResCategory) return false;
			if (
				q &&
				!r.name.toLowerCase().includes(q) &&
				!r.category.toLowerCase().includes(q) &&
				!(r.description || '').toLowerCase().includes(q)
			) {
				return false;
			}
			return true;
		});
	}, [activeResourcePool, selectedResCategory, search]);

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
							<a href='#promotions'>Ưu đãi VIP</a>
							<a href='#rewards'>Kho Quà</a>
							<a href='#partnership'>Đối tác</a>
							<a href='#platforms'>Bảng giá</a>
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
									{ href: '#masonry', label: 'Dịch vụ MXH, AI & Kho Tài Nguyên' },
									{ href: '#steps', label: '3 bước bắt đầu' },
									{ href: '#promotions', label: 'Ưu đãi & 4 Hạng VIP' },
									{ href: '#rewards', label: 'Đua Top Tháng & Kho Quà VIP' },
									{ href: '#partnership', label: `Đối tác & Hoa hồng ${maxAffPct}%` },
									{ href: '#platforms', label: 'Bảng giá trực tiếp & Web Con' },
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
					{/* Background Ambient Visual Layer (Cross-fades smoothly across all 3 bespoke visuals) */}
					<div className='m4y-banner-bg-layer' aria-hidden='true'>
						{heroSlides.map((sl, idx) => (
							<img
								key={`bg-${sl.eyebrow}`}
								src={sl.imageSrc}
								alt=''
								style={{ objectPosition: sl.imagePos }}
								className={classNames('m4y-banner-bg-img is-layered', {
									'is-active': heroSlide === idx,
								})}
							/>
						))}
						<div className='m4y-banner-bg-grid' />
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

							{/* Right Wider Floating 3D Motion Showcase Card (Interactive 120fps Tilt + 3-Slide Visual Cross-Fade!) */}
							<div className='col-lg-6 d-none d-lg-block px-0 ps-lg-3'>
								<div
									className='m4y-hero-visual-stack'
									onMouseMove={handleHeroCardMove}
									onMouseLeave={handleHeroCardLeave}>
									<div ref={heroCardRef} className='m4y-hero-main-card is-tilt-3d'>
										<div className='m4y-hero-stage-stack'>
											{heroSlides.map((sl, idx) => (
												<img
													key={`stage-${sl.eyebrow}`}
													src={sl.imageSrc}
													alt={brandName}
													style={{ objectPosition: sl.imagePos }}
													className={classNames('m4y-hero-stage-img', {
														'is-active': heroSlide === idx,
													})}
												/>
											))}
										</div>
										<div className='m4y-hero-card-shine' />
										<div className='m4y-hero-card-glare' aria-hidden='true' />
									</div>

									{/* Iconic Sculpted 6+ Years Anniversary Crest */}
									<div className='m4y-hero-crest-float'>
										<AnniversaryCrest yearsText={yearsExp} variant='medal' />
									</div>

									<div className='m4y-float-pill is-bottom'>
										<span className='m4y-green-dot' />
										<div>
											<div className='fw-bold m4y-ink small'>
												{activeSlide.floatTitle}
											</div>
											<div className='m4y-micro-sub'>
												{activeSlide.floatSub}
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
								<div
									className='m4y-masonry-card m4y-spotlight-card is-tall is-glow-red h-100'
									onMouseMove={handleSpotlightMove}>
									<div>
										<div className='d-flex align-items-center justify-content-between gap-2 mb-3'>
											<span className='m4y-chip-tag'>DỊCH VỤ MXH &amp; COMBO 1 CHẠM</span>
											<span className='m4y-card-icon-box is-red'>
												<S88VectorIcon name='growth' />
											</span>
										</div>
										<h3 className='m4y-card-h3 mb-2'>
											Tương tác đều tự nhiên, an toàn cho kênh
										</h3>
										<p className='m4y-card-p mb-4'>
											Chủ động chọn gói Việt Nam hay Quốc tế, đặt{' '}
											<strong className='m4y-ink'>Combo trọn gói 1 chạm</strong>,
											cài <strong className='m4y-ink'>Gói VIP Tự động</strong>{' '}
											mỗi khi đăng bài mới hoặc chia nhỏ đơn theo giờ
											(Drip-Feed) trên 8+ nền tảng chỉ bằng đường dẫn công khai.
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
											<div className='fs-4 fw-bold m4y-ink s88-num'>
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
								<div
									className='m4y-masonry-card m4y-spotlight-card is-glow-green m4y-reveal is-d1'
									onMouseMove={handleSpotlightMove}>
									<div className='d-flex justify-content-between align-items-start gap-3'>
										<div>
											<div className='d-flex align-items-center justify-content-between gap-2 mb-2'>
												<span className='m4y-chip-tag is-green'>
													BẢO HÀNH MINH BẠCH &amp; BẢO MẬT 2FA
												</span>
												<span className='m4y-card-icon-box is-green'>
													<S88VectorIcon name='shield' />
												</span>
											</div>
											<h3 className='m4y-card-h3 mb-2'>
												Theo dõi rõ từng lượt, bảo hành chủ động 1 chạm
											</h3>
											<p className='m4y-card-p mb-3'>
												Hiển thị trực tiếp số lượng trước và sau khi chạy
												ngay trên hệ thống. Tụt trong hạn bảo hành bấm Refill
												1 chạm bù ngay, đơn lỗi tự hoàn tiền về ví, kèm bảo
												mật 2FA &amp; cảnh báo thiết bị lạ.
											</p>
											<div className='d-flex flex-wrap gap-2'>
												<span className='m4y-soft-badge'>
													✓ Chỉ dán link công khai
												</span>
												<span className='m4y-soft-badge'>
													✓ Refill 1 chạm
												</span>
												<span className='m4y-soft-badge'>
													✓ Hoàn tiền đơn lỗi
												</span>
												<span className='m4y-soft-badge'>
													✓ Bảo mật 2FA
												</span>
											</div>
										</div>
									</div>
								</div>

								<div className='row g-4 flex-grow-1'>
									<div className='col-sm-6 m4y-reveal is-d2'>
										<div
											className='m4y-masonry-card m4y-spotlight-card is-cta-accent h-100 d-flex flex-column justify-content-between'
											onMouseMove={handleSpotlightMove}>
											<div>
												<div className='d-flex align-items-center justify-content-between gap-2 mb-3'>
													<span className='m4y-chip-tag is-gold'>
														KHO TÀI NGUYÊN MMO &amp; TOOL FREE
													</span>
													<span className='m4y-card-icon-box is-gold'>
														<S88VectorIcon name='vault' />
													</span>
												</div>
												<h4 className='m4y-card-h4 m4y-ink mb-2'>
													Giao file .TXT 1 giây &amp; Kho Tool MMO Free
												</h4>
												<p className='m4y-card-p mb-3'>
													Via, Clone, Proxy sạch sẵn kho + nguồn dự phòng,
													kèm Tiện ích 2FA/UID &amp; Kho chia sẻ Extension,
													Script MMO miễn phí.
												</p>
											</div>
											<button
												type='button'
												className='m4y-btn-ghost is-sm w-100 justify-content-between'
												onClick={() => {
													setCatalogTab('resources');
													setSelectedResCategory('all');
													document
														.getElementById('platforms')
														?.scrollIntoView({ behavior: 'smooth' });
												}}>
												<span>Xem Kho Tài Nguyên</span>
												<Icon icon='ArrowForward' size='sm' />
											</button>
										</div>
									</div>
									<div className='col-sm-6 m4y-reveal is-d3'>
										<div
											className='m4y-masonry-card m4y-spotlight-card is-glow-cyan h-100 d-flex flex-column justify-content-between'
											onMouseMove={handleSpotlightMove}>
											<div>
												<div className='d-flex align-items-center justify-content-between gap-2 mb-3'>
													<span className='m4y-chip-tag is-cyan'>
														PHẦN MỀM &amp; AI BẢN QUYỀN
													</span>
													<span className='m4y-card-icon-box is-cyan'>
														<S88VectorIcon name='spark' />
													</span>
												</div>
												<h4 className='m4y-card-h4 m4y-ink mb-2'>
													ChatGPT Plus, Claude, Canva &amp; Office 365
												</h4>
												<p className='m4y-card-p mb-3'>
													Tách khu riêng theo thời hạn dùng (tháng/năm),
													tiết kiệm tới 70%, bảo hành 1 đổi 1 &amp; gia
													hạn nhanh 1 chạm.
												</p>
												<div className='m4y-ai-brand-strip mb-3'>
													{(['chatgpt', 'canva', 'capcut', 'netflix', 'youtube', 'spotify'] as const).map(
														(b) => (
															<span
																key={b}
																className='m4y-ai-brand-dot'
																title={b.toUpperCase()}>
																<BrandLogo brand={b} size={18} />
															</span>
														),
													)}
												</div>
											</div>
											<button
												type='button'
												className='m4y-btn-white is-sm w-100 justify-content-between'
												onClick={() => {
													setCatalogTab('ai');
													setSelectedResCategory('all');
													document
														.getElementById('platforms')
														?.scrollIntoView({ behavior: 'smooth' });
												}}>
												<span>Khám phá Phần mềm &amp; AI</span>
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

						<div className='row g-4 mb-5 m4y-steps-row'>
							{[
								{
									num: '01',
									ico: 'userPlus' as S88IconName,
									title: 'Tạo tài khoản',
									desc: 'Đăng ký miễn phí trong 15 giây, mở sẵn ví chính & link giới thiệu riêng',
								},
								{
									num: '02',
									ico: 'qr' as S88IconName,
									title: 'Nạp tiền nhanh',
									desc: 'Quét mã VietQR, ví MoMo hoặc USDT - linh hoạt từ 10.000đ, cộng ví tự động',
								},
								{
									num: '03',
									ico: 'rocket' as S88IconName,
									title: 'Chọn dịch vụ & Chạy',
									desc: 'Dán link tăng tương tác MXH hoặc mua Tài khoản AI, Tài nguyên giao sau 1 giây',
								},
							].map((st, idx) => (
								<div
									className='col-lg-4 m4y-reveal'
									style={{ transitionDelay: `${idx * 100}ms` }}
									key={st.num}>
									<div
										className='m4y-step-card m4y-spotlight-card h-100'
										onMouseMove={handleSpotlightMove}>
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
									Miễn phí đăng ký • Giảm tới {maxDiscountPct}% theo cấp bậc VIP •
									Điểm danh nhận {formatVnd(checkinDaily)} mỗi ngày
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

						{/* Signature Radiant Promo Card — Harmonized with 3 Pillars & 20%/6-Month VIP Cycle */}
						<div className='m4y-promo-hero-card m4y-reveal mb-4'>
							<div className='row align-items-center g-4 g-xl-5'>
								<div className='col-lg-7'>
									<span className='m4y-chip-tag is-gold mb-3'>
										ĐẶC QUYỀN THÀNH VIÊN &amp; ĐẠI LÝ S88
									</span>
									<h3 className='m4y-promo-h3 mb-3'>
										{bonusPct > 0
											? `Thưởng Nạp Tự Động +${bonusPct}% & Chiết Khấu Tới ${maxDiscountPct}%`
											: `Chiết Khấu Tự Động Tới ${maxDiscountPct}% Trên Toàn Hệ Sinh Thái`}
									</h3>
									<div className='d-flex flex-wrap gap-2 mb-3'>
										<span className='m4y-promo-pill is-accent'>
											<Icon icon='TrendingUp' size='sm' />
											<span>Dịch vụ MXH</span>
										</span>
										<span className='m4y-promo-pill is-accent'>
											<Icon icon='Inventory2' size='sm' />
											<span>Kho Tài Nguyên MMO</span>
										</span>
										<span className='m4y-promo-pill is-accent'>
											<Icon icon='Memory' size='sm' />
											<span>Phần mềm &amp; AI Bản quyền</span>
										</span>
									</div>
									<p className='m4y-card-p mb-4' style={{ maxWidth: 580 }}>
										Tự động giảm giá trực tiếp khi đạt mốc tích lũy trên cả 3
										mảng <strong>Dịch vụ MXH</strong>,{' '}
										<strong>Kho Tài Nguyên MMO</strong> và{' '}
										<strong>Phần mềm &amp; AI Bản quyền</strong>. Chính sách
										xét duy trì nhẹ nhàng chỉ{' '}
										<strong>{tierRetentionPct}% mỗi 6 tháng</strong>, đi kèm
										điểm danh hằng ngày và Đua Top thưởng tháng hấp dẫn.
									</p>
									<div className='d-flex flex-wrap align-items-center gap-3'>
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
											<span>Mở khóa ưu đãi ngay</span>
											<ArrowCircle />
										</button>
										<span className='m4y-promo-note'>
											Miễn phí đăng ký • Nâng hạng tự động
										</span>
									</div>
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
												: 'Đặc quyền Hạng Nhà Phân Phối'}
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
											<span>Áp dụng cả 3 mảng dịch vụ</span>
											<span>•</span>
											<span>Duy trì {tierRetentionPct}% / 6 tháng</span>
										</div>
									</div>
								</div>
							</div>
						</div>

						{/* 4 Account Tier Cards with Synchronized VIP SVG Avatar Frames & 6-Month 20% Retention */}
						<div className='row g-4'>
							{tiers.map((t, idx) => {
								const frameMeta =
									TIER_FRAME_META[t.key] || TIER_FRAME_META.member;
								const keepMin = Math.round(
									(Number(t.minDeposit || 0) * tierRetentionPct) / 100,
								);
								return (
									<div
										className='col-sm-6 col-xl-3 m4y-reveal'
										style={{ transitionDelay: `${idx * 80}ms` }}
										key={t.key}>
										<div
											className={classNames(
												'm4y-tier-card m4y-spotlight-card h-100',
												`is-tier-${idx}`,
												{
													'is-featured': t.key === 'npp',
												},
											)}
											onMouseMove={handleSpotlightMove}>
											<RankTotemGlyph
												rank={(t.key as TAvatarRank) || 'member'}
												className='m4y-tier-card-totem'
											/>
											<div className='d-flex flex-column h-100 position-relative' style={{ zIndex: 2 }}>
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
														size={66}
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
																: `Hạng 0${idx + 1}`}
														</span>
													</span>
												</div>
												<h5 className='fw-bold m4y-ink mb-1'>{t.label}</h5>
												<div
													className='small fw-semibold mb-3'
													style={{ color: frameMeta.accent }}>
													{frameMeta.frameLabel}
												</div>
												<div className='m4y-tier-pct-box mb-3'>
													<div className='d-flex align-items-baseline justify-content-between gap-2'>
														<span className='m4y-tier-pct s88-num'>
															{t.discountPercent > 0
																? `-${t.discountPercent}%`
																: '0%'}
														</span>
														<span className='m4y-tier-pct-pill'>
															{t.discountPercent > 0
																? 'Giảm mọi đơn'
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
												<div className='m4y-tier-specs mt-auto'>
													<div className='m4y-tier-spec-row'>
														<span>Mốc nâng hạng</span>
														<strong className='m4y-ink s88-num'>
															{t.minDeposit > 0
																? formatVnd(t.minDeposit)
																: 'Miễn phí'}
														</strong>
													</div>
													<div className='m4y-tier-spec-row'>
														<span>Duy trì / 6 tháng</span>
														<strong className='m4y-ink s88-num'>
															{keepMin > 0
																? formatVnd(keepMin)
																: 'Không giới hạn'}
														</strong>
													</div>
												</div>
											</div>
										</div>
									</div>
								);
							})}
						</div>
					</div>
				</section>

				{/* ================================================================
				 * 5B. MONTHLY 3-RACE LEADERBOARD & REWARD QUEST STUDIO GALLERY
				 * ================================================================ */}
				<section id='rewards' className='m4y-section'>
					<div className='container-xxl px-3 px-lg-5'>
						<div className='d-flex flex-wrap align-items-end justify-content-between gap-3 mb-4 m4y-reveal'>
							<div className='m4y-section-head mb-0'>
								<span className='m4y-chip-tag is-gold mb-2'>
									ĐUA TOP THÁNG &amp; KHO QUÀ S88
								</span>
								<h2 className='m4y-h2 mb-2'>
									Đua Top Tháng Vinh Danh &amp; Đổi Quà VIP
								</h2>
								<p className='m4y-sub'>
									Vinh danh thành tích công bằng theo từng mảng dịch vụ, cộng
									thưởng tiền mặt đầu tháng sau và tích điểm F1 đổi quà công nghệ
									chính hãng.
								</p>
							</div>
							<button
								type='button'
								className='m4y-btn-white is-sm flex-shrink-0'
								onClick={() =>
									navigate(
										isAuthenticated ? '/leaderboard' : '/auth-pages/sign-up',
									)
								}>
								<span>Xem Bảng Xếp Hạng</span>
								<ArrowCircle />
							</button>
						</div>

						{/* Monthly Races (Strict Order: Dịch vụ MXH -> Kho Tài Nguyên -> Phần mềm & AI) */}
						<div className='row g-3 g-lg-4 mb-5'>
							{[
								{
									tone: 'crimson',
									badge: 'DỊCH VỤ MXH',
									icon: 'TrendingUp',
									title: 'Top Dịch Vụ MXH',
									desc: 'Tính tổng chi tiêu đơn tăng tương tác Facebook, TikTok, Instagram, YouTube, Telegram và Gói VIP hoàn thành trong tháng.',
									prize: 'Thưởng tiền mặt cộng Ví & Voucher MXH',
								},
								{
									tone: 'cyan',
									badge: 'KHO TÀI NGUYÊN',
									icon: 'Inventory2',
									title: 'Top Kho Tài Nguyên MMO',
									desc: 'Sân chơi riêng cho khách mua Via, Clone, BM Ads, Proxy sạch IPv4/IPv6 và tài nguyên tiếp thị giao file .TXT.',
									prize: 'Thưởng tiền mặt cộng Ví & Proxy IPv4 Tĩnh',
								},
								{
									tone: 'gold',
									badge: 'PHẦN MỀM & AI',
									icon: 'Memory',
									title: 'Top Phần Mềm & AI Bản Quyền',
									desc: 'Dành riêng cho khách mua và gia hạn ChatGPT Plus, Claude Pro, Cursor, Gemini, Canva Pro, Adobe, Netflix 4K và Office.',
									prize: 'Thưởng tiền mặt cộng Ví & gia hạn gói AI',
								},
							].map((race, idx) => (
								<div
									className='col-lg-4 m4y-reveal'
									style={{ transitionDelay: `${idx * 90}ms` }}
									key={race.title}>
									<div
										className={classNames(
											'm4y-race-card m4y-spotlight-card h-100',
											`is-${race.tone}`,
										)}
										onMouseMove={handleSpotlightMove}>
										<div className='d-flex align-items-center justify-content-between gap-2 mb-3'>
											<span
												className={classNames('m4y-chip-tag', {
													'is-cyan': race.tone === 'cyan',
													'is-gold': race.tone === 'gold',
												})}>
												{race.badge}
											</span>
											<span
												className={classNames(
													'm4y-card-icon-box',
													race.tone === 'crimson'
														? 'is-red'
														: race.tone === 'cyan'
														? 'is-cyan'
														: 'is-gold',
												)}>
												<Icon icon={race.icon} size='lg' />
											</span>
										</div>
										<h4 className='m4y-card-h4 m4y-ink mb-2'>{race.title}</h4>
										<p className='m4y-card-p mb-4'>{race.desc}</p>
										<div className='m4y-race-prize mt-auto'>
											<span className='m4y-race-prize-ico'>
												<Icon icon='EmojiEvents' size='sm' />
											</span>
											<span className='m4y-race-prize-txt'>{race.prize}</span>
										</div>
									</div>
								</div>
							))}
						</div>

						{/* Studio Reward Quest Gift Carousel (Real Admin-Managed Products!) */}
						<div className='m4y-reward-showcase-shell m4y-reveal'>
							<div className='d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4'>
								<div>
									<div className='d-flex align-items-center gap-2 mb-1'>
										<Icon icon='CardGiftcard' color='warning' />
										<h3 className='fw-bold m4y-ink mb-0'>
											Kho Quà Tích Điểm S88
										</h3>
									</div>
									<p className='small m4y-muted mb-0'>
										Tích điểm tự động theo doanh số chi tiêu của F1, đổi thiết
										bị công nghệ chính hãng, quà thương hiệu S88 hoặc cộng
										thẳng Thẻ Ví mà không trừ hoa hồng.
									</p>
								</div>
								<button
									type='button'
									className='m4y-btn-ghost is-sm'
									onClick={() =>
										navigate(isAuthenticated ? '/tools' : '/auth-pages/sign-up')
									}>
									<span>Mở Kho Quà ({rewardGiftsList.length} vật phẩm)</span>
									<Icon icon='ArrowForward' size='sm' />
								</button>
							</div>

							<div className='m4y-rewards-carousel'>
								<div className='m4y-rewards-fade is-left' aria-hidden='true' />
								<div className='m4y-rewards-fade is-right' aria-hidden='true' />
								<div className='m4y-rewards-track'>
									{[...rewardGiftsList, ...rewardGiftsList].map((gift, idx) => {
										const imgSrc = gift.image_url
											? gift.image_url.startsWith('http')
												? gift.image_url
												: `${publicBase}${gift.image_url}`
											: `${publicBase}/assets/s88/rewards/s88-voucher-200k.jpg`;
										const isVip =
											(gift.badge_text || '').toUpperCase() === 'VIP';
										return (
											<div
												key={`${gift.slug}-${idx}`}
												role='presentation'
												onClick={() =>
													navigate(
														isAuthenticated
															? '/tools'
															: '/auth-pages/sign-up',
													)
												}
												onMouseMove={handleSpotlightMove}
												className={classNames(
													'm4y-reward-card m4y-spotlight-card cursor-pointer',
													{ 'is-vip': isVip },
												)}>
												<div className='m4y-reward-media'>
													<img
														src={imgSrc}
														alt=''
														aria-hidden='true'
														className='m4y-reward-bg-blur'
														loading='lazy'
													/>
													<img
														src={imgSrc}
														alt={gift.name}
														className='m4y-reward-media-img'
														loading='lazy'
													/>
													{gift.badge_text && (
														<span
															className={classNames(
																'm4y-reward-badge',
																{
																	'is-vip': isVip,
																	'is-auto':
																		gift.wallet_credit_amount >
																		0,
																},
															)}>
															{gift.badge_text}
														</span>
													)}
												</div>
												<div className='m4y-reward-body'>
													<div className='d-flex align-items-center justify-content-between gap-2 mb-1'>
														<span className='m4y-reward-kicker'>
															{gift.wallet_credit_amount > 0
																? 'Cộng Ví tự động'
																: isVip
																? 'Công nghệ VIP'
																: 'Quà thương hiệu S88'}
														</span>
														<span className='m4y-reward-stock s88-num'>
															Còn {formatNumber(gift.stock_remaining)}
														</span>
													</div>
													<div className='m4y-reward-name'>{gift.name}</div>
													<div className='m4y-reward-desc'>
														{gift.description}
													</div>
													<div className='m4y-reward-foot'>
														<span className='m4y-reward-pts s88-num'>
															{formatNumber(gift.points_cost)} điểm
														</span>
														<span className='m4y-reward-go'>
															<span>Đổi quà</span>
															<Icon icon='ArrowForward' size='sm' />
														</span>
													</div>
												</div>
											</div>
										);
									})}
								</div>
							</div>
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
											{[6, 7, 10, 14, 8].map((n, i) => (
												<img
													key={n}
													src={`${publicBase}/assets/s88/avatars/user-av-${n}.jpg`}
													alt={`Đối tác S88 ${i + 1}`}
													className='m4y-stack-av-img'
													style={{ zIndex: 6 - i }}
												/>
											))}
											<span className='m4y-stack-av is-count'>+6K</span>
										</div>
										<div className='fw-bold m4y-ink'>
											Hơn 6.512+ thành viên &amp; đối tác đang đồng hành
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
										d: `Hoa hồng trực tiếp 1 cấp tự nâng 5 bậc (${landingAffLevels[0].percent}% → ${maxAffPct}%) vào Ví Hoa hồng riêng (+${
											overview?.affiliate_wallet_bonus_percent ?? 2
										}% khi quy đổi về Ví chính hoặc rút ngân hàng), kèm +${
											overview?.affiliate_f1_bonus_percent ?? 5
										}% ưu đãi nạp đầu cho F1 & điểm đổi Kho Quà VIP`,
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

							{/* 5-Level Escalating Executive Metal Cards (Dynamic from Admin) */}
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
									const depMil = Math.round(
										Number(lv.min_f1_deposited || 0) / 1000000,
									);
									const reqText =
										lv.level === 1
											? 'Mở sẵn'
											: depMil > 0
											? `${lv.min_active_refs} F1 • ${depMil}tr`
											: `Từ ${lv.min_active_refs} F1`;
									return (
										<div className='col' key={lv.key || lv.level}>
											<div
												onMouseMove={handleSpotlightMove}
												className={classNames(
													'm4y-lv-chip m4y-spotlight-card h-100',
													`is-lv-${Math.min(5, idx + 1)}`,
													{ 'is-top': isTop },
												)}>
												<svg
													className='m4y-lv-wave-svg'
													viewBox='0 0 260 180'
													fill='none'
													preserveAspectRatio='none'
													aria-hidden='true'>
													<path
														d='M-10 132 C 55 86, 128 158, 270 72'
														stroke='currentColor'
														strokeWidth='1.15'
														strokeOpacity='0.28'
													/>
													<path
														d='M-10 154 C 72 106, 146 174, 270 98'
														stroke='currentColor'
														strokeWidth='0.95'
														strokeOpacity='0.2'
													/>
													<path
														d='M18 182 C 98 134, 174 166, 272 126'
														stroke='currentColor'
														strokeWidth='0.85'
														strokeOpacity='0.14'
													/>
													<circle
														cx='224'
														cy='34'
														r='54'
														stroke='currentColor'
														strokeWidth='0.8'
														strokeOpacity='0.14'
													/>
													<circle
														cx='224'
														cy='34'
														r='84'
														stroke='currentColor'
														strokeWidth='0.65'
														strokeOpacity='0.09'
													/>
												</svg>
												<span className='m4y-lv-sheen' aria-hidden='true' />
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
															size='lg'
														/>
													</span>
													{isTop ? (
														<span className='m4y-lv-max-badge'>
															<Icon icon='EmojiEvents' size='sm' />
															<span>MAX</span>
														</span>
													) : (
														<span className='m4y-lv-code'>
															LV.0{lv.level}
														</span>
													)}
												</div>
												<span className='m4y-lv-pct s88-num'>
													{lv.percent}%
												</span>
												<div className='m4y-lv-name'>{lv.name}</div>
												<div className='m4y-lv-meta-row mt-2'>
													<span className='m4y-lv-req'>{reqText}</span>
													<span className='m4y-lv-tier-tag'>
														{isTop ? 'Cao nhất' : 'Tự động'}
													</span>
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
										onClick={() => {
											setCatalogTab('resources');
											setSelectedResCategory('all');
										}}>
										Kho Tài Nguyên MMO ({digitalResources.length})
									</button>
									<button
										type='button'
										className={classNames('m4y-dark-switch-btn', {
											'is-active': catalogTab === 'ai',
										})}
										onClick={() => {
											setCatalogTab('ai');
											setSelectedResCategory('all');
										}}>
										Phần mềm &amp; AI ({aiResources.length})
									</button>
								</div>
							</div>

							{/* Inline Quick Cost Estimator (Harmonized Light/Dark Texture Card) */}
							{catalogTab === 'smm' && services.length > 0 && (
								<div className='m4y-dark-calc mb-3'>
									<svg
										className='m4y-calc-motif'
										viewBox='0 0 800 140'
										fill='none'
										preserveAspectRatio='none'
										aria-hidden='true'>
										<path
											d='M-20 124 C 140 52, 340 148, 560 66 C 670 25, 745 40, 830 16'
											stroke='currentColor'
											strokeWidth='1.4'
											strokeOpacity='0.22'
										/>
										<path
											d='M-20 142 C 180 76, 370 158, 600 84 C 700 52, 765 66, 830 44'
											stroke='currentColor'
											strokeWidth='1.1'
											strokeOpacity='0.14'
										/>
										<circle
											cx='740'
											cy='22'
											r='68'
											stroke='currentColor'
											strokeWidth='1'
											strokeOpacity='0.14'
										/>
									</svg>
									<div className='row g-3 align-items-end position-relative' style={{ zIndex: 2 }}>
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
												: catalogTab === 'ai'
												? 'Tìm ChatGPT, Claude, Canva, Netflix...'
												: 'Tìm Via, Proxy, Tài khoản số...'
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
									{filteredResources.slice(0, 8).map((r) => {
										const hasDiscount =
											Number(r.original_price || 0) > Number(r.price || 0);
										const savePct = hasDiscount
											? Math.round(
													((r.original_price - r.price) /
														r.original_price) *
														100,
											  )
											: 0;
										return (
											<div className='col-md-6 col-xl-3' key={r.id}>
												<div
													className='m4y-dark-res-card m4y-spotlight-card h-100'
													onMouseMove={handleSpotlightMove}>
													<div>
														<div className='d-flex align-items-center justify-content-between gap-2 mb-2'>
															<BrandLogo
																brand={inferResourceBrand(r)}
																size={28}
															/>
															<div className='d-flex align-items-center gap-1'>
																{savePct >= 10 && (
																	<span className='m4y-res-save-pill s88-num'>
																		-{savePct}%
																	</span>
																)}
																<span className='m4y-chip-tag is-green'>
																	Sẵn{' '}
																	{formatNumber(
																		r.stock_count || 0,
																	)}
																</span>
															</div>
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
													<div className='d-flex justify-content-between align-items-end pt-2 m4y-divider-top'>
														<div>
															{hasDiscount && (
																<div
																	className='m4y-muted text-decoration-line-through s88-num'
																	style={{ fontSize: '0.7rem' }}>
																	{formatVnd(r.original_price)}
																</div>
															)}
															<span className='fw-bold m4y-ink s88-num'>
																{formatVnd(r.price)}
															</span>
														</div>
														<button
															type='button'
															className='m4y-btn-ghost is-xs'
															onClick={() =>
																navigate(
																	isAuthenticated
																		? catalogTab === 'ai'
																			? '/software'
																			: '/resources'
																		: '/auth-pages/sign-up',
																)
															}>
															Mua ngay
														</button>
													</div>
												</div>
											</div>
										);
									})}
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
											JSON API V2 &amp; KHO TOOL MMO MIỄN PHÍ
										</span>
										<h3 className='m4y-card-h3 mb-2'>
											API Đại Lý &amp; Chia Sẻ Tool MMO Miễn Phí
										</h3>
										<p className='m4y-card-p mb-4'>
											Tích hợp trực tiếp vào tool nuôi nick hoặc web đại lý
											với tốc độ phản hồi tức thì, kèm bộ công cụ 2FA, tách
											UID, QR và Kho chia sẻ Extension, Script, Kịch bản miễn
											phí 100%.
										</p>
									</div>
									<button
										type='button'
										className='m4y-btn-white is-sm'
										onClick={() =>
											navigate(
												isAuthenticated
													? '/free-tools'
													: '/auth-pages/sign-up',
											)
										}>
										<span>Mở Tiện ích &amp; Kho Tool Free</span>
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
										Hỗ trợ VietQR hơn 40 ngân hàng nội địa (VCB, MB, TCB, BIDV,
										ACB, VPBank, VietinBank, TPBank...), ví điện tử MoMo,
										ZaloPay, VNPay và cổng Crypto USDT. Sổ cái minh bạch 100%,
										nạp tối thiểu từ 10.000 đ.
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
															<PaymentBrandLogo
																id={pm.logoId}
																size={44}
															/>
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
															<PaymentBrandLogo
																id={pm.logoId}
																size={44}
															/>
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
												6.512+
											</div>
											<div className='m4y-heritage-stat-lbl'>
												Thành viên, chủ Shop &amp; Agency đang đồng hành
											</div>
										</div>
										<div className='m4y-avatar-stack'>
											{[6, 7, 10, 14, 8].map((n, i) => (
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
										4.8 / 5.0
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
									Dịch vụ MXH, AI &amp; Kho hàng
								</a>
								<a href='#promotions' className='m4y-footer-link'>
									Ưu đãi &amp; 4 Hạng VIP
								</a>
								<a href='#rewards' className='m4y-footer-link'>
									Đua Top &amp; Kho Quà VIP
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
