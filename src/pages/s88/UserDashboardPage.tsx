import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../layout/SubHeader/SubHeader';
import Page from '../../layout/Page/Page';
import Card, {
	CardActions,
	CardBody,
	CardHeader,
	CardLabel,
	CardTitle,
} from '../../components/bootstrap/Card';
import Button from '../../components/bootstrap/Button';
import Icon from '../../components/icon/Icon';
import Chart from '../../components/extras/Chart';
import Spinner from '../../components/bootstrap/Spinner';
import AuthContext from '../../contexts/authContext';
import SiteConfigContext from '../../contexts/siteConfigContext';
import useDarkMode from '../../hooks/useDarkMode';
import showNotification from '../../components/extras/showNotification';
import { HomePromoModal } from '../../components/s88/HomePromoModal';
import {
	apiRequest,
	formatDateTime,
	formatNumber,
	formatVnd,
	getOrderStatusMeta,
	getPlatformMeta,
	IAnnouncement,
	ICheckinStatus,
	IDepositBonusPromo,
	IServiceUpdate,
	ISmmOrder,
	ISmmUser,
	ITierInfo,
} from '../../services/api';

interface IWalletSummary {
	user: ISmmUser;
	order_stats: {
		total_orders: number;
		active_orders: number;
		completed_orders: number;
	};
	chart: {
		categories: string[];
		spent: number[];
		orders: number[];
	};
	bank: {
		provider_mode: 'demo' | 'live';
		bonus_percent?: number;
		bonus_promo?: IDepositBonusPromo;
	};
	next_tier: ITierInfo | null;
	recent_orders: ISmmOrder[];
	announcements: IAnnouncement[];
}

const HOME_PROMO_COLLAPSED_KEY = 's88_home_promo_collapsed';

