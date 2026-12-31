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
	{
		icon: 'TrendingUp' | 'Inventory2' | 'Memory';
		tone: 'crimson' | 'cyan' | 'gold';
		sub: string;
	}
> = {
	smm: { icon: 'TrendingUp', tone: 'crimson', sub: 'Đơn MXH & Gói VIP' },
	resource: { icon: 'Inventory2', tone: 'cyan', sub: 'Via, Clone, BM & Proxy' },
	ai: { icon: 'Memory', tone: 'gold', sub: 'AI, Thiết kế & Key bản quyền' },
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

// 100% Authentic Vietnamese Trống Đồng Ngọc Lũ (Đông Sơn) Geometry:
// 14-Ray Central Sun Star + Inter-Ray Nested V Feather Chevrons + Sawtooth Band + 8 Flying Chim Lạc + Tangent Circles
const NGOC_LU_SUN_RAYS = Array.from({ length: 14 }, (_, idx) => {
	const step = 360 / 14;
	const a0 = ((idx * step - step * 0.34) * Math.PI) / 180;
	const aTip = (idx * step * Math.PI) / 180;
	const a1 = ((idx * step + step * 0.34) * Math.PI) / 180;
	const aMid = ((idx * step + step * 0.5) * Math.PI) / 180;
	return { a0, aTip, a1, aMid };
});

const NGOC_LU_SAWTOOTH = Array.from({ length: 32 }, (_, idx) => {
	const step = 360 / 32;
	const aL = ((idx * step - step * 0.42) * Math.PI) / 180;
	const aM = (idx * step * Math.PI) / 180;
	const aR = ((idx * step + step * 0.42) * Math.PI) / 180;
	return { aL, aM, aR };
});

const NGOC_LU_STARS = Array.from({ length: 8 }, (_, idx) => idx * 45);
const NGOC_LU_TANGENT_DOTS = Array.from({ length: 20 }, (_, idx) => (idx * 18 * Math.PI) / 180);

// Crisp Symmetrical 5-Pointed Vietnamese Star (Golden-ratio R=5.8, r=2.25)
const VN_FIVE_STAR_PATH = (() => {
	const pts: string[] = [];
	const outerR = 5.8;
	const innerR = 2.28;
	for (let i = 0; i < 10; i += 1) {
		const r = i % 2 === 0 ? outerR : innerR;
		const ang = ((-90 + i * 36) * Math.PI) / 180;
		pts.push(`${(r * Math.cos(ang)).toFixed(2)} ${(r * Math.sin(ang)).toFixed(2)}`);
	}
	return `M${pts[0]} L${pts.slice(1).join(' L')} Z`;
})();

function buildNgocLuSunPaths(cx: number, cy: number, rIn: number, rOut: number) {
	const rays = NGOC_LU_SUN_RAYS.map(({ a0, aTip, a1 }) => {
		const x0 = (cx + rIn * Math.cos(a0)).toFixed(1);
		const y0 = (cy + rIn * Math.sin(a0)).toFixed(1);
		const xt = (cx + rOut * Math.cos(aTip)).toFixed(1);
		const yt = (cy + rOut * Math.sin(aTip)).toFixed(1);
		const x1 = (cx + rIn * Math.cos(a1)).toFixed(1);
		const y1 = (cy + rIn * Math.sin(a1)).toFixed(1);
		return `M${x0} ${y0}L${xt} ${yt}L${x1} ${y1}`;
	}).join(' ');

	// Nested Đông Sơn V-chevrons ("họa tiết lông công / chữ V lồng") between each pair of rays
	const rChevA = rIn + (rOut - rIn) * 0.42;
	const rChevB = rIn + (rOut - rIn) * 0.72;
	const chevrons = NGOC_LU_SUN_RAYS.map(({ aMid }) => {
		const spread = (8.5 * Math.PI) / 180;
		const xL1 = (cx + rChevB * Math.cos(aMid - spread)).toFixed(1);
		const yL1 = (cy + rChevB * Math.sin(aMid - spread)).toFixed(1);
		const xM1 = (cx + rChevA * Math.cos(aMid)).toFixed(1);
		const yM1 = (cy + rChevA * Math.sin(aMid)).toFixed(1);
		const xR1 = (cx + rChevB * Math.cos(aMid + spread)).toFixed(1);
		const yR1 = (cy + rChevB * Math.sin(aMid + spread)).toFixed(1);
		return `M${xL1} ${yL1}L${xM1} ${yM1}L${xR1} ${yR1}`;
	}).join(' ');

	return { rays, chevrons };
}

function buildNgocLuSawtooth(cx: number, cy: number, rIn: number, rOut: number) {
	return NGOC_LU_SAWTOOTH.map(({ aL, aM, aR }) => {
		const xl = (cx + rIn * Math.cos(aL)).toFixed(1);
		const yl = (cy + rIn * Math.sin(aL)).toFixed(1);
		const xm = (cx + rOut * Math.cos(aM)).toFixed(1);
		const ym = (cy + rOut * Math.sin(aM)).toFixed(1);
		const xr = (cx + rIn * Math.cos(aR)).toFixed(1);
		const yr = (cy + rIn * Math.sin(aR)).toFixed(1);
		return `M${xl} ${yl}L${xm} ${ym}L${xr} ${yr}`;
	}).join(' ');
}

// 100% Authentic Vietnamese Trống Đồng Đông Sơn (Ngọc Lũ) Motif for the 3 Race Switcher Cards
const RaceCardBackdrop: React.FC<{ raceKey: TLeaderboardCategory }> = ({ raceKey }) => {
	const cx = 238;
	const cy = 48;
	const fadeId = `s88DsRaceFade_${raceKey}`;
	const maskId = `s88DsRaceMask_${raceKey}`;
	const { rays, chevrons } = buildNgocLuSunPaths(cx, cy, 10, 27);
	const sawPath = buildNgocLuSawtooth(cx, cy, 31, 36);

	return (
		<svg
			className={`s88-race-bg-svg is-${raceKey}`}
			viewBox='0 0 280 96'
			preserveAspectRatio='xMaxYMid slice'
			fill='none'
			aria-hidden='true'>
			<defs>
				<linearGradient id={fadeId} x1='0%' y1='0%' x2='100%' y2='0%'>
					<stop offset='0%' stopColor='#000' />
					<stop offset='34%' stopColor='#000' />
					<stop offset='66%' stopColor='#fff' stopOpacity='0.78' />
					<stop offset='100%' stopColor='#fff' />
				</linearGradient>
				<mask id={maskId}>
					<rect x='0' y='0' width='280' height='96' fill={`url(#${fadeId})`} />
				</mask>
			</defs>

			{/* Subtle Antique Corner Hairlines */}
			<path
				d='M262 8 H272 V18 M262 88 H272 V78'
				stroke='currentColor'
				strokeWidth='1.1'
				strokeLinecap='round'
				opacity='0.44'
			/>

			{/* Authentic Trống Đồng Ngọc Lũ: 14-Ray Sun + V-Chevrons + Sawtooth + Chim Lạc Ring + Tangent Circles */}
			<g mask={`url(#${maskId})`} stroke='currentColor' strokeLinecap='round' strokeLinejoin='round'>
				{/* Raised Solar Boss + 14-Ray Sun Star + Inter-Ray Feather Chevrons */}
				<circle cx={cx} cy={cy} r='8.5' strokeWidth='1.1' opacity='0.52' />
				<circle cx={cx} cy={cy} r='4.2' strokeWidth='0.85' opacity='0.46' />
				<circle cx={cx} cy={cy} r='1.8' fill='currentColor' stroke='none' opacity='0.52' />
				<path d={rays} strokeWidth='0.92' opacity='0.44' />
				<path d={chevrons} strokeWidth='0.72' opacity='0.34' />

				{/* Concentric Sawtooth / Comb Band (Hoa văn răng lược) */}
				<circle cx={cx} cy={cy} r='29.5' strokeWidth='0.82' opacity='0.38' />
				<path d={sawPath} strokeWidth='0.72' opacity='0.32' />
				<circle cx={cx} cy={cy} r='38' strokeWidth='0.82' opacity='0.36' />

				{/* Crisp 5-Pointed Vietnamese Star Orbit Band */}
				{NGOC_LU_STARS.map((deg) => {
					const rad = (deg * Math.PI) / 180;
					const bx = (cx + 49 * Math.cos(rad)).toFixed(1);
					const by = (cy + 49 * Math.sin(rad)).toFixed(1);
					return (
						<path
							key={deg}
							d={VN_FIVE_STAR_PATH}
							fill='currentColor'
							fillOpacity='0.34'
							stroke='currentColor'
							strokeWidth='0.5'
							strokeOpacity='0.52'
							transform={`translate(${bx} ${by}) rotate(${deg + 90}) scale(1.05)`}
						/>
					);
				})}

				{/* Outer Tangent Circle-Dot Band (Vòng tròn tiếp tuyến có chấm tâm) */}
				<circle cx={cx} cy={cy} r='60' strokeWidth='0.8' opacity='0.32' />
				<circle cx={cx} cy={cy} r='72' strokeWidth='0.75' opacity='0.26' />
				{NGOC_LU_TANGENT_DOTS.map((ang, i) => {
					const x = (cx + 66 * Math.cos(ang)).toFixed(1);
					const y = (cy + 66 * Math.sin(ang)).toFixed(1);
					return (
						<g key={i} opacity='0.34'>
							<circle cx={x} cy={y} r='3.3' strokeWidth='0.7' />
							<circle cx={x} cy={y} r='1' fill='currentColor' stroke='none' />
						</g>
					);
				})}
			</g>
		</svg>
	);
};

// 100% Authentic Trống Đồng Ngọc Lũ + 5-Pointed Stars Lacquer Backdrop for #1 Gold, #2 Silver, #3 Bronze Trophy Cards
const PodiumCardBackdrop: React.FC<{ variant: 'gold' | 'silver' | 'bronze' }> = ({ variant }) => {
	const cx = 160;
	const cy = 104;
	const { rays, chevrons } = buildNgocLuSunPaths(cx, cy, 42, 70);
	const sawPath = buildNgocLuSawtooth(cx, cy, 76, 83);
	const ringOpacity = variant === 'gold' ? 0.36 : 0.28;

	return (
		<svg
			className={`s88-podium-bg-svg is-${variant}`}
			viewBox='0 0 320 260'
			preserveAspectRatio='xMidYMin slice'
			fill='none'
			aria-hidden='true'>
			{/* Antique Corner Hairline Framing Brackets */}
			<path
				d='M14 26 V14 H26 M294 14 H306 V26'
				stroke='currentColor'
				strokeWidth='1.15'
				strokeLinecap='round'
				opacity={variant === 'gold' ? '0.48' : '0.36'}
			/>

			{/* Centered 14-Ray Ngọc Lũ Sunburst + Sawtooth + 5-Pointed Star Ring */}
			<g stroke='currentColor' strokeLinecap='round' strokeLinejoin='round'>
				<path d={rays} strokeWidth='0.95' opacity={ringOpacity} />
				<path d={chevrons} strokeWidth='0.75' opacity={ringOpacity * 0.78} />
				<circle cx={cx} cy={cy} r='73' strokeWidth='0.85' opacity={ringOpacity} />
				<path d={sawPath} strokeWidth='0.72' opacity={ringOpacity * 0.82} />
				<circle cx={cx} cy={cy} r='86' strokeWidth='0.8' opacity={ringOpacity * 0.85} />

				{NGOC_LU_STARS.map((deg) => {
					const rad = (deg * Math.PI) / 180;
					const bx = (cx + 101 * Math.cos(rad)).toFixed(1);
					const by = (cy + 101 * Math.sin(rad)).toFixed(1);
					return (
						<path
							key={deg}
							d={VN_FIVE_STAR_PATH}
							fill='currentColor'
							fillOpacity={variant === 'gold' ? '0.34' : '0.24'}
							stroke='currentColor'
							strokeWidth='0.52'
							strokeOpacity={ringOpacity}
							transform={`translate(${bx} ${by}) rotate(${deg + 90}) scale(1.12)`}
						/>
					);
				})}

				<circle
					cx={cx}
					cy={cy}
					r='117'
					strokeWidth='0.75'
					strokeDasharray='3 6'
					opacity={ringOpacity * 0.65}
				/>
			</g>
		</svg>
	);
};

// Sculpted VIP Foil Reward Certificate Embedded Directly on Top 1-2-3 Podium Cards
const PodiumRewardCardVisual: React.FC<{
	variant: 'gold' | 'silver' | 'bronze';
	rankNum: 1 | 2 | 3;
	category: TLeaderboardCategory;
	rewardVal: number;
	giftText: string;
	statusNode: React.ReactNode;
}> = ({ variant, rankNum, category, rewardVal, giftText, statusNode }) => {
	const uid = useId().replace(/:/g, '');
	const sealGradId = `s88-seal-${variant}-${uid}`;
	const giftIcon =
		category === 'resource' ? 'Dns' : category === 'ai' ? 'Memory' : 'CardGiftcard';
	const categoryTag =
		category === 'resource'
			? 'GIẢI KHO TÀI NGUYÊN'
			: category === 'ai'
			? 'GIẢI PHẦN MỀM & AI'
			: 'GIẢI DỊCH VỤ MXH';

	const sealStops =
		variant === 'gold'
			? ['#fffbeb', '#fde047', '#ca8a04', '#713f12']
			: variant === 'silver'
			? ['#ffffff', '#e2e8f0', '#94a3b8', '#475569']
			: ['#ffedd5', '#fdba74', '#c2410c', '#6c240a'];

	return (
		<div className={`s88-trophy-reward-card is-${variant}`}>
			{/* Delicate Guilloche Foil Wave + Corner Certificate Hairlines */}
			<svg
				className='s88-trophy-reward-wave'
				viewBox='0 0 300 132'
				preserveAspectRatio='none'
				fill='none'
				aria-hidden='true'>
				<path
					d='M-10 96 C64 42, 145 124, 228 56 C268 24, 290 36, 312 16'
					stroke='currentColor'
					strokeWidth='0.95'
					opacity='0.24'
				/>
				<path
					d='M-10 110 C72 56, 152 134, 236 68 C274 38, 294 50, 312 30'
					stroke='currentColor'
					strokeWidth='0.8'
					opacity='0.16'
				/>
			</svg>

			{/* Top Header: S88 Brand Seal + Category Label + Qualification Badge */}
			<div className='s88-trophy-reward-head'>
				<div className='d-flex align-items-center gap-2 min-w-0'>
					<span className={`s88-trophy-reward-logo is-${variant}`}>
						<img src='/assets/s88/s88-logo.png' alt='S88' />
					</span>
					<span className='s88-trophy-reward-kicker text-truncate'>{categoryTag}</span>
				</div>
				{statusNode}
			</div>

			{/* Center VIP Ticket Body: Sculpted Coin Seal + Cash Prize Left | Perforated Rank Stub Right */}
			<div className='s88-trophy-ticket-mid'>
				<div className='d-flex align-items-center gap-2 min-w-0 flex-grow-1'>
					<svg
						width='38'
						height='38'
						viewBox='0 0 40 40'
						fill='none'
						className='s88-trophy-seal-svg flex-shrink-0'
						aria-hidden='true'>
						<defs>
							<linearGradient
								id={sealGradId}
								x1='4'
								y1='4'
								x2='36'
								y2='36'
								gradientUnits='userSpaceOnUse'>
								<stop offset='0%' stopColor={sealStops[0]} />
								<stop offset='40%' stopColor={sealStops[1]} />
								<stop offset='78%' stopColor={sealStops[2]} />
								<stop offset='100%' stopColor={sealStops[3]} />
							</linearGradient>
						</defs>
						<circle
							cx='20'
							cy='20'
							r='18'
							fill={`url(#${sealGradId})`}
							fillOpacity='0.22'
							stroke={`url(#${sealGradId})`}
							strokeWidth='1.35'
						/>
						<circle
							cx='20'
							cy='20'
							r='13.5'
							stroke={`url(#${sealGradId})`}
							strokeWidth='0.8'
							strokeDasharray='2.2 2.2'
							opacity='0.8'
						/>
						<path
							d={VN_FIVE_STAR_PATH}
							fill={`url(#${sealGradId})`}
							transform='translate(20 20) scale(1.42)'
						/>
					</svg>

					<div className='min-w-0 text-start lh-sm'>
						<div className='s88-trophy-cash-lbl'>Thưởng tiền mặt ví S88</div>
						<div className={`s88-trophy-reward-cash s88-num is-${variant}`}>
							+{formatVnd(rewardVal)}
						</div>
					</div>
				</div>

				<div className={`s88-trophy-ticket-stub is-${variant}`} aria-hidden='true'>
					<span className='s88-trophy-stub-top'>TOP</span>
					<span className='s88-trophy-stub-num s88-num'>0{rankNum}</span>
				</div>
			</div>

			{/* Bottom Highlighted Gift Bonus Strip with Sculpted Icon Tile */}
			{giftText && (
				<div className={`s88-trophy-reward-gift is-${variant}`}>
					<span className={`s88-trophy-gift-ico is-${variant}`}>
						<Icon icon={giftIcon} size='sm' />
					</span>
					<div className='min-w-0 text-start lh-sm flex-grow-1'>
						<div className='s88-trophy-gift-sub'>Quà tặng kèm theo giải</div>
						<div className='s88-trophy-gift-name text-truncate' title={giftText}>
							{giftText}
						</div>
					</div>
				</div>
			)}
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
							Vinh danh theo 3 mảng dịch vụ • Reset 00:00 mùng 1 hàng tháng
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
								? 'Inventory2'
								: category === 'ai'
								? 'Memory'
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
						<div className='s88-race-tabs mb-4' role='tablist' aria-label='Chọn bảng đua top'>
							{orderedCategories.map((cat) => {
								const isActive = cat.key === category;
								const meta = RACE_META[cat.key] || RACE_META.smm;
								return (
									<button
										key={cat.key}
										type='button'
										role='tab'
										aria-selected={isActive}
										className={classNames(
											's88-race-pill',
											`is-${meta.tone}`,
											{ 'is-active': isActive },
										)}
										onClick={() => setCategory(cat.key)}>
										<RaceCardBackdrop raceKey={cat.key} />
										<span className={`s88-race-ico is-${meta.tone}`}>
											<Icon icon={meta.icon} />
										</span>
										<span className='min-w-0 flex-grow-1'>
											<span className='fw-bold text-truncate d-block s88-race-title'>
												{cat.label}
											</span>
											<span className='s88-race-sub text-truncate'>
												{meta.sub}
											</span>
										</span>
										{isActive && (
											<span
												className={`s88-race-live-dot is-${meta.tone}`}
												aria-hidden='true'
											/>
										)}
									</button>
								);
							})}
						</div>

						{/* ============================================================
						 * 2. CINEMATIC OBSIDIAN CHAMPIONSHIP STAGE (REAL DEPTH + FLOOR + SPARKS)
						 * ============================================================ */}
						<div className={`s88-podium-arena is-race-${category} mb-4`}>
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

							{/* Signature Sculpted Top 1-2-3 Championship Trophy Cards with Embedded S88 Prize Art */}
							<div
								className='row g-3 g-lg-4 align-items-end pt-md-2 position-relative s88-podium-stage-row'
								style={{ zIndex: 2 }}>
								{podiumSlots.map((slot) => {
									const e = slot.entry;
									const rewardVal = e
										? e.projected_reward
										: slot.tier?.reward || 0;
									const giftText =
										(e ? e.gift_item : slot.tier?.gift_item) || '';
									const plinthSub =
										slot.rankNum === 1
											? 'QUÁN QUÂN'
											: slot.rankNum === 2
											? 'Á QUÂN'
											: 'HẠNG BA';

									const statusChip = e ? (
										<span
											className={classNames('s88-trophy-status', {
												'is-ok': e.awarded || e.qualified,
												'is-warn': !e.awarded && !e.qualified,
											})}>
											{e.awarded
												? 'Đã trao'
												: e.qualified
												? 'Đủ mốc ✓'
												: `Thiếu ${formatMetric(
														e.shortfall_to_qualify,
														unit,
												  )}`}
										</span>
									) : null;

									return (
										<div className={slot.colCls} key={slot.rankNum}>
											<div
												className={`s88-trophy-card is-${slot.variant}`}
												onMouseMove={handleCardSpot}>
												<PodiumCardBackdrop variant={slot.variant} />
												<span
													className={`s88-podium-sheen is-${slot.variant}`}
													aria-hidden='true'
												/>

												{/* Subtle Sculpted Rank Number Watermark */}
												<span
													className={`s88-trophy-watermark is-${slot.variant} s88-num`}
													aria-hidden='true'>
													0{slot.rankNum}
												</span>

												{/* Upper Metallic Champion Identity Zone */}
												<div className='s88-trophy-head'>
													<span
														className={`s88-trophy-rank-pill is-${slot.variant}`}>
														<span className='s88-trophy-rank-dot' />
														<span>
															TOP 0{slot.rankNum} · {plinthSub}
														</span>
													</span>

													<ChampionAvatarFrame
														variant={slot.variant}
														rankNum={slot.rankNum}
														initials={
															e ? getInitials(e.display_name) : '?'
														}
													/>

													<div className='s88-trophy-name text-truncate'>
														{e ? e.display_name : 'Đang chờ chủ nhân'}
													</div>

													<div
														className={`s88-trophy-score s88-num is-${slot.variant}`}>
														{e ? formatMetric(e.metric_value, unit) : '—'}
													</div>

													<div className='s88-trophy-meta'>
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

												{/* Embedded Visual S88 Metallic Prize Card */}
												<PodiumRewardCardVisual
													variant={slot.variant}
													rankNum={slot.rankNum}
													category={category}
													rewardVal={rewardVal}
													giftText={giftText}
													statusNode={statusChip}
												/>

												{/* Integrated Brushed Metallic Pedestal Base Strip */}
												<div
													className={`s88-trophy-base-bar is-${slot.variant}`}
													aria-hidden='true'>
													<span className='s88-trophy-base-rank s88-num'>
														#0{slot.rankNum}
													</span>
													<span className='s88-trophy-base-tag'>
														{slot.medalLabel}
													</span>
												</div>
											</div>
										</div>
									);
								})}
							</div>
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
																			<span
																				className={classNames(
																					'fw-bold small s88-lb-row-name',
																					`is-${rv}`,
																				)}>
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
																	<td
																		className={classNames(
																			'fw-bold s88-num s88-lb-row-score',
																			`is-${rv}`,
																		)}>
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
													<strong>Dịch vụ MXH:</strong> Đơn MXH &amp; Gói
													VIP hoàn thành trong tháng.
												</li>
												<li>
													<strong>Kho Tài Nguyên MMO:</strong> Đơn Via,
													Clone, BM Ads &amp; Proxy hoàn thành.
												</li>
												<li>
													<strong>Phần mềm &amp; AI:</strong> Đơn mua mới
													&amp; gia hạn gói AI, Thiết kế và Phần mềm bản
													quyền.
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
