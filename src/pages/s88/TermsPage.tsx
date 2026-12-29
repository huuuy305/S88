import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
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
		title: 'Vai trò nền tảng & Điều kiện tham gia',
		icon: 'Shield',
		summary: 'Xác định rõ vai trò hạ tầng kỹ thuật trung gian của S88 Social Media và tư cách người sử dụng.',
		points: [
			'**Bản chất dịch vụ:** S88 Social Media là nền tảng cung cấp công cụ tiếp thị số tự động, tiện ích MMO và sản phẩm số theo yêu cầu kỹ thuật do chính tài khoản người dùng khởi tạo.',
			'**Trách nhiệm độc lập:** S88 chỉ cung cấp hạ tầng trung gian, không sản xuất hay kiểm duyệt nội dung kênh khách hàng. Đường dẫn, nội dung và mục đích sử dụng hoàn toàn do người đặt đơn quyết định và tự chịu trách nhiệm trước pháp luật.',
			'**Điều kiện năng lực pháp lý:** Người đăng ký xác nhận đủ từ 18 tuổi trở lên (hoặc có giám hộ hợp pháp theo Bộ luật Dân sự 2015) và đồng ý toàn bộ điều khoản khi sử dụng bất kỳ tính năng nào trên hệ thống.',
		],
	},
	{
		id: 'dieu-2',
		code: '02',
		title: 'Tuân thủ Pháp luật Việt Nam & Hành vi nghiêm cấm',
		icon: 'Gavel',
		summary: 'Quy định bắt buộc về an toàn thông tin, nội dung hợp pháp và phối hợp cơ quan chức năng.',
		points: [
			'**Tuân thủ quy định hiện hành:** Người dùng cam kết chấp hành Luật An ninh mạng 2018, Nghị định 147/2024/NĐ-CP về quản lý dịch vụ Internet & thông tin trên mạng, Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân và Luật Giao dịch điện tử 2023.',
			'**Nghiêm cấm nội dung vi phạm:** Tuyệt đối không sử dụng dịch vụ hoặc tài nguyên tại S88 cho nội dung chống phá Nhà nước, bạo lực, đồi trụy, cờ bạc/cá độ trái phép, tín dụng đen, hàng cấm, lừa đảo chiếm đoạt tài sản (scam/phishing), giả mạo cơ quan/tổ chức/ngân hàng hoặc vu khống, xâm phạm đời tư.',
			'**Nghiêm cấm phá hoại kỹ thuật:** Cấm mọi hành vi tấn công DDoS, khai thác lỗ hổng, dò quét trái phép, spam API quá giới hạn hoặc can thiệp vào dữ liệu hệ thống S88.',
			'**Biện pháp xử lý & hợp tác pháp lý:** S88 có quyền hủy đơn, khóa vĩnh viễn tài khoản vi phạm (không hoàn số dư liên quan đến hành vi vi phạm) và cung cấp nhật ký truy cập (IP, thời điểm, lịch sử giao dịch) khi có yêu cầu hợp pháp bằng văn bản từ cơ quan nhà nước có thẩm quyền.',
		],
	},
	{
		id: 'dieu-3',
		code: '03',
		title: 'Độc lập với Nền tảng Thứ ba & Bản quyền',
		icon: 'VerifiedUser',
		summary: 'Ranh giới pháp lý đối với các mạng xã hội và quyền sở hữu trí tuệ.',
		points: [
			'**Nền tảng độc lập:** S88 Social Media không trực thuộc, không được tài trợ và không đại diện cho Meta (Facebook/Instagram/Threads), TikTok, Google (YouTube), Telegram, X, Spotify hay Shopee. Tên gọi chỉ dùng để mô tả tính tương thích dịch vụ.',
			'**Rủi ro thuật toán bên thứ ba:** Các mạng xã hội có thể thay đổi chính sách hoặc thuật toán bất ngờ; người dùng tự cân nhắc quy tắc cộng đồng của nền tảng đang sử dụng. S88 không chịu trách nhiệm đối với thiệt hại gián tiếp phát sinh từ thay đổi chính sách bên thứ ba.',
			'**Sở hữu trí tuệ:** Người dùng tự bảo đảm nội dung trên đường dẫn đặt đơn không xâm phạm bản quyền bên thứ ba. Giao diện, mã nguồn và tài liệu vận hành thuộc quyền sở hữu riêng của S88 Social Media.',
		],
	},
	{
		id: 'dieu-4',
		code: '04',
		title: 'Tài khoản, Bảo mật 2FA & Bảo vệ Dữ liệu cá nhân',
		icon: 'Security',
		summary: 'Nguyên tắc bảo vệ tài khoản, khóa Email khôi phục và xử lý dữ liệu theo Nghị định 13/2023/NĐ-CP.',
		points: [
			'**Định danh & Email cố định:** Email đăng ký được khóa cố định để phục vụ khôi phục mật khẩu OTP và gửi cảnh báo đăng nhập từ thiết bị/IP lạ; trường hợp cần đổi Email hoặc SĐT vui lòng xác minh trực tiếp qua Hỗ trợ Admin.',
			'**Trách nhiệm bảo mật:** Khuyến nghị bật Bảo mật 2FA (Email OTP hoặc Google Authenticator). Mọi giao dịch phát sinh từ phiên đăng nhập hợp lệ hoặc khóa API cá nhân (API Key) được xác định do chính chủ tài khoản thực hiện.',
			'**Bảo vệ dữ liệu cá nhân:** S88 chỉ thu thập thông tin tối thiểu phục vụ vận hành tài khoản, đối soát thanh toán và lưu vết an ninh; áp dụng mã hóa thông tin nhạy cảm và không mua bán, chia sẻ dữ liệu người dùng trái phép.',
		],
	},
	{
		id: 'dieu-5',
		code: '05',
		title: 'Thanh toán, Bản chất Số dư Ví & Chống Tiền bẩn',
		icon: 'AccountBalanceWallet',
		summary: 'Phân định rõ tín dụng dịch vụ trả trước, nguồn tiền hợp pháp và phòng chống lừa đảo chuyển khoản.',
		points: [
			'**Bản chất số dư Tài khoản chính:** Số dư trên S88 là tín dụng trả trước chỉ dùng để thanh toán dịch vụ và tiện ích trong hệ sinh thái S88 — không phải tiền gửi tiết kiệm, không sinh lãi và không phải dịch vụ ví điện tử trung gian thanh toán. Số dư đã nạp không quy đổi ngược thành tiền mặt, trừ trường hợp lỗi kỹ thuật không thể cung cấp dịch vụ có xác nhận của quản trị viên.',
			'**Nguồn tiền hợp pháp:** Giao dịch nạp qua chuyển khoản ngân hàng VietQR (hoặc kênh thanh toán quốc tế hỗ trợ trên hệ thống) phải từ nguồn tiền hợp pháp chính chủ và nhập đúng cú pháp đối soát.',
			'**Chống lừa đảo chuyển khoản tay ba:** Nghiêm cấm dùng tài khoản chiếm đoạt hoặc lừa người khác chuyển tiền trực tiếp vào cú pháp nạp của S88. Hệ thống có quyền tạm đóng băng giao dịch nghi vấn, yêu cầu sao kê xác minh chính chủ và phối hợp ngân hàng, cơ quan công an khi có trình báo.',
		],
	},
	{
		id: 'dieu-6',
		code: '06',
		title: 'Dịch vụ MXH, Bảo hành (Refill) & Kho Tài Nguyên Số',
		icon: 'AddShoppingCart',
		summary: 'Quy tắc đặt đơn hợp lệ, phạm vi bảo hành và trách nhiệm sau khi bàn giao sản phẩm số.',
		points: [
			'**Quy định đặt đơn MXH:** Đường dẫn (Link/UID) phải mở Công khai (Public) trước khi tạo đơn và duy trì trong suốt quá trình chạy/bảo hành; không tạo chồng nhiều đơn cùng loại cho 1 link hoặc đổi Username khi đơn chưa hoàn tất. Bảo hành (Refill) chỉ áp dụng cho gói có nhãn Bảo hành trong thời hạn công bố dựa theo Start Count ban đầu.',
			'**Kho Tài Nguyên Số:** Sản phẩm giao tự động ngay sau thanh toán nhằm phục vụ mục đích tiếp thị, quản trị nội dung và công việc hợp pháp. Khách hàng cần kiểm tra, đăng nhập thử và đổi thông tin bảo mật ngay khi nhận.',
			'**Phạm vi bảo hành & miễn trừ sau bàn giao:** Chỉ hỗ trợ đổi mới hoặc hoàn tiền trong khung bảo hành công bố đối với lỗi kỹ thuật phát sinh trước thời điểm khách sử dụng (sai thông tin lần đầu, không đúng mô tả). Sau khi bàn giao thành công, người mua hoàn toàn kiểm soát và chịu trách nhiệm pháp lý độc lập với mọi hoạt động phát sinh từ tài nguyên đó.',
		],
	},
	{
		id: 'dieu-7',
		code: '07',
		title: 'Hạng VIP, Affiliate 1 Cấp (F1), Đổi Quà, Web Con & API',
		icon: 'CardGiftcard',
		summary: 'Chính sách tri ân khách hàng minh bạch, không mô hình đa cấp và trách nhiệm thuế đối tác.',
		points: [
			'**Cấp bậc VIP & Xét hạng 6 tháng:** Chiết khấu tự động theo tổng nạp tích lũy và xét duy trì định kỳ 2 lần/năm (01/01 & 01/07) với mức giao dịch tối thiểu 20% mốc hạng (chưa đạt hạ tối đa 1 bậc, có thể điều chỉnh công khai bởi quản trị).',
			'**Affiliate 1 cấp trực tiếp (không đa cấp):** Chỉ ghi nhận hoa hồng trực tiếp 1 tầng duy nhất (F1) trên giao dịch nạp hợp lệ — không thu phí tham gia, không có hoa hồng đa tầng F2/F3. Hoa hồng lưu riêng ở Ví Hoa hồng, có thể quy đổi về Ví chính miễn phí hoặc rút về ngân hàng chính chủ khi đạt hạn mức tối thiểu kèm phí đối soát công bố. Người nhận tự chịu trách nhiệm kê khai thuế TNCN (nếu phát sinh) theo pháp luật thuế hiện hành.',
			'**Điểm thưởng, Đổi quà & Chống trục lợi:** Điểm thưởng S88 và quà hiện vật thuộc chương trình chăm sóc khách hàng, không quy đổi tiền mặt. Nghiêm cấm tạo nhiều tài khoản trùng IP/thiết bị/STK để tự giới thiệu hoặc gian lận điểm danh, Đua Top; vi phạm sẽ bị hủy quyền lợi.',
			'**Web Con (Child Panel) & API V2:** Đối tác vận hành độc lập, tự chịu trách nhiệm pháp lý về tên miền, nội dung quảng bá, nghĩa vụ thuế và hỗ trợ khách hàng cuối trên hệ thống của mình.',
		],
	},
	{
		id: 'dieu-8',
		code: '08',
		title: 'Giới hạn Trách nhiệm, Tranh chấp & Hiệu lực',
		icon: 'ReceiptLong',
		summary: 'Miễn trừ bất khả kháng, mức bồi thường tối đa và cơ chế cập nhật điều khoản công khai.',
		points: [
			'**Bất khả kháng:** S88 không chịu trách nhiệm đối với gián đoạn ngoài tầm kiểm soát như sự cố đường truyền, bảo trì ngân hàng hoặc thay đổi thuật toán/chính sách từ nền tảng bên thứ ba.',
			'**Giới hạn bồi thường:** Khi xác minh có lỗi kỹ thuật trực tiếp từ hệ thống S88, mức bồi thường tối đa không vượt quá giá trị thực tế đã thanh toán cho đơn hàng bị ảnh hưởng (hoàn về số dư ví).',
			'**Giải quyết tranh chấp & Hiệu lực:** Mọi khiếu nại được ưu tiên giải quyết qua mục Hỗ trợ trong vòng 07 ngày làm việc trên cơ sở pháp luật Việt Nam. Điều khoản có thể được cập nhật công khai tại trang này; việc tiếp tục sử dụng đồng nghĩa bạn chấp thuận phiên bản mới nhất.',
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
	'CardGiftcard',
	'ReceiptLong',
];

/** Safe inline formatter for **Bold Lead-In:** text inside Terms bullets */
const renderPointText = (text: string) => {
	const m = text.match(/^\*\*(.+?)\*\*\s*(.*)$/);
	if (!m) return text;
	return (
		<>
			<strong className='s88-terms-lead'>{m[1]}</strong> {m[2]}
		</>
	);
};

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
	const [readProgress, setReadProgress] = useState<number>(0);
	const scrollPaneRef = useRef<HTMLDivElement | null>(null);
	const clickLockUntilRef = useRef<number>(0);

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
		if (displaySections && displaySections.length > 0) {
			setActiveId(displaySections[0].id);
			setReadProgress(0);
		}
	}, [displaySections]);

	const handlePaneScroll = useCallback(() => {
		const container = scrollPaneRef.current;
		if (!container || !displaySections || displaySections.length === 0) return;

		const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
		const pct = maxScroll > 0 ? Math.min(100, Math.round((container.scrollTop / maxScroll) * 100)) : 100;
		setReadProgress(pct);

		// Respect direct TOC click during smooth scroll animation
		if (Date.now() < clickLockUntilRef.current) return;

		// If scrolled all the way to the bottom, always highlight the final clause
		if (maxScroll > 0 && container.scrollTop >= maxScroll - 16) {
			setActiveId(displaySections[displaySections.length - 1].id);
			return;
		}

		const containerTop = container.getBoundingClientRect().top;
		let current = displaySections[0].id;
		displaySections.forEach((sec) => {
			const el = document.getElementById(sec.id);
			if (el && el.getBoundingClientRect().top - containerTop <= 96) {
				current = sec.id;
			}
		});
		setActiveId(current);
	}, [displaySections]);

	const scrollToClause = (id: string) => {
		setActiveId(id);
		clickLockUntilRef.current = Date.now() + 700;
		const container = scrollPaneRef.current;
		const target = document.getElementById(id);
		if (container && target) {
			const top =
				target.getBoundingClientRect().top -
				container.getBoundingClientRect().top +
				container.scrollTop -
				16;
			container.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
		}
	};

	const activeIndex = useMemo(() => {
		if (!displaySections) return 1;
		const idx = displaySections.findIndex((s) => s.id === activeId);
		return idx >= 0 ? idx + 1 : 1;
	}, [displaySections, activeId]);

	const renderReaderShell = () => (
		<div className='s88-terms-shell'>
			{/* Unified Rounded Header */}
			<div className='s88-terms-shell-head'>
				<div className='d-flex flex-wrap align-items-start justify-content-between gap-3'>
					<div className='min-w-0'>
						<div className='d-flex flex-wrap align-items-center gap-2 mb-2'>
							<span className='s88-terms-pill is-brand'>
								<Icon icon='VerifiedUser' size='sm' />
								<span>{brandName}</span>
							</span>
							<span className='s88-terms-pill is-law'>
								<Icon icon='Gavel' size='sm' />
								<span>Tuân thủ Pháp luật Việt Nam</span>
							</span>
						</div>
						<h1 className='s88-terms-title mb-1'>
							Điều khoản Sử dụng &amp; Chính sách Dịch vụ
						</h1>
						<p className='text-muted mb-0 s88-terms-subtitle'>
							Quy định minh bạch về quyền, nghĩa vụ, bảo vệ dữ liệu và quy tắc sử
							dụng dịch vụ trên <strong className='text-body'>{brandName}</strong>.
						</p>
					</div>

					<div className='d-flex align-items-center gap-2 flex-shrink-0'>
						{isAuthenticated && (
							<Button
								color='light'
								isLight={!darkModeStatus}
								size='sm'
								className='border fw-semibold'
								icon='ArrowBack'
								onClick={() => navigate(-1)}>
								Quay lại
							</Button>
						)}
						<Button
							color='light'
							isLight={!darkModeStatus}
							size='sm'
							className='border fw-semibold'
							icon='SupportAgent'
							onClick={() =>
								navigate(isAuthenticated ? '/tickets' : '/auth-pages/login')
							}>
							Hỗ trợ
						</Button>
					</div>
				</div>

				<div className='s88-terms-highlights mt-3'>
					<span className='s88-terms-hl-item'>
						<Icon icon='CheckCircle' size='sm' color='success' />
						<span>Hạ tầng kỹ thuật trung gian độc lập</span>
					</span>
					<span className='s88-terms-hl-item'>
						<Icon icon='CheckCircle' size='sm' color='success' />
						<span>Tuân thủ NĐ 147/2024 &amp; NĐ 13/2023</span>
					</span>
					<span className='s88-terms-hl-item'>
						<Icon icon='CheckCircle' size='sm' color='success' />
						<span>Minh bạch nạp/rút, chống gian lận</span>
					</span>
				</div>
			</div>

			{/* Slim Live Reading Progress Bar */}
			{displaySections && (
				<div className='s88-terms-progress-track' aria-hidden='true'>
					<div
						className='s88-terms-progress-fill'
						style={{ width: `${Math.max(4, readProgress)}%` }}
					/>
				</div>
			)}

			{/* Split Scrollable Document Reader */}
			{!displaySections ? (
				<div className='s88-terms-scroll-pane p-4'>
					<div
						style={{
							whiteSpace: 'pre-line',
							lineHeight: 1.8,
							fontSize: '0.92rem',
						}}>
						{customTerms}
					</div>
				</div>
			) : (
				<>
					{/* Mobile Horizontal Quick-Jump Pills */}
					<div className='s88-terms-mobile-toc d-flex d-lg-none'>
						{displaySections.map((sec) => (
							<button
								key={sec.id}
								type='button'
								onClick={() => scrollToClause(sec.id)}
								className={classNames('s88-terms-mobile-pill', {
									'is-active': activeId === sec.id,
								})}>
								Điều {Number(sec.code)}
							</button>
						))}
					</div>

					<div className='s88-terms-reader-body'>
						{/* Left Fixed Index Column */}
						<aside className='s88-terms-sidebar d-none d-lg-flex'>
							<div className='s88-terms-sidebar-head'>
								<span className='s88-terms-sidebar-title'>
									Mục lục ({displaySections.length} điều)
								</span>
								<span className='s88-terms-sidebar-step s88-num'>
									{activeIndex}/{displaySections.length}
								</span>
							</div>
							<div className='s88-terms-sidebar-list'>
								{displaySections.map((sec) => (
									<button
										key={sec.id}
										type='button'
										onClick={() => scrollToClause(sec.id)}
										className={classNames('s88-terms-toc-link', {
											'is-active': activeId === sec.id,
										})}>
										<span className='s88-terms-toc-num'>{sec.code}</span>
										<span className='min-w-0 text-start'>{sec.title}</span>
									</button>
								))}
							</div>
						</aside>

						{/* Right Smooth Internal Scroll Pane */}
						<div
							ref={scrollPaneRef}
							onScroll={handlePaneScroll}
							className='s88-terms-scroll-pane'>
							<div className='s88-terms-scroll-inner'>
								{displaySections.map((sec) => {
									const isCurrent = activeId === sec.id;
									return (
										<article
											key={sec.id}
											id={sec.id}
											onClick={() => setActiveId(sec.id)}
											className={classNames('s88-terms-clause-row', {
												'is-active': isCurrent,
											})}>
											<div className='s88-terms-clause-head'>
												<div className='s88-terms-clause-num'>
													{sec.code}
												</div>
												<div className='min-w-0 flex-grow-1'>
													<h5 className='fw-bold mb-0 s88-terms-clause-title'>
														Điều {Number(sec.code)}: {sec.title}
													</h5>
													{sec.summary && (
														<div className='s88-terms-clause-summary'>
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
													<li key={`${sec.id}-pt-${pIdx}`}>
														{renderPointText(pt)}
													</li>
												))}
											</ul>
										</article>
									);
								})}

								{/* End-of-Document Signoff + Scroll Cushion so Clause 07 & 08 align cleanly at top */}
								<div className='s88-terms-end-card'>
									<div className='d-flex align-items-center gap-2 min-w-0'>
										<Icon icon='VerifiedUser' size='sm' color='success' />
										<span className='small text-muted'>
											Bạn đã xem hết{' '}
											<strong className='text-body'>
												{displaySections.length} điều khoản
											</strong>{' '}
											của <strong className='text-body'>{brandName}</strong>.
										</span>
									</div>
									<button
										type='button'
										className='s88-terms-top-btn'
										onClick={() => scrollToClause(displaySections[0].id)}>
										<Icon icon='ArrowUpward' size='sm' />
										<span>Lên đầu</span>
									</button>
								</div>
							</div>
						</div>
					</div>
				</>
			)}
		</div>
	);

	// Authenticated Mode: renders cleanly INSIDE the main Dashboard workspace (no duplicate navbar!)
	if (isAuthenticated) {
		return (
			<PageWrapper isProtected={false} title='Điều khoản & Chính sách sử dụng'>
				<Page container='fluid' className='py-2'>
					{renderReaderShell()}
				</Page>
			</PageWrapper>
		);
	}

	// Guest Mode (from Landing / Sign-up): clean single standalone public top bar + centered rounded card
	return (
		<PageWrapper isProtected={false} title='Điều khoản & Chính sách sử dụng'>
			<Page className='p-0'>
				<nav className='sticky-top border-bottom py-3 s88-terms-nav'>
					<div
						className='container d-flex align-items-center justify-content-between gap-2'
						style={{ maxWidth: 1120 }}>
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
								onClick={() => navigate('/auth-pages/sign-up')}>
								Tạo tài khoản
							</Button>
						</div>
					</div>
				</nav>

				<div className='container py-4' style={{ maxWidth: 1120 }}>
					{renderReaderShell()}

					<div className='d-flex flex-wrap justify-content-between align-items-center gap-3 pt-4 mt-4 border-top small text-muted'>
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