const UserDashboardPage = () => {
	const { currentUser, setCurrentUser } = useContext(AuthContext);
	const { modules, smmGroups } = useContext(SiteConfigContext);
	const { darkModeStatus } = useDarkMode();
	const navigate = useNavigate();

	const [data, setData] = useState<IWalletSummary | null>(null);
	const [checkin, setCheckin] = useState<ICheckinStatus | null>(null);
	const [serviceUpdates, setServiceUpdates] = useState<IServiceUpdate[]>([]);
	const [claimingCheckin, setClaimingCheckin] = useState<boolean>(false);
	const [loading, setLoading] = useState<boolean>(true);

	// Promo Spotlight & Login Modal controls
	const [promoModalOpen, setPromoModalOpen] = useState<boolean>(false);
	const [activePromoIdx, setActivePromoIdx] = useState<number>(0);
	const [promoCollapsed, setPromoCollapsed] = useState<boolean>(
		() => localStorage.getItem(HOME_PROMO_COLLAPSED_KEY) === '1',
	);

	// Compact collapsible controls for secondary widgets
	const [showCheckinDays, setShowCheckinDays] = useState<boolean>(false);
	const [showSpendingChart, setShowSpendingChart] = useState<boolean>(false);

	const loadSummary = useCallback(async () => {
		try {
			const [res, chkRes, updRes] = await Promise.all([
				apiRequest<IWalletSummary>('/api/wallet/summary'),
				apiRequest<{ checkin: ICheckinStatus }>('/api/growth/checkin/status'),
				apiRequest<{ updates: IServiceUpdate[] }>('/api/public/service-updates?limit=4'),
			]);
			setData(res);
			setCheckin(chkRes.checkin || null);
			setServiceUpdates(updRes.updates || []);
			if (res.user) setCurrentUser(res.user);
		} catch {
			// ignore silently
		} finally {
			setLoading(false);
		}
	}, [setCurrentUser]);

	useEffect(() => {
		loadSummary();
	}, [loadSummary]);

	const handleDailyCheckin = async () => {
		setClaimingCheckin(true);
		try {
			const res = await apiRequest<{ user: ISmmUser; message: string }>(
				'/api/growth/checkin',
				{ method: 'POST' },
			);
			if (res.user) setCurrentUser(res.user);
			showNotification('Điểm danh nhận thưởng', res.message, 'success');
			await loadSummary();
		} catch (err: any) {
			showNotification('Điểm danh', err.message, 'warning');
		} finally {
			setClaimingCheckin(false);
		}
	};

	const togglePromoCollapsed = () => {
		setPromoCollapsed((prev) => {
			const next = !prev;
			localStorage.setItem(HOME_PROMO_COLLAPSED_KEY, next ? '1' : '0');
			return next;
		});
	};

	const handleCopyPromoCode = (code: string) => {
		navigator.clipboard?.writeText(code).catch(() => {});
		showNotification('Đã sao chép mã ưu đãi', `Mã ${code} đã sẵn sàng để sử dụng!`, 'success');
	};

	const user = data?.user || currentUser;
	const nextTier = data?.next_tier;
	const tierProgress = nextTier
		? Math.min(100, Math.round(((user?.total_deposited || 0) / nextTier.minDeposit) * 100))
		: 100;

	const announcements = useMemo(() => data?.announcements || [], [data?.announcements]);
	const homePromos = useMemo(
		() => announcements.filter((a) => Number(a.show_on_home ?? 1) === 1),
		[announcements],
	);
	const bonusPromo = data?.bank?.bonus_promo || null;
	const hasDepositPromo = Boolean(bonusPromo && bonusPromo.effective_percent > 0);
	const totalWeeklySpent = useMemo(
		() => (data?.chart?.spent || []).reduce((acc, v) => acc + Number(v || 0), 0),
		[data?.chart?.spent],
	);

	const featuredPromo = homePromos[activePromoIdx] || homePromos[0] || null;

	const openCta = (url: string) => {
		if (/^https?:\/\//i.test(url)) {
			window.open(url, '_blank', 'noopener,noreferrer');
		} else {
			navigate(url);
		}
	};

	return (
		<PageWrapper title='Trang chủ hệ thống'>
			<SubHeader>
				<SubHeaderLeft>
					<div className='d-flex align-items-center gap-2' data-tour='s88-welcome'>
						<Icon icon='Dashboard' size='lg' color='primary' />
						<div className='lh-sm'>
							<div className='fw-bold fs-6'>
								Xin chào, {user?.full_name || user?.username}!
							</div>
							<div className='small text-muted'>
								Cấp <strong className='text-primary'>{user?.tier_label}</strong>
								{Number(user?.tier_discount || 0) > 0
									? ` • Giảm ${user?.tier_discount}%`
									: ''}{' '}
								•{' '}
								<span
									className={
										data?.bank?.provider_mode === 'live'
											? 'text-success fw-semibold'
											: 'text-warning fw-semibold'
									}>
									{data?.bank?.provider_mode === 'live'
										? 'Hệ thống 24/7'
										: 'Trải nghiệm'}
								</span>
							</div>
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					{(announcements.length > 0 || hasDepositPromo) && (
						<Button
							size='sm'
							color='warning'
							isLight
							icon='Campaign'
							className='fw-semibold'
							onClick={() => setPromoModalOpen(true)}>
							Thông báo ({announcements.length + (hasDepositPromo ? 1 : 0)})
						</Button>
					)}
					<Button
						size='sm'
						color='success'
						isLight
						icon='QrCode2'
						className='fw-semibold'
						onClick={() => navigate('/deposit')}>
						Nạp tiền
					</Button>
					<Button
						size='sm'
						color='primary'
						icon='AddShoppingCart'
						className='fw-semibold'
						onClick={() => navigate('/new-order')}>
						Tạo đơn mới
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				{loading ? (
					<div className='text-center py-5'>
						<Spinner color='primary' size='3rem' />
					</div>
				) : (
					<>
						{/* ============================================================
						 * 1. COMPACT WALLET, METRICS & QUICK ACTIONS STRIP (1 ROW)
						 * ============================================================ */}
						<div className='s88-compact-strip p-3 mb-3'>
							<div className='row g-3 align-items-center'>
								{/* Wallet Balance + Quick Shortcuts */}
								<div className='col-lg-7'>
									<div className='d-flex flex-wrap align-items-center justify-content-between justify-content-sm-start gap-3'>
										<div className='d-flex align-items-center gap-2 pe-sm-3 border-sm-end'>
											<div
												className='s88-kpi-icon flex-shrink-0'
												style={{ width: 40, height: 40 }}>
												<Icon
													icon='AccountBalanceWallet'
													size='lg'
													color='primary'
												/>
											</div>
											<div className='lh-sm'>
												<div
													className='text-muted fw-semibold'
													style={{ fontSize: '0.75rem' }}>
													Số dư khả dụng
												</div>
												<div className='h4 fw-bold text-primary mb-0'>
													{formatVnd(user?.balance)}
												</div>
											</div>
										</div>

										<div className='d-flex flex-wrap gap-2'>
											<Button
												size='sm'
												color='primary'
												icon='AddShoppingCart'
												data-tour='s88-tile-order'
												onClick={() => navigate('/new-order')}>
												Đơn MXH
											</Button>
											{modules.resources && (
												<Button
													size='sm'
													color='info'
													isLight
													icon='Storefront'
													data-tour='s88-tile-resources'
													onClick={() => navigate('/resources')}>
													Kho Tài Nguyên
												</Button>
											)}
											<Button
												size='sm'
												color='success'
												isLight
												icon='QrCode2'
												data-tour='s88-tile-deposit'
												onClick={() => navigate('/deposit')}>
												Nạp VietQR
											</Button>
											{modules.combos && (
												<Button
													size='sm'
													color='warning'
													isLight
													icon='AutoAwesome'
													onClick={() => navigate('/combos')}>
													Combo &amp; 0đ
												</Button>
											)}
											<Button
												size='sm'
												color='light'
												icon='SupportAgent'
												className='border'
												data-tour='s88-tile-support'
												onClick={() => navigate('/tickets')}>
												Hỗ trợ
											</Button>
										</div>
									</div>
								</div>

								{/* Compact 3 Mini Numbers (Replaces 3 giant KPI cards) */}
								<div className='col-lg-5'>
									<div className='row g-2'>
										<div className='col-4'>
											<div className='s88-mini-metric text-center text-sm-start'>
												<div
													className='text-muted'
													style={{ fontSize: '0.72rem' }}>
													Tổng nạp
												</div>
												<div className='fw-bold text-success small text-truncate'>
													{formatVnd(user?.total_deposited)}
												</div>
											</div>
										</div>
										<div className='col-4'>
											<div className='s88-mini-metric text-center text-sm-start'>
												<div
													className='text-muted'
													style={{ fontSize: '0.72rem' }}>
													Tổng chi tiêu
												</div>
												<div className='fw-bold small text-truncate'>
													{formatVnd(user?.total_spent)}
												</div>
											</div>
										</div>
										<div className='col-4'>
											<div className='s88-mini-metric text-center text-sm-start'>
												<div
													className='text-muted'
													style={{ fontSize: '0.72rem' }}>
													Đơn hàng
												</div>
												<div className='fw-bold small text-truncate'>
													{formatNumber(
														data?.order_stats.total_orders || 0,
													)}{' '}
													<span className='text-info fw-normal'>
														({data?.order_stats.active_orders || 0}{' '}
														chạy)
													</span>
												</div>
											</div>
										</div>
									</div>
								</div>
							</div>
						</div>

						{/* ============================================================
						 * 2. PROMO & SERVICE ANNOUNCEMENT STAGE (HOME SPOTLIGHT)
						 * ============================================================ */}
						{(homePromos.length > 0 || hasDepositPromo) && (
							<div className='s88-promo-stage p-3 p-sm-4 mb-3'>
								<div className='d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2'>
									<div className='d-flex align-items-center gap-2 flex-wrap'>
										<Icon icon='Campaign' color='warning' size='lg' />
										<span className='fw-bold text-white'>
											Thông báo Dịch vụ &amp; Khuyến mãi
										</span>
										{hasDepositPromo && bonusPromo && (
											<span className='badge bg-success text-white rounded-pill px-2'>
												🎁 Thưởng nạp +{bonusPromo.effective_percent}%
											</span>
										)}
										{promoCollapsed && featuredPromo && (
											<span
												className='small text-white-50 text-truncate d-none d-md-inline'
												style={{ maxWidth: 420 }}>
												— {featuredPromo.title}
											</span>
										)}
									</div>
									<div className='d-flex align-items-center gap-2'>
										<button
											type='button'
											className='btn btn-sm btn-outline-light py-1 px-2'
											style={{ fontSize: '0.76rem' }}
											onClick={() => setPromoModalOpen(true)}>
											Xem dạng Popup
										</button>
										<button
											type='button'
											className='btn btn-sm btn-outline-light py-1 px-2'
											style={{ fontSize: '0.76rem' }}
											onClick={togglePromoCollapsed}>
											{promoCollapsed ? 'Mở rộng ▾' : 'Thu gọn ▴'}
										</button>
									</div>
								</div>

								{!promoCollapsed && (
									<div className='row g-3 mt-1 align-items-stretch'>
										{/* Left: Featured Promo Spotlight */}
										<div
											className={
												homePromos.length > 1 ? 'col-lg-7' : 'col-12'
											}>
											<div className='s88-promo-spotlight p-3 h-100 d-flex flex-column justify-content-between gap-2'>
												{featuredPromo ? (
													<>
														<div>
															<div className='d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2'>
																<div className='d-flex align-items-center gap-2 flex-wrap'>
																	<span className='badge bg-warning text-dark fw-bold'>
																		{featuredPromo.badge_text ||
																			(featuredPromo.category ===
																			'promo'
																				? 'KHUYẾN MÃI HOT'
																				: featuredPromo.category ===
																				  'system'
																				? 'LƯU Ý HỆ THỐNG'
																				: 'CẬP NHẬT DỊCH VỤ')}
																	</span>
																	{Boolean(
																		featuredPromo.is_pinned,
																	) && (
																		<span className='badge bg-danger text-white'>
																			Nổi bật
																		</span>
																	)}
																</div>
																<span
																	className='text-white-50'
																	style={{ fontSize: '0.75rem' }}>
																	{
																		formatDateTime(
																			featuredPromo.updated_at ||
																				featuredPromo.created_at,
																		).split(' ')[0]
																	}
																</span>
															</div>
															<div className='fw-bold fs-6 text-white mb-1'>
																{featuredPromo.title}
															</div>
															<div
																className='small text-white-50'
																style={{
																	whiteSpace: 'pre-line',
																	lineHeight: 1.55,
																}}>
																{featuredPromo.content}
															</div>
														</div>

														<div className='d-flex flex-wrap align-items-center justify-content-between gap-2 pt-2 border-top border-white border-opacity-10'>
															<div className='d-flex align-items-center gap-2 flex-wrap'>
																{featuredPromo.promo_code && (
																	<button
																		type='button'
																		className='s88-promo-code-chip'
																		onClick={() =>
																			handleCopyPromoCode(
																				featuredPromo.promo_code ||
																					'',
																			)
																		}>
																		<span>
																			{
																				featuredPromo.promo_code
																			}
																		</span>
																		<Icon
																			icon='ContentCopy'
																			size='sm'
																		/>
																	</button>
																)}
																{hasDepositPromo && bonusPromo && (
																	<button
																		type='button'
																		className='btn btn-sm btn-success fw-semibold'
																		onClick={() =>
																			navigate('/deposit')
																		}>
																		Nạp nhận +
																		{
																			bonusPromo.effective_percent
																		}
																		%
																	</button>
																)}
															</div>

															{featuredPromo.cta_url && (
																<Button
																	size='sm'
																	color='danger'
																	icon='ArrowForward'
																	className='s88-hero-btn-primary fw-bold'
																	onClick={() =>
																		openCta(
																			featuredPromo.cta_url ||
																				'/new-order',
																		)
																	}>
																	{featuredPromo.cta_label ||
																		'Khám phá ngay'}
																</Button>
															)}
														</div>
													</>
												) : (
													hasDepositPromo &&
													bonusPromo && (
														<div className='d-flex flex-wrap justify-content-between align-items-center gap-3'>
															<div>
																<span className='badge bg-success mb-1'>
																	KHUYẾN MÃI NẠP TIỀN
																</span>
																<div className='fw-bold fs-6 text-white'>
																	{bonusPromo.label ||
																		`Tặng ngay +${bonusPromo.effective_percent}% khi nạp tiền VietQR!`}
																</div>
																{bonusPromo.end_at && (
																	<div className='small text-white-50'>
																		Áp dụng đến{' '}
																		{formatDateTime(
																			bonusPromo.end_at,
																		)}
																	</div>
																)}
															</div>
															<Button
																size='sm'
																color='warning'
																icon='QrCode2'
																className='fw-bold'
																onClick={() =>
																	navigate('/deposit')
																}>
																Nạp nhận thưởng ngay
															</Button>
														</div>
													)
												)}
											</div>
										</div>

										{/* Right: Compact List of Other Announcements/Promos */}
										{homePromos.length > 1 && (
											<div className='col-lg-5'>
												<div
													className='d-flex flex-column gap-2 h-100'
													style={{ maxHeight: 205, overflowY: 'auto' }}>
													{homePromos.map((a, idx) => (
														<button
															key={a.id}
															type='button'
															className={`s88-promo-item-btn ${
																idx === activePromoIdx
																	? 'is-active'
																	: ''
															}`}
															onClick={() => setActivePromoIdx(idx)}>
															<div className='d-flex align-items-center justify-content-between gap-2'>
																<span className='fw-semibold small text-truncate'>
																	{a.title}
																</span>
																{a.promo_code ? (
																	<span className='badge bg-warning text-dark font-monospace flex-shrink-0'>
																		{a.promo_code}
																	</span>
																) : (
																	<span
																		className='text-white-50 flex-shrink-0'
																		style={{
																			fontSize: '0.7rem',
																		}}>
																		{
																			formatDateTime(
																				a.created_at,
																			).split(' ')[0]
																		}
																	</span>
																)}
															</div>
															<div
																className='text-white-50 text-truncate mt-1'
																style={{ fontSize: '0.75rem' }}>
																{a.content}
															</div>
														</button>
													))}
												</div>
											</div>
										)}
									</div>
								)}
							</div>
						)}

						{/* ============================================================
						 * 3. MAIN WORKSPACE: RECENT ORDERS (8 cols) + COMPACT RAIL (4 cols)
						 * ============================================================ */}
						<div className='row g-3 align-items-start'>
							{/* Primary Content: Recent Orders Table */}
							<div className='col-xl-8'>
								<Card className='border-0 shadow-sm mb-0'>
									<CardHeader borderSize={1} className='py-3'>
										<CardLabel icon='ReceiptLong' iconColor='primary'>
											<CardTitle className='fs-6'>Đơn hàng gần đây</CardTitle>
										</CardLabel>
										<CardActions>
											<div className='d-flex gap-2'>
												<Button
													color='light'
													size='sm'
													icon='Refresh'
													className='border'
													onClick={loadSummary}
													aria-label='Làm mới'
												/>
												<Button
													color='primary'
													isLight
													size='sm'
													icon='ArrowForward'
													onClick={() => navigate('/orders')}>
													Tất cả đơn
												</Button>
											</div>
										</CardActions>
									</CardHeader>
									<CardBody className='p-3'>
										<div className='table-responsive d-none d-md-block'>
											<table className='table table-modern table-sm table-hover align-middle mb-0'>
												<thead>
													<tr>
														<th>#ID</th>
														<th>Dịch vụ</th>
														<th>Link / UID</th>
														<th>SL</th>
														<th>Thành tiền</th>
														<th>Trạng thái</th>
													</tr>
												</thead>
												<tbody>
													{!data?.recent_orders ||
													data.recent_orders.length === 0 ? (
														<tr>
															<td
																colSpan={6}
																className='text-center py-4 text-muted small'>
																Bạn chưa có đơn hàng nào.{' '}
																<Button
																	size='sm'
																	color='primary'
																	isLink
																	onClick={() =>
																		navigate('/new-order')
																	}>
																	Tạo đơn đầu tiên ngay!
																</Button>
															</td>
														</tr>
													) : (
														data.recent_orders.map((o) => {
															const pm = getPlatformMeta(
																o.platform,
																smmGroups,
															);
															const sm = getOrderStatusMeta(o.status);
															return (
																<tr key={o.id}>
																	<td className='fw-bold small'>
																		#{o.id}
																	</td>
																	<td>
																		<div className='d-flex align-items-center gap-2'>
																			<Icon
																				icon={pm.icon}
																				color={pm.color}
																				size='sm'
																			/>
																			<div className='min-w-0'>
																				<div
																					className='fw-semibold small text-truncate'
																					style={{
																						maxWidth: 210,
																					}}>
																					{o.service_name}
																				</div>
																				<div
																					className='text-muted'
																					style={{
																						fontSize:
																							'0.72rem',
																					}}>
																					{formatDateTime(
																						o.created_at,
																					)}
																				</div>
																			</div>
																		</div>
																	</td>
																	<td>
																		<span
																			className='d-inline-block text-truncate small text-muted'
																			style={{
																				maxWidth: 160,
																			}}
																			title={o.link}>
																			{o.link}
																		</span>
																	</td>
																	<td className='fw-semibold small'>
																		{formatNumber(o.quantity)}
																	</td>
																	<td className='fw-bold text-primary small'>
																		{formatVnd(o.charge)}
																	</td>
																	<td>
																		<span
																			className={`badge bg-l10-${sm.color} text-${sm.color} px-2 py-1`}>
																			{sm.label}
																		</span>
																	</td>
																</tr>
															);
														})
													)}
												</tbody>
											</table>
										</div>

										{/* Mobile Card View */}
										<div className='d-md-none d-flex flex-column gap-2'>
											{!data?.recent_orders ||
											data.recent_orders.length === 0 ? (
												<div className='text-center py-4 text-muted small'>
													Bạn chưa có đơn hàng nào.{' '}
													<Button
														size='sm'
														color='primary'
														isLink
														onClick={() => navigate('/new-order')}>
														Tạo đơn ngay!
													</Button>
												</div>
											) : (
												data.recent_orders.map((o) => {
													const pm = getPlatformMeta(
														o.platform,
														smmGroups,
													);
													const sm = getOrderStatusMeta(o.status);
													return (
														<div
															key={o.id}
															className='p-2 px-3 rounded-3 border d-flex flex-column gap-1'>
															<div className='d-flex justify-content-between align-items-center'>
																<span className='fw-bold small'>
																	#{o.id}
																</span>
																<span
																	className={`badge bg-l10-${sm.color} text-${sm.color}`}>
																	{sm.label}
																</span>
															</div>
															<div className='d-flex align-items-center gap-1 small fw-semibold'>
																<Icon
																	icon={pm.icon}
																	color={pm.color}
																	size='sm'
																/>
																<span className='text-truncate'>
																	{o.service_name}
																</span>
															</div>
															<div className='d-flex justify-content-between align-items-center small text-muted'>
																<span>
																	SL: {formatNumber(o.quantity)}
																</span>
																<strong className='text-primary'>
																	{formatVnd(o.charge)}
																</strong>
															</div>
														</div>
													);
												})
											)}
										</div>
									</CardBody>
								</Card>
							</div>

							{/* Right Compact Rail: Secondary / Non-Essential Items Shrunk Down Cleanly */}
							<div className='col-xl-4 d-flex flex-column gap-3'>
								{/* Mini Daily Check-in Card (Collapsed 1-row by default) */}
								{checkin?.enabled && (
									<Card className='border-0 shadow-sm mb-0'>
										<CardBody className='p-3'>
											<div className='d-flex align-items-center justify-content-between gap-2'>
												<div className='d-flex align-items-center gap-2 min-w-0'>
													<Icon
														icon='CardGiftcard'
														color='warning'
														size='lg'
													/>
													<div className='min-w-0 lh-sm'>
														<div className='fw-bold small text-truncate'>
															Điểm danh Tuần #
															{checkin.week_number || 1} (
															{checkin.current_streak}/7)
														</div>
														<button
															type='button'
															className='btn btn-link p-0 text-muted text-decoration-none'
															style={{ fontSize: '0.74rem' }}
															onClick={() =>
																setShowCheckinDays((v) => !v)
															}>
															{showCheckinDays
																? 'Ẩn chi tiết 7 ngày ▴'
																: 'Xem chi tiết 7 ngày ▾'}
														</button>
													</div>
												</div>
												<Button
													size='sm'
													color={
														checkin.checked_today
															? 'success'
															: 'primary'
													}
													isLight={checkin.checked_today}
													icon={
														checkin.checked_today
															? 'CheckCircle'
															: 'CardGiftcard'
													}
													isDisable={
														checkin.checked_today || claimingCheckin
													}
													onClick={handleDailyCheckin}>
													{claimingCheckin && (
														<Spinner isSmall inButton isGrow />
													)}
													{checkin.checked_today
														? 'Đã nhận'
														: `+${formatVnd(checkin.next_reward)}`}
												</Button>
											</div>

											{showCheckinDays && (
												<div className='row g-1 mt-2 pt-2 border-top'>
													{checkin.rewards.map((amt, idx) => {
														const dayNum = idx + 1;
														const isDone =
															dayNum <= checkin.current_streak;
														const isToday =
															!checkin.checked_today &&
															dayNum === checkin.next_day;
														return (
															<div
																className='col text-center'
																key={dayNum}>
																<div
																	className={`py-1 rounded-2 border ${
																		isDone
																			? 'bg-l10-success border-success text-success fw-bold'
																			: isToday
																			? 'bg-l10-primary border-primary text-primary fw-bold'
																			: 'text-muted'
																	}`}
																	style={{ fontSize: '0.68rem' }}>
																	<div>N{dayNum}</div>
																	<div>+{amt}đ</div>
																</div>
															</div>
														);
													})}
												</div>
											)}
										</CardBody>
									</Card>
								)}

								{/* Compact Tier Progress Strip */}
								<Card className='border-0 shadow-sm mb-0'>
									<CardBody className='p-3'>
										<div className='d-flex justify-content-between align-items-center mb-2'>
											<div className='d-flex align-items-center gap-1 fw-bold small'>
												<Icon icon='Star' color='warning' size='sm' />
												<span>Cấp bậc: {user?.tier_label}</span>
											</div>
											{nextTier ? (
												<span
													className='badge bg-l10-primary text-primary'
													style={{ fontSize: '0.72rem' }}>
													{tierProgress}% → {nextTier.label} (-
													{nextTier.discountPercent}%)
												</span>
											) : (
												<span className='badge bg-l10-success text-success'>
													Cấp cao nhất
												</span>
											)}
										</div>
										<div className='progress' style={{ height: 6 }}>
											<div
												className='progress-bar bg-primary'
												role='progressbar'
												style={{ width: `${tierProgress}%` }}
												aria-valuenow={tierProgress}
												aria-valuemin={0}
												aria-valuemax={100}
											/>
										</div>
										{nextTier && (
											<div
												className='text-muted mt-1'
												style={{ fontSize: '0.75rem' }}>
												Nạp thêm{' '}
												<strong className='text-primary'>
													{formatVnd(
														Math.max(
															0,
															nextTier.minDeposit -
																(user?.total_deposited || 0),
														),
													)}
												</strong>{' '}
												để giảm <strong>{nextTier.discountPercent}%</strong>{' '}
												mọi dịch vụ.
											</div>
										)}
									</CardBody>
								</Card>

								{/* Compact Service Price/Status Updates Feed */}
								{modules.updates && serviceUpdates.length > 0 && (
									<Card className='border-0 shadow-sm mb-0'>
										<CardBody className='p-3'>
											<div className='d-flex justify-content-between align-items-center mb-2'>
												<div className='d-flex align-items-center gap-1 fw-bold small'>
													<Icon icon='History' color='info' size='sm' />
													<span>Biến động Server mới</span>
												</div>
												<button
													type='button'
													className='btn btn-link p-0 small text-decoration-none fw-semibold'
													onClick={() => navigate('/updates')}>
													Xem thêm →
												</button>
											</div>
											<div className='d-flex flex-column gap-2'>
												{serviceUpdates.slice(0, 3).map((u) => (
													<div
														key={`upd-${u.id}`}
														role='presentation'
														onClick={() => navigate('/updates')}
														className='p-2 rounded-2 border cursor-pointer d-flex align-items-center justify-content-between gap-2'>
														<div className='d-flex align-items-center gap-2 min-w-0'>
															<span
																className={`badge flex-shrink-0 ${
																	u.change_type === 'price_down'
																		? 'bg-l10-success text-success'
																		: u.change_type ===
																		  'disabled'
																		? 'bg-l10-danger text-danger'
																		: 'bg-l10-primary text-primary'
																}`}
																style={{ fontSize: '0.68rem' }}>
																{u.change_type === 'price_down'
																	? 'Giảm giá'
																	: u.change_type === 'new'
																	? 'Mới'
																	: u.change_type === 'disabled'
																	? 'Bảo trì'
																	: 'Cập nhật'}
															</span>
															<span
																className='small text-truncate fw-semibold'
																style={{ fontSize: '0.78rem' }}>
																{u.service_name}
															</span>
														</div>
														{u.new_value && (
															<span
																className='text-primary fw-bold flex-shrink-0'
																style={{ fontSize: '0.74rem' }}>
																{u.new_value}
															</span>
														)}
													</div>
												))}
											</div>
										</CardBody>
									</Card>
								)}

								{/* Compact Collapsible 7-Day Spending Chart */}
								<Card className='border-0 shadow-sm mb-0'>
									<CardBody className='p-3'>
										<div className='d-flex justify-content-between align-items-center'>
											<div className='d-flex align-items-center gap-2'>
												<Icon icon='TrendingUp' color='primary' size='sm' />
												<div className='lh-sm'>
													<div className='fw-bold small'>
														Chi tiêu 7 ngày gần nhất
													</div>
													<div
														className='text-muted'
														style={{ fontSize: '0.74rem' }}>
														Tổng:{' '}
														<strong className='text-primary'>
															{formatVnd(totalWeeklySpent)}
														</strong>
													</div>
												</div>
											</div>
											<Button
												size='sm'
												color='light'
												className='border py-1 px-2'
												onClick={() => setShowSpendingChart((v) => !v)}>
												{showSpendingChart ? 'Thu gọn ▴' : 'Biểu đồ ▾'}
											</Button>
										</div>

										{showSpendingChart && (
											<div className='mt-2 pt-2 border-top'>
												<Chart
													type='area'
													height={155}
													series={[
														{
															name: 'Chi tiêu (VNĐ)',
															data: data?.chart.spent || [
																0, 0, 0, 0, 0, 0, 0,
															],
														},
													]}
													options={{
														colors: ['#d92d20'],
														chart: {
															toolbar: { show: false },
															background: 'transparent',
															fontFamily: "'Inter', sans-serif",
														},
														theme: {
															mode: darkModeStatus ? 'dark' : 'light',
														},
														stroke: { curve: 'smooth', width: 2 },
														dataLabels: { enabled: false },
														grid: {
															borderColor: darkModeStatus
																? 'rgba(255,255,255,0.08)'
																: '#e2e8f0',
															strokeDashArray: 4,
														},
														xaxis: {
															categories:
																data?.chart.categories || [],
															labels: {
																style: { fontSize: '10px' },
															},
														},
														yaxis: {
															labels: {
																style: { fontSize: '10px' },
																formatter: (val: number) =>
																	`${Math.round(val / 1000)}k`,
															},
														},
														fill: {
															type: 'gradient',
															gradient: {
																opacityFrom: 0.3,
																opacityTo: 0.02,
															},
														},
													}}
												/>
											</div>
										)}
									</CardBody>
								</Card>
							</div>
						</div>
					</>
				)}
			</Page>

			{/* Auto Login Promo / Service Announcement Modal (with "Không hiện lại / Tắt luôn") */}
			<HomePromoModal
				announcements={announcements}
				bonusPromo={bonusPromo}
				manualOpen={promoModalOpen}
				setManualOpen={setPromoModalOpen}
			/>
		</PageWrapper>
	);
};

export default UserDashboardPage;
