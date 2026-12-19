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
	ILeaderboardResponse,
	IServiceUpdate,
	ISmmOrder,
	ISmmUser,
	ITierInfo,
	TLeaderboardCategory,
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

const getInitials = (name: string) => {
	const clean = String(name || '')
		.replace(/^@/, '')
		.replace(/\*/g, '')
		.trim();
	return (clean.slice(0, 2) || 'S8').toUpperCase();
};

const UserDashboardPage = () => {
	const { currentUser, setCurrentUser } = useContext(AuthContext);
	const { modules, smmGroups } = useContext(SiteConfigContext);
	const { darkModeStatus } = useDarkMode();
	const navigate = useNavigate();

	const [data, setData] = useState<IWalletSummary | null>(null);
	const [checkin, setCheckin] = useState<ICheckinStatus | null>(null);
	const [lbCat, setLbCat] = useState<TLeaderboardCategory>('spend');
	const [leaderboard, setLeaderboard] = useState<ILeaderboardResponse | null>(null);
	const [lbLoading, setLbLoading] = useState<boolean>(false);
	const [serviceUpdates, setServiceUpdates] = useState<IServiceUpdate[]>([]);
	const [claimingCheckin, setClaimingCheckin] = useState<boolean>(false);
	const [loading, setLoading] = useState<boolean>(true);

	const [promoModalOpen, setPromoModalOpen] = useState<boolean>(false);
	const [bulletinTab, setBulletinTab] = useState<'all' | 'promo' | 'updates'>('all');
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
				`/api/growth/leaderboard?category=${cat}`,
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
	const nextTier = data?.next_tier;
	const tierProgress = nextTier
		? Math.min(100, Math.round(((user?.total_deposited || 0) / nextTier.minDeposit) * 100))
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
	const lbTiers = leaderboard?.category_meta?.tiers || [];
	const lbRankings = leaderboard?.rankings || [];
	const lbPodium = [
		{
			rankNum: 2 as const,
			entry: lbRankings[1] || null,
			tier: lbTiers.find((t) => 2 >= t.rank_from && 2 <= t.rank_to) || null,
			variant: 'silver' as const,
			colCls: 'col-sm-4 order-2 order-sm-1',
		},
		{
			rankNum: 1 as const,
			entry: lbRankings[0] || null,
			tier: lbTiers.find((t) => 1 >= t.rank_from && 1 <= t.rank_to) || null,
			variant: 'gold' as const,
			colCls: 'col-sm-4 order-1 order-sm-2 s88-podium-col-gold',
		},
		{
			rankNum: 3 as const,
			entry: lbRankings[2] || null,
			tier: lbTiers.find((t) => 3 >= t.rank_from && 3 <= t.rank_to) || null,
			variant: 'bronze' as const,
			colCls: 'col-sm-4 order-3 order-sm-3',
		},
	];

	return (
		<PageWrapper title='Trang chủ hệ thống'>
			<SubHeader>
				<SubHeaderLeft>
					<div className='d-flex align-items-center gap-2' data-tour='s88-welcome'>
						<Icon icon='Dashboard' size='2x' color='primary' />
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
							size='sm'
							color='light'
							icon='Notifications'
							className='border fw-semibold'
							title='Xem lại thông báo khuyến mãi'
							onClick={() => setPromoModalOpen(true)}>
							<span className='badge bg-danger text-white rounded-pill ms-1'>
								{popupCount}
							</span>
						</Button>
					)}
					<Button
						color='light'
						icon='QrCode2'
						className='border fw-semibold'
						onClick={() => navigate('/deposit')}>
						Nạp tiền
					</Button>
					<Button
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
						 * 1. BALANCED 4 KPI CARDS
						 * ============================================================ */}
						<div className='row g-3 mb-4'>
							<div className='col-6 col-xl-3'>
								<Card stretch className='mb-0 s88-kpi-card'>
									<CardBody className='p-3 d-flex align-items-center justify-content-between gap-2'>
										<div className='min-w-0'>
											<div className='text-muted small fw-semibold mb-1'>
												Số dư khả dụng
											</div>
											<div className='h4 fw-bold text-primary mb-1 text-truncate'>
												{formatVnd(user?.balance)}
											</div>
											<button
												type='button'
												className='btn btn-link p-0 small fw-semibold text-decoration-none'
												onClick={() => navigate('/deposit')}>
												Nạp VietQR →
											</button>
										</div>
										<div className='s88-kpi-icon flex-shrink-0 d-none d-sm-flex'>
											<Icon
												icon='AccountBalanceWallet'
												size='lg'
												color='primary'
											/>
										</div>
									</CardBody>
								</Card>
							</div>

							<div className='col-6 col-xl-3'>
								<Card stretch className='mb-0 s88-kpi-card'>
									<CardBody className='p-3 d-flex align-items-center justify-content-between gap-2'>
										<div className='min-w-0'>
											<div className='text-muted small fw-semibold mb-1'>
												Tổng tiền đã nạp
											</div>
											<div className='h4 fw-bold text-success mb-1 text-truncate'>
												{formatVnd(user?.total_deposited)}
											</div>
											<div className='small text-muted text-truncate'>
												Cấp: <strong>{user?.tier_label}</strong>
											</div>
										</div>
										<div className='s88-kpi-icon flex-shrink-0 d-none d-sm-flex'>
											<Icon icon='Payments' size='lg' color='success' />
										</div>
									</CardBody>
								</Card>
							</div>

							<div className='col-6 col-xl-3'>
								<Card stretch className='mb-0 s88-kpi-card'>
									<CardBody className='p-3 d-flex align-items-center justify-content-between gap-2'>
										<div className='min-w-0'>
											<div className='text-muted small fw-semibold mb-1'>
												Tổng đã chi tiêu
											</div>
											<div className='h4 fw-bold mb-1 text-truncate'>
												{formatVnd(user?.total_spent)}
											</div>
											<div className='small text-muted text-truncate'>
												Giảm giá tự động:{' '}
												<strong>{user?.tier_discount || 0}%</strong>
											</div>
										</div>
										<div className='s88-kpi-icon flex-shrink-0 d-none d-sm-flex'>
											<Icon icon='TrendingUp' size='lg' color='info' />
										</div>
									</CardBody>
								</Card>
							</div>

							<div className='col-6 col-xl-3'>
								<Card stretch className='mb-0 s88-kpi-card'>
									<CardBody className='p-3 d-flex align-items-center justify-content-between gap-2'>
										<div className='min-w-0'>
											<div className='text-muted small fw-semibold mb-1'>
												Đơn hàng của bạn
											</div>
											<div className='h4 fw-bold mb-1'>
												{formatNumber(data?.order_stats.total_orders || 0)}
											</div>
											<div className='small text-muted text-truncate'>
												<span className='text-info fw-semibold'>
													{data?.order_stats.active_orders || 0} đang chạy
												</span>{' '}
												•{' '}
												<span className='text-success fw-semibold'>
													{data?.order_stats.completed_orders || 0} xong
												</span>
											</div>
										</div>
										<div className='s88-kpi-icon flex-shrink-0 d-none d-sm-flex'>
											<Icon icon='ReceiptLong' size='lg' color='secondary' />
										</div>
									</CardBody>
								</Card>
							</div>
						</div>

						{/* ============================================================
						 * 2. SYMMETRICAL ROW: BẢNG TIN (6 cols) + ĐƠN HÀNG GẦN ĐÂY (6 cols)
						 * ============================================================ */}
						<div className='row g-4 mb-4 align-items-stretch'>
							{/* Left (6 cols): Bulletin Board */}
							<div className='col-xl-6'>
								<Card stretch className='mb-0 s88-bulletin-card'>
									<CardHeader borderSize={1} className='py-3'>
										<CardLabel icon='Campaign' iconColor='primary'>
											<CardTitle className='fs-6'>
												Bảng tin Khuyến mãi &amp; Dịch vụ
											</CardTitle>
										</CardLabel>
										<CardActions>
											<div className='d-flex align-items-center gap-1'>
												{(
													[
														{ key: 'all', label: 'Tất cả' },
														{ key: 'promo', label: 'Khuyến mãi' },
														{ key: 'updates', label: 'Giá' },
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
											<div className='px-3 py-2 bg-l10-success border-bottom d-flex flex-wrap justify-content-between align-items-center gap-2'>
												<div className='small fw-bold text-success'>
													🎁{' '}
													{bonusPromo.label ||
														`Thưởng nạp VietQR +${bonusPromo.effective_percent}%`}
												</div>
												<button
													type='button'
													className='btn btn-sm btn-success py-0 px-2 fw-semibold'
													onClick={() => navigate('/deposit')}>
													Nạp ngay →
												</button>
											</div>
										)}

										<div
											className='s88-bulletin-feed px-2 px-sm-3 py-2'
											style={{ maxHeight: 330, overflowY: 'auto' }}>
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
															<div className='d-flex align-items-center gap-1 flex-wrap'>
																<span
																	className={`badge ${item.badgeCls} fw-bold`}
																	style={{ fontSize: '0.7rem' }}>
																	{item.badge}
																</span>
																{item.isPinned && (
																	<span
																		className='badge bg-l10-danger text-danger'
																		style={{
																			fontSize: '0.68rem',
																		}}>
																		Ghim
																	</span>
																)}
															</div>
															<span
																className='text-muted text-nowrap'
																style={{ fontSize: '0.74rem' }}>
																{
																	formatDateTime(
																		item.createdAt,
																	).split(' ')[0]
																}
															</span>
														</div>

														<div className='fw-bold small mb-1'>
															{item.title}
														</div>
														<div
															className='small text-muted'
															style={{
																whiteSpace: 'pre-line',
																lineHeight: 1.5,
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
																			'Xem ngay'}{' '}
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
							</div>

							{/* Right (6 cols): Compact Recent Orders Matching Bulletin Size */}
							<div className='col-xl-6'>
								<Card stretch className='mb-0'>
									<CardHeader borderSize={1} className='py-3'>
										<CardLabel icon='ReceiptLong' iconColor='primary'>
											<CardTitle className='fs-6'>Đơn hàng gần đây</CardTitle>
										</CardLabel>
										<CardActions>
											<Button
												color='primary'
												isLight
												size='sm'
												icon='ArrowForward'
												onClick={() => navigate('/orders')}>
												Tất cả đơn
											</Button>
										</CardActions>
									</CardHeader>
									<CardBody
										className='p-2 p-sm-3'
										style={{ maxHeight: 375, overflowY: 'auto' }}>
										{!data?.recent_orders || data.recent_orders.length === 0 ? (
											<div className='text-center py-5 text-muted small'>
												Bạn chưa có đơn hàng nào.{' '}
												<Button
													size='sm'
													color='primary'
													isLink
													onClick={() => navigate('/new-order')}>
													Tạo đơn đầu tiên ngay!
												</Button>
											</div>
										) : (
											<div className='d-flex flex-column gap-2'>
												{data.recent_orders.map((o) => {
													const pm = getPlatformMeta(
														o.platform,
														smmGroups,
													);
													const sm = getOrderStatusMeta(o.status);
													return (
														<div
															key={o.id}
															className='p-2 px-3 rounded-3 border d-flex justify-content-between align-items-center gap-2'>
															<div className='d-flex align-items-center gap-2 min-w-0'>
																<Icon
																	icon={pm.icon}
																	color={pm.color}
																	size='lg'
																/>
																<div className='min-w-0'>
																	<div className='fw-semibold small text-truncate'>
																		#{o.id} • {o.service_name}
																	</div>
																	<div
																		className='text-muted text-truncate'
																		style={{
																			fontSize: '0.74rem',
																		}}>
																		SL:{' '}
																		{formatNumber(o.quantity)} •{' '}
																		{formatDateTime(
																			o.created_at,
																		)}
																	</div>
																</div>
															</div>
															<div className='text-end flex-shrink-0'>
																<div className='fw-bold text-primary small'>
																	{formatVnd(o.charge)}
																</div>
																<span
																	className={`badge bg-l10-${sm.color} text-${sm.color}`}
																	style={{ fontSize: '0.68rem' }}>
																	{sm.label}
																</span>
															</div>
														</div>
													);
												})}
											</div>
										)}
									</CardBody>
								</Card>
							</div>
						</div>

						{/* ============================================================
						 * 3. SPACIOUS ARENA ROW: GRAND ĐUA TOP (7 cols) + UTILITIES (5 cols)
						 * ============================================================ */}
						<div className='row g-4 align-items-start'>
							{/* Left (7 cols): Grand Multi-Race Top 1-2-3 Podium Showcase */}
							{modules.leaderboard && leaderboard?.config?.enabled && (
								<div className='col-xl-7'>
									<div className='s88-podium-arena'>
										{/* Header + 3 Race Tabs */}
										<div className='d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3'>
											<div>
												<div className='d-flex align-items-center gap-2 flex-wrap'>
													<span className='badge bg-warning text-dark fw-bold px-2 py-1 rounded-pill'>
														🏆 ĐUA TOP THÁNG{' '}
														{leaderboard.month_key.split('-')[1]}
													</span>
													<span className='fw-bold text-white'>
														{leaderboard.category_meta.label}
													</span>
												</div>
												<div
													className='text-white-50 mt-1'
													style={{ fontSize: '0.76rem' }}>
													{leaderboard.category_meta.description}
												</div>
											</div>
											<Button
												size='sm'
												color='warning'
												className='fw-bold text-dark'
												onClick={() => navigate('/leaderboard')}>
												Xem toàn bộ BXH →
											</Button>
										</div>

										{/* 3 Race Category Pills */}
										<div className='d-flex flex-wrap gap-2 mb-3'>
											{(
												[
													{ key: 'spend', label: '🏆 Top Chi Tiêu' },
													{ key: 'orders', label: '⚡ Top Cày Đơn' },
													{ key: 'referral', label: '🤝 Top Giới Thiệu' },
												] as const
											).map((c) => (
												<button
													key={c.key}
													type='button'
													onClick={() => setLbCat(c.key)}
													className={`btn btn-sm rounded-pill px-3 fw-semibold ${
														lbCat === c.key
															? 'btn-warning text-dark'
															: 'btn-outline-light opacity-75'
													}`}
													style={{ fontSize: '0.76rem' }}>
													{c.label}
												</button>
											))}
										</div>

										{lbLoading ? (
											<div className='text-center py-4'>
												<Spinner color='warning' />
											</div>
										) : (
											<>
												{/* Top 2 | Elevated Crowned Top 1 | Top 3 Podium */}
												<div className='row g-2 g-sm-3 align-items-end pt-sm-2'>
													{lbPodium.map((slot) => {
														const e = slot.entry;
														const rewardVal = e
															? e.projected_reward
															: slot.tier?.reward || 0;
														const giftText = e
															? e.gift_item
															: slot.tier?.gift_item || '';
														return (
															<div
																className={slot.colCls}
																key={slot.rankNum}>
																<div
																	className={`s88-podium-card is-${slot.variant} p-3`}>
																	<div>
																		{slot.rankNum === 1 ? (
																			<span
																				className='s88-podium-crown'
																				style={{
																					fontSize:
																						'1.6rem',
																				}}>
																				👑
																			</span>
																		) : (
																			<span className='fs-4'>
																				{slot.rankNum === 2
																					? '🥈'
																					: '🥉'}
																			</span>
																		)}
																		<div
																			className={`s88-podium-avatar is-${slot.variant}`}
																			style={
																				slot.rankNum === 1
																					? {
																							width: 52,
																							height: 52,
																							fontSize:
																								'1rem',
																					  }
																					: {
																							width: 44,
																							height: 44,
																							fontSize:
																								'0.9rem',
																					  }
																			}>
																			{e
																				? getInitials(
																						e.display_name,
																				  )
																				: '?'}
																		</div>
																		<div className='fw-bold small text-white text-truncate'>
																			{e
																				? e.display_name
																				: `Top #${slot.rankNum}`}
																		</div>
																		<div
																			className={`fw-bold mt-1 ${
																				slot.rankNum === 1
																					? 'fs-5 text-warning'
																					: 'fs-6 text-white'
																			}`}>
																			{e
																				? formatMetric(
																						e.metric_value,
																						lbUnit,
																				  )
																				: '—'}
																		</div>
																	</div>

																	<div className='s88-prize-box p-2'>
																		<div
																			className='text-warning fw-bold'
																			style={{
																				fontSize: '0.78rem',
																			}}>
																			+{formatVnd(rewardVal)}
																		</div>
																		{giftText && (
																			<div
																				className='text-white text-truncate mt-1'
																				style={{
																					fontSize:
																						'0.7rem',
																				}}
																				title={giftText}>
																				🎁 {giftText}
																			</div>
																		)}
																	</div>
																</div>
															</div>
														);
													})}
												</div>

												{/* Ranks #4 & #5 Compact Bar right beneath Podium */}
												{lbRankings.length > 3 && (
													<div className='d-flex flex-column gap-1 mt-3 pt-2 border-top border-white border-opacity-10'>
														{lbRankings.slice(3, 6).map((r) => (
															<div
																key={r.rank}
																className='d-flex justify-content-between align-items-center px-3 py-1 rounded-3'
																style={{
																	background:
																		'rgba(255,255,255,0.06)',
																}}>
																<div className='small text-white d-flex align-items-center gap-2 min-w-0'>
																	<span className='badge bg-white bg-opacity-10 text-white-50'>
																		#{r.rank}
																	</span>
																	<span className='fw-semibold text-truncate'>
																		{r.display_name}
																	</span>
																	{r.gift_item && (
																		<span
																			className='text-warning d-none d-sm-inline text-truncate'
																			style={{
																				fontSize: '0.72rem',
																			}}>
																			• +
																			{formatVnd(
																				r.projected_reward,
																			)}
																		</span>
																	)}
																</div>
																<span className='fw-bold small text-warning flex-shrink-0 ms-2'>
																	{formatMetric(
																		r.metric_value,
																		lbUnit,
																	)}
																</span>
															</div>
														))}
													</div>
												)}
											</>
										)}
									</div>
								</div>
							)}

							{/* Right (5 cols — or full width if leaderboard disabled): Breathable Utilities */}
							<div
								className={
									modules.leaderboard && leaderboard?.config?.enabled
										? 'col-xl-5 d-flex flex-column gap-3'
										: 'col-12 d-flex flex-column gap-3'
								}>
								{/* Quick Shortcuts 2x2 */}
								<div className='row g-2'>
									{[
										{
											title: 'Tạo đơn MXH',
											icon: 'AddShoppingCart' as const,
											color: 'primary' as const,
											path: '/new-order',
											tourKey: 's88-tile-order',
											show: true,
										},
										{
											title: 'Kho Tài Nguyên',
											icon: 'Storefront' as const,
											color: 'info' as const,
											path: '/resources',
											tourKey: 's88-tile-resources',
											show: modules.resources,
										},
										{
											title: 'Combo & 0đ',
											icon: 'AutoAwesome' as const,
											color: 'warning' as const,
											path: '/combos',
											tourKey: 's88-tile-deposit',
											show: modules.combos,
										},
										{
											title: 'Hỗ trợ & Refill',
											icon: 'SupportAgent' as const,
											color: 'secondary' as const,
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
													className='s88-shortcut-mini py-2 px-3'
													onClick={() => navigate(q.path)}>
													<Icon icon={q.icon} color={q.color} size='lg' />
													<span className='fw-semibold small text-truncate'>
														{q.title}
													</span>
												</button>
											</div>
										))}
								</div>

								{/* Daily Check-in */}
								{checkin?.enabled && (
									<Card className='mb-0'>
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
															{checkin.current_streak}/7 ngày)
														</div>
														<button
															type='button'
															className='btn btn-link p-0 text-muted text-decoration-none'
															style={{ fontSize: '0.74rem' }}
															onClick={() =>
																setShowCheckinDays((v) => !v)
															}>
															{showCheckinDays
																? 'Ẩn lịch 7 ngày ▴'
																: 'Xem lịch 7 ngày ▾'}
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

								{/* Tier Progress */}
								<Card className='mb-0'>
									<CardBody className='p-3'>
										<div className='d-flex justify-content-between align-items-center mb-2'>
											<span className='fw-bold small d-flex align-items-center gap-1'>
												<Icon icon='Star' color='warning' size='sm' />
												Tiến độ Cấp bậc: {user?.tier_label}
											</span>
											{nextTier ? (
												<span
													className='badge bg-l10-primary text-primary'
													style={{ fontSize: '0.73rem' }}>
													{tierProgress}% → {nextTier.label}
												</span>
											) : (
												<span className='badge bg-l10-success text-success'>
													Cấp cao nhất
												</span>
											)}
										</div>
										<div className='progress' style={{ height: 7 }}>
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
												className='text-muted mt-2'
												style={{ fontSize: '0.76rem' }}>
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
												để lên <strong>{nextTier.label}</strong> (giảm{' '}
												<strong>{nextTier.discountPercent}%</strong>).
											</div>
										)}
									</CardBody>
								</Card>

								{/* Breathable 7-Day Spending Chart */}
								<Card className='mb-0'>
									<CardBody className='p-3 pb-2'>
										<div className='d-flex justify-content-between align-items-center mb-1'>
											<span className='fw-bold small d-flex align-items-center gap-1'>
												<Icon icon='TrendingUp' color='primary' size='sm' />
												Chi tiêu 7 ngày gần nhất
											</span>
											<span className='small fw-bold text-primary'>
												{formatVnd(totalWeeklySpent)}
											</span>
										</div>
										<Chart
											type='area'
											height={142}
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
