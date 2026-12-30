import React, { useId } from 'react';
import { TAvatarRank } from './UserAvatar';

export const RANK_TOTEM_META: Record<
	TAvatarRank,
	{ beast: string; roleTitle: string; badge: string; shortLabel: string }
> = {
	member: {
		beast: 'Thanh Lang',
		roleTitle: 'Thanh Lang · Sói Lục Bảo',
		badge: 'THANH LANG · SÓI LỤC BẢO',
		shortLabel: 'Thành viên',
	},
	ctv: {
		beast: 'Lam Ưng',
		roleTitle: 'Lam Ưng · Đại Bàng Xanh',
		badge: 'LAM ƯNG · ĐẠI BÀNG XANH',
		shortLabel: 'Cộng tác viên',
	},
	agency: {
		beast: 'Tử Phượng',
		roleTitle: 'Tử Phượng · Phượng Hoàng Tím',
		badge: 'TỬ PHƯỢNG · PHƯỢNG HOÀNG TÍM',
		shortLabel: 'Đại lý',
	},
	npp: {
		beast: 'Kim Long',
		roleTitle: 'Kim Long · Rồng Vàng 24K',
		badge: 'KIM LONG · RỒNG VÀNG 24K',
		shortLabel: 'Nhà phân phối',
	},
	admin: {
		beast: 'Hồng Lân',
		roleTitle: 'S88 Signature · Quản trị',
		badge: 'S88 SIGNATURE · QUẢN TRỊ',
		shortLabel: 'Admin',
	},
	support: {
		beast: 'Bạch Hạc',
		roleTitle: 'Concierge · CSKH',
		badge: 'CONCIERGE · CSKH',
		shortLabel: 'CSKH',
	},
	unfunded: {
		beast: 'Khởi Điểm',
		roleTitle: 'Tiêu chuẩn · Sẵn sàng',
		badge: 'TIÊU CHUẨN · KHỞI ĐẦU',
		shortLabel: 'Mặc định',
	},
};

