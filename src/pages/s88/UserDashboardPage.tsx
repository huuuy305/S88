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
import BrandLogo from '../../components/s88/BrandLogo';
import {
	apiRequest,
	formatDateTime,
	formatNumber,
	formatServiceDisplayName,
	formatVnd,
	getOrderStatusMeta,
	IAnnouncement,
	ICheckinStatus,
	IDepositBonusPromo,
	ILeaderboardResponse,
	IServiceUpdate,
	ISmmOrder,
	ISmmUser,
	ITierInfo,
	ITierRetentionStatus,
	TLeaderboardCategory,
} from '../../services/api';

interface ISystemRecentOrder {
	id: number;
	platform: string;
	service_name: string;
	quantity: number;
	charge: number;
	status: string;
	created_at: string;
	buyer_masked: string;
}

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
	tier_retention?: ITierRetentionStatus | null;
	recent_orders: ISmmOrder[];
	system_recent_orders?: ISystemRecentOrder[];
	announcements: IAnnouncement[];
}

interface IBulletinEntry {
	key: string;
	kind: 'promo' | 'service' | 'system' | 'update';
	badge: string;
	dotColor: string;
	badgeCls: string;
	title: string;
	content: string;
	createdAt: string;
	promoCode?: string;
	ctaLabel?: string;
	ctaUrl?: string;
	isPinned?: boolean;
}

const formatMetric = (val: number, unit: string) =>
	unit === 'đơn' ? `${formatNumber(val)} đơn` : formatVnd(val);

