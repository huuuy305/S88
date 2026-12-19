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

const UserDashboardPage = () => {
	const { currentUser, setCurrentUser } = useContext(AuthContext);
	const { modules, smmGroups } = useContext(SiteConfigContext);
	const { darkModeStatus } = useDarkMode();
	const navigate = useNavigate();

	const [data, setData] = useState<IWalletSummary | null>(null);
	const [checkin, setCheckin] = useState<ICheckinStatus | null>(null);
	const [leaderboard, setLeaderboard] = useState<ILeaderboardResponse | null>(null);
	const [serviceUpdates, setServiceUpdates] = useState<IServiceUpdate[]>([]);
	const [claimingCheckin, setClaimingCheckin] = useState<boolean>(false);
	const [loading, setLoading] = useState<boolean>(true);

	const [promoModalOpen, setPromoModalOpen] = useState<boolean>(false);
	const [bulletinTab, setBulletinTab] = useState<'all' | 'promo' | 'updates'>('all');
	const [showCheckinDays, setShowCheckinDays] = useState<boolean>(false);

	const loadSummary = useCallback(async () => {
		try {
			const [res, chkRes, updRes, lbRes] = await Promise.all([
				apiRequest<IWalletSummary>('/api/wallet/summary'),
				apiRequest<{ checkin: ICheckinStatus }>('/api/growth/checkin/status'),
				apiRequest<{ updates: IServiceUpdate[] }>('/api/public/service-updates?limit=6'),
				apiRequest<ILeaderboardResponse>('/api/growth/leaderboard').catch(() => null),
			]);
			setData(res);
			setCheckin(chkRes.checkin || null);
			setServiceUpdates(updRes.updates || []);
			setLeaderboard(lbRes);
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

	// Build unified Bulletin Board feed (Announcements + Service Price/Status Updates)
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
						 * 1. BALANCED 4 KPI CARDS (Clean, Readable, Not Over-Shrunk)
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
						 * 2. BẢNG TIN KHUYẾN MÃI & DỊCH VỤ (8 cols) + MỤC PHỤ GỌN (4 cols)
						 * ============================================================ */}
						<div className='row g-4 mb-4 align-items-stretch'>
							{/* Left: Authentic News Bulletin Board */}
							<div className='col-xl-8'>
								<Card stretch className='mb-0 s88-bulletin-card'>
									<CardHeader borderSize={1} className='py-3'>
										<CardLabel icon='Campaign' iconColor='primary'>
											<CardTitle>Bảng tin Khuyến mãi &amp; Dịch vụ</CardTitle>
										</CardLabel>
										<CardActions>
											<div className='d-flex align-items-center gap-1'>
												{(
													[
														{ key: 'all', label: 'Tất cả' },
														{ key: 'promo', label: 'Khuyến mãi' },
														{ key: 'updates', label: 'Biến động giá' },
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
										{/* Pinned Live Deposit Bonus Strip inside Bulletin if active */}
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

										{/* Clean Vertical Bulletin Timeline */}
										<div
											className='s88-bulletin-feed px-2 px-sm-3 py-2'
											style={{ maxHeight: 410, overflowY: 'auto' }}>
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
																style={{ fontSize: '0.76rem' }}>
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
							</div>

							{/* Right: Compact Secondary Stack (Smaller Footprint, Clean & Complete) */}
							<div className='col-xl-4 d-flex flex-column gap-3'>
								{/* Compact 2x2 Quick Shortcuts */}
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
											title: 'Đua Top Tháng',
											icon: 'EmojiEvents' as const,
											color: 'warning' as const,
											path: '/leaderboard',
											tourKey: 's88-tile-leaderboard',
											show: modules.leaderboard,
										},
										{
											title: 'Hỗ trợ & Refill',
											icon: 'SupportAgent' as const,
											color: 'secondary' as const,
											path: '/tickets',
											tourKey: 's88-tile-support',
											show: !modules.leaderboard,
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
													<Icon icon={q.icon} color={q.color} size='lg' />
													<span className='fw-semibold small text-truncate'>
														{q.title}
													</span>
												</button>
											</div>
										))}
								</div>

								{/* Compact Monthly Leaderboard Mini-Widget */}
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
												</span>
												<button
													type='button'
													className='btn btn-link btn-sm p-0 fw-semibold text-primary text-decoration-none'
													onClick={() => navigate('/leaderboard')}>
													Xem BXH →
												</button>
											</div>
											{leaderboard.rankings.length === 0 ? (
												<div className='small text-muted'>
													Top 1 nhận ngay{' '}
													<strong className='text-success'>
														+
														{formatVnd(
															leaderboard.config.tiers[0]?.reward ||
																300000,
														)}
													</strong>{' '}
													— hãy dẫn đầu ngay hôm nay!
												</div>
											) : (
												<div className='d-flex flex-column gap-1'>
													{leaderboard.rankings.slice(0, 3).map((r) => (
														<div
															key={r.rank}
															className={`d-flex justify-content-between align-items-center px-2 py-1 rounded-2 small ${
																r.is_me ? 'bg-l10-warning' : ''
															}`}>
															<span className='text-truncate'>
																{r.rank === 1
																	? '🥇'
																	: r.rank === 2
																	? '🥈'
																	: '🥉'}{' '}
																<strong>{r.display_name}</strong>
															</span>
															<span className='fw-bold text-primary flex-shrink-0 ms-2'>
																{formatVnd(r.net_spend)}
															</span>
														</div>
													))}
												</div>
											)}
										</CardBody>
									</Card>
								)}

								{/* Compact Daily Check-in */}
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
															{checkin.current_streak}/7)
														</div>
														<button
															type='button'
															className='btn btn-link p-0 text-muted text-decoration-none'
															style={{ fontSize: '0.73rem' }}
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

								{/* Compact Tier Progress */}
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

								{/* Compact 7-Day Spending Mini-Chart (Small & Clean) */}
								<Card className='mb-0 flex-grow-1'>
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
													sparkline: { enabled: false },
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

						{/* ============================================================
						 * 3. RECENT ORDERS TABLE (Full-Width Clean Workspace)
						 * ============================================================ */}
						<Card className='mb-0'>
							<CardHeader borderSize={1} className='py-3'>
								<CardLabel icon='ReceiptLong' iconColor='primary'>
									<CardTitle>Đơn hàng gần đây</CardTitle>
								</CardLabel>
								<CardActions>
									<Button
										color='primary'
										isLight
										size='sm'
										icon='ArrowForward'
										onClick={() => navigate('/orders')}>
										Xem tất cả
									</Button>
								</CardActions>
							</CardHeader>
							<CardBody className='p-3'>
								<div className='table-responsive d-none d-md-block'>
									<table className='table table-modern table-hover align-middle mb-0'>
										<thead>
											<tr>
												<th>Mã đơn</th>
												<th>Dịch vụ</th>
												<th>Link / UID</th>
												<th>Số lượng</th>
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
														colSpan={7}
														className='text-center py-4 text-muted small'>
														Bạn chưa có đơn hàng nào.{' '}
														<Button
															size='sm'
															color='primary'
															isLink
															onClick={() => navigate('/new-order')}>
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
															<td className='fw-bold'>#{o.id}</td>
															<td>
																<div className='d-flex align-items-center gap-2'>
																	<Icon
																		icon={pm.icon}
																		color={pm.color}
																	/>
																	<span className='fw-semibold small'>
																		{o.service_name}
																	</span>
																</div>
															</td>
															<td>
																<span
																	className='d-inline-block text-truncate small text-muted'
																	style={{ maxWidth: 220 }}
																	title={o.link}>
																	{o.link}
																</span>
															</td>
															<td className='fw-semibold'>
																{formatNumber(o.quantity)}
															</td>
															<td className='fw-bold text-primary'>
																{formatVnd(o.charge)}
															</td>
															<td>
																<span
																	className={`badge bg-l10-${sm.color} text-${sm.color} px-3 py-2`}>
																	{sm.label}
																</span>
															</td>
															<td className='small text-muted'>
																{formatDateTime(o.created_at)}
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
									{!data?.recent_orders || data.recent_orders.length === 0 ? (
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
											const pm = getPlatformMeta(o.platform, smmGroups);
											const sm = getOrderStatusMeta(o.status);
											return (
												<div
													key={o.id}
													className='p-3 rounded-3 border d-flex flex-column gap-1'>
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
														<span>SL: {formatNumber(o.quantity)}</span>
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
					</>
				)}
			</Page>

			{/* Smooth Spring-Animated Login Promo Modal */}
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
