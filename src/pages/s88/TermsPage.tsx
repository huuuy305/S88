import React, { useContext, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import Page from '../../layout/Page/Page';
import Card, { CardBody } from '../../components/bootstrap/Card';
import Button from '../../components/bootstrap/Button';
import Logo from '../../components/Logo';
import useDarkMode from '../../hooks/useDarkMode';
import AuthContext from '../../contexts/authContext';
import { apiRequest, IPublicOverview } from '../../services/api';

const DEFAULT_TERMS_SECTIONS = [
	{
		id: 'gioi-thieu',
		title: '1. Giới thiệu & Phạm vi áp dụng',
		points: [
			'S88 Social Media (website chính thức sub88.vn) là nền tảng cung cấp dịch vụ hỗ trợ tương tác mạng xã hội và phân phối tài nguyên số tự động với hơn 6 năm kinh nghiệm vận hành.',
			'Bằng việc tạo tài khoản, nạp tiền hoặc sử dụng bất kỳ dịch vụ nào trên sub88.vn, bạn xác nhận đã đọc, hiểu và đồng ý tuân thủ toàn bộ điều khoản dưới đây.',
		],
	},
	{
		id: 'tai-khoan',
		title: '2. Tài khoản, Định danh & Bảo mật',
		points: [
			'Mỗi người dùng tự chịu trách nhiệm bảo mật mật khẩu, API Key và mã xác thực 2FA (Email OTP hoặc Google Authenticator).',
			'Địa chỉ Email đăng ký được khóa cố định để phục vụ khôi phục mật khẩu và nhận cảnh báo đăng nhập thiết bị lạ. Mọi yêu cầu đổi Email hoặc SĐT phải xác minh qua Admin tại mục Hỗ trợ.',
			'S88 Social Media khuyến nghị bật 2FA đối với các tài khoản đại lý hoặc tài khoản lưu giữ số dư lớn.',
		],
	},
	{
		id: 'nap-tien',
		title: '3. Chính sách Nạp tiền & Số dư Ví',
		points: [
			'Khách hàng cần chuyển khoản đúng Số tài khoản, Ngân hàng và Nội dung chuyển khoản hiển thị tại mục Nạp tiền để hệ thống đối soát chính xác.',
			'Số dư nạp vào ví sub88.vn dùng để thanh toán dịch vụ và tài nguyên số trên hệ thống, không hỗ trợ quy đổi ngược ra tiền mặt (trừ trường hợp lỗi kỹ thuật không thể cung cấp dịch vụ do hệ thống xác nhận).',
			'Mọi hành vi giả mạo biên lai, lợi dụng lỗi khuyến mãi hoặc gian lận giao dịch sẽ bị khóa tài khoản vĩnh viễn không hoàn số dư.',
		],
	},
	{
		id: 'dich-vu-mxh',
		title: '4. Quy định Đặt đơn Dịch vụ MXH & Bảo hành (Refill)',
		points: [
			'Liên kết (Link/UID) đặt đơn phải để chế độ Công khai (Public) trong suốt quá trình hệ thống xử lý và trong thời gian bảo hành.',
			'Không đặt trùng nhiều đơn cùng loại cho 1 liên kết khi đơn trước chưa hoàn thành; không đổi Username/ID khi đơn đang chạy để tránh sai số đếm.',
			'Các gói có gắn nhãn Bảo hành sẽ được hỗ trợ bù lượt (Refill) theo đúng thời hạn ghi trên gói nếu tụt dưới số lượng mục tiêu.',
		],
	},
	{
		id: 'tai-nguyen',
		title: '5. Quy định Kho Tài Nguyên Số',
		points: [
			'Tài nguyên số giao tự động ngay sau khi thanh toán. Quý khách vui lòng kiểm tra đăng nhập và đổi thông tin bảo mật (nếu cần) ngay sau khi nhận hàng.',
			'Chính sách bảo hành tài nguyên áp dụng theo đúng mô tả từng sản phẩm (ví dụ: sai mật khẩu, checkpoint đăng nhập lần đầu trong khung giờ bảo hành).',
			'sub88.vn không chịu trách nhiệm với các rủi ro phát sinh do cách sử dụng vi phạm chính sách của nền tảng thứ ba sau khi đã bàn giao thành công.',
		],
	},
	{
		id: 'hanh-vi-cam',
		title: '6. Hành vi nghiêm cấm',
		points: [
			'Nghiêm cấm sử dụng dịch vụ cho nội dung vi phạm pháp luật Việt Nam, lừa đảo, giả mạo cơ quan nhà nước, nội dung đồi trụy hoặc kích động thù hận.',
			'Nghiêm cấm tấn công hệ thống (DDoS), dò quét lỗ hổng, tạo tài khoản ảo nhằm gian lận Hoa hồng Affiliate hoặc Đua Top Tháng.',
		],
	},
	{
		id: 'dai-ly',
		title: '7. Chính sách Hoa hồng Affiliate, Web Con & API V2',
		points: [
			'Hoa hồng giới thiệu tự động nâng cấp theo 5 cấp bậc dựa trên F1 có nạp tiền thực tế; mọi đơn tự giới thiệu chéo tài khoản của chính mình sẽ bị thu hồi hoa hồng.',
			'Đối tác thuê Web Con và kết nối API V2 tự chịu trách nhiệm chăm sóc khách hàng đầu cuối của mình và đảm bảo số dư ví đủ để xử lý đơn tự động.',
		],
	},
	{
		id: 'lien-he',
		title: '8. Hỗ trợ & Cập nhật điều khoản',
		points: [
			'S88 Social Media có quyền cập nhật điều khoản để phù hợp với quy định vận hành mới và sẽ thông báo công khai trên Bảng tin hệ thống.',
			'Mọi thắc mắc hoặc khiếu nại vui lòng gửi phiếu tại mục Hỗ trợ hoặc liên hệ các kênh CSKH chính thức hiển thị trên sub88.vn.',
		],
	},
];

const TermsPage = () => {
	const navigate = useNavigate();
	const { darkModeStatus, setDarkModeStatus } = useDarkMode();
	const { isAuthenticated } = useContext(AuthContext);
	const [overview, setOverview] = useState<IPublicOverview | null>(null);

	useEffect(() => {
		apiRequest<IPublicOverview>('/api/public/overview')
			.then((res) => setOverview(res))
			.catch(() => {});
	}, []);

	const brandName = overview?.site?.name || 'S88 Social Media';
	const siteDomain = overview?.site?.domain || 'sub88.vn';
	const customTerms = (overview?.site?.terms_content || '').trim();

	return (
		<PageWrapper isProtected={false} title='Điều khoản & Chính sách sử dụng'>
			<Page className='p-0'>
				{/* Clean Top Nav */}
				<nav className='sticky-top border-bottom py-3 s88-terms-nav'>
					<div className='container d-flex align-items-center justify-content-between gap-2'>
						<Link
							to='/'
							className='text-decoration-none d-inline-flex align-items-center'>
							<Logo height={34} />
						</Link>
						<div className='d-flex align-items-center gap-2'>
							<Button
								color='light'
								isLight={!darkModeStatus}
								size='sm'
								className='border'
								icon={darkModeStatus ? 'DarkMode' : 'LightMode'}
								aria-label='Đổi chế độ sáng tối'
								onClick={() => setDarkModeStatus(!darkModeStatus)}
							/>
							<Button
								color='light'
								isLight={!darkModeStatus}
								size='sm'
								className='border fw-semibold'
								icon='ArrowBack'
								onClick={() => navigate(-1)}>
								Quay lại
							</Button>
							<Button
								size='sm'
								className='s88-hero-btn-primary fw-semibold'
								onClick={() =>
									navigate(isAuthenticated ? '/dashboard' : '/auth-pages/login')
								}>
								{isAuthenticated ? 'Bảng điều khiển' : 'Đăng nhập'}
							</Button>
						</div>
					</div>
				</nav>

				<div className='container py-4 py-lg-5' style={{ maxWidth: 920 }}>
					{/* Header */}
					<div className='mb-4'>
						<span className='badge bg-l10-primary text-primary px-3 py-2 rounded-pill fw-semibold mb-2'>
							{siteDomain} • Quy định dịch vụ
						</span>
						<h1 className='fw-bold mb-2'>
							Điều khoản &amp; Chính sách sử dụng — {brandName}
						</h1>
						<div className='text-muted small'>
							Áp dụng chung cho tất cả thành viên, đại lý và đối tác sử dụng nền tảng{' '}
							<strong>{siteDomain}</strong>.
						</div>
					</div>

					{customTerms ? (
						<Card className='mb-4'>
							<CardBody className='p-4 p-md-5'>
								<div
									style={{
										whiteSpace: 'pre-line',
										lineHeight: 1.75,
										fontSize: '0.94rem',
									}}>
									{customTerms}
								</div>
							</CardBody>
						</Card>
					) : (
						<div className='d-flex flex-column gap-3 mb-4'>
							{DEFAULT_TERMS_SECTIONS.map((sec) => (
								<Card key={sec.id} id={sec.id} className='mb-0'>
									<CardBody className='p-4'>
										<h5 className='fw-bold mb-3'>{sec.title}</h5>
										<ul className='mb-0 ps-3 d-flex flex-column gap-2 text-muted'>
											{sec.points.map((pt) => (
												<li key={pt} style={{ lineHeight: 1.65 }}>
													{pt}
												</li>
											))}
										</ul>
									</CardBody>
								</Card>
							))}
						</div>
					)}

					<div className='d-flex flex-wrap justify-content-between align-items-center gap-3 pt-3 border-top small text-muted'>
						<span>
							© {new Date().getFullYear()} <strong>{brandName}</strong> ({siteDomain})
						</span>
						<div className='d-flex gap-3'>
							<Link to='/landing' className='text-decoration-none text-muted'>
								Trang chủ
							</Link>
							<Link
								to='/auth-pages/login'
								className='text-decoration-none text-muted'>
								Đăng nhập
							</Link>
							<Link
								to='/auth-pages/sign-up'
								className='text-decoration-none text-primary fw-semibold'>
								Tạo tài khoản
							</Link>
						</div>
					</div>
				</div>
			</Page>
		</PageWrapper>
	);
};

export default TermsPage;