/** Sharp, heraldic geometric guardian-beast emblem usable in both VIP cards and banners */
export const RankTotemGlyph: React.FC<{
	rank: TAvatarRank;
	className?: string;
	strokeColor?: string;
	fillColor?: string;
}> = ({ rank, className, strokeColor = 'currentColor', fillColor = 'currentColor' }) => (
	<svg
		viewBox='0 0 220 220'
		fill='none'
		className={className}
		aria-hidden='true'>
		{/* MEMBER: THANH LANG (Emerald Heraldic Wolf Head) */}
		{rank === 'member' && (
			<g stroke={strokeColor} strokeLinejoin='round' strokeLinecap='round'>
				{/* Outer silhouette filled softly */}
				<path
					d='M110 198 L72 168 L52 126 L36 106 L58 92 L46 66 L74 68 L62 22 L94 56 L110 46 L126 56 L158 22 L146 68 L174 66 L162 92 L184 106 L168 126 L148 168 Z'
					fill={fillColor}
					fillOpacity='0.14'
					strokeWidth='2.4'
				/>
				{/* Inner ear triangles */}
				<path d='M70 36 L86 58 L74 62 Z' fill={fillColor} fillOpacity='0.22' strokeWidth='1.6' />
				<path d='M150 36 L134 58 L146 62 Z' fill={fillColor} fillOpacity='0.22' strokeWidth='1.6' />
				{/* Fierce forehead armor ridge & muzzle facets */}
				<path d='M110 46 L94 82 L110 100 L126 82 Z' fill={fillColor} fillOpacity='0.2' strokeWidth='1.9' />
				<path d='M94 82 L68 96 L84 120 L110 100' strokeWidth='1.8' />
				<path d='M126 82 L152 96 L136 120 L110 100' strokeWidth='1.8' />
				{/* Piercing slanted diamond wolf eyes */}
				<path d='M76 106 L96 112 L88 122 L72 114 Z' fill={fillColor} fillOpacity='0.65' strokeWidth='1.2' />
				<path d='M144 106 L124 112 L132 122 L148 114 Z' fill={fillColor} fillOpacity='0.65' strokeWidth='1.2' />
				{/* Angular snout bridge & cheek blades */}
				<path d='M110 100 L96 142 L110 156 L124 142 Z' strokeWidth='2' />
				<path d='M52 126 L88 134 L72 168' strokeWidth='1.6' />
				<path d='M168 126 L132 134 L148 168' strokeWidth='1.6' />
				{/* Nose & jaw crest */}
				<path d='M98 148 L110 162 L122 148 L110 144 Z' fill={fillColor} fillOpacity='0.52' strokeWidth='1.4' />
				<path d='M86 164 L110 190 L134 164 L110 172 Z' strokeWidth='1.8' />
			</g>
		)}

		{/* CTV: LAM ƯNG (Cobalt Spread-Winged Eagle / Falcon Crest) */}
		{rank === 'ctv' && (
			<g stroke={strokeColor} strokeLinejoin='round' strokeLinecap='round'>
				{/* Left & right soaring razor wings */}
				<path
					d='M100 106 L18 52 L34 84 L12 78 L42 108 L26 110 L58 134 L48 142 L86 154 L100 132 Z'
					fill={fillColor}
					fillOpacity='0.16'
					strokeWidth='2.2'
				/>
				<path
					d='M120 106 L202 52 L186 84 L208 78 L178 108 L194 110 L162 134 L172 142 L134 154 L120 132 Z'
					fill={fillColor}
					fillOpacity='0.16'
					strokeWidth='2.2'
				/>
				{/* Inner wing feather ribs */}
				<path d='M36 74 L92 114 M48 102 L92 126 M62 128 L94 140' strokeWidth='1.5' opacity='0.72' />
				<path d='M184 74 L128 114 M172 102 L128 126 M158 128 L126 140' strokeWidth='1.5' opacity='0.72' />
				{/* Eagle fierce torso & chevron tail */}
				<path
					d='M110 66 L128 96 L124 146 L110 194 L96 146 L92 96 Z'
					fill={fillColor}
					fillOpacity='0.22'
					strokeWidth='2.2'
				/>
				<path d='M110 148 L96 176 L110 194 L124 176 Z' fill={fillColor} fillOpacity='0.18' strokeWidth='1.6' />
				{/* Proud crested eagle head & sharp hooked beak */}
				<path
					d='M96 66 L112 32 L124 44 L144 48 L126 58 L128 72 L110 82 L94 74 Z'
					fill={fillColor}
					fillOpacity='0.26'
					strokeWidth='2.1'
				/>
				<path d='M112 50 L122 52 L114 57 Z' fill={fillColor} fillOpacity='0.75' stroke='none' />
				<circle cx='110' cy='112' r='10' strokeWidth='1.7' />
				<path d='M110 104 L116 112 L110 120 L104 112 Z' fill={fillColor} fillOpacity='0.48' strokeWidth='1.1' />
			</g>
		)}

		{/* AGENCY: TỬ PHƯỢNG (Violet Crowned Rising Phoenix) */}
		{rank === 'agency' && (
			<g stroke={strokeColor} strokeLinejoin='round' strokeLinecap='round'>
				{/* Crown crest plumes */}
				<path d='M110 20 L118 46 L110 56 L102 46 Z' fill={fillColor} fillOpacity='0.34' strokeWidth='1.8' />
				<path d='M90 30 L104 54 L94 58 Z' fill={fillColor} fillOpacity='0.22' strokeWidth='1.6' />
				<path d='M130 30 L116 54 L126 58 Z' fill={fillColor} fillOpacity='0.22' strokeWidth='1.6' />
				{/* Sweeping arched flame wings */}
				<path
					d='M98 112 C68 78, 34 64, 18 40 C26 70, 20 88, 38 106 C26 106, 30 122, 54 134 C46 142, 62 152, 92 146 Z'
					fill={fillColor}
					fillOpacity='0.16'
					strokeWidth='2.2'
				/>
				<path
					d='M122 112 C152 78, 186 64, 202 40 C194 70, 200 88, 182 106 C194 106, 190 122, 166 134 C174 142, 158 152, 128 146 Z'
					fill={fillColor}
					fillOpacity='0.16'
					strokeWidth='2.2'
				/>
				{/* Inner flame arcs */}
				<path d='M36 66 C58 84, 76 98, 92 116 M48 106 C66 116, 80 124, 92 132' strokeWidth='1.5' opacity='0.75' />
				<path d='M184 66 C162 84, 144 98, 128 116 M172 106 C154 116, 140 124, 128 132' strokeWidth='1.5' opacity='0.75' />
				{/* Elegant phoenix body & radiant core */}
				<path
					d='M110 56 C122 72, 126 98, 122 138 L110 156 L98 138 C94 98, 98 72, 110 56 Z'
					fill={fillColor}
					fillOpacity='0.22'
					strokeWidth='2.1'
				/>
				<path d='M110 86 L118 106 L110 128 L102 106 Z' fill={fillColor} fillOpacity='0.52' strokeWidth='1.3' />
				{/* Triple flowing royal tail feathers */}
				<path d='M110 154 C110 174, 116 186, 110 202 C104 186, 110 174, 110 154 Z' fill={fillColor} fillOpacity='0.25' strokeWidth='1.8' />
				<path d='M100 148 C88 168, 72 178, 70 198 C84 188, 96 172, 102 156' strokeWidth='1.8' />
				<path d='M120 148 C132 168, 148 178, 150 198 C136 188, 124 172, 118 156' strokeWidth='1.8' />
			</g>
		)}

		{/* NPP: KIM LONG (Imperial Gold 24K Dragon Emblem) */}
		{rank === 'npp' && (
			<g stroke={strokeColor} strokeLinejoin='round' strokeLinecap='round'>
				{/* Imperial Dragon Halo Ring */}
				<circle cx='110' cy='112' r='82' strokeWidth='1.4' strokeDasharray='6 6' opacity='0.5' />
				{/* Coiled Imperial Dragon S-body framing center pearl */}
				<path
					d='M146 58 C176 78, 184 126, 158 158 C134 186, 84 190, 58 164 C38 144, 38 112, 54 90 C44 124, 62 154, 96 160 C128 166, 158 144, 158 110 C158 88, 148 72, 134 62 Z'
					fill={fillColor}
					fillOpacity='0.18'
					strokeWidth='2.2'
				/>
				{/* Dragon spine fins along curve */}
				<path
					d='M168 92 L182 88 L173 106 M172 118 L186 122 L169 132 M156 154 L166 166 L146 166 M118 178 L118 192 L104 180 M72 170 L62 184 L58 166'
					strokeWidth='1.6'
					opacity='0.8'
				/>
				{/* Fierce Dragon Head facing right-up with horns & whiskers */}
				<path
					d='M72 78 L88 52 L114 42 L134 26 L126 52 L148 42 L136 62 L152 68 L138 78 L148 92 L124 90 L114 104 L96 96 L84 108 L78 88 L60 88 Z'
					fill={fillColor}
					fillOpacity='0.26'
					strokeWidth='2.2'
				/>
				{/* Blazing eye & jaw line */}
				<path d='M104 68 L122 64 L118 74 L106 74 Z' fill={fillColor} fillOpacity='0.78' stroke='none' />
				<path d='M138 78 C154 78, 166 72, 174 60' strokeWidth='1.4' opacity='0.75' />
				<path d='M140 88 C158 92, 168 98, 178 96' strokeWidth='1.4' opacity='0.7' />
				{/* Blazing Sacred Pearl inside Dragon's embrace */}
				<circle cx='106' cy='128' r='16' fill={fillColor} fillOpacity='0.22' strokeWidth='1.9' />
				<path
					d='M106 106 L111 123 L128 128 L111 133 L106 150 L101 133 L84 128 L101 123 Z'
					fill={fillColor}
					fillOpacity='0.6'
					stroke='none'
				/>
			</g>
		)}

		{/* ADMIN / SUPPORT / DEFAULT: Crowned Heraldic Shield */}
		{(rank === 'admin' || rank === 'support' || rank === 'unfunded') && (
			<g stroke={strokeColor} strokeLinejoin='round' strokeLinecap='round'>
				<path
					d='M110 26 L172 52 L164 126 C158 164, 134 186, 110 198 C86 186, 62 164, 56 126 L48 52 Z'
					fill={fillColor}
					fillOpacity='0.14'
					strokeWidth='2.3'
				/>
				<path
					d='M110 46 L152 64 L146 120 C142 148, 126 164, 110 174 C94 164, 78 148, 74 120 L68 64 Z'
					strokeWidth='1.6'
					opacity='0.7'
				/>
				<path
					d='M110 72 L120 100 L148 110 L120 120 L110 148 L100 120 L72 110 L100 100 Z'
					fill={fillColor}
					fillOpacity='0.42'
					strokeWidth='1.4'
				/>
				<path d='M84 52 L92 38 L104 48 L110 34 L116 48 L128 38 L136 52' strokeWidth='1.8' />
			</g>
		)}
	</svg>
);

