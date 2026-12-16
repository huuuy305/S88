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
		orders: number;
		users: number;
		uptime: string;
	};
	tiers: ITierInfo[];
	platforms: { platform: string; service_count: number; min_rate: number }[];
}

const LandingPage = () => {
	const { darkModeStatus, setDarkModeStatus } = useDarkMode();
	const { isAuthenticated, isAdmin } = useContext(AuthContext);
	const navigate = useNavigate();

	const [overview, setOverview] = useState<IPublicOverview | null>(null);
	const [services, setServices] = useState<ISmmService[]>([]);
	const [resources, setResources] = useState<IResourceProduct[]>([]);
	const [loading, setLoading] = useState<boolean>(true);
	const [selectedPlatform, setSelectedPlatform] = useState<string>('all');
	const [search, setSearch] = useState<string>('');
	const [refillOnly, setRefillOnly] = useState<boolean>(false);

	// Quick price estimator on Hero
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
			.catch(() => {
				// handled gracefully in UI
			})
			.finally(() => {
				if (mounted) setLoading(false);
			});
		return () => {
			mounted = false;
		};
	}, []);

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

	return (
		<PageWrapper isProtected={false} title='Hệ thống tăng tương tác MXH tự động'>
			{/* Sticky Top Navbar */}
			<nav
				className={classNames('sticky-top border-bottom py-3', {
					'bg-white bg-opacity-90': !darkModeStatus,
					'bg-dark bg-opacity-90 border-secondary': darkModeStatus,
				})}
				style={{ backdropFilter: 'blur(14px)', marginLeft: '-13px', marginRight: '-13px' }}>
				<div className='container'>
					<div className='d-flex align-items-center justify-content-between gap-3 flex-wrap'>
						<div
							role='presentation'
							className='cursor-pointer d-flex align-items-center'
							onClick={() => navigate('/')}>
							<Logo height={36} />
						</div>

						<div className='d-none d-lg-flex align-items-center gap-4 fw-semibold'>
							<a href='#features' className='text-decoration-none text-reset'>
								Tính năng
							</a>
							<a href='#resources' className='text-decoration-none text-reset'>
								Kho Tài Nguyên
							</a>
							<a href='#pricing' className='text-decoration-none text-reset'>
								Bảng giá MXH
							</a>
							<a href='#tiers' className='text-decoration-none text-reset'>
								Cấp bậc đại lý
							</a>
							<a href='#api-section' className='text-decoration-none text-reset'>
								API V2
							</a>
						</div>

						<div className='d-flex align-items-center gap-2'>
							<Button
								color={darkModeStatus ? 'dark' : 'light'}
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
											icon='AdminPanelSettings'
											onClick={() => navigate('/admin')}>
											Admin
										</Button>
									)}
									<Button
										color='primary'
										icon='Dashboard'
										onClick={() => navigate('/dashboard')}>
										Vào bảng điều khiển
									</Button>
								</>
							) : (
								<>
									<Button
										color='primary'
										isLight
										icon='Login'
										onClick={() => navigate('/auth-pages/login')}>
										Đăng nhập
									</Button>
									<Button
										color='primary'
										icon='PersonAdd'
										onClick={() => navigate('/auth-pages/sign-up')}>
										Đăng ký ngay
									</Button>
								</>
							)}
						</div>
					</div>
				</div>
			</nav>

			{/* Hero Section */}
			<section className='py-5'>
				<div className='container py-lg-4'>
					<div className='row align-items-center g-5'>
						<div className='col-lg-7'>
							<span className='badge bg-l10-primary text-primary px-3 py-2 rounded-pill fw-semibold mb-3 d-inline-flex align-items-center'>
								<Icon icon='Bolt' size='sm' className='me-1' />
								{overview?.site.hero_badge ||
									'Tự động 24/7 • Chuẩn kết nối API V2 Baostar • Nạp tiền VietQR'}
							</span>
							<h1 className='display-4 fw-bold lh-sm mb-3'>
								{overview?.site.hero_title || 'Tăng Tương Tác Mạng Xã Hội'}{' '}
								<span className='text-primary'>
									{overview?.site.hero_highlight || 'Nhanh – Chuẩn – Giá Sỉ'}
								</span>
							</h1>
							<p className='lead text-muted mb-4'>
								{overview?.site.hero_description ||
									'Nền tảng S88 SMM Panel giúp chủ shop, creator và đại lý tăng Like, Follow, View, Mắt Livestream trên Facebook, TikTok, Instagram, YouTube, Telegram, Shopee chỉ trong vài cú click với giao diện quản trị hiện đại.'}
							</p>

							<div className='d-flex flex-wrap gap-3 mb-4'>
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
									{isAuthenticated
										? 'Tạo đơn dịch vụ ngay'
										: 'Mở tài khoản miễn phí'}
								</Button>
								<Button
									color='info'
									isLight
									size='lg'
									icon='ListAlt'
									tag='a'
									href='#pricing'
									className='px-4 py-3 fw-bold'>
									Xem bảng giá công khai
								</Button>
							</div>

							{/* Platform chips */}
							<div className='d-flex flex-wrap gap-2 mb-4'>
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
												'bg-light text-dark border': !darkModeStatus,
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

							{/* Live Trust Stats */}
							<div className='row g-3 pt-2'>
								<div className='col-6 col-sm-3'>
									<div className='h3 fw-bold text-primary mb-0'>
										{formatNumber(overview?.stats.orders || 12484)}+
									</div>
									<div className='small text-muted'>Đơn đã xử lý</div>
								</div>
								<div className='col-6 col-sm-3'>
									<div className='h3 fw-bold text-success mb-0'>
										{overview?.stats.services || services.length || 25}+
									</div>
									<div className='small text-muted'>Server dịch vụ</div>
								</div>
								<div className='col-6 col-sm-3'>
									<div className='h3 fw-bold text-info mb-0'>
										{formatNumber(overview?.stats.users || 1852)}+
									</div>
									<div className='small text-muted'>Khách & Đại lý</div>
								</div>
								<div className='col-6 col-sm-3'>
									<div className='h3 fw-bold text-warning mb-0'>
										{overview?.stats.uptime || '99.9%'}
									</div>
									<div className='small text-muted'>Vận hành ổn định</div>
								</div>
							</div>
						</div>

						{/* Right Interactive Quick Estimator Card */}
						<div className='col-lg-5'>
							<Card shadow='lg' className='border-0 mb-0'>
								<CardHeader borderSize={1}>
									<CardLabel icon='Speed' iconColor='primary'>
										<CardTitle>Ước tính chi phí nhanh</CardTitle>
									</CardLabel>
								</CardHeader>
								<CardBody>
									<div className='mb-3'>
										<label
											htmlFor='hero-calc-service'
											className='form-label fw-semibold small'>
											Chọn gói dịch vụ muốn tham khảo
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
										<div className='d-flex justify-content-between align-items-center mb-1'>
											<span className='small text-muted'>
												Đơn giá / 1.000:
											</span>
											<span className='fw-semibold'>
												{formatVnd(
													selectedCalcService?.effective_rate || 0,
												)}
											</span>
										</div>
										<div className='d-flex justify-content-between align-items-center'>
											<span className='fw-bold'>Chi phí ước tính:</span>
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
										Tài khoản trải nghiệm nhanh: <strong>demo / demo123</strong>{' '}
										• Admin: <strong>admin / admin123</strong>
									</div>
								</CardBody>
							</Card>
						</div>
					</div>
				</div>
			</section>

			{/* Features Section */}
			<section id='features' className='py-5'>
				<div className='container'>
					<div className='text-center mb-5'>
						<h2 className='fw-bold'>Tại sao chọn nền tảng S88?</h2>
						<p className='text-muted mb-0'>
							Tối ưu hoàn chỉnh cho cả khách lẻ, chủ shop online và đại lý đấu nối web
							con.
						</p>
					</div>
					<div className='row g-4'>
						{[
							{
								icon: 'Bolt' as const,
								color: 'primary' as const,
								title: 'Xử lý đơn tự động 24/7',
								desc: 'Đặt đơn trực tiếp hoặc đặt hàng loạt Mass Order, tự động đồng bộ tiến độ Start count / Remains theo thời gian thực.',
							},
							{
								icon: 'QrCode2' as const,
								color: 'success' as const,
								title: 'Nạp tiền VietQR siêu tốc',
								desc: 'Tự sinh mã QR kèm sẵn số tiền và nội dung chuyển khoản riêng, quét trực tiếp từ mọi ứng dụng ngân hàng Việt Nam.',
							},
							{
								icon: 'Verified' as const,
								color: 'info' as const,
								title: 'Bảo hành Refill 1 chạm',
								desc: 'Các gói có nhãn Bảo hành cho phép bấm nút Refill trực tiếp ngay tại Lịch sử đơn hàng cùng hệ thống Ticket hỗ trợ nhanh.',
							},
							{
								icon: 'Code' as const,
								color: 'warning' as const,
								title: 'Chuẩn kết nối API V2',
								desc: 'Đồng bộ thẳng dịch vụ & đơn hàng với nguồn smm.baostar.net/api/v2 và cung cấp API V2 cho hệ thống đại lý/web con.',
							},
						].map((f) => (
							<div className='col-md-6 col-xl-3' key={f.title}>
								<Card stretch className='border-0 shadow-sm mb-0'>
									<CardBody className='p-4'>
										<div
											className={`d-inline-flex align-items-center justify-content-center rounded-3 p-3 mb-3 bg-l10-${f.color}`}>
											<Icon icon={f.icon} size='2x' color={f.color} />
										</div>
										<h5 className='fw-bold mb-2'>{f.title}</h5>
										<p className='text-muted small mb-0'>{f.desc}</p>
									</CardBody>
								</Card>
							</div>
						))}
					</div>
				</div>
			</section>

			{/* Public Digital Resource Store Showcase */}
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
								Email cổ — thanh toán xong nhận dữ liệu ngay lập tức.
							</p>
						</div>
						<Button
							color='primary'
							icon='Storefront'
							onClick={() =>
								navigate(isAuthenticated ? '/resources' : '/auth-pages/login')
							}>
							Mở toàn bộ Kho Tài Nguyên
						</Button>
					</div>

					<div className='row g-4'>
						{resources.slice(0, 6).map((r) => (
							<div className='col-md-6 col-xl-4' key={r.id}>
								<Card stretch className='border-0 shadow-sm mb-0'>
									<CardBody className='d-flex flex-column justify-content-between'>
										<div>
											<div className='d-flex justify-content-between align-items-center mb-2'>
												<span className='badge bg-l10-primary text-primary'>
													{r.category}
												</span>
												<span
													className={`badge ${
														(r.stock_count || 0) > 0
															? 'bg-l10-success text-success'
															: 'bg-l10-danger text-danger'
													}`}>
													Còn {formatNumber(r.stock_count)}
												</span>
											</div>
											<h5 className='fw-bold mb-2'>{r.name}</h5>
											<p className='small text-muted mb-3'>{r.description}</p>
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

			{/* Public Services Pricing Table */}
			<section id='pricing' className='py-5'>
				<div className='container'>
					<Card className='border-0 shadow'>
						<CardHeader borderSize={1}>
							<CardLabel icon='ListAlt' iconColor='primary'>
								<CardTitle>Bảng giá dịch vụ công khai</CardTitle>
							</CardLabel>
							<div className='d-flex align-items-center gap-2 flex-wrap'>
								<Input
									placeholder='Tìm theo tên dịch vụ, ID...'
									value={search}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setSearch(e.target.value)
									}
									style={{ minWidth: 230 }}
								/>
								<Button
									color='success'
									isLight={!refillOnly}
									icon='Verified'
									onClick={() => setRefillOnly(!refillOnly)}>
									Có bảo hành
								</Button>
							</div>
						</CardHeader>
						<CardBody>
							{/* Platform Filter Pills */}
							<div className='d-flex flex-wrap gap-2 mb-4'>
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
							) : (
								<div className='table-responsive'>
									<table className='table table-modern table-hover align-middle'>
										<thead>
											<tr>
												<th>ID</th>
												<th>Nền tảng / Dịch vụ</th>
												<th>Giá / 1.000</th>
												<th>Min – Max</th>
												<th>Thời gian TB</th>
												<th>Chính sách</th>
												<th className='text-end'>Thao tác</th>
											</tr>
										</thead>
										<tbody>
											{filteredServices.length === 0 ? (
												<tr>
													<td
														colSpan={7}
														className='text-center py-4 text-muted'>
														Không tìm thấy dịch vụ phù hợp với bộ lọc
														hiện tại.
													</td>
												</tr>
											) : (
												filteredServices.map((s) => {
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
																<span className='fw-bold text-primary fs-6'>
																	{formatVnd(s.effective_rate)}
																</span>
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
																	<span className='badge bg-l10-success text-success me-1'>
																		Có bảo hành
																	</span>
																) : (
																	<span className='badge bg-l10-light text-muted me-1'>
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
												})
											)}
										</tbody>
									</table>
								</div>
							)}
						</CardBody>
					</Card>
				</div>
			</section>

			{/* Member Tiers & API Section */}
			<section id='tiers' className='py-5'>
				<div className='container'>
					<div className='row g-4 align-items-stretch'>
						<div className='col-lg-7'>
							<Card stretch className='border-0 shadow-sm mb-0'>
								<CardHeader borderSize={1}>
									<CardLabel icon='Star' iconColor='warning'>
										<CardTitle>Ưu đãi theo Cấp bậc thành viên</CardTitle>
									</CardLabel>
								</CardHeader>
								<CardBody>
									<div className='row g-3'>
										{(
											overview?.tiers || [
												{
													key: 'member',
													label: 'Thành viên',
													discountPercent: 0,
													minDeposit: 0,
													color: 'secondary',
												},
												{
													key: 'ctv',
													label: 'Cộng tác viên',
													discountPercent: 3,
													minDeposit: 1000000,
													color: 'info',
												},
												{
													key: 'agency',
													label: 'Đại lý',
													discountPercent: 6,
													minDeposit: 5000000,
													color: 'primary',
												},
												{
													key: 'npp',
													label: 'Nhà phân phối',
													discountPercent: 10,
													minDeposit: 20000000,
													color: 'warning',
												},
											]
										).map((t) => (
											<div className='col-sm-6' key={t.key}>
												<div
													className={`p-3 rounded-3 h-100 border bg-l10-${t.color}`}>
													<div className='d-flex justify-content-between align-items-center mb-2'>
														<span className={`fw-bold text-${t.color}`}>
															{t.label}
														</span>
														<span className={`badge bg-${t.color}`}>
															Giảm {t.discountPercent}%
														</span>
													</div>
													<div className='small text-muted'>
														Tổng nạp tối thiểu:{' '}
														<strong>{formatVnd(t.minDeposit)}</strong>
													</div>
												</div>
											</div>
										))}
									</div>
								</CardBody>
							</Card>
						</div>

						<div className='col-lg-5' id='api-section'>
							<Card stretch className='border-0 shadow-sm mb-0 bg-l10-primary'>
								<CardBody className='p-4 d-flex flex-column justify-content-between'>
									<div>
										<span className='badge bg-primary mb-3'>
											SMM API V2 READY
										</span>
										<h3 className='fw-bold mb-2'>Đấu nối API V2 tự động</h3>
										<p className='text-muted mb-3'>
											Hỗ trợ chuẩn API V2 tương thích hoàn toàn với{' '}
											<strong>smm.baostar.net/api/v2</strong> và các hệ thống
											web con. Đầy đủ endpoint: <code>services</code>,{' '}
											<code>add</code>, <code>status</code>,{' '}
											<code>balance</code>, <code>refill</code>.
										</p>
									</div>
									<div className='d-flex gap-2 flex-wrap'>
										<Button
											color='primary'
											icon='Code'
											onClick={() =>
												navigate(
													isAuthenticated
														? '/api-docs'
														: '/auth-pages/login',
												)
											}>
											Xem tài liệu API V2
										</Button>
										<Button
											color='dark'
											isLight
											icon='SupportAgent'
											onClick={() =>
												navigate(
													isAuthenticated
														? '/tickets'
														: '/auth-pages/login',
												)
											}>
											Hỗ trợ 08:00 – 24:00
										</Button>
									</div>
								</CardBody>
							</Card>
						</div>
					</div>
				</div>
			</section>

			{/* Landing Footer */}
			<footer className='py-4 border-top mt-4'>
				<div className='container d-flex flex-wrap justify-content-between align-items-center gap-3'>
					<div className='text-muted small'>
						© {new Date().getFullYear()}{' '}
						<strong className='text-primary'>{overview?.site.name || 'S88'}</strong> —{' '}
						{overview?.site.footer_text ||
							'Hệ thống tăng tương tác Mạng Xã Hội hiện đại.'}
					</div>
					<div className='d-flex flex-wrap gap-3 small align-items-center'>
						{overview?.site.support_zalo && (
							<a
								href={overview.site.support_zalo}
								target='_blank'
								rel='noreferrer'
								className='text-decoration-none text-muted'>
								Zalo hỗ trợ
							</a>
						)}
						{overview?.site.support_telegram && (
							<a
								href={overview.site.support_telegram}
								target='_blank'
								rel='noreferrer'
								className='text-decoration-none text-muted'>
								Telegram
							</a>
						)}
						<a href='#pricing' className='text-decoration-none text-muted'>
							Bảng giá
						</a>
						<span
							role='presentation'
							className='text-warning fw-semibold cursor-pointer'
							onClick={() => navigate(isAdmin ? '/admin' : '/admin/login')}>
							Cổng quản trị Admin
						</span>
					</div>
				</div>
			</footer>
		</PageWrapper>
	);
};

export default LandingPage;
