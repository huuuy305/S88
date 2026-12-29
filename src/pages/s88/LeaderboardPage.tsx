import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import classNames from 'classnames';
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
import Spinner from '../../components/bootstrap/Spinner';
import {
	apiRequest,
	formatNumber,
	formatVnd,
	ILeaderboardEntry,
	ILeaderboardResponse,
	TLeaderboardCategory,
} from '../../services/api';

const formatCountdown = (seconds: number): string => {
	if (seconds <= 0) return 'Đã kết thúc tháng';
	const d = Math.floor(seconds / 86400);
	const h = Math.floor((seconds % 86400) / 3600);
	const m = Math.floor((seconds % 3600) / 60);
	return `${d} ngày ${h} giờ ${m} phút`;
};

const formatMonthLabel = (monthKey: string): string => {
	const [y, m] = String(monthKey || '').split('-');
	if (!y || !m) return monthKey;
	return `Tháng ${m}/${y}`;
};

const formatMetric = (val: number, unit: string): string =>
	unit === 'đơn' ? `${formatNumber(val)} đơn` : formatVnd(val);

const getInitials = (name: string): string => {
	const clean = String(name || '')
		.replace(/^@/, '')
		.replace(/\*/g, '')
		.trim();
	return (clean.slice(0, 2) || 'S8').toUpperCase();
};

const stripLeadingEmoji = (text: string): string =>
	String(text || '')
		.replace(/^[\p{Emoji}\uFE0F\u200D\s]+/u, '')
		.trim();

const RACE_ORDER: TLeaderboardCategory[] = ['smm', 'resource', 'ai'];

const RACE_META: Record<
	TLeaderboardCategory,
	{ icon: 'TrendingUp' | 'Storefront' | 'AutoAwesome'; tone: 'crimson' | 'cyan' | 'gold' }
> = {
	smm: { icon: 'TrendingUp', tone: 'crimson' },
	resource: { icon: 'Storefront', tone: 'cyan' },
	ai: { icon: 'AutoAwesome', tone: 'gold' },
};

type TMedalVariant = 'gold' | 'silver' | 'bronze' | 'top5' | 'base';

const getRankVariant = (rank: number): TMedalVariant => {
	if (rank === 1) return 'gold';
	if (rank === 2) return 'silver';
	if (rank === 3) return 'bronze';
	if (rank <= 5) return 'top5';
	return 'base';
};