/** Full-bleed Priority Banking Hero Banner Backdrop featuring the Rank Guardian Totem */
export const RankBannerBackdrop: React.FC<{ rank: TAvatarRank }> = ({ rank }) => {
	const uid = useId().replace(/:/g, '');
	const waveGrad = `s88RkWave_${uid}`;
	const emblemGrad = `s88RkEmb_${uid}`;
	const glowGrad = `s88RkGlow_${uid}`;

	const palette =
		rank === 'member'
			? { c1: '#d1fae5', c2: '#34d399', c3: '#059669', glow: '#10b981' }
			: rank === 'ctv'
			? { c1: '#e0f2fe', c2: '#38bdf8', c3: '#2563eb', glow: '#0ea5e9' }
			: rank === 'agency'
			? { c1: '#f5f3ff', c2: '#c084fc', c3: '#7c3aed', glow: '#a855f7' }
			: rank === 'npp'
			? { c1: '#fef9c3', c2: '#f5c85b', c3: '#b45309', glow: '#f59e0b' }
			: rank === 'admin'
			? { c1: '#fdf0c9', c2: '#e2b866', c3: '#9e6e2c', glow: '#f43f5e' }
			: rank === 'support'
			? { c1: '#ccfbf1', c2: '#2dd4bf', c3: '#0f766e', glow: '#14b8a6' }
			: { c1: '#e2e8f0', c2: '#94a3b8', c3: '#475569', glow: '#64748b' };

	return (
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
				<linearGradient id={emblemGrad} x1='0%' y1='0%' x2='100%' y2='100%'>
					<stop offset='0%' stopColor={palette.c1} stopOpacity='0.72' />
					<stop offset='52%' stopColor={palette.c2} stopOpacity='0.48' />
					<stop offset='100%' stopColor={palette.c3} stopOpacity='0.26' />
				</linearGradient>
				<radialGradient id={glowGrad} cx='63%' cy='50%' r='28%'>
					<stop offset='0%' stopColor={palette.glow} stopOpacity='0.24' />
					<stop offset='56%' stopColor={palette.c3} stopOpacity='0.08' />
					<stop offset='100%' stopColor='#000000' stopOpacity='0' />
				</radialGradient>
			</defs>

			<rect x='0' y='0' width='1200' height='340' fill={`url(#${glowGrad})`} />

			{/* Sweeping silk / guilloché waves */}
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

			{/* Concentric medallion halo */}
			<g stroke={`url(#${emblemGrad})`}>
				<circle cx='748' cy='168' r='168' strokeWidth='0.85' opacity='0.34' />
				<circle
					cx='748'
					cy='168'
					r='136'
					strokeWidth='0.8'
					strokeDasharray='3 6'
					opacity='0.44'
				/>
			</g>

			{/* Guardian Beast Totem Centerpiece */}
			<g transform='translate(618 38) scale(1.18)' opacity='0.88'>
				<RankTotemGlyph
					rank={rank}
					strokeColor={`url(#${emblemGrad})`}
					fillColor={palette.c2}
				/>
			</g>

			{/* Micro-diamond 4-point sparkles */}
			<g fill={palette.c1}>
				<path
					d='M594 82 L596.2 88.8 L603 91 L596.2 93.2 L594 100 L591.8 93.2 L585 91 L591.8 88.8 Z'
					opacity='0.52'
				/>
				<path
					d='M908 66 L909.8 71.5 L915.3 73.3 L909.8 75.1 L908 80.6 L906.2 75.1 L900.7 73.3 L906.2 71.5 Z'
					opacity='0.56'
				/>
				<path
					d='M968 242 L969.5 246.8 L974.3 248.3 L969.5 249.8 L968 254.6 L966.5 249.8 L961.7 248.3 L966.5 246.8 Z'
					opacity='0.44'
				/>
				<path
					d='M626 266 L627.4 270.2 L631.6 271.6 L627.4 273 L626 277.2 L624.6 273 L620.4 271.6 L624.6 270.2 Z'
					opacity='0.4'
				/>
			</g>
		</svg>
	);
};
