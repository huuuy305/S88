import React, { useContext, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import Page from '../../layout/Page/Page';
import Card, { CardBody } from '../../components/bootstrap/Card';
import Button from '../../components/bootstrap/Button';
import Logo from '../../components/Logo';
import Icon from '../../components/icon/Icon';
import useDarkMode from '../../hooks/useDarkMode';
import AuthContext from '../../contexts/authContext';
import { apiRequest, IPublicOverview } from '../../services/api';

const DEFAULT_TERMS_SECTIONS = [
	{
		id: 'dieu-1',
		num: 'Điều 1',
		title: 'Giới thiệu nền tảng & Vai trò trung gian kỹ thuật',
		points: [
			'S88 Social Media (website chính thức sub88.vn) là nền tảng cung cấp công cụ hỗ trợ tiếp thị truyền thông mạng xã hội (Social Media Marketing) và tiện ích số tự động với hơn 6 năm kinh nghiệm vận hành ổn định.',
			'sub88.vn hoạt động với tư cách là bên cung cấp hạ tầng kỹ thuật trung gian theo yêu cầu trực tiếp từ người dùng. Mọi nội dung, liên kết, chiến dịch và mục đích sử dụng hoàn toàn thuộc quyền quyết định và trách nhiệm pháp lý độc lập của người đặt đơn.',
			'Bằng việc đánh dấu đồng ý, tạo tài khoản, nạp số dư hoặc gửi yêu cầu giao dịch trên sub88.vn, bạn xác nhận mình đủ năng lực hành vi dân sự (từ đủ 18 tuổi trở lên hoặc có người giám hộ hợp pháp) và cam kết tuân thủ toàn bộ quy định này.',
		],
	},
	{
		id: 'dieu-2',
		num: 'Điều 2',
		title: 'Tuân thủ Pháp luật nước Cộng hòa Xã hội Chủ nghĩa Việt Nam',
		points: [
			'Người dùng cam kết tuyệt đối tuân thủ Luật An ninh mạng năm 2018, Nghị định 147/2024/NĐ-CP về quản lý, cung cấp, sử dụng dịch vụ Internet và thông tin trên mạng, Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân, Bộ luật Hình sự và các quy định pháp luật hiện hành của Việt Nam.',
			'Nghiêm cấm sử dụng dịch vụ hoặc tài nguyên trên sub88.vn để phục vụ các nội dung, hành vi trái pháp luật bao gồm nhưng không giới hạn: chống phá Nhà nước, xuyên tạc, kích động bạo lực/thù hận, văn hóa phẩm đồi trụy, cờ bạc/cá độ trực tuyến, tín dụng đen, lừa đảo chiếm đoạt tài sản (phishing/scam), mua bán hàng cấm, ma túy, vũ khí, hoặc giả mạo cơ quan nhà nước, tổ chức, cá nhân.',
			'Nghiêm cấm sử dụng dịch vụ để bôi nhọ danh dự, vu khống, xâm phạm quyền riêng tư hoặc gây thiệt hại đến quyền và lợi ích hợp pháp của bất kỳ cá nhân, doanh nghiệp nào.',
		],
	},
	{
		id: 'dieu-3',
		num: 'Điều 3',
		title: 'Tuân thủ Tiêu chuẩn Quốc tế & Không liên kết Nền tảng Thứ ba',
		points: [
			'Người dùng tại mọi quốc gia/vùng lãnh thổ cam kết tuân thủ quy định pháp luật sở tại cũng như các chuẩn mực quốc tế về chống gian lận trực tuyến, chống thư rác (Anti-Spam), tôn trọng quyền sở hữu trí tuệ / bản quyền (DMCA) và bảo vệ dữ liệu cá nhân (GDPR).',
			'S88 Social Media (sub88.vn) là nền tảng công nghệ độc lập, KHÔNG trực thuộc, KHÔNG được tài trợ và KHÔNG đại diện cho Meta Platforms (Facebook, Instagram, Threads), ByteDance (TikTok), Google (YouTube), Telegram, X Corp, Spotify hay Shopee. Mọi nhãn hiệu và biểu tượng hiển thị chỉ mang tính mô tả tương thích dịch vụ.',
			'Người dùng tự cân nhắc và tự chịu trách nhiệm đối với các chính sách cộng đồng (Terms of Service) của từng mạng xã hội thứ ba khi sử dụng công cụ hỗ trợ truyền thông.',
		],
	},
	{
		id: 'dieu-4',
		num: 'Điều 4',
		title: 'Quy định Tài khoản, Khóa Định danh & Bảo mật 2FA',
		points: [
			'Mỗi người dùng phải cung cấp địa chỉ Email thực khi đăng ký. Email và Số điện thoại được khóa cố định sau khi tạo tài khoản nhằm phục vụ khôi phục mật khẩu OTP và gửi cảnh báo khi có thiết bị/IP lạ truy cập. Nếu cần thay đổi, chủ tài khoản phải gửi yêu cầu xác minh tới Quản trị viên tại mục Hỗ trợ.',
			'Người dùng tự chịu trách nhiệm bảo vệ mật khẩu, khóa API cá nhân (API Key) và mã xác thực 2 lớp (2FA qua Email hoặc Google Authenticator). Mọi giao dịch phát sinh từ tài khoản đã đăng nhập hợp lệ hoặc từ API Key hợp lệ được mặc định là do chính chủ tài khoản thực hiện.',
			'Hệ thống khuyến nghị bật 2FA đối với các tài khoản đại lý, đối tác API hoặc tài khoản duy trì số dư ví lớn.',
		],
	},
	{
		id: 'dieu-5',
		num: 'Điều 5',
		title: 'Chính sách Nạp tiền, Chống rửa tiền (AML) & Số dư Ví',
		points: [
			'Người dùng cam kết toàn bộ nguồn tiền nạp vào sub88.vn (qua chuyển khoản Ngân hàng VietQR, Ví điện tử hoặc USDT) đều có nguồn gốc hợp pháp, thuộc quyền sở hữu hợp pháp của người nạp.',
			'Nghiêm cấm tuyệt đối hành vi sử dụng tài khoản ngân hàng/thẻ thanh toán chiếm đoạt, tiền bẩn, rửa tiền hoặc tạo tranh chấp hoàn tiền gian lận (chargeback fraud). Hệ thống có quyền phong tỏa ngay lập tức các giao dịch nghi vấn và phối hợp cung cấp hồ sơ cho ngân hàng/cơ quan điều tra.',
			'Số dư nạp vào ví chỉ dùng để thanh toán dịch vụ và tiện ích trên hệ thống sub88.vn, không quy đổi ngược thành tiền mặt (ngoại trừ trường hợp lỗi kỹ thuật không thể cung cấp dịch vụ do bộ phận kỹ thuật S88 xác nhận bằng văn bản).',
		],
	},
	{
		id: 'dieu-6',
		num: 'Điều 6',
		title: 'Quy định Đặt đơn Dịch vụ MXH & Cơ chế Bảo hành (Refill)',
		points: [
			'Liên kết (Link/UID) đặt đơn phải ở trạng thái Công khai (Public) trước khi tạo đơn và duy trì công khai trong suốt quá trình chạy cũng như thời gian bảo hành.',
			'Không đặt chồng nhiều đơn cùng loại cho cùng một liên kết khi đơn cũ chưa hoàn thành; không thay đổi Username, ẩn bài viết hoặc khóa trang cá nhân trong lúc hệ thống đang đo đếm và xử lý.',
			'Chính sách bảo hành (Refill) chỉ áp dụng cho các gói có ghi rõ nhãn Bảo hành, trong đúng khung thời gian quy định và dựa trên chỉ số Start Count gốc tại thời điểm tạo đơn. Do đặc thù thuật toán của các nền tảng thứ ba có thể thay đổi bất ngờ, các gói không ghi nhãn bảo hành sẽ không thuộc diện bù lượt khi tụt.',
		],
	},
	{
		id: 'dieu-7',
		num: 'Điều 7',
		title: 'Quy định Kho Tài Nguyên Số & Giới hạn Trách nhiệm Sau Bàn Giao',
		points: [
			'Sản phẩm số tại Kho Tài Nguyên được bàn giao tự động ngay sau khi thanh toán. Quý khách có trách nhiệm kiểm tra đăng nhập, kiểm tra định dạng và thay đổi mật khẩu/thông tin bảo mật ngay sau khi nhận dữ liệu.',
			'Chính sách bảo hành/đổi mới chỉ áp dụng trong thời hạn bảo hành ghi trên từng sản phẩm đối với lỗi kỹ thuật phát sinh trước thời điểm khách sử dụng (ví dụ: sai mật khẩu đăng nhập lần đầu, sản phẩm không đúng mô tả).',
			'Sau khi bàn giao thành công, mọi hoạt động sử dụng tài nguyên số thuộc trách nhiệm hoàn toàn của người mua. sub88.vn nghiêm cấm dùng tài nguyên mua từ hệ thống vào mục đích lừa đảo, phát tán mã độc, spam hoặc vi phạm pháp luật; chúng tôi hoàn toàn miễn trừ trách nhiệm pháp lý đối với hành vi sử dụng sai mục đích của người mua.',
		],
	},
	{
		id: 'dieu-8',
		num: 'Điều 8',
		title: 'Chính sách Hoa hồng Affiliate 5 Cấp, Thuê Web Con & API V2',
		points: [
			'Chương trình Hoa hồng Affiliate phân cấp (Level 1 đến Level 5) được tính minh bạch trên các giao dịch nạp tiền thực tế của thành viên F1. Nghiêm cấm tự tạo nhiều tài khoản ảo để tự giới thiệu trục lợi hoa hồng hoặc gian lận bảng xếp hạng Đua Top.',
			'Đối tác thuê Web Con (Child Panel) và đối tác tích hợp API V2 hoạt động với tư cách đơn vị kinh doanh độc lập, tự chịu trách nhiệm pháp lý, nghĩa vụ thuế và hỗ trợ khách hàng đầu cuối trên website của mình.',
		],
	},
	{
		id: 'dieu-9',
		num: 'Điều 9',
		title: 'Miễn trừ Trách nhiệm & Giới hạn Bồi thường',
		points: [
			'sub88.vn không chịu trách nhiệm đối với các gián đoạn ngoài tầm kiểm soát (bất khả kháng) bao gồm: thiên tai, sự cố đường truyền cáp quang quốc tế, bảo trì đột xuất từ ngân hàng thanh toán hoặc thay đổi chính sách/thuật toán từ các mạng xã hội thứ ba.',
			'Trong mọi trường hợp phát sinh khiếu nại được xác minh là lỗi kỹ thuật từ hệ thống, mức trách nhiệm bồi thường tối đa của S88 Social Media sẽ không vượt quá tổng giá trị thực tế mà khách hàng đã thanh toán cho đơn hàng bị ảnh hưởng trực tiếp đó (hoàn về số dư ví).',
		],
	},
	{
		id: 'dieu-10',
		num: 'Điều 10',
		title: 'Quyền Tạm khóa, Phối hợp Cơ quan Chức năng & Hiệu lực Điều khoản',
		points: [
			'S88 Social Media bảo lưu quyền từ chối cung cấp dịch vụ, hủy đơn hàng hoặc tạm khóa/chấm dứt tài khoản ngay lập tức (không hoàn số dư vi phạm) nếu phát hiện dấu hiệu vi phạm pháp luật Việt Nam, pháp luật quốc tế, tấn công hệ thống hoặc vi phạm nghiêm trọng các điều khoản trên.',
			'Khi có yêu cầu hợp pháp bằng văn bản từ cơ quan nhà nước có thẩm quyền, hệ thống sẽ nghiêm túc phối hợp cung cấp thông tin nhật ký giao dịch theo đúng quy định pháp luật.',
			'Các điều khoản này có thể được cập nhật định kỳ để phù hợp với quy định mới và sẽ được công bố công khai tại sub88.vn/terms. Việc tiếp tục sử dụng dịch vụ đồng nghĩa với việc bạn chấp thuận phiên bản điều khoản mới nhất.',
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
									navigate(isAuthenticated ? '/dashboard' : '/auth-pages/sign-up')
								}>
								{isAuthenticated ? 'Bảng điều khiển' : 'Tạo tài khoản'}
							</Button>
						</div>
					</div>
				</nav>

				{/* Legal Hero Header */}
				<section className='py-4 py-lg-5 border-bottom s88-terms-hero'>
					<div className='container' style={{ maxWidth: 1120 }}>
						<div className='d-flex flex-wrap align-items-center gap-2 mb-3'>
							<span className='badge bg-l10-primary text-primary px-3 py-2 rounded-pill fw-semibold'>
								{siteDomain} • Văn bản pháp lý
							</span>
							<span className='badge bg-l10-success text-success px-3 py-2 rounded-pill fw-semibold'>
								Tuân thủ Pháp luật Việt Nam &amp; Tiêu chuẩn Quốc tế
							</span>
						</div>
						<h1 className='fw-bold mb-2' style={{ fontSize: '2rem' }}>
							Điều khoản Sử dụng &amp; Chính sách Tuân thủ — {brandName}
						</h1>
						<p className='text-muted mb-0' style={{ maxWidth: 780 }}>
							Quy định quyền, nghĩa vụ, phạm vi miễn trừ trách nhiệm và cam kết tuân
							thủ pháp luật áp dụng cho toàn bộ thành viên, đại lý và đối tác trên{' '}
							<strong>{siteDomain}</strong>.
						</p>
					</div>
				</section>

				<div className='container py-4 py-lg-5' style={{ maxWidth: 1120 }}>
					{customTerms ? (
						<Card className='mb-4'>
							<CardBody className='p-4 p-md-5'>
								<div
									style={{
										whiteSpace: 'pre-line',
										lineHeight: 1.78,
										fontSize: '0.94rem',
									}}>
									{customTerms}
								</div>
							</CardBody>
						</Card>
					) : (
						<div className='row g-4 align-items-start'>
							{/* Left Sticky TOC (Desktop) */}
							<div className='col-lg-4 d-none d-lg-block'>
								<div className='s88-terms-toc'>
									<div className='fw-bold small text-uppercase text-muted mb-3 px-2'>
										Mục lục điều khoản
									</div>
									<div className='d-flex flex-column gap-1'>
										{DEFAULT_TERMS_SECTIONS.map((sec) => (
											<a
												key={sec.id}
												href={`#${sec.id}`}
												className='s88-terms-toc-link'>
												<span className='fw-bold text-primary me-2'>
													{sec.num}:
												</span>
												<span>{sec.title}</span>
											</a>
										))}
									</div>

									<div className='mt-3 pt-3 border-top px-2 small text-muted'>
										<div className='d-flex align-items-center gap-1 fw-semibold text-body mb-1'>
											<Icon icon='VerifiedUser' size='sm' color='success' />
											<span>Cam kết minh bạch 6+ năm</span>
										</div>
										Mọi giao dịch và lịch sử đơn hàng đều được lưu vết rõ ràng
										trên tài khoản của bạn.
									</div>
								</div>
							</div>

							{/* Right Full Legal Clauses */}
							<div className='col-lg-8 d-flex flex-column gap-3'>
								{/* Important Compliance Summary Callout */}
								<div className='s88-terms-callout'>
									<div className='d-flex align-items-start gap-3'>
										<Icon
											icon='Gavel'
											size='lg'
											color='primary'
											className='flex-shrink-0 mt-1'
										/>
										<div className='small' style={{ lineHeight: 1.65 }}>
											<strong>Lưu ý pháp lý quan trọng:</strong>{' '}
											<strong>{brandName}</strong> ({siteDomain}) chỉ cung cấp
											công cụ hỗ trợ truyền thông và tiện ích số hợp pháp.
											Nghiêm cấm mọi hành vi lợi dụng dịch vụ cho mục đích lừa
											đảo, cờ bạc, nội dung vi phạm Luật An ninh mạng Việt Nam
											hoặc vi phạm pháp luật quốc tế.
										</div>
									</div>
								</div>

								{DEFAULT_TERMS_SECTIONS.map((sec) => (
									<Card key={sec.id} id={sec.id} className='mb-0'>
										<CardBody className='p-4'>
											<div className='d-flex align-items-center gap-2 mb-3'>
												<span className='badge bg-dark text-white rounded-pill px-2'>
													{sec.num}
												</span>
												<h5 className='fw-bold mb-0'>{sec.title}</h5>
											</div>
											<ul className='mb-0 ps-3 d-flex flex-column gap-2 text-muted'>
												{sec.points.map((pt) => (
													<li
														key={pt}
														style={{
															lineHeight: 1.7,
															fontSize: '0.92rem',
														}}>
														{pt}
													</li>
												))}
											</ul>
										</CardBody>
									</Card>
								))}
							</div>
						</div>
					)}

					<div className='d-flex flex-wrap justify-content-between align-items-center gap-3 pt-4 mt-4 border-top small text-muted'>
						<span>
							© {new Date().getFullYear()} <strong>{brandName}</strong> ({siteDomain})
							• Bảo lưu mọi quyền.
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