// Integrated Crowned Championship Avatar Frame (Crown + Laurel Wreath + Spinning Halo + Rank Gem)
const ChampionAvatarFrame: React.FC<{
	variant: 'gold' | 'silver' | 'bronze';
	rankNum: 1 | 2 | 3;
	initials: string;
}> = ({ variant, rankNum, initials }) => {
	const uid = useId().replace(/:/g, '');
	const metalId = `s88-av-metal-${variant}-${uid}`;
	const rimId = `s88-av-rim-${variant}-${uid}`;

	const stops =
		variant === 'gold'
			? ['#fff9db', '#f7d56e', '#c98818', '#7d4d08']
			: variant === 'silver'
			? ['#ffffff', '#e2eaf3', '#96a6bc', '#4b5b70']
			: ['#ffeedb', '#e7a169', '#ae5624', '#60250a'];

	const laurelStroke =
		variant === 'gold' ? '#f5cf64' : variant === 'silver' ? '#cbd5e1' : '#e0965e';

	const isGold = variant === 'gold';

	return (
		<div className={`s88-champ-avatar is-${variant}`}>
			{/* Subtle Ambient Radial Backlight behind Avatar */}
			<span className={`s88-champ-aura is-${variant}`} aria-hidden='true' />

			{/* Mounted 3D Metallic Crown / Tiara Crest directly perched on the Avatar Ring */}
			<svg
				className={`s88-champ-crown is-${variant}`}
				width={isGold ? 46 : 38}
				height={isGold ? 32 : 26}
				viewBox='0 0 48 34'
				fill='none'
				aria-hidden='true'>
				<defs>
					<linearGradient
						id={metalId}
						x1='6'
						y1='4'
						x2='42'
						y2='30'
						gradientUnits='userSpaceOnUse'>
						<stop offset='0%' stopColor={stops[0]} />
						<stop offset='38%' stopColor={stops[1]} />
						<stop offset='74%' stopColor={stops[2]} />
						<stop offset='100%' stopColor={stops[3]} />
					</linearGradient>
					<linearGradient
						id={rimId}
						x1='0'
						y1='0'
						x2='48'
						y2='34'
						gradientUnits='userSpaceOnUse'>
						<stop offset='0%' stopColor={stops[0]} />
						<stop offset='100%' stopColor={stops[3]} />
					</linearGradient>
				</defs>
				{variant === 'gold' ? (
					<>
						<path
							d='M8 26.5L5 11.5L15.5 18.5L24 5.5L32.5 18.5L43 11.5L40 26.5H8Z'
							fill={`url(#${metalId})`}
							stroke={`url(#${rimId})`}
							strokeWidth='1.15'
							strokeLinejoin='round'
						/>
						<rect
							x='9'
							y='28.5'
							width='30'
							height='3.2'
							rx='1.6'
							fill={`url(#${metalId})`}
						/>
						<circle cx='24' cy='4' r='2.3' fill='#fffbeb' />
						<circle cx='5' cy='10' r='1.7' fill='#fde68a' />
						<circle cx='43' cy='10' r='1.7' fill='#fde68a' />
						<path d='M24 14L26.2 19.5H21.8L24 14Z' fill='#ffffff' fillOpacity='0.55' />
					</>
				) : variant === 'silver' ? (
					<>
						<path
							d='M10 26L8 13.5L17 18.5L24 7L31 18.5L40 13.5L38 26H10Z'
							fill={`url(#${metalId})`}
							stroke={`url(#${rimId})`}
							strokeWidth='1.1'
							strokeLinejoin='round'
						/>
						<rect
							x='11'
							y='27.8'
							width='26'
							height='2.8'
							rx='1.4'
							fill={`url(#${metalId})`}
						/>
						<path d='M24 13.5L26 18.5L24 21.5L22 18.5L24 13.5Z' fill='#ffffff' fillOpacity='0.68' />
					</>
				) : (
					<>
						<path
							d='M12 26L10.5 15L18.2 19.2L24 9L29.8 19.2L37.5 15L36 26H12Z'
							fill={`url(#${metalId})`}
							stroke={`url(#${rimId})`}
							strokeWidth='1.1'
							strokeLinejoin='round'
						/>
						<rect
							x='13'
							y='27.8'
							width='22'
							height='2.6'
							rx='1.3'
							fill={`url(#${metalId})`}
						/>
						<circle cx='24' cy='7.5' r='1.8' fill='#ffedd5' />
					</>
				)}
			</svg>

			{/* Delicate Botanical Floral & Laurel Filigree Wreath Embracing the Slim Avatar Ring */}
			<svg
				className={`s88-champ-laurel is-${variant}`}
				viewBox='0 0 128 128'
				fill='none'
				aria-hidden='true'>
				{/* Graceful Sweeping Stems */}
				<path
					d='M29 36 C14 58, 16 92, 46 109'
					stroke={laurelStroke}
					strokeWidth='1.15'
					strokeLinecap='round'
					strokeOpacity='0.85'
				/>
				<path
					d='M99 36 C114 58, 112 92, 82 109'
					stroke={laurelStroke}
					strokeWidth='1.15'
					strokeLinecap='round'
					strokeOpacity='0.85'
				/>
				{/* Left Tapered Botanical Petals */}
				<path d='M25 46 C18 43, 15 37, 21 34 C25 36, 26 42, 25 46 Z' fill={`url(#${metalId})`} fillOpacity='0.9' />
				<path d='M20 59 C12 57, 9 50, 15 47 C20 49, 22 54, 20 59 Z' fill={`url(#${metalId})`} fillOpacity='0.92' />
				<path d='M18 73 C10 72, 8 65, 14 62 C19 64, 21 69, 18 73 Z' fill={`url(#${metalId})`} fillOpacity='0.94' />
				<path d='M22 87 C14 88, 11 81, 17 77 C22 78, 24 83, 22 87 Z' fill={`url(#${metalId})`} fillOpacity='0.94' />
				<path d='M30 98 C23 101, 19 95, 24 90 C29 90, 32 94, 30 98 Z' fill={`url(#${metalId})`} fillOpacity='0.92' />
				<path d='M42 106 C36 111, 31 106, 35 100 C40 99, 43 102, 42 106 Z' fill={`url(#${metalId})`} fillOpacity='0.88' />
				{/* Left Inner Accent Leaves */}
				<path d='M24 55 C28 50, 32 51, 30 57 C28 59, 25 58, 24 55 Z' fill={laurelStroke} fillOpacity='0.58' />
				<path d='M22 71 C27 67, 31 69, 28 75 C26 77, 23 75, 22 71 Z' fill={laurelStroke} fillOpacity='0.6' />
				<path d='M27 86 C33 83, 36 86, 33 91 C30 92, 27 90, 27 86 Z' fill={laurelStroke} fillOpacity='0.6' />
				{/* Right Tapered Botanical Petals */}
				<path d='M103 46 C110 43, 113 37, 107 34 C103 36, 102 42, 103 46 Z' fill={`url(#${metalId})`} fillOpacity='0.9' />
				<path d='M108 59 C116 57, 119 50, 113 47 C108 49, 106 54, 108 59 Z' fill={`url(#${metalId})`} fillOpacity='0.92' />
				<path d='M110 73 C118 72, 120 65, 114 62 C109 64, 107 69, 110 73 Z' fill={`url(#${metalId})`} fillOpacity='0.94' />
				<path d='M106 87 C114 88, 117 81, 111 77 C106 78, 104 83, 106 87 Z' fill={`url(#${metalId})`} fillOpacity='0.94' />
				<path d='M98 98 C105 101, 109 95, 104 90 C99 90, 96 94, 98 98 Z' fill={`url(#${metalId})`} fillOpacity='0.92' />
				<path d='M86 106 C92 111, 97 106, 93 100 C88 99, 85 102, 86 106 Z' fill={`url(#${metalId})`} fillOpacity='0.88' />
				{/* Right Inner Accent Leaves */}
				<path d='M104 55 C100 50, 96 51, 98 57 C100 59, 103 58, 104 55 Z' fill={laurelStroke} fillOpacity='0.58' />
				<path d='M106 71 C101 67, 97 69, 100 75 C102 77, 105 75, 106 71 Z' fill={laurelStroke} fillOpacity='0.6' />
				<path d='M101 86 C95 83, 92 86, 95 91 C98 92, 101 90, 101 86 Z' fill={laurelStroke} fillOpacity='0.6' />
				{/* Tiny Floral Blossom Sparkle Buds */}
				<circle cx='14' cy='58' r='1.7' fill={stops[0]} />
				<circle cx='114' cy='58' r='1.7' fill={stops[0]} />
				<circle cx='19' cy='89' r='1.5' fill={stops[0]} />
				<circle cx='109' cy='89' r='1.5' fill={stops[0]} />
			</svg>

			{/* Spinning Specular Metallic Halo + Inner Satin Medallion */}
			<div className={`s88-podium-avatar-wrap is-${variant}`}>
				<div className={`s88-podium-avatar is-${variant}`}>{initials}</div>
			</div>

			{/* Embedded Metallic Rank Gem at Bottom of Ring */}
			<span className={`s88-champ-gem is-${variant} s88-num`}>{rankNum}</span>
		</div>
	);
};

