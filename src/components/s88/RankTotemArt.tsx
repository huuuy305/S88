import React, { useId } from 'react';
import { TAvatarRank } from './UserAvatar';

export interface IRankTotemMeta {
	beast: string;
	sealLabel: string;
	roleTitle: string;
	badge: string;
	shortLabel: string;
	cardArt: string;
	bannerArt: string;
	bannerScreenBlend?: boolean;
}

const ASSET_VER = 'v12';

export const RANK_TOTEM_META: Record<TAvatarRank, IRankTotemMeta> = {
	member: {
		beast: 'Bạch Hổ',
		sealLabel: 'Bạch Hổ',
		roleTitle: 'Bạch Hổ · Viền Emerald',
		badge: 'S88 EMERALD · BẠCH HỔ',
		shortLabel: 'Thành viên',
		cardArt: `/assets/s88/ranks/member-tiger.svg?${ASSET_VER}`,
		bannerArt: `/assets/s88/ranks/member-tiger.svg?${ASSET_VER}`,
	},
	ctv: {
		beast: 'Thiên Ưng',
		sealLabel: 'Thiên Ưng',
		roleTitle: 'Thiên Ưng · Viền Cobalt',
		badge: 'S88 COBALT · THIÊN ƯNG',
		shortLabel: 'Cộng tác viên',
		cardArt: `/assets/s88/ranks/ctv-falcon.svg?${ASSET_VER}`,
		bannerArt: `/assets/s88/ranks/ctv-falcon.svg?${ASSET_VER}`,
	},
	agency: {
		beast: 'Thiên Phượng',
		sealLabel: 'Thiên Phượng',
		roleTitle: 'Thiên Phượng · Viền Ruby',
		badge: 'S88 RUBY · THIÊN PHƯỢNG',
		shortLabel: 'Đại lý',
		cardArt: `/assets/s88/ranks/agency-phoenix.svg?${ASSET_VER}`,
		bannerArt: `/assets/s88/ranks/agency-phoenix.svg?${ASSET_VER}`,
	},
	npp: {
		beast: 'Hoàng Long',
		sealLabel: 'Hoàng Long',
		roleTitle: 'Hoàng Long · Viền Champagne',
		badge: 'S88 SIGNATURE · HOÀNG LONG',
		shortLabel: 'Nhà phân phối',
		cardArt: `/assets/s88/ranks/npp-dragon-head.svg?${ASSET_VER}`,
		bannerArt: `/assets/s88/ranks/npp-dragon-head.svg?${ASSET_VER}`,
	},
	admin: {
		beast: 'S88 Signature',
		sealLabel: 'S88 Signature',
		roleTitle: 'S88 Signature · Quản trị',
		badge: 'S88 SIGNATURE · QUẢN TRỊ',
		shortLabel: 'Admin',
		cardArt: `/assets/s88/ranks/admin-crown.svg?${ASSET_VER}`,
		bannerArt: `/assets/s88/ranks/admin-crown.svg?${ASSET_VER}`,
	},
	support: {
		beast: 'Nguyệt Quế',
		sealLabel: 'Nguyệt Quế',
		roleTitle: 'Nguyệt Quế · CSKH',
		badge: 'S88 CONCIERGE · NGUYỆT QUẾ',
		shortLabel: 'CSKH',
		cardArt: `/assets/s88/ranks/support-laurel.svg?${ASSET_VER}`,
		bannerArt: `/assets/s88/ranks/support-laurel.svg?${ASSET_VER}`,
	},
	unfunded: {
		beast: 'Khởi Nguyên',
		sealLabel: 'Khởi Nguyên',
		roleTitle: 'Tiêu chuẩn · Sẵn sàng',
		badge: 'S88 STANDARD · KHỞI NGUYÊN',
		shortLabel: 'Mặc định',
		cardArt: `/assets/s88/ranks/support-laurel.svg?${ASSET_VER}`,
		bannerArt: `/assets/s88/ranks/support-laurel.svg?${ASSET_VER}`,
	},
};

/** High-detail luxury sculpted guardian emblem for VIP tier cards (Profile & Landing) */
export const RankTotemGlyph: React.FC<{
	rank: TAvatarRank;
	className?: string;
}> = ({ rank, className }) => {
	const meta = RANK_TOTEM_META[rank] || RANK_TOTEM_META.member;
	return (
		<img
			src={meta.cardArt}
			alt=''
			aria-hidden='true'
			loading='lazy'
			decoding='async'
			draggable={false}
			className={`s88-rank-totem-img is-rank-${rank}${className ? ` ${className}` : ''}`}
		/>
	);
};