const UserDashboardPage = () => {
	const { currentUser, setCurrentUser } = useContext(AuthContext);
	const { modules } = useContext(SiteConfigContext);
	const { darkModeStatus } = useDarkMode();
	const navigate = useNavigate();

	const [data, setData] = useState<IWalletSummary | null>(null);
	const [checkin, setCheckin] = useState<ICheckinStatus | null>(null);
	const [lbCat, setLbCat] = useState<TLeaderboardCategory>('smm');
	const [leaderboard, setLeaderboard] = useState<ILeaderboardResponse | null>(null);
	const [lbLoading, setLbLoading] = useState<boolean>(false);
	const [serviceUpdates, setServiceUpdates] = useState<IServiceUpdate[]>([]);
	const [claimingCheckin, setClaimingCheckin] = useState<boolean>(false);
	const [loading, setLoading] = useState<boolean>(true);

	const [promoModalOpen, setPromoModalOpen] = useState<boolean>(false);
	const [bulletinTab, setBulletinTab] = useState<'all' | 'promo' | 'updates'>('all');
	const [ordersFeedTab, setOrdersFeedTab] = useState<'mine' | 'system'>('mine');
	const [showCheckinDays, setShowCheckinDays] = useState<boolean>(false);

	const loadSummary = useCallback(async () => {
		try {
			const [res, chkRes, updRes] = await Promise.all([
				apiRequest<IWalletSummary>('/api/wallet/summary'),
				apiRequest<{ checkin: ICheckinStatus }>('/api/growth/checkin/status'),
				apiRequest<{ updates: IServiceUpdate[] }>('/api/public/service-updates?limit=6'),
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

	const loadLeaderboard = useCallback(async (cat: TLeaderboardCategory) => {
		setLbLoading(true);
		try {
			const res = await apiRequest<ILeaderboardResponse>(
				`/api/growth/leaderboard?category=${cat}&limit=10`,
			);
			setLeaderboard(res);
		} catch {
			// ignore silently
		} finally {
			setLbLoading(false);
		}
	}, []);

	useEffect(() => {
		loadSummary();
	}, [loadSummary]);

	useEffect(() => {
		if (modules.leaderboard) {
			loadLeaderboard(lbCat);
		}
	}, [loadLeaderboard, lbCat, modules.leaderboard]);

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

	const handleCopyCode = (code: string) => {
		navigator.clipboard?.writeText(code).catch(() => {});
		showNotification('Đã sao chép mã ưu đãi', `Mã ${code} đã sẵn sàng sử dụng!`, 'success');
	};

	const openCta = (url: string) => {
		if (/^https?:\/\//i.test(url)) {
			window.open(url, '_blank', 'noopener,noreferrer');
		} else {
			navigate(url);
		}
	};

	const user = data?.user || currentUser;
	const nextTier = user?.role === 'admin' ? null : data?.next_tier;
	const tierTarget = nextTier ? Math.max(1, Number(nextTier.minDeposit || 0)) : 1;
	const tierEffectiveAmt = nextTier
		? Number(user?.total_deposited || 0) < tierTarget
			? Number(user?.total_deposited || 0)
			: Math.min(tierTarget, Math.max(0, Number(data?.tier_retention?.cycle_activity || 0)))
		: tierTarget;
	const tierRemaining = nextTier ? Math.max(0, tierTarget - tierEffectiveAmt) : 0;
	const tierProgress = nextTier
		? Math.min(100, Math.max(0, Math.round((tierEffectiveAmt / tierTarget) * 100)))
		: 100;

	const announcements = useMemo(() => data?.announcements || [], [data?.announcements]);
	const bonusPromo = data?.bank?.bonus_promo || null;
	const hasDepositPromo = Boolean(bonusPromo && bonusPromo.effective_percent > 0);
	const totalWeeklySpent = useMemo(
		() => (data?.chart?.spent || []).reduce((acc, v) => acc + Number(v || 0), 0),
		[data?.chart?.spent],
	);

	const bulletinItems = useMemo<IBulletinEntry[]>(() => {
		const list: IBulletinEntry[] = [];

		announcements
			.filter((a) => Number(a.show_on_home ?? 1) === 1)
			.forEach((a) => {
				const isPromo = a.category === 'promo';
				const isSystem = a.category === 'system' || a.level === 'danger';
				list.push({
					key: `ann-${a.id}`,
					kind: isPromo ? 'promo' : isSystem ? 'system' : 'service',
					badge:
						a.badge_text ||
						(isPromo ? 'Khuyến mãi' : isSystem ? 'Lưu ý hệ thống' : 'Dịch vụ mới'),
					dotColor: isPromo ? '#f59e0b' : isSystem ? '#d92d20' : '#0e7490',
					badgeCls: isPromo
						? 'bg-l10-warning text-warning'
						: isSystem
						? 'bg-l10-danger text-danger'
						: 'bg-l10-info text-info',
					title: a.title,
					content: a.content,
					createdAt: a.updated_at || a.created_at,
					promoCode: a.promo_code || undefined,
					ctaLabel: a.cta_label || undefined,
					ctaUrl: a.cta_url || undefined,
					isPinned: Boolean(a.is_pinned),
				});
			});

		if (modules.updates) {
			serviceUpdates.forEach((u) => {
				const isDown = u.change_type === 'price_down';
				const isDisabled = u.change_type === 'disabled';
				const changeDesc = u.new_value
					? `${u.old_value ? `${u.old_value} → ` : ''}${u.new_value}${
							u.note ? ` • ${u.note}` : ''
					  }`
					: u.note || 'Đã cập nhật thông số vận hành Server.';
				list.push({
					key: `upd-${u.id}`,
					kind: 'update',
					badge: isDown
						? 'Giảm giá'
						: u.change_type === 'new'
						? 'Server mới'
						: isDisabled
						? 'Bảo trì'
						: 'Cập nhật giá',
					dotColor: isDown ? '#059669' : isDisabled ? '#d92d20' : '#0284c7',
					badgeCls: isDown
						? 'bg-l10-success text-success'
						: isDisabled
						? 'bg-l10-danger text-danger'
						: 'bg-l10-primary text-primary',
					title: u.service_name,
					content: changeDesc,
					createdAt: u.created_at,
					ctaLabel: 'Xem nhật ký',
					ctaUrl: '/updates',
				});
			});
		}

		return list;
	}, [announcements, modules.updates, serviceUpdates]);

	const filteredBulletin = useMemo(() => {
		if (bulletinTab === 'promo') {
			return bulletinItems.filter((item) => item.kind !== 'update');
		}
		if (bulletinTab === 'updates') {
			return bulletinItems.filter((item) => item.kind === 'update');
		}
		return bulletinItems;
	}, [bulletinItems, bulletinTab]);

	const popupCount = useMemo(
		() =>
			announcements.filter((a) => Number(a.show_popup ?? 1) === 1).length +
			(hasDepositPromo ? 1 : 0),
		[announcements, hasDepositPromo],
	);

	const lbUnit = leaderboard?.category_meta?.unit || 'đ';
	const lbTop1Tier = leaderboard?.category_meta?.tiers?.[0] || null;
	const lbRankings = leaderboard?.rankings || [];

	return (
		<PageWrapper title='Trang chủ hệ thống'>
			<SubHeader>
				<SubHeaderLeft>
					<div className='d-flex align-items-center gap-2' data-tour='s88-welcome'>
						<Icon icon='SpaceDashboard' size='2x' color='primary' />
						<div className='lh-sm'>
							<div className='fw-bold fs-5'>
								Xin chào, {user?.full_name || user?.username}!
							</div>
							<div className='small text-muted'>
								Cấp bậc:{' '}
								<strong className='text-primary'>{user?.tier_label}</strong> (Chiết
								khấu {user?.tier_discount || 0}%)
							</div>
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					{popupCount > 0 && (
						<Button
							color='light'
							icon='Notifications'
							className='border fw-semibold s88-subheader-btn'
							title='Xem lại thông báo khuyến mãi'
							onClick={() => setPromoModalOpen(true)}>
							<span className='s88-bell-count ms-1'>{popupCount}</span>
						</Button>
					)}
					{modules.leaderboard && (
						<Button
							color='light'
							icon='EmojiEvents'
							className='border fw-semibold s88-subheader-btn'
							onClick={() => navigate('/leaderboard')}>
							Bảng xếp hạng
						</Button>
					)}
					<span data-tour='s88-btn-deposit'>
						<Button
							color='primary'
							icon='QrCode2'
							className='fw-semibold s88-subheader-btn'
							onClick={() => navigate('/deposit')}>
							Nạp tiền
						</Button>
					</span>
					<Button
						color='light'
						icon='ReceiptLong'
						className='border fw-semibold s88-subheader-btn'
						onClick={() => navigate('/orders')}>
						Lịch sử đơn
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
						 * 1. UPGRADED BALANCED 4 KPI STAT CARDS
						 * ============================================================ */}
						<div className='row g-3 mb-4'>
							{/* KPI 1: Available Balance */}
							<div className='col-6 col-xl-3'>
								<div
									role='presentation'
									className='s88-stat-card cursor-pointer'
									onClick={() => navigate('/deposit')}>
									<div className='d-flex align-items-start justify-content-between gap-2'>
										<div className='min-w-0'>
											<div
												className='text-muted fw-semibold mb-1'
												style={{ fontSize: '0.78rem' }}>
												Số dư khả dụng
											</div>
											<div className='s88-stat-value text-primary text-truncate'>
												{formatVnd(user?.balance)}
											</div>
										</div>
										<div className='s88-stat-icon is-crimson d-none d-sm-inline-flex'>
											<Icon icon='AccountBalanceWallet' size='lg' />
										</div>
									</div>
									<div className='s88-stat-foot'>
										<span className='text-muted text-truncate'>
											Ví chính S88
										</span>
										<span className='s88-stat-pill is-action flex-shrink-0'>
											Nạp VietQR / USDT →
										</span>
									</div>
								</div>
							</div>

							{/* KPI 2: Total Deposited */}
							<div className='col-6 col-xl-3'>
								<div className='s88-stat-card'>
									<div className='d-flex align-items-start justify-content-between gap-2'>
										<div className='min-w-0'>
											<div
												className='text-muted fw-semibold mb-1'
												style={{ fontSize: '0.78rem' }}>
												Tổng tiền đã nạp
											</div>
											<div className='s88-stat-value text-success text-truncate'>
												{formatVnd(user?.total_deposited)}
											</div>
										</div>
										<div className='s88-stat-icon is-emerald d-none d-sm-inline-flex'>
											<Icon icon='Payments' size='lg' />
										</div>
									</div>
									<div className='s88-stat-foot'>
										<span className='text-muted text-truncate'>
											Hạng hiện tại
										</span>
										<span className='s88-stat-pill is-emerald flex-shrink-0'>
											{user?.tier_label || 'Thành viên'}
										</span>
									</div>
								</div>
							</div>

							{/* KPI 3: Total Spent */}
							<div className='col-6 col-xl-3'>
								<div className='s88-stat-card'>
									<div className='d-flex align-items-start justify-content-between gap-2'>
										<div className='min-w-0'>
											<div
												className='text-muted fw-semibold mb-1'
												style={{ fontSize: '0.78rem' }}>
												Tổng đã chi tiêu
											</div>
											<div className='s88-stat-value text-truncate'>
												{formatVnd(user?.total_spent)}
											</div>
										</div>
										<div className='s88-stat-icon is-teal d-none d-sm-inline-flex'>
											<Icon icon='TrendingUp' size='lg' />
										</div>
									</div>
									<div className='s88-stat-foot'>
										<span className='text-muted text-truncate'>
											Ưu đãi tự động
										</span>
										<span className='s88-stat-pill is-teal flex-shrink-0'>
											Giảm {user?.tier_discount || 0}%
										</span>
									</div>
								</div>
							</div>

							{/* KPI 4: Total Orders */}
							<div className='col-6 col-xl-3'>
								<div className='s88-stat-card'>
									<div className='d-flex align-items-start justify-content-between gap-2'>
										<div className='min-w-0'>
											<div
												className='text-muted fw-semibold mb-1'
												style={{ fontSize: '0.78rem' }}>
												Đơn hàng của bạn
											</div>
											<div className='s88-stat-value'>
												{formatNumber(data?.order_stats.total_orders || 0)}
											</div>
										</div>
										<div className='s88-stat-icon is-slate d-none d-sm-inline-flex'>
											<Icon icon='ReceiptLong' size='lg' />
										</div>
									</div>
									<div className='s88-stat-foot'>
										<span className='text-info fw-semibold text-truncate'>
											● {data?.order_stats.active_orders || 0} đang chạy
										</span>
										<span className='text-success fw-semibold flex-shrink-0'>
											{data?.order_stats.completed_orders || 0} xong
										</span>
									</div>
								</div>
							</div>
						</div>

						{/* ============================================================
						 * 2. MAIN WORKSPACE:
						 *    LEFT (8 cols): Bảng Tin + Đơn hàng gần đây (thu gọn vừa mắt)
						 *    RIGHT (4 cols): Mini Đua Top (đồng màu, trên Điểm danh!) + Tiện ích
						 * ============================================================ */}
						<div className='row g-4 align-items-start'>
							{/* Left Column (8 cols): Bulletin Board + Compact Recent Orders */}
							<div className='col-xl-8 d-flex flex-column gap-4'>
								{/* Bulletin Board */}
								<Card className='mb-0 s88-bulletin-card'>
									<CardHeader borderSize={1} className='py-3'>
										<CardLabel icon='Campaign' iconColor='primary'>
											<CardTitle>Bảng tin Khuyến mãi &amp; Dịch vụ</CardTitle>
										</CardLabel>
										<CardActions>
											<div className='d-flex align-items-center gap-1 flex-wrap'>
												{(
													[
														{ key: 'promo', label: 'Khuyến mãi' },
														{ key: 'updates', label: 'Biến động giá' },
														{ key: 'all', label: 'Tất cả' },
													] as const
												).map((tab) => (
													<button
														key={tab.key}
														type='button'
														onClick={() => setBulletinTab(tab.key)}
														className={`s88-server-filter-chip ${
															bulletinTab === tab.key
																? 'is-active'
																: ''
														}`}>
														{tab.label}
													</button>
												))}
											</div>
										</CardActions>
									</CardHeader>
									<CardBody className='p-0'>
										{hasDepositPromo && bonusPromo && (
											<div className='px-3 px-sm-4 py-3 bg-l10-success border-bottom d-flex flex-wrap justify-content-between align-items-center gap-2'>
												<div className='d-flex align-items-center gap-2'>
													<Icon
														icon='LocalOffer'
														color='success'
														size='lg'
													/>
													<div>
														<div className='fw-bold text-success small'>
															🎁{' '}
															{bonusPromo.label ||
																`Khuyến mãi nạp VietQR +${bonusPromo.effective_percent}%`}
														</div>
														<div className='small text-muted'>
															Tự động cộng thêm{' '}
															<strong>
																+{bonusPromo.effective_percent}%
															</strong>{' '}
															khi nạp tiền
															{bonusPromo.end_at
																? ` • Đến ${formatDateTime(
																		bonusPromo.end_at,
																  )}`
																: ''}
														</div>
													</div>
												</div>
												<Button
													size='sm'
													color='success'
													onClick={() => navigate('/deposit')}>
													Nạp nhận ưu đãi →
												</Button>
											</div>
										)}

										<div
											className='s88-bulletin-feed s88-slim-scroll px-2 px-sm-3 py-2'
											style={{ maxHeight: 370, overflowY: 'auto' }}>
											{filteredBulletin.length === 0 ? (
												<div className='text-center py-5 text-muted small'>
													Hiện chưa có bản tin nào trong mục này.
												</div>
											) : (
												filteredBulletin.map((item) => (
													<div
														key={item.key}
														className='s88-bulletin-item'>
														<span
															className='s88-bulletin-dot'
															style={{
																backgroundColor: item.dotColor,
															}}
														/>
														<div className='d-flex flex-wrap align-items-center justify-content-between gap-2 mb-1'>
															<div className='d-flex align-items-center gap-2 flex-wrap'>
																<span
																	className={`badge ${item.badgeCls} fw-bold`}
																	style={{ fontSize: '0.72rem' }}>
																	{item.badge}
																</span>
																{item.isPinned && (
																	<span
																		className='badge bg-l10-danger text-danger'
																		style={{
																			fontSize: '0.7rem',
																		}}>
																		Ghim
																	</span>
																)}
															</div>
															<span
																className='text-muted text-nowrap'
																style={{ fontSize: '0.75rem' }}>
																{formatDateTime(item.createdAt)}
															</span>
														</div>

														<div className='fw-bold mb-1'>
															{item.title}
														</div>
														<div
															className='small text-muted'
															style={{
																whiteSpace: 'pre-line',
																lineHeight: 1.55,
															}}>
															{item.content}
														</div>

														{(item.promoCode || item.ctaUrl) && (
															<div className='d-flex flex-wrap align-items-center gap-3 mt-2'>
																{item.promoCode && (
																	<button
																		type='button'
																		className='s88-voucher-pill'
																		onClick={() =>
																			handleCopyCode(
																				item.promoCode ||
																					'',
																			)
																		}>
																		<span>
																			Mã: {item.promoCode}
																		</span>
																		<Icon
																			icon='ContentCopy'
																			size='sm'
																		/>
																	</button>
																)}
																{item.ctaUrl && (
																	<button
																		type='button'
																		className='btn btn-link btn-sm p-0 fw-semibold text-primary text-decoration-none'
																		onClick={() =>
																			openCta(
																				item.ctaUrl ||
																					'/new-order',
																			)
																		}>
																		{item.ctaLabel ||
																			'Xem chi tiết'}{' '}
																		→
																	</button>
																)}
															</div>
														)}
													</div>
												))
											)}
										</div>
									</CardBody>
								</Card>

								{/* Compact Scrollable Recent Orders Card (All 3 pills matched identically!) */}
								<Card className='mb-0'>
									<CardHeader borderSize={1} className='py-2 px-3'>
										<CardLabel icon='ReceiptLong' iconColor='primary'>
											<CardTitle className='fs-6'>Đơn hàng gần đây</CardTitle>
										</CardLabel>
										<CardActions>
											<div className='d-flex align-items-center gap-1 flex-wrap'>
												<button
													type='button'
													onClick={() => setOrdersFeedTab('mine')}
													className={`s88-server-filter-chip ${
														ordersFeedTab === 'mine' ? 'is-active' : ''
													}`}>
													Đơn của tôi
												</button>
												<button
													type='button'
													onClick={() => setOrdersFeedTab('system')}
													className={`s88-server-filter-chip ${
														ordersFeedTab === 'system'
															? 'is-active'
															: ''
													}`}>
													Toàn hệ thống
												</button>
												<button
													type='button'
													onClick={() => navigate('/orders')}
													className='s88-server-filter-chip is-accent'>
													Tất cả →
												</button>
											</div>
										</CardActions>
									</CardHeader>
									<CardBody className='p-2 p-sm-3'>
										{ordersFeedTab === 'mine' ? (
											<>
												<div
													className='table-responsive d-none d-md-block s88-slim-scroll'
													style={{ maxHeight: 285, overflowY: 'auto' }}>
													<table className='table table-modern table-sm table-hover align-middle mb-0 s88-sticky-table'>
														<thead>
															<tr>
																<th>Mã đơn</th>
																<th>Dịch vụ</th>
																<th>SL</th>
																<th>Thành tiền</th>
																<th>Trạng thái</th>
																<th>Thời gian</th>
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
																				navigate(
																					'/new-order',
																				)
																			}>
																			Tạo đơn ngay!
																		</Button>
																	</td>
																</tr>
															) : (
																data.recent_orders.map((o) => {
																	const sm = getOrderStatusMeta(
																		o.status,
																	);
																	return (
																		<tr key={o.id}>
																			<td className='fw-bold small'>
																				#{o.id}
																			</td>
																			<td>
																				<div className='d-flex align-items-center gap-2'>
																					<BrandLogo
																						brand={
																							o.platform
																						}
																						size={20}
																					/>
																					<span
																						className='fw-semibold small text-truncate'
																						style={{
																							maxWidth: 230,
																						}}>
																						{formatServiceDisplayName(
																							o.service_name,
																						)}
																					</span>
																				</div>
																			</td>
																			<td className='small fw-semibold'>
																				{formatNumber(
																					o.quantity,
																				)}
																			</td>
																			<td className='small fw-bold text-primary'>
																				{formatVnd(
																					o.charge,
																				)}
																			</td>
																			<td>
																				<span
																					className={`badge bg-l10-${sm.color} text-${sm.color} px-2 py-1`}>
																					{sm.label}
																				</span>
																			</td>
																			<td
																				className='text-muted text-nowrap'
																				style={{
																					fontSize:
																						'0.74rem',
																				}}>
																				{formatDateTime(
																					o.created_at,
																				)}
																			</td>
																		</tr>
																	);
																})
															)}
														</tbody>
													</table>
												</div>

												<div
													className='d-md-none d-flex flex-column gap-2 s88-slim-scroll'
													style={{ maxHeight: 285, overflowY: 'auto' }}>
													{!data?.recent_orders ||
													data.recent_orders.length === 0 ? (
														<div className='text-center py-3 text-muted small'>
															Bạn chưa có đơn hàng nào.
														</div>
													) : (
														data.recent_orders.map((o) => {
															const sm = getOrderStatusMeta(o.status);
															return (
																<div
																	key={o.id}
																	className='p-2 px-3 rounded-3 border d-flex justify-content-between align-items-center gap-2'>
																	<div className='min-w-0'>
																		<div className='d-flex align-items-center gap-2 small fw-semibold'>
																			<BrandLogo
																				brand={o.platform}
																				size={18}
																			/>
																			<span className='text-truncate'>
																				#{o.id} •{' '}
																				{formatServiceDisplayName(
																					o.service_name,
																				)}
																			</span>
																		</div>
																		<div
																			className='text-muted'
																			style={{
																				fontSize: '0.73rem',
																			}}>
																			SL:{' '}
																			{formatNumber(
																				o.quantity,
																			)}{' '}
																			•{' '}
																			<strong className='text-primary'>
																				{formatVnd(
																					o.charge,
																				)}
																			</strong>
																		</div>
																	</div>
																	<span
																		className={`badge bg-l10-${sm.color} text-${sm.color} flex-shrink-0`}>
																		{sm.label}
																	</span>
																</div>
															);
														})
													)}
												</div>
											</>
										) : (
											/* Live Masked System-Wide Orders Feed (All Users) */
											<div
												className='table-responsive s88-slim-scroll'
												style={{ maxHeight: 285, overflowY: 'auto' }}>
												<table className='table table-modern table-sm table-hover align-middle mb-0 s88-sticky-table'>
													<thead>
														<tr>
															<th>Thành viên</th>
															<th>Dịch vụ</th>
															<th>SL</th>
															<th>Giá trị</th>
															<th>Trạng thái</th>
															<th>Thời gian</th>
														</tr>
													</thead>
													<tbody>
														{!data?.system_recent_orders ||
														data.system_recent_orders.length === 0 ? (
															<tr>
																<td
																	colSpan={6}
																	className='text-center py-4 text-muted small'>
																	Chưa có hoạt động đơn hàng trên
																	hệ thống.
																</td>
															</tr>
														) : (
															data.system_recent_orders.map((o) => {
																const sm = getOrderStatusMeta(
																	o.status,
																);
																return (
																	<tr key={`sys-${o.id}`}>
																		<td className='fw-bold small text-nowrap'>
																			{o.buyer_masked}
																		</td>
																		<td>
																			<div className='d-flex align-items-center gap-2'>
																				<BrandLogo
																					brand={
																						o.platform
																					}
																					size={20}
																				/>
																				<span
																					className='fw-semibold small text-truncate'
																					style={{
																						maxWidth: 215,
																					}}>
																					{formatServiceDisplayName(
																						o.service_name,
																					)}
																				</span>
																			</div>
																		</td>
																		<td className='small fw-semibold'>
																			{formatNumber(
																				o.quantity,
																			)}
																		</td>
																		<td className='small fw-bold text-primary text-nowrap'>
																			{formatVnd(o.charge)}
																		</td>
																		<td>
																			<span
																				className={`badge bg-l10-${sm.color} text-${sm.color} px-2 py-1`}>
																				{sm.label}
																			</span>
																		</td>
																		<td
																			className='text-muted text-nowrap'
																			style={{
																				fontSize: '0.74rem',
																			}}>
																			{formatDateTime(
																				o.created_at,
																			)}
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

							{/* Right Column (4 cols): Check-in + 4 Shortcuts ABOVE Mini Leaderboard! */}
							<div className='col-xl-4 d-flex flex-column gap-3'>
								{/* 1. Upgraded Compact Weekly Check-in Card (plain "Đã nhận" text) */}
								{checkin?.enabled && (
									<div className='s88-checkin-card'>
										<div className='d-flex align-items-center justify-content-between gap-2'>
											<div className='d-flex align-items-center gap-2 min-w-0'>
												<div className='s88-stat-icon is-amber'>
													<Icon icon='CardGiftcard' size='lg' />
												</div>
												<div className='min-w-0'>
													<div className='d-flex align-items-center gap-2 flex-wrap'>
														<span className='fw-bold small text-truncate'>
															Điểm danh hàng ngày
														</span>
														<span
															className='badge bg-l10-warning text-warning fw-bold'
															style={{ fontSize: '0.68rem' }}>
															{checkin.current_streak}/7 ngày
														</span>
													</div>
													<div className='d-flex align-items-center gap-2 mt-1'>
														<div
															className='s88-streak-dots'
															title={`Đã điểm danh ${checkin.current_streak}/7 ngày tuần này (T2 – CN)`}>
															{(checkin.week_days &&
															checkin.week_days.length === 7
																? checkin.week_days
																: [
																		'T2',
																		'T3',
																		'T4',
																		'T5',
																		'T6',
																		'T7',
																		'CN',
																  ].map((lbl, idx) => ({
																		day_number: idx + 1,
																		label: lbl,
																		full_label: lbl,
																		date: '',
																		short_date: '',
																		reward:
																			checkin.rewards[idx] ||
																			200,
																		checked:
																			idx + 1 <=
																			checkin.current_streak,
																		is_today:
																			!checkin.checked_today &&
																			idx + 1 ===
																				checkin.next_day,
																		is_past: false,
																		is_future: false,
																  }))
															).map((d) => (
																<span
																	key={d.day_number}
																	title={`${d.label}${
																		d.short_date
																			? ` (${d.short_date})`
																			: ''
																	}: ${
																		d.checked
																			? `Đã nhận +${d.reward}đ`
																			: d.is_today
																			? `Hôm nay +${d.reward}đ`
																			: d.is_past
																			? 'Đã qua'
																			: `+${d.reward}đ`
																	}`}
																	className={`s88-streak-dot ${
																		d.checked
																			? 'is-done'
																			: d.is_today
																			? 'is-today'
																			: ''
																	}`}
																/>
															))}
														</div>
														<button
															type='button'
															className='btn btn-link p-0 text-muted text-decoration-none fw-medium'
															style={{ fontSize: '0.72rem' }}
															onClick={() =>
																setShowCheckinDays((v) => !v)
															}>
															{showCheckinDays ? 'Ẩn ▴' : 'T2–CN ▾'}
														</button>
													</div>
												</div>
											</div>
											<Button
												size='sm'
												color={
													checkin.checked_today ? 'success' : 'primary'
												}
												isLight={checkin.checked_today}
												className='fw-semibold flex-shrink-0 px-3'
												isDisable={checkin.checked_today || claimingCheckin}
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
											<>
												<div className='s88-checkin-grid'>
													{(checkin.week_days &&
													checkin.week_days.length === 7
														? checkin.week_days
														: [
																'T2',
																'T3',
																'T4',
																'T5',
																'T6',
																'T7',
																'CN',
														  ].map((lbl, idx) => ({
																day_number: idx + 1,
																label: lbl,
																full_label: lbl,
																date: '',
																short_date: '',
																reward: checkin.rewards[idx] || 200,
																checked:
																	idx + 1 <=
																	checkin.current_streak,
																is_today:
																	!checkin.checked_today &&
																	idx + 1 === checkin.next_day,
																is_past: false,
																is_future: false,
														  }))
													).map((d) => {
														const canClaim = d.is_today && !d.checked;
														const stateCls = d.checked
															? d.is_today
																? 'is-done is-today-done'
																: 'is-done'
															: canClaim
															? 'is-today'
															: d.is_past
															? 'is-missed'
															: 'is-upcoming';
														return (
															<button
																key={d.day_number}
																type='button'
																disabled={
																	!canClaim || claimingCheckin
																}
																onClick={
																	canClaim
																		? handleDailyCheckin
																		: undefined
																}
																title={
																	d.checked
																		? `${d.full_label}${
																				d.short_date
																					? ` (${d.short_date})`
																					: ''
																		  }: Đã nhận +${d.reward}đ`
																		: canClaim
																		? `Hôm nay (${d.full_label}) - Bấm để nhận ngay +${d.reward}đ`
																		: d.is_past
																		? `${d.full_label}${
																				d.short_date
																					? ` (${d.short_date})`
																					: ''
																		  }: Đã qua - chưa điểm danh`
																		: `${d.full_label}${
																				d.short_date
																					? ` (${d.short_date})`
																					: ''
																		  }: +${d.reward}đ`
																}
																className={`s88-checkin-day ${stateCls}`}>
																<span className='s88-checkin-day-label'>
																	{d.label}
																</span>
																<span className='s88-checkin-day-badge'>
																	{d.checked ? (
																		<svg
																			width='10'
																			height='10'
																			viewBox='0 0 12 12'
																			fill='none'
																			aria-hidden='true'>
																			<path
																				d='M2.2 6.3L4.8 8.9L9.8 3.4'
																				stroke='currentColor'
																				strokeWidth='2'
																				strokeLinecap='round'
																				strokeLinejoin='round'
																			/>
																		</svg>
																	) : canClaim ? (
																		'★'
																	) : d.is_past ? (
																		'–'
																	) : (
																		'+'
																	)}
																</span>
																<span className='s88-checkin-day-amt'>
																	+{d.reward}đ
																</span>
															</button>
														);
													})}
												</div>
												<div
													className='text-muted text-center mt-2'
													style={{ fontSize: '0.7rem' }}>
													Lịch T2 – CN tự động làm mới vào 00:00 Thứ 2
													hàng tuần
												</div>
											</>
										)}
									</div>
								)}

								{/* 2. Harmonized 2x2 Quick Shortcuts */}
								<div className='row g-2'>
									{[
										{
											title: 'Dịch vụ MXH',
											icon: 'AddShoppingCart' as const,
											tone: 'is-crimson',
											path: '/new-order',
											tourKey: 's88-tile-order',
											show: true,
										},
										{
											title: 'Kho Tài Nguyên',
											icon: 'Inventory2' as const,
											tone: 'is-teal',
											path: '/resources',
											tourKey: 's88-tile-resources',
											show: modules.resources,
										},
										{
											title: 'Phần mềm & AI',
											icon: 'Memory' as const,
											tone: 'is-amber',
											path: '/software',
											tourKey: 's88-tile-deposit',
											show: modules.resources,
										},
										{
											title: 'Hỗ trợ & Refill',
											icon: 'SupportAgent' as const,
											tone: 'is-slate',
											path: '/tickets',
											tourKey: 's88-tile-support',
											show: true,
										},
									]
										.filter((q) => q.show)
										.map((q) => (
											<div
												className='col-6'
												key={q.path}
												data-tour={q.tourKey}>
												<button
													type='button'
													className='s88-shortcut-mini'
													onClick={() => navigate(q.path)}>
													<span
														className={`s88-shortcut-icon s88-stat-icon ${q.tone}`}>
														<Icon icon={q.icon} size='md' />
													</span>
													<span className='fw-semibold small text-truncate'>
														{q.title}
													</span>
												</button>
											</div>
										))}
								</div>

								{/* 3. Theme-Harmonized Scrollable Mini Đua Top Card (Matching Pills!) */}
								{modules.leaderboard && leaderboard?.config?.enabled && (
									<Card className='mb-0'>
										<CardBody className='p-3'>
											<div className='d-flex justify-content-between align-items-center mb-2'>
												<span className='fw-bold small d-flex align-items-center gap-1'>
													<Icon
														icon='EmojiEvents'
														color='warning'
														size='sm'
													/>
													Đua Top Tháng{' '}
													{leaderboard.month_key.split('-')[1]}
													<span
														className='text-muted fw-normal'
														style={{ fontSize: '0.72rem' }}>
														• Top 10
													</span>
												</span>
												<button
													type='button'
													className='s88-server-filter-chip is-accent'
													style={{
														fontSize: '0.72rem',
														padding: '0.18rem 0.55rem',
													}}
													onClick={() => navigate('/leaderboard')}>
													Xem BXH →
												</button>
											</div>

											<div className='d-flex gap-1 mb-2 flex-wrap'>
												{(
													[
														{ key: 'smm', label: 'Dịch vụ MXH' },
														{ key: 'resource', label: 'Tài nguyên' },
														{ key: 'ai', label: 'Phần mềm & AI' },
													] as const
												).map((c) => (
													<button
														key={c.key}
														type='button'
														onClick={() => setLbCat(c.key)}
														className={`s88-server-filter-chip ${
															lbCat === c.key ? 'is-active' : ''
														}`}
														style={{
															fontSize: '0.72rem',
															padding: '0.18rem 0.55rem',
														}}>
														{c.label}
													</button>
												))}
											</div>

											{lbLoading ? (
												<div className='text-center py-3'>
													<Spinner color='primary' isSmall />
												</div>
											) : lbRankings.length === 0 ? (
												<div className='small text-muted py-2'>
													Chưa có thành viên trên bảng xếp hạng tháng này.
												</div>
											) : (
												<div
													className='d-flex flex-column gap-1 s88-slim-scroll pe-1'
													style={{ maxHeight: 270, overflowY: 'auto' }}>
													{lbRankings.slice(0, 10).map((r) => (
														<div
															key={r.rank}
															className={`s88-mini-top-row ${
																r.rank === 1
																	? 'is-top1'
																	: r.rank === 2
																	? 'is-top2'
																	: r.rank === 3
																	? 'is-top3'
																	: ''
															}`}>
															<div className='d-flex align-items-center gap-2 min-w-0'>
																<span
																	className='fw-bold flex-shrink-0 text-center'
																	style={{
																		width: 24,
																		fontSize: '0.82rem',
																	}}>
																	{r.rank === 1
																		? '👑'
																		: r.rank === 2
																		? '🥈'
																		: r.rank === 3
																		? '🥉'
																		: `#${r.rank}`}
																</span>
																<div className='min-w-0 lh-sm'>
																	<div className='fw-semibold small text-truncate'>
																		{r.display_name}
																	</div>
																	{r.rank <= 3 && r.gift_item && (
																		<div
																			className='text-muted text-truncate'
																			style={{
																				fontSize: '0.68rem',
																			}}>
																			+
																			{formatVnd(
																				r.projected_reward,
																			)}{' '}
																			• {r.gift_item}
																		</div>
																	)}
																</div>
															</div>
															<span className='fw-bold small text-primary flex-shrink-0'>
																{formatMetric(
																	r.metric_value,
																	lbUnit,
																)}
															</span>
														</div>
													))}
												</div>
											)}

											{lbTop1Tier && (
												<div
													className='mt-2 pt-2 border-top d-flex justify-content-between align-items-center text-muted'
													style={{ fontSize: '0.73rem' }}>
													<span className='text-truncate'>
														🎁 Top 1:{' '}
														<strong className='text-success'>
															+{formatVnd(lbTop1Tier.reward)}
														</strong>
														{lbTop1Tier.gift_item
															? ` + ${lbTop1Tier.gift_item}`
															: ''}
													</span>
												</div>
											)}
										</CardBody>
									</Card>
								)}

								{/* 4. Compact Tier Progress */}
								<Card className='mb-0'>
									<CardBody className='p-3'>
										<div className='d-flex justify-content-between align-items-center mb-2'>
											<span className='fw-bold small d-flex align-items-center gap-1'>
												<Icon icon='Star' color='warning' size='sm' />
												Cấp bậc: {user?.tier_label}
											</span>
											{nextTier ? (
												<span
													className='badge bg-l10-primary text-primary'
													style={{ fontSize: '0.72rem' }}>
													{tierProgress}% → {nextTier.label}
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
													{formatVnd(tierRemaining)}
												</strong>{' '}
												để giảm <strong>{nextTier.discountPercent}%</strong>{' '}
												mọi dịch vụ.
											</div>
										)}
									</CardBody>
								</Card>

								{/* 5. Mini 7-Day Spending Chart */}
								<Card className='mb-0'>
									<CardBody className='p-3 pb-2'>
										<div className='d-flex justify-content-between align-items-center mb-1'>
											<span className='fw-bold small d-flex align-items-center gap-1'>
												<Icon icon='TrendingUp' color='primary' size='sm' />
												Chi tiêu 7 ngày
											</span>
											<span className='small fw-bold text-primary'>
												{formatVnd(totalWeeklySpent)}
											</span>
										</div>
										<Chart
											type='area'
											height={118}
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
												theme: { mode: darkModeStatus ? 'dark' : 'light' },
												stroke: { curve: 'smooth', width: 2 },
												dataLabels: { enabled: false },
												grid: {
													borderColor: darkModeStatus
														? 'rgba(255,255,255,0.06)'
														: '#f1f5f9',
													strokeDashArray: 3,
													padding: {
														top: 0,
														right: 4,
														bottom: 0,
														left: 4,
													},
												},
												xaxis: {
													categories: data?.chart.categories || [],
													labels: { style: { fontSize: '10px' } },
													axisBorder: { show: false },
													axisTicks: { show: false },
												},
												yaxis: { show: false },
												fill: {
													type: 'gradient',
													gradient: {
														opacityFrom: 0.28,
														opacityTo: 0.02,
													},
												},
												tooltip: {
													y: {
														formatter: (val: number) =>
															`${Math.round(val).toLocaleString(
																'vi-VN',
															)} đ`,
													},
												},
											}}
										/>
									</CardBody>
								</Card>
							</div>
						</div>
					</>
				)}
			</Page>

			{/* Petite Elastic-Spring Login Promo Modal */}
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