// Sleek Razor-Thin Metallic Rank Shield for Table & Prize Ladder
const RankShieldBadge: React.FC<{ rank: number; compact?: boolean; rangeEnd?: number }> = ({
	rank,
	compact = false,
	rangeEnd,
}) => {
	const variant = getRankVariant(rank);
	const isRange = rangeEnd !== undefined && rangeEnd !== rank;
	const text = isRange ? `${rank}-${rangeEnd}` : `#${rank}`;

	return (
		<span
			className={classNames('s88-rank-medal s88-num', `is-${variant}`, {
				'is-sm': compact,
			})}>
			{!isRange && rank <= 3 && (
				<svg
					width={compact ? 11 : 13}
					height={compact ? 11 : 13}
					viewBox='0 0 24 24'
					fill='currentColor'
					className='s88-rank-medal-ico'
					aria-hidden='true'>
					{rank === 1 ? (
						<path d='M3 18h18v2H3v-2zm0-2L1 6l6 4 5-7 5 7 6-4-2 10H3z' />
					) : (
						<path d='M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z' />
					)}
				</svg>
			)}
			<span>{text}</span>
		</span>
	);
};

const LeaderboardPage = () => {
	const navigate = useNavigate();
	const [category, setCategory] = useState<TLeaderboardCategory>('smm');
	const [monthKey, setMonthKey] = useState<string>('');
	const [topLimit, setTopLimit] = useState<10 | 50>(10);
	const [data, setData] = useState<ILeaderboardResponse | null>(null);
	const [loading, setLoading] = useState<boolean>(true);
	const [remainingSec, setRemainingSec] = useState<number>(0);

	// 120fps smooth pointer spotlight on podium cards
	const handleCardSpot = (e: React.MouseEvent<HTMLDivElement>) => {
		const rect = e.currentTarget.getBoundingClientRect();
		e.currentTarget.style.setProperty('--spot-x', `${Math.round(e.clientX - rect.left)}px`);
		e.currentTarget.style.setProperty('--spot-y', `${Math.round(e.clientY - rect.top)}px`);
	};

	const loadBoard = useCallback(
		async (targetCat: TLeaderboardCategory, targetLimit: number, targetMonth?: string) => {
			setLoading(true);
			try {
				const params = new URLSearchParams({
					category: targetCat,
					limit: String(targetLimit),
				});
				if (targetMonth) params.set('month', targetMonth);
				const res = await apiRequest<ILeaderboardResponse>(
					`/api/growth/leaderboard?${params.toString()}`,
				);
				setData(res);
				setRemainingSec(res.remaining_seconds || 0);
				if (!targetMonth) setMonthKey(res.month_key);
			} catch {
				// ignore
			} finally {
				setLoading(false);
			}
		},
		[],
	);

	useEffect(() => {
		loadBoard(category, topLimit, monthKey || undefined);
	}, [loadBoard, category, topLimit, monthKey]);

	useEffect(() => {
		if (!data?.is_current_month || remainingSec <= 0) return undefined;
		const timer = window.setInterval(() => {
			setRemainingSec((s) => Math.max(0, s - 60));
		}, 60000);
		return () => window.clearInterval(timer);
	}, [data?.is_current_month, remainingSec]);

	// Always keep strict unified order: 1. Dịch vụ MXH -> 2. Kho Tài Nguyên -> 3. Phần mềm & AI
	const orderedCategories = useMemo(() => {
		const list = data?.categories_list || [];
		return [...list].sort(
			(a, b) => RACE_ORDER.indexOf(a.key) - RACE_ORDER.indexOf(b.key),
		);
	}, [data?.categories_list]);

	const unit = data?.category_meta?.unit || 'đ';
	const tiers = data?.category_meta?.tiers || data?.config?.tiers || [];
	const rankings = data?.rankings || [];
	const rank1 = rankings[0] || null;
	const rank2 = rankings[1] || null;
	const rank3 = rankings[2] || null;

	// Olympic podium visual arrangement: [2nd Silver | 1st Gold elevated | 3rd Bronze]
	const podiumSlots: {
		rankNum: 1 | 2 | 3;
		medalLabel: string;
		entry: ILeaderboardEntry | null;
		tier: typeof tiers[number] | null;
		variant: 'gold' | 'silver' | 'bronze';
		colCls: string;
	}[] = [
		{
			rankNum: 2,
			medalLabel: 'Á QUÂN • BẠC',
			entry: rank2,
			tier: tiers.find((t) => 2 >= t.rank_from && 2 <= t.rank_to) || null,
			variant: 'silver',
			colCls: 'col-md-4 order-2 order-md-1',
		},
		{
			rankNum: 1,
			medalLabel: 'QUÁN QUÂN • VÀNG',
			entry: rank1,
			tier: tiers.find((t) => 1 >= t.rank_from && 1 <= t.rank_to) || null,
			variant: 'gold',
			colCls: 'col-md-4 order-1 order-md-2 s88-podium-col-gold',
		},
		{
			rankNum: 3,
			medalLabel: 'HẠNG BA • ĐỒNG',
			entry: rank3,
			tier: tiers.find((t) => 3 >= t.rank_from && 3 <= t.rank_to) || null,
			variant: 'bronze',
			colCls: 'col-md-4 order-3 order-md-3',
		},
	];

	const my = data?.my_status;
	const myProgress =
		my && my.min_spend > 0
			? Math.min(100, Math.round(((my.metric_value || 0) / my.min_spend) * 100))
			: my?.qualified
			? 100
			: 0;

	return (
		<PageWrapper title='Bảng Xếp Hạng Đua Top Tháng — S88 Social Media'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='EmojiEvents' size='2x' color='warning' className='me-2' />
					<div className='lh-sm'>
						<div className='fw-bold fs-5'>
							{data?.config.title || 'Đua Top Tháng S88'}
						</div>
						<div className='small text-muted'>
							Đua Top vinh danh theo từng mảng: Dịch vụ MXH, Kho Tài Nguyên MMO và
							Phần mềm &amp; AI Bản quyền • Reset 00:00 mùng 1 hàng tháng
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<select
						aria-label='Chọn tháng đua top'
						className='form-select form-select-sm'
						style={{ width: 152 }}
						value={monthKey || data?.month_key || ''}
						onChange={(e) => setMonthKey(e.target.value)}>
						{(data?.available_months || []).slice(0, 3).map((mk) => (
							<option key={mk} value={mk}>
								{formatMonthLabel(mk)}
							</option>
						))}
					</select>
					<Button
						size='sm'
						color='primary'
						icon={
							category === 'resource'
								? 'Storefront'
								: category === 'ai'
								? 'AutoAwesome'
								: 'AddShoppingCart'
						}
						className='fw-semibold rounded-pill px-3'
						onClick={() =>
							navigate(
								category === 'resource'
									? '/resources'
									: category === 'ai'
									? '/software'
									: '/new-order',
							)
						}>
						{category === 'resource'
							? 'Mua Kho Tài Nguyên'
							: category === 'ai'
							? 'Mua Phần mềm & AI'
							: 'Đặt đơn MXH'}
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page className='pb-4'>
				{loading && !data ? (
					<div className='text-center py-5'>
						<Spinner color='primary' size='3rem' />
					</div>
				) : !data?.config.enabled ? (
					<Card className='text-center py-5 border-0 shadow-sm'>
						<CardBody>
							<Icon icon='EmojiEvents' size='3x' color='secondary' className='mb-2' />
							<h5 className='fw-bold'>Chương trình Đua Top Tháng đang tạm nghỉ</h5>
							<p className='text-muted small mb-0'>
								Theo dõi Bảng tin Trang chủ để cập nhật kỳ Đua Top tiếp theo.
							</p>
						</CardBody>
					</Card>
				) : (
					<>
						{/* ============================================================
						 * 1. CLEAN 3-RACE SWITCHER (1. MXH -> 2. KHO TÀI NGUYÊN -> 3. PHẦN MỀM & AI)
						 * ============================================================ */}
						<div className='row g-3 mb-4'>
							{orderedCategories.map((cat, idx) => {
								const isActive = cat.key === category;
								const meta = RACE_META[cat.key] || RACE_META.smm;
								return (
									<div className='col-md-4' key={cat.key}>
										<button
											type='button'
											className={classNames(
												's88-race-pill',
												`is-${meta.tone}`,
												{ 'is-active': isActive },
											)}
											onClick={() => setCategory(cat.key)}>
											<span className={`s88-race-ico is-${meta.tone}`}>
												<Icon icon={meta.icon} />
											</span>
											<span className='min-w-0 flex-grow-1'>
												<span className='s88-race-kicker'>
													BẢNG 0{idx + 1}
												</span>
												<span className='fw-bold text-truncate d-block s88-race-title'>
													{cat.label}
												</span>
											</span>
											<span
												className='s88-race-check'
												aria-hidden='true'>
												<Icon
													icon={
														isActive
															? 'CheckCircle'
															: 'ChevronRight'
													}
												/>
											</span>
										</button>
									</div>
								);
							})}
						</div>

						{/* ============================================================
						 * 2. CINEMATIC OBSIDIAN CHAMPIONSHIP STAGE (REAL DEPTH + FLOOR + SPARKS)
						 * ============================================================ */}
						<div className='s88-podium-arena mb-4'>
							{/* Architectural Volumetric Beams + Reflective Floor Grid + Drifting Embers */}
							<div className='s88-stage-beams' aria-hidden='true' />
							<div className='s88-stage-floor' aria-hidden='true' />
							<div className='s88-stage-sparks' aria-hidden='true'>
								<span className='s88-spark is-1' />
								<span className='s88-spark is-2' />
								<span className='s88-spark is-3' />
								<span className='s88-spark is-4' />
								<span className='s88-spark is-5' />
								<span className='s88-spark is-6' />
							</div>

							{/* Stage Header Bar */}
							<div className='s88-podium-head mb-4'>
								<div className='min-w-0'>
									<div className='d-flex align-items-center gap-2 flex-wrap mb-1'>
										<span className='s88-lb-stage-pill'>
											<Icon icon='EmojiEvents' size='sm' />
											<span>
												{data.category_meta.label} •{' '}
												{formatMonthLabel(data.month_key)}
											</span>
										</span>
										<span className='s88-lb-time-pill'>
											<Icon icon='Schedule' size='sm' />
											<span>
												{data.is_current_month
													? `Còn ${formatCountdown(remainingSec)}`
													: 'Đã khép lại'}
											</span>
										</span>
									</div>
									<div className='small s88-stage-desc'>
										{data.category_meta.description}
									</div>
								</div>

								{my && (
									<div className='s88-lb-my-pill'>
										<div>
											<div className='s88-lb-my-lbl'>Hạng của bạn</div>
											<div className='s88-lb-my-val is-accent s88-num'>
												{my.rank ? `Top #${my.rank}` : 'Chưa lên bảng'}
											</div>
										</div>
										<div className='s88-lb-my-div' />
										<div>
											<div className='s88-lb-my-lbl'>Doanh số tháng</div>
											<div className='s88-lb-my-val s88-num'>
												{formatMetric(my.metric_value || 0, unit)}
											</div>
										</div>
									</div>
								)}
							</div>

							{/* 3 Anodized Metallic Podium Plaques (Silver #2 | Gold #1 | Bronze #3) */}
							<div className='row g-3 g-lg-4 align-items-end pt-md-3 position-relative' style={{ zIndex: 2 }}>
								{podiumSlots.map((slot) => {
									const e = slot.entry;
									const rewardVal = e
										? e.projected_reward
										: slot.tier?.reward || 0;
									const giftText = e ? e.gift_item : slot.tier?.gift_item || '';

									return (
										<div className={slot.colCls} key={slot.rankNum}>
											<div
												className={`s88-podium-card is-${slot.variant}`}
												onMouseMove={handleCardSpot}>
												<span
													className={`s88-podium-sheen is-${slot.variant}`}
													aria-hidden='true'
												/>
												<div className='s88-podium-top'>
													<span
														className={`s88-podium-rank-pill is-${slot.variant}`}>
														{slot.medalLabel}
													</span>

													<ChampionAvatarFrame
														variant={slot.variant}
														rankNum={slot.rankNum}
														initials={
															e ? getInitials(e.display_name) : '?'
														}
													/>

													<div className='s88-podium-name text-truncate'>
														{e ? e.display_name : 'Đang chờ chủ nhân'}
													</div>

													<div
														className={`s88-podium-score s88-num is-${slot.variant}`}>
														{e
															? formatMetric(e.metric_value, unit)
															: '—'}
													</div>

													<div className='s88-podium-meta'>
														{e
															? `${formatNumber(
																	e.completed_orders,
															  )} đơn hoàn thành`
															: `Mốc mở giải: ≥ ${formatMetric(
																	slot.tier?.min_spend || 0,
																	unit,
															  )}`}
													</div>
												</div>

												{/* Sleek Smoked-Glass Reward Strip */}
												<div className={`s88-prize-box is-${slot.variant}`}>
													<div className='d-flex align-items-center justify-content-between gap-2'>
														<span className='s88-prize-cash s88-num'>
															+{formatVnd(rewardVal)}
														</span>
														{e && (
															<span
																className={classNames(
																	's88-lb-status-chip',
																	{
																		'is-ok':
																			e.awarded ||
																			e.qualified,
																		'is-warn':
																			!e.awarded &&
																			!e.qualified,
																	},
																)}>
																{e.awarded
																	? 'Đã trao'
																	: e.qualified
																	? 'Đủ mốc'
																	: `Thiếu ${formatMetric(
																			e.shortfall_to_qualify,
																			unit,
																	  )}`}
															</span>
														)}
													</div>
													{giftText && (
														<div className='s88-prize-gift'>
															<Icon icon='CardGiftcard' size='sm' />
															<span className='text-truncate'>
																{giftText}
															</span>
														</div>
													)}
												</div>

												{/* Physical 3D Stepped Championship Pedestal Rim */}
												<div
													className={`s88-podium-pedestal is-${slot.variant}`}
													aria-hidden='true'
												/>
											</div>
										</div>
									);
								})}
							</div>

							{/* Slim Personal Progress Strip */}
							{my && my.min_spend > 0 && (
								<div className='s88-lb-progress-strip mt-4'>
									<div className='flex-grow-1' style={{ minWidth: 230 }}>
										<div className='d-flex justify-content-between small mb-1'>
											<span className='s88-stage-desc fw-medium'>
												Tiến độ đạt mốc nhận giải của bạn
											</span>
											<strong className='s88-lb-prog-pct s88-num'>
												{myProgress}% •{' '}
												{formatMetric(my.metric_value || 0, unit)} /{' '}
												{formatMetric(my.min_spend, unit)}
											</strong>
										</div>
										<div className='s88-lb-prog-track'>
											<div
												className={classNames('s88-lb-prog-fill', {
													'is-done': my.qualified,
												})}
												style={{ width: `${myProgress}%` }}
											/>
										</div>
									</div>
									<div className='small s88-stage-desc flex-shrink-0'>
										{my.gap_to_above && my.gap_to_above > 0 ? (
											<span>
												Còn thiếu{' '}
												<strong className='s88-lb-prog-hl s88-num'>
													{formatMetric(my.gap_to_above, unit)}
												</strong>{' '}
												để lên Top #{(my.rank || 2) - 1}
											</span>
										) : my.qualified ? (
											<span className='text-success fw-bold d-inline-flex align-items-center gap-1'>
												<Icon icon='CheckCircle' size='sm' />
												<span>Đã đủ mốc nhận giải tháng này</span>
											</span>
										) : (
											<span>
												Cần thêm{' '}
												<strong className='s88-lb-prog-hl s88-num'>
													{formatMetric(my.shortfall_to_qualify, unit)}
												</strong>{' '}
												để mở khóa giải thưởng
											</span>
										)}
									</div>
								</div>
							)}
						</div>

						{/* ============================================================
						 * 3. EQUAL-HEIGHT RANKING TABLE (8 cols) + PRIZE LADDER (4 cols)
						 * ============================================================ */}
						<div className='row g-4 align-items-stretch mb-3'>
							<div className='col-xl-8 d-flex'>
								<Card className='mb-0 border-0 shadow-sm w-100 d-flex flex-column'>
									<CardHeader borderSize={1} className='py-3 flex-shrink-0'>
										<CardLabel icon='Leaderboard' iconColor='primary'>
											<CardTitle>{data.category_meta.label}</CardTitle>
										</CardLabel>
										<CardActions>
											<div
												className='s88-pill-switch'
												role='group'
												aria-label='Chọn số lượng hiển thị bảng xếp hạng'>
												{([10, 50] as const).map((lim) => (
													<button
														key={lim}
														type='button'
														onClick={() => setTopLimit(lim)}
														className={`s88-pill-switch-btn ${
															topLimit === lim ? 'is-active' : ''
														}`}>
														Top {lim}
													</button>
												))}
											</div>
										</CardActions>
									</CardHeader>
									<CardBody className='p-2 p-sm-3 flex-grow-1 d-flex flex-column'>
										<div className='s88-lb-table-frame'>
											<div className='table-responsive s88-slim-scroll s88-lb-table-scroll'>
												<table className='table table-modern table-hover align-middle mb-0 s88-sticky-table s88-lb-table'>
												<thead>
													<tr>
														<th style={{ width: 92 }}>Thứ hạng</th>
														<th>Thành viên</th>
														<th>
															{category === 'resource'
																? 'Doanh số Tài nguyên'
																: category === 'ai'
																? 'Doanh số Phần mềm & AI'
																: 'Doanh số Dịch vụ MXH'}
														</th>
														<th>Giải thưởng</th>
														<th className='text-end'>Trạng thái</th>
													</tr>
												</thead>
												<tbody>
													{rankings.length === 0 ? (
														<tr>
															<td
																colSpan={5}
																className='text-center py-5 text-muted small'>
																Chưa có thành viên nào trên bảng xếp
																hạng này trong tháng.
															</td>
														</tr>
													) : (
														rankings.map((r) => {
															const rv = getRankVariant(r.rank);
															const cleanBadge = stripLeadingEmoji(
																r.prize_badge || '',
															);
															return (
																<tr
																	key={r.rank}
																	className={classNames(
																		`is-row-${rv}`,
																		{ 'is-me-row': r.is_me },
																	)}>
																	<td>
																		<RankShieldBadge
																			rank={r.rank}
																		/>
																	</td>
																	<td>
																		<div className='d-flex align-items-center gap-2'>
																			<span className='fw-bold small'>
																				{r.display_name}
																			</span>
																		</div>
																		<div
																			className='text-muted'
																			style={{
																				fontSize: '0.73rem',
																			}}>
																			{cleanBadge
																				? `${cleanBadge} • `
																				: ''}
																			{formatNumber(
																				r.completed_orders,
																			)}{' '}
																			đơn hoàn thành
																		</div>
																	</td>
																	<td className='fw-bold s88-num'>
																		{formatMetric(
																			r.metric_value,
																			unit,
																		)}
																	</td>
																	<td className='small'>
																		{r.projected_reward > 0 ||
																		r.gift_item ? (
																			<>
																				{r.projected_reward >
																					0 && (
																					<div className='fw-bold text-success s88-num'>
																						+
																						{formatVnd(
																							r.projected_reward,
																						)}
																					</div>
																				)}
																				{r.gift_item && (
																					<div
																						className='text-muted fw-medium text-truncate'
																						style={{
																							fontSize:
																								'0.74rem',
																							maxWidth: 210,
																						}}
																						title={
																							r.gift_item
																						}>
																						{
																							r.gift_item
																						}
																					</div>
																				)}
																			</>
																		) : (
																			<span className='text-muted'>
																				—
																			</span>
																		)}
																	</td>
																	<td className='text-end'>
																		{r.awarded ? (
																			<span className='s88-lb-status-chip is-ok'>
																				Đã trao giải
																			</span>
																		) : r.projected_reward <=
																				0 &&
																		  !r.gift_item ? (
																			<span className='small text-muted'>
																				Đang bám đuổi
																			</span>
																		) : r.qualified ? (
																			<span className='s88-lb-status-chip is-ok'>
																				Đủ mốc
																			</span>
																		) : (
																			<span className='s88-lb-status-chip is-warn'>
																				Thiếu{' '}
																				{formatMetric(
																					r.shortfall_to_qualify,
																					unit,
																				)}
																			</span>
																		)}
																	</td>
																</tr>
															);
														})
													)}
												</tbody>
												</table>
											</div>
										</div>
									</CardBody>
								</Card>
							</div>

							{/* Right Sidebar: Brushed Metallic Prize Ladder + Concise Rules */}
							<div className='col-xl-4 d-flex flex-column gap-3'>
								<Card className='mb-0 border-0 shadow-sm h-100'>
									<CardHeader borderSize={1} className='py-3'>
										<CardLabel icon='CardGiftcard' iconColor='warning'>
											<CardTitle className='fs-6'>
												Cơ cấu giải thưởng
											</CardTitle>
										</CardLabel>
									</CardHeader>
									<CardBody className='p-3 d-flex flex-column gap-2'>
										{tiers.map((t, idx) => {
											const tv = getRankVariant(t.rank_from);
											const cleanTitle =
												stripLeadingEmoji(t.badge || '') ||
												(t.rank_from === t.rank_to
													? `Hạng #${t.rank_from}`
													: `Top #${t.rank_from} – #${t.rank_to}`);
											return (
												<div
													key={idx}
													className={`s88-lb-tier-row is-${tv}`}>
													<div className='d-flex justify-content-between align-items-center gap-2'>
														<div className='d-flex align-items-center gap-2 min-w-0'>
															<RankShieldBadge
																rank={t.rank_from}
																rangeEnd={t.rank_to}
																compact
															/>
															<span className='fw-bold small text-truncate'>
																{cleanTitle}
															</span>
														</div>
														<span className='fw-bold text-success small s88-num flex-shrink-0'>
															+{formatVnd(t.reward)}
														</span>
													</div>
													{t.gift_item && (
														<div className='s88-lb-tier-gift'>
															<Icon icon='CardGiftcard' size='sm' />
															<span>{t.gift_item}</span>
														</div>
													)}
													<div className='s88-lb-tier-req'>
														Mốc tối thiểu:{' '}
														<strong className='s88-num'>
															≥ {formatMetric(t.min_spend, unit)}
														</strong>
													</div>
												</div>
											);
										})}

										<div className='s88-lb-rules-box mt-1'>
											<div className='fw-bold small mb-1'>
												Quy tắc tính điểm minh bạch
											</div>
											<ul className='mb-0 ps-3'>
												<li>
													<strong>01. Dịch vụ MXH:</strong> Đơn MXH &amp;
													Gói VIP hoàn thành thật.
												</li>
												<li>
													<strong>02. Kho Tài Nguyên MMO:</strong> Đơn
													Via, Clone, BM, Proxy &amp; Mail hoàn thành.
												</li>
												<li>
													<strong>03. Phần mềm &amp; AI:</strong> Đơn mua
													&amp; gia hạn gói AI, Thiết kế, Giải trí, Key
													bản quyền.
												</li>
											</ul>
										</div>
									</CardBody>
								</Card>

								{data.hall_of_fame.length > 0 && (
									<Card className='mb-0 border-0 shadow-sm'>
										<CardHeader borderSize={1} className='py-3'>
											<CardLabel icon='Stars' iconColor='success'>
												<CardTitle className='fs-6'>
													Bảng Vàng Vinh Danh
												</CardTitle>
											</CardLabel>
										</CardHeader>
										<CardBody className='p-3 d-flex flex-column gap-2'>
											{data.hall_of_fame.slice(0, 6).map((w, idx) => (
												<div
													key={`${w.month_key}-${w.rank_pos}-${idx}`}
													className='d-flex align-items-center justify-content-between gap-2 pb-2 border-bottom small'>
													<div className='d-flex align-items-center gap-2 min-w-0'>
														<RankShieldBadge
															rank={w.rank_pos}
															compact
														/>
														<div className='min-w-0 lh-sm'>
															<div className='fw-bold text-truncate'>
																{w.display_name}
															</div>
															<div
																className='text-muted'
																style={{ fontSize: '0.71rem' }}>
																{formatMonthLabel(w.month_key)}
																{w.gift_item
																	? ` • ${w.gift_item}`
																	: ''}
															</div>
														</div>
													</div>
													<span className='fw-bold text-success s88-num flex-shrink-0'>
														+{formatVnd(w.reward_amount)}
													</span>
												</div>
											))}
										</CardBody>
									</Card>
								)}
							</div>
						</div>
					</>
				)}
			</Page>
		</PageWrapper>
	);
};

export default LeaderboardPage;