/** Full-bleed Priority Banking Hero Banner Backdrop featuring silk guilloché waves + sculpted guardian art */
export const RankBannerBackdrop: React.FC<{ rank: TAvatarRank }> = ({ rank }) => {
	const uid = useId().replace(/:/g, '');
	const waveGrad = `s88RkWave_${uid}`;
	const ringGrad = `s88RkRing_${uid}`;
	const glowGrad = `s88RkGlow_${uid}`;
	const meta = RANK_TOTEM_META[rank] || RANK_TOTEM_META.member;

	const palette =
		rank === 'member'
			? { c1: '#d1fae5', c2: '#34d399', c3: '#059669', glow: '#10b981' }
			: rank === 'ctv'
			? { c1: '#e0f2fe', c2: '#38bdf8', c3: '#2563eb', glow: '#0ea5e9' }
			: rank === 'agency'
			? { c1: '#ffe4e6', c2: '#fb7185', c3: '#be123c', glow: '#e11d48' }
			: rank === 'npp'
			? { c1: '#fef9c3', c2: '#f5c85b', c3: '#b45309', glow: '#f59e0b' }
			: rank === 'admin'
			? { c1: '#fdf0c9', c2: '#e2b866', c3: '#9e6e2c', glow: '#f43f5e' }
			: rank === 'support'
			? { c1: '#ccfbf1', c2: '#2dd4bf', c3: '#0f766e', glow: '#14b8a6' }
			: { c1: '#e2e8f0', c2: '#94a3b8', c3: '#475569', glow: '#64748b' };

	return (
		<>
			<svg
				viewBox='0 0 1200 340'
				preserveAspectRatio='xMidYMid slice'
				fill='none'
				className='s88-pm-emblem-svg'
				aria-hidden='true'>
				<defs>
					<linearGradient id={waveGrad} x1='0%' y1='100%' x2='100%' y2='0%'>
						<stop offset='0%' stopColor={palette.c1} stopOpacity='0.02' />
						<stop offset='38%' stopColor={palette.c2} stopOpacity='0.14' />
						<stop offset='74%' stopColor={palette.c1} stopOpacity='0.34' />
						<stop offset='100%' stopColor={palette.c3} stopOpacity='0.16' />
					</linearGradient>
					<linearGradient id={ringGrad} x1='0%' y1='0%' x2='100%' y2='100%'>
						<stop offset='0%' stopColor={palette.c1} stopOpacity='0.58' />
						<stop offset='52%' stopColor={palette.c2} stopOpacity='0.36' />
						<stop offset='100%' stopColor={palette.c3} stopOpacity='0.16' />
					</linearGradient>
					<radialGradient id={glowGrad} cx='86%' cy='44%' r='26%'>
						<stop offset='0%' stopColor={palette.glow} stopOpacity='0.18' />
						<stop offset='52%' stopColor={palette.c3} stopOpacity='0.05' />
						<stop offset='100%' stopColor='#000000' stopOpacity='0' />
					</radialGradient>
				</defs>

				<rect x='0' y='0' width='1200' height='340' fill={`url(#${glowGrad})`} />

				{/* Sweeping silk / guilloché waves matching Partner Priority Banner */}
				<g stroke={`url(#${waveGrad})`} strokeLinecap='round'>
					<path
						d='M-40 315 C190 250, 390 328, 635 208 C830 112, 995 148, 1240 42'
						strokeWidth='1.15'
						opacity='0.95'
					/>
					<path
						d='M-40 295 C200 230, 405 304, 648 190 C840 98, 1006 132, 1240 24'
						strokeWidth='0.95'
						opacity='0.82'
					/>
					<path
						d='M-40 276 C208 212, 420 280, 660 172 C852 84, 1020 116, 1240 6'
						strokeWidth='0.85'
						opacity='0.66'
					/>
					<path
						d='M-40 336 C220 282, 460 332, 710 226 C900 144, 1055 186, 1240 96'
						strokeWidth='0.9'
						opacity='0.62'
					/>
					<path
						d='M210 360 C430 264, 575 190, 765 170 C950 150, 1075 256, 1240 218'
						strokeWidth='0.85'
						opacity='0.5'
					/>
				</g>

				{/* Subtle medallion aura ring anchored behind right-side symbolic crest */}
				<g stroke={`url(#${ringGrad})`}>
					<circle cx='1004' cy='138' r='164' strokeWidth='0.85' opacity='0.26' />
					<circle
						cx='1004'
						cy='138'
						r='132'
						strokeWidth='0.75'
						strokeDasharray='3 6'
						opacity='0.34'
					/>
				</g>
			</svg>

			{/* Sculpted Luxury Guardian Artwork Layer */}
			<div
				className={`s88-pm-emblem-art is-rank-${rank}${
					meta.bannerScreenBlend ? ' is-screen' : ''
				}`}
				aria-hidden='true'>
				<img
					src={meta.bannerArt}
					alt=''
					loading='eager'
					decoding='async'
					draggable={false}
				/>
			</div>
		</>
	);
};

