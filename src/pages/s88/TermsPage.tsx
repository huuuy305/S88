import React, { useContext, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import classNames from 'classnames';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import Page from '../../layout/Page/Page';
import Button from '../../components/bootstrap/Button';
import Logo from '../../components/Logo';
import Icon from '../../components/icon/Icon';
import useDarkMode from '../../hooks/useDarkMode';
import AuthContext from '../../contexts/authContext';
import LanguageToggleButton from '../../components/s88/LanguageToggleButton';
import { apiRequest, IPublicOverview } from '../../services/api';

interface ITermClause {
	id: string;
	code: string;
	title: string;
	icon: string;
	summary: string;
	points: string[];
}

const DEFAULT_TERMS_SECTIONS: ITermClause[] = [
	{
		id: 'dieu-1',
		code: '01',
		title: 'Phạm vi dịch vụ & Vai trò hạ tầng trung gian',
		icon: 'Shield',
		summary: 'Xác định rõ vai trò kỹ thuật của S88 Social Media và điều kiện tham gia.',
		points: [
			'S88 Social Media là nền tảng công nghệ cung cấp công cụ hỗ trợ tiếp thị truyền thông mạng xã hội và kho tiện ích số vận hành tự động.',
			'S88 Social Media đóng vai trò đơn vị cung cấp hạ tầng kỹ thuật trung gian theo yêu cầu khởi tạo trực tiếp từ tài khoản người dùng. Nội dung, đường dẫn, chiến dịch và mục đích sử dụng hoàn toàn thuộc quyền quyết định và trách nhiệm pháp lý độc lập của người đặt đơn.',
			'Khi đăng ký tài khoản, nạp số dư hoặc sử dụng bất kỳ tính năng nào trên S88 Social Media, bạn xác nhận đủ năng lực hành vi dân sự theo quy định pháp luật và đồng ý tuân thủ toàn bộ điều khoản này.',
		],
	},
	{
		id: 'dieu-2',
		code: '02',
		title: 'Tuân thủ Pháp luật Việt Nam về Không gian mạng & Dữ liệu',
		icon: 'Gavel',
		summary: 'Quy định trực tiếp liên quan đến hoạt động website, nội dung số và an toàn thông tin.',
		points: [
			'Người dùng cam kết tuân thủ Luật An ninh mạng, Luật An toàn thông tin mạng, các quy định hiện hành về quản lý, cung cấp và sử dụng dịch vụ Internet, thông tin trên mạng và Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân tại Việt Nam.',
			'Nghiêm cấm sử dụng dịch vụ hoặc tài nguyên trên S88 Social Media cho các đường dẫn, tài khoản hoặc chiến dịch có nội dung giả mạo cơ quan, tổ chức, cá nhân; xâm phạm bí mật đời tư, vu khống, bôi nhọ danh dự; lừa đảo trực tuyến (phishing/scam), phát tán mã độc hoặc vi phạm quy định pháp luật về thông tin trên không gian mạng.',
			'Nghiêm cấm mọi hành vi tấn công kỹ thuật, khai thác lỗ hổng, dò quét trái phép, spam API quá giới hạn, gây gián đoạn hoặc làm ảnh hưởng tới tính ổn định và uy tín vận hành của website S88 Social Media.',
		],
	},
	{
		id: 'dieu-3',
		code: '03',
		title: 'Tính độc lập với Nền tảng Thứ ba & Sở hữu Trí tuệ',
		icon: 'VerifiedUser',
		summary: 'Ranh giới pháp lý đối với các mạng xã hội bên thứ ba và bản quyền nội dung.',
		points: [
			'S88 Social Media là nền tảng công nghệ độc lập, không trực thuộc, không được tài trợ và không đại diện cho Facebook, Instagram, Threads, TikTok, YouTube, Telegram, X, Spotify hay Shopee. Tên gọi và biểu tượng chỉ dùng nhằm mô tả tính tương thích dịch vụ.',
			'Người dùng có trách nhiệm tự bảo đảm nội dung, hình ảnh, video trên đường dẫn đặt đơn không xâm phạm bản quyền, nhãn hiệu hoặc quyền sở hữu trí tuệ của bên thứ ba, đồng thời tự cân nhắc quy tắc cộng đồng của từng mạng xã hội.',
			'Giao diện, mã nguồn, tài liệu kỹ thuật và cấu trúc vận hành của website thuộc quyền sở hữu của S88 Social Media; nghiêm cấm sao chép trái phép hoặc sử dụng vào mục đích gây nhầm lẫn thương hiệu.',
		],
	},
	{
		id: 'dieu-4',
		code: '04',
		title: 'Tài khoản, Xác thực Định danh & Bảo mật Thông tin',
		icon: 'Security',
		summary: 'Trách nhiệm giữ an toàn mật khẩu, Email xác thực, 2FA và API Key cá nhân.',
		points: [
			'Người dùng cần cung cấp Email chính xác khi đăng ký. Email đăng ký được khóa cố định sau khi tạo tài khoản để phục vụ khôi phục mật khẩu OTP và gửi cảnh báo khi có thiết bị lạ đăng nhập; trường hợp cần cập nhật vui lòng xác minh qua bộ phận Hỗ trợ.',
			'Mọi giao dịch phát sinh từ phiên đăng nhập hợp lệ hoặc thông qua khóa API cá nhân (API Key) được mặc định do chính chủ tài khoản thực hiện. Bạn có trách nhiệm tự bảo mật mật khẩu, mã 2FA và API Key của mình.',
			'S88 Social Media áp dụng mã hóa dữ liệu nhạy cảm và chỉ thu thập thông tin cần thiết phục vụ vận hành tài khoản, đối soát giao dịch và hỗ trợ kỹ thuật; không mua bán hay chia sẻ dữ liệu người dùng trái phép.',
		],
	},
	{
		id: 'dieu-5',
		code: '05',
		title: 'Chính sách Nạp tiền, Số dư Ví & Phòng chống Gian lận',
		icon: 'AccountBalanceWallet',
		summary: 'Quy định về nguồn tiền hợp pháp, đối soát giao dịch và nguyên tắc sử dụng số dư.',
		points: [
			'Toàn bộ giao dịch nạp số dư qua chuyển khoản ngân hàng VietQR, ví điện tử hoặc USDT phải xuất phát từ nguồn tiền hợp pháp thuộc quyền sở hữu của người giao dịch và ghi đúng nội dung cú pháp hệ thống cung cấp.',
			'Nghiêm cấm sử dụng tài khoản ngân hàng, phương thức thanh toán chiếm đoạt hoặc tạo khiếu nại hoàn tiền gian lận. Hệ thống có quyền tạm giữ giao dịch nghi vấn để đối soát và cung cấp dữ liệu khi có yêu cầu hợp pháp từ ngân hàng hoặc cơ quan chức năng.',
			'Số dư ví chỉ dùng để thanh toán dịch vụ và tiện ích trên S88 Social Media, không quy đổi ngược thành tiền mặt trừ trường hợp phát sinh lỗi kỹ thuật không thể cung cấp dịch vụ có xác nhận từ bộ phận quản trị.',
		],
	},
	{
		id: 'dieu-6',
		code: '06',
		title: 'Quy định Đặt đơn Dịch vụ MXH & Cơ chế Bảo hành',
		icon: 'AddShoppingCart',
		summary: 'Điều kiện liên kết hợp lệ, nguyên tắc chống trùng đơn và phạm vi Refill.',
		points: [
			'Đường dẫn (Link/UID) đặt đơn phải để ở chế độ Công khai (Public) trước khi khởi tạo và giữ nguyên trạng thái công khai trong suốt thời gian xử lý cũng như thời hạn bảo hành.',
			'Không tạo đồng thời nhiều đơn cùng loại cho một đường dẫn khi đơn trước chưa hoàn tất; không đổi Username, ẩn hoặc xóa nội dung trong quá trình hệ thống đang xử lý.',
			'Chính sách bảo hành (Refill) chỉ áp dụng cho các gói có ghi rõ nhãn Bảo hành, trong đúng thời hạn quy định và căn cứ theo chỉ số Start Count ban đầu. Do thuật toán từ mạng xã hội thứ ba có thể thay đổi bất ngờ, các gói không có nhãn bảo hành sẽ không thuộc diện bù lượt.',
		],
	},
	{
		id: 'dieu-7',
		code: '07',
		title: 'Kho Tài Nguyên Số & Trách nhiệm Sau Bàn Giao',
		icon: 'Storefront',
		summary: 'Kiểm tra dữ liệu nhận được, thời hạn bảo hành lỗi kỹ thuật và quyền kiểm soát sau mua.',
		points: [
			'Sản phẩm tại Kho Tài Nguyên Số được giao tự động ngay sau khi thanh toán thành công. Khách hàng cần kiểm tra định dạng, đăng nhập thử và đổi thông tin bảo mật ngay khi nhận dữ liệu.',
			'Chính sách đổi mới hoặc hoàn tiền chỉ áp dụng trong khung bảo hành công bố trên từng sản phẩm đối với lỗi kỹ thuật phát sinh trước thời điểm khách sử dụng (như sai thông tin đăng nhập lần đầu hoặc không đúng mô tả).',
			'Sau khi bàn giao thành công, toàn bộ quá trình sử dụng tài nguyên thuộc quyền quản lý và trách nhiệm độc lập của người mua. S88 Social Media không chịu trách nhiệm đối với các hành vi sử dụng sai mục đích hoặc vi phạm pháp luật phát sinh sau bàn giao.',
		],
	},
	{
		id: 'dieu-8',
		code: '08',
		title: 'Chương trình Affiliate 5 Cấp, Web Con & Kết nối API V2',
		icon: 'CardGiftcard',
		summary: 'Quy định minh bạch dành cho cộng tác viên, đối tác giới thiệu và đại lý kỹ thuật.',
		points: [
			'Hoa hồng giới thiệu (Affiliate) được ghi nhận dựa trên giao dịch hợp lệ của tài khoản được giới thiệu. Nghiêm cấm tự tạo nhiều tài khoản để tự giới thiệu trục lợi hoa hồng hoặc gian lận bảng xếp hạng.',
			'Đối tác vận hành Web Con (Child Panel) hoặc tích hợp API V2 hoạt động độc lập, tự chịu trách nhiệm pháp lý đối với nội dung hiển thị, nghĩa vụ thuế và công tác chăm sóc khách hàng trên hệ thống của mình.',
		],
	},
	{
		id: 'dieu-9',
		code: '09',
		title: 'Giới hạn Trách nhiệm, Xử lý Vi phạm & Hiệu lực Cập nhật',
		icon: 'ReceiptLong',
		summary: 'Bất khả kháng, mức bồi thường tối đa và quyền cập nhật điều khoản công khai.',
		points: [
			'S88 Social Media không chịu trách nhiệm đối với các gián đoạn bất khả kháng ngoài tầm kiểm soát như sự cố đường truyền mạng quốc tế, bảo trì từ ngân hàng thanh toán hoặc thay đổi thuật toán/chính sách từ mạng xã hội thứ ba.',
			'Trường hợp phát sinh lỗi kỹ thuật được xác minh từ hệ thống, mức bồi thường tối đa của S88 Social Media không vượt quá giá trị thực tế đã thanh toán cho đơn hàng bị ảnh hưởng trực tiếp (hoàn về số dư ví).',
			'S88 Social Media có quyền từ chối phục vụ, hủy đơn hoặc tạm khóa tài khoản nếu phát hiện hành vi tấn công web, gian lận giao dịch hoặc vi phạm pháp luật trên không gian mạng, đồng thời phối hợp cung cấp nhật ký hệ thống khi có yêu cầu hợp pháp bằng văn bản từ cơ quan nhà nước có thẩm quyền.',
			'Điều khoản có thể được cập nhật để phù hợp với quy định pháp luật và hoạt động nền tảng, công bố công khai ngay tại trang này. Việc tiếp tục sử dụng dịch vụ đồng nghĩa bạn chấp thuận phiên bản mới nhất.',
		],
	},
];

const CLAUSE_ICONS = [
	'Shield',
	'Gavel',
	'VerifiedUser',
	'Security',
	'AccountBalanceWallet',
	'AddShoppingCart',
	'Storefront',
	'CardGiftcard',
	'ReceiptLong',
];

function parseStructuredTerms(raw: string): ITermClause[] | null {
	const trimmed = String(raw || '').trim();
	if (!trimmed || !/^##\s+/m.test(trimmed)) return null;
	const blocks = trimmed.split(/(?=^##\s+)/m).filter((b) => b.trim().startsWith('##'));
	const clauses: ITermClause[] = [];

	blocks.forEach((block, idx) => {
		const lines = block.split('\n').map((l) => l.trim());
		const headerLine = lines[0].replace(/^##\s+/, '').trim();
		const codeMatch = headerLine.match(/^(\d{1,2})[.:)\-\s]+(.+)$/);
		const code = codeMatch
			? codeMatch[1].padStart(2, '0')
			: String(idx + 1).padStart(2, '0');
		const title = codeMatch ? codeMatch[2].trim() : headerLine;

		let summary = '';
		const points: string[] = [];
		for (let i = 1; i < lines.length; i += 1) {
			const line = lines[i];
			if (!line) continue;
			if (line.startsWith('>')) {
				summary = line.replace(/^>\s*/, '').trim();
			} else if (/^[-*•]\s+/.test(line)) {
				points.push(line.replace(/^[-*•]\s+/, '').trim());
			} else {
				points.push(line);
			}
		}

		if (title) {
			clauses.push({
				id: `dieu-${Number(code) || idx + 1}`,
				code,
				title,
				icon: CLAUSE_ICONS[idx % CLAUSE_ICONS.length],
				summary,
				points,
			});
		}
	});

	return clauses.length > 0 ? clauses : null;
}

const TermsPage = () => {
	const navigate = useNavigate();
	const { darkModeStatus, setDarkModeStatus } = useDarkMode();
	const { isAuthenticated } = useContext(AuthContext);
	const [overview, setOverview] = useState<IPublicOverview | null>(null);
	const [activeId, setActiveId] = useState<string>(DEFAULT_TERMS_SECTIONS[0].id);

	useEffect(() => {
		apiRequest<IPublicOverview>('/api/public/overview')
			.then((res) => setOverview(res))
			.catch(() => {});
	}, []);

	const brandName = overview?.site?.name || 'S88 Social Media';
	const customTerms = (overview?.site?.terms_content || '').trim();
	const parsedClauses = useMemo(() => parseStructuredTerms(customTerms), [customTerms]);
	const displaySections = parsedClauses || (customTerms ? null : DEFAULT_TERMS_SECTIONS);

	useEffect(() => {
		const list = displaySections;
		if (!list || list.length === 0) return undefined;
		setActiveId(list[0].id);
		const onScroll = () => {
			const offset = 135;
			let current = list[0].id;
			list.forEach((sec) => {
				const el = document.getElementById(sec.id);
				if (el && el.getBoundingClientRect().top <= offset) {
					current = sec.id;
				}
			});
			setActiveId(current);
		};
		window.addEventListener('scroll', onScroll, { passive: true });
		return () => window.removeEventListener('scroll', onScroll);
	}, [displaySections]);

	return (
		<PageWrapper isProtected={false} title='Điều khoản & Chính sách sử dụng'>
			<Page className='p-0'>
				{/* Clean Top Nav */}
				<nav className='sticky-top border-bottom py-3 s88-terms-nav'>
					<div
						className='container d-flex align-items-center justify-content-between gap-2'
						style={{ maxWidth: 1140 }}>
						<Link
							to='/'
							className='text-decoration-none d-inline-flex align-items-center'>
							<Logo height={34} />
						</Link>
						<div className='d-flex align-items-center gap-2'>
							<LanguageToggleButton variant='compact' />
							<Button
								color='light'
								isLight={!darkModeStatus}
								size='sm'
								className='border'
								icon={darkModeStatus ? 'LightMode' : 'DarkMode'}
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

				{/* Editorial Legal Hero */}
				<section className='s88-terms-hero py-5 border-bottom'>
					<div className='container' style={{ maxWidth: 1140 }}>
						<div className='row align-items-center g-4'>
							<div className='col-lg-8'>
								<div className='d-flex flex-wrap align-items-center gap-2 mb-3'>
									<span className='s88-terms-pill is-brand'>
										<Icon icon='VerifiedUser' size='sm' />
										<span>{brandName} • Văn bản pháp lý</span>
									</span>
									<span className='s88-terms-pill is-law'>
										<Icon icon='Gavel' size='sm' />
										<span>Tuân thủ Pháp luật Việt Nam</span>
									</span>
								</div>
								<h1 className='s88-terms-title mb-3'>
									Điều khoản Sử dụng &amp; Chính sách Dịch vụ
								</h1>
								<p className='text-muted mb-0' style={{ fontSize: '0.98rem', lineHeight: 1.65, maxWidth: 680 }}>
									Quy định rõ ràng về quyền, nghĩa vụ, bảo mật tài khoản, quy tắc
									đặt đơn và trách nhiệm tuân thủ pháp luật không gian mạng áp
									dụng cho toàn bộ thành viên và đối tác trên hệ thống{' '}
									<strong className='text-body'>{brandName}</strong>.
								</p>
							</div>
							<div className='col-lg-4'>
								<div className='s88-terms-meta-card'>
									<div className='d-flex align-items-center gap-2 mb-2'>
										<span className='s88-terms-meta-ico'>
											<Icon icon='Security' size='sm' />
										</span>
										<div className='fw-bold small'>Tóm tắt trọng tâm</div>
									</div>
									<ul className='list-unstyled mb-0 d-flex flex-column gap-2 small text-muted'>
										<li className='d-flex align-items-start gap-2'>
											<Icon
												icon='CheckCircle'
												size='sm'
												color='success'
												className='flex-shrink-0 mt-1'
											/>
											<span>
												Hạ tầng kỹ thuật trung gian độc lập, chỉ dùng link
												công khai
											</span>
										</li>
										<li className='d-flex align-items-start gap-2'>
											<Icon
												icon='CheckCircle'
												size='sm'
												color='success'
												className='flex-shrink-0 mt-1'
											/>
											<span>
												Bảo vệ dữ liệu tài khoản, đối soát giao dịch minh
												bạch
											</span>
										</li>
										<li className='d-flex align-items-start gap-2'>
											<Icon
												icon='CheckCircle'
												size='sm'
												color='success'
												className='flex-shrink-0 mt-1'
											/>
											<span>
												Nghiêm cấm gian lận, phá hoại web và nội dung vi
												phạm Luật An ninh mạng
											</span>
										</li>
									</ul>
								</div>
							</div>
						</div>
					</div>
				</section>

				{/* Main Document Layout */}
				<div className='container py-4 py-lg-5' style={{ maxWidth: 1140 }}>
					{!displaySections ? (
						<div className='s88-terms-clause-card p-4 p-md-5'>
							<div
								style={{
									whiteSpace: 'pre-line',
									lineHeight: 1.8,
									fontSize: '0.94rem',
								}}>
								{customTerms}
							</div>
						</div>
					) : (
						<div className='row g-4 align-items-start'>
							{/* Left Sticky Table of Contents */}
							<div className='col-lg-4 d-none d-lg-block'>
								<div className='s88-terms-toc'>
									<div className='d-flex align-items-center justify-content-between mb-3 px-2'>
										<span className='fw-bold small text-uppercase text-muted'>
											Mục lục ({displaySections.length} điều)
										</span>
									</div>
									<div className='d-flex flex-column gap-1'>
										{displaySections.map((sec) => (
											<a
												key={sec.id}
												href={`#${sec.id}`}
												className={classNames('s88-terms-toc-link', {
													'is-active': activeId === sec.id,
												})}>
												<span className='s88-terms-toc-num'>
													{sec.code}
												</span>
												<span className='min-w-0'>{sec.title}</span>
											</a>
										))}
									</div>

									<div className='mt-3 pt-3 border-top px-2 small text-muted'>
										<div className='d-flex align-items-center gap-2 fw-semibold text-body mb-1'>
											<Icon icon='SupportAgent' size='sm' color='primary' />
											<span>Cần giải đáp thêm?</span>
										</div>
										<p className='mb-2' style={{ fontSize: '0.8rem', lineHeight: 1.5 }}>
											Đội ngũ {brandName} luôn sẵn sàng giải đáp thắc mắc về
											chính sách bảo hành và giao dịch.
										</p>
										<Link
											to={isAuthenticated ? '/tickets' : '/auth-pages/login'}
											className='text-primary fw-semibold text-decoration-none'
											style={{ fontSize: '0.8rem' }}>
											Mở mục Hỗ trợ →
										</Link>
									</div>
								</div>
							</div>

							{/* Right Structured Clauses */}
							<div className='col-lg-8 d-flex flex-column gap-3'>
								<div className='s88-terms-callout'>
									<div className='d-flex align-items-start gap-3'>
										<div className='s88-terms-callout-ico flex-shrink-0'>
											<Icon icon='Gavel' size='lg' />
										</div>
										<div className='small' style={{ lineHeight: 1.65 }}>
											<div className='fw-bold text-body mb-1'>
												Nguyên tắc sử dụng nền tảng {brandName}
											</div>
											<span className='text-muted'>
												{brandName} chỉ cung cấp hạ tầng hỗ trợ truyền thông
												và tiện ích số hợp pháp. Người dùng chịu trách nhiệm
												đối với nội dung đường dẫn đặt đơn và tuân thủ đầy
												đủ Luật An ninh mạng cùng quy định pháp luật Việt
												Nam về hoạt động trên Internet.
											</span>
										</div>
									</div>
								</div>

								{displaySections.map((sec) => (
									<article
										key={sec.id}
										id={sec.id}
										className='s88-terms-clause-card'>
										<div className='s88-terms-clause-head'>
											<div className='s88-terms-clause-num'>{sec.code}</div>
											<div className='min-w-0 flex-grow-1'>
												<div className='d-flex align-items-center gap-2 flex-wrap'>
													<h5 className='fw-bold mb-0 s88-terms-clause-title'>
														Điều {Number(sec.code)}: {sec.title}
													</h5>
												</div>
												{sec.summary && (
													<div className='small text-muted mt-1'>
														{sec.summary}
													</div>
												)}
											</div>
											<span className='s88-terms-clause-ico d-none d-sm-inline-flex'>
												<Icon icon={sec.icon} size='sm' />
											</span>
										</div>

										<ul className='s88-terms-clause-list mb-0'>
											{sec.points.map((pt, pIdx) => (
												<li key={`${sec.id}-pt-${pIdx}`}>{pt}</li>
											))}
										</ul>
									</article>
								))}
							</div>
						</div>
					)}

					<div className='d-flex flex-wrap justify-content-between align-items-center gap-3 pt-4 mt-5 border-top small text-muted'>
						<span>
							© {Math.max(2027, new Date().getFullYear())}{' '}
							<strong className='text-body'>{brandName}</strong> • Bảo lưu mọi quyền.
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
