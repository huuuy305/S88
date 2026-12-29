import React, { useEffect, useId, useState } from 'react';

export interface IAvatarUserLike {
	full_name?: string;
	username?: string;
	avatar_url?: string;
	role?: string;
	tier?: string;
	total_deposited?: number;
}

export type TAvatarRank = 'admin' | 'support' | 'npp' | 'agency' | 'ctv' | 'member' | 'unfunded';

export interface IAvatarRankMeta {
	rank: TAvatarRank;
	label: string;
	frameName: string;
	accentColor: string;
	gradient: string;
}

export const resolveAvatarRank = (user?: IAvatarUserLike | null): TAvatarRank => {
	if (!user) return 'unfunded';
	if (user.role === 'admin') return 'admin';
	if (user.role === 'support') return 'support';
	const tier = String(user.tier || 'member').toLowerCase();
	if (tier === 'npp') return 'npp';
	if (tier === 'agency') return 'agency';
	if (tier === 'ctv') return 'ctv';
	if (Number(user.total_deposited || 0) > 0) return 'member';
	return 'unfunded';
};

export const getAvatarRankMeta = (user?: IAvatarUserLike | null): IAvatarRankMeta => {
	const rank = resolveAvatarRank(user);
	switch (rank) {
		case 'admin':
			return {
				rank,
				label: 'Quản trị viên',
				frameName: 'Viền S88 Signature',
				accentColor: '#e11d2e',
				gradient: 'linear-gradient(145deg, #1b0c12 0%, #7f1d1d 55%, #b45309 100%)',
			};
		case 'support':
			return {
				rank,
				label: 'CSKH',
				frameName: 'Viền Xanh Teal',
				accentColor: '#0d9488',
				gradient: 'linear-gradient(145deg, #0f2928 0%, #0f766e 100%)',
			};
		case 'npp':
			return {
				rank,
				label: 'Nhà phân phối',
				frameName: 'Viền Vàng Champagne',
				accentColor: '#d97706',
				gradient: 'linear-gradient(145deg, #271b09 0%, #854d0e 60%, #b45309 100%)',
			};
		case 'agency':
			return {
				rank,
				label: 'Đại lý',
				frameName: 'Viền Tím Violet',
				accentColor: '#7c3aed',
				gradient: 'linear-gradient(145deg, #1e1338 0%, #5b21b6 62%, #7c3aed 100%)',
			};
		case 'ctv':
			return {
				rank,
				label: 'Cộng tác viên',
				frameName: 'Viền Xanh Cobalt',
				accentColor: '#0284c7',
				gradient: 'linear-gradient(145deg, #0c233a 0%, #0369a1 62%, #0284c7 100%)',
			};
		case 'member':
			return {
				rank,
				label: 'Thành viên',
				frameName: 'Viền Xanh Emerald',
				accentColor: '#059669',
				gradient: 'linear-gradient(145deg, #0b2920 0%, #047857 65%, #059669 100%)',
			};
		default:
			return {
				rank: 'unfunded',
				label: 'Mặc định',
				frameName: 'Viền Tiêu chuẩn',
				accentColor: '#94a3b8',
				gradient: 'linear-gradient(145deg, #1e293b 0%, #475569 100%)',
			};
	}
};

interface IUserAvatarProps {
	user?: IAvatarUserLike | null;
	size?: number;
	className?: string;
	showTierRing?: boolean;
	showCrest?: boolean;
}

export const getUserInitials = (user?: IAvatarUserLike | null): string => {
	const raw = (user?.full_name || user?.username || 'S8').trim();
	const parts = raw.split(/\s+/).filter(Boolean);
	if (parts.length >= 2) {
		return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
	}
	return raw.slice(0, 2).toUpperCase() || 'S8';
};

export const compressAvatarFile = (file: File): Promise<string> =>
	new Promise((resolve, reject) => {
		const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
		if (!allowed.includes(file.type)) {
			reject(new Error('Chỉ hỗ trợ ảnh PNG, JPG hoặc WEBP.'));
			return;
		}
		if (file.size > 8 * 1024 * 1024) {
			reject(new Error('Ảnh gốc tối đa 8MB.'));
			return;
		}

		const reader = new FileReader();
		reader.onerror = () => reject(new Error('Không thể đọc file ảnh.'));
		reader.onload = () => {
			const img = new Image();
			img.onerror = () => reject(new Error('File không phải ảnh hợp lệ.'));
			img.onload = () => {
				try {
					const targetSize = 240;
					const canvas = document.createElement('canvas');
					canvas.width = targetSize;
					canvas.height = targetSize;
					const ctx = canvas.getContext('2d');
					if (!ctx) {
						reject(new Error('Trình duyệt không hỗ trợ xử lý ảnh.'));
						return;
					}

					const minSide = Math.min(img.width, img.height);
					const sx = Math.floor((img.width - minSide) / 2);
					const sy = Math.floor((img.height - minSide) / 2);
					ctx.imageSmoothingEnabled = true;
					ctx.imageSmoothingQuality = 'high';
					ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize);

					let dataUrl = canvas.toDataURL('image/webp', 0.85);
					if (!dataUrl.startsWith('data:image/webp')) {
						dataUrl = canvas.toDataURL('image/jpeg', 0.85);
					}
					if (dataUrl.length > 220000) {
						dataUrl = canvas.toDataURL('image/jpeg', 0.72);
					}
					if (dataUrl.length > 235000) {
						reject(new Error('Ảnh sau nén vẫn quá dung lượng cho phép.'));
						return;
					}
					resolve(dataUrl);
				} catch {
					reject(new Error('Lỗi xử lý ảnh đại diện.'));
				}
			};
			img.src = String(reader.result || '');
		};
		reader.readAsDataURL(file);
	});

interface IRingPalette {
	outerStops: [string, string, string, string];
	innerStroke: string;
	gemFill: string;
	gemStroke: string;
	filigree: string;
}

const RANK_PALETTES: Record<Exclude<TAvatarRank, 'unfunded'>, IRingPalette> = {
	member: {
		outerStops: ['#6ee7b7', '#10b981', '#047857', '#a7f3d0'],
		innerStroke: 'rgba(167, 243, 208, 0.72)',
		gemFill: '#34d399',
		gemStroke: '#ecfdf5',
		filigree: 'rgba(52, 211, 153, 0.55)',
	},
	support: {
		outerStops: ['#5eead4', '#14b8a6', '#0f766e', '#99f6e4'],
		innerStroke: 'rgba(153, 246, 228, 0.72)',
		gemFill: '#2dd4bf',
		gemStroke: '#f0fdfa',
		filigree: 'rgba(45, 212, 191, 0.55)',
	},
	ctv: {
		outerStops: ['#e0f2fe', '#38bdf8', '#0369a1', '#bae6fd'],
		innerStroke: 'rgba(186, 230, 253, 0.82)',
		gemFill: '#38bdf8',
		gemStroke: '#f0f9ff',
		filigree: 'rgba(56, 189, 248, 0.65)',
	},
	agency: {
		outerStops: ['#f5d0fe', '#a855f7', '#5b21b6', '#e9d5ff'],
		innerStroke: 'rgba(233, 213, 255, 0.85)',
		gemFill: '#c084fc',
		gemStroke: '#faf5ff',
		filigree: 'rgba(192, 132, 252, 0.72)',
	},
	npp: {
		outerStops: ['#fef9c3', '#f59e0b', '#92400e', '#fde68a'],
		innerStroke: 'rgba(254, 243, 199, 0.9)',
		gemFill: '#fbbf24',
		gemStroke: '#fffbeb',
		filigree: 'rgba(251, 191, 36, 0.82)',
	},
	admin: {
		outerStops: ['#fde68a', '#e11d2e', '#1e1b24', '#f59e0b'],
		innerStroke: 'rgba(253, 230, 138, 0.88)',
		gemFill: '#e11d2e',
		gemStroke: '#fef08a',
		filigree: 'rgba(245, 158, 11, 0.82)',
	},
};

const PrecisionVipFrame: React.FC<{
	rank: Exclude<TAvatarRank, 'unfunded'>;
	uid: string;
	showcase: boolean;
}> = ({ rank, uid, showcase }) => {
	const p = RANK_PALETTES[rank];
	const gradOuter = `s88AvOut_${uid}`;
	const gradGold = `s88AvGold_${uid}`;
	const gradShine = `s88AvShine_${uid}`;
	const gradCometA = `s88AvCometA_${uid}`;
	const gradCometB = `s88AvCometB_${uid}`;
	const isRoyal = rank === 'npp' || rank === 'admin';
	const isElite = rank === 'agency' || isRoyal;
	const hasDualComet = isElite;
	const hasOrbit = rank !== 'member' || showcase;

	return (
		<svg
			className={`s88-av-svg-ring ${showcase ? 'is-showcase' : 'is-compact'}`}
			viewBox={showcase ? '-10 -14 140 140' : '0 0 120 120'}
			fill='none'
			aria-hidden='true'>
			<defs>
				<linearGradient id={gradOuter} x1='8%' y1='6%' x2='92%' y2='94%'>
					<stop offset='0%' stopColor={p.outerStops[0]} />
					<stop offset='38%' stopColor={p.outerStops[1]} />
					<stop offset='72%' stopColor={p.outerStops[2]} />
					<stop offset='100%' stopColor={p.outerStops[3]} />
				</linearGradient>
				<linearGradient id={gradGold} x1='0%' y1='0%' x2='100%' y2='100%'>
					<stop offset='0%' stopColor='#fffbeb' />
					<stop offset='42%' stopColor='#fbbf24' />
					<stop offset='100%' stopColor='#b45309' />
				</linearGradient>
				<linearGradient id={gradShine} x1='0%' y1='0%' x2='100%' y2='0%'>
					<stop offset='0%' stopColor='#ffffff' stopOpacity='0' />
					<stop offset='50%' stopColor='#ffffff' stopOpacity='0.78' />
					<stop offset='100%' stopColor='#ffffff' stopOpacity='0' />
				</linearGradient>
				<linearGradient id={gradCometA} x1='0%' y1='0%' x2='100%' y2='100%'>
					<stop offset='0%' stopColor='#ffffff' stopOpacity='0' />
					<stop offset='55%' stopColor={p.outerStops[0]} stopOpacity='0.88' />
					<stop offset='100%' stopColor='#ffffff' stopOpacity='1' />
				</linearGradient>
				<linearGradient id={gradCometB} x1='100%' y1='100%' x2='0%' y2='0%'>
					<stop offset='0%' stopColor='#ffffff' stopOpacity='0' />
					<stop offset='55%' stopColor={rank === 'admin' ? '#fb7185' : p.gemFill} stopOpacity='0.85' />
					<stop offset='100%' stopColor='#ffffff' stopOpacity='0.98' />
				</linearGradient>
			</defs>

			{/* Subtle outer luxury filigree arcs for Agency / NPP / Admin in showcase size */}
			{showcase && isElite && (
				<g opacity='0.88'>
					<path
						d='M 15 26 A 56.5 56.5 0 0 0 15 94'
						stroke={p.filigree}
						strokeWidth='1.35'
						strokeLinecap='round'
					/>
					<path
						d='M 105 26 A 56.5 56.5 0 0 1 105 94'
						stroke={p.filigree}
						strokeWidth='1.35'
						strokeLinecap='round'
					/>
					<circle className='s88-av-sparkle' cx='12.5' cy='60' r='2.1' fill={p.gemFill} />
					<circle
						className='s88-av-sparkle is-delay'
						cx='107.5'
						cy='60'
						r='2.1'
						fill={p.gemFill}
					/>
				</g>
			)}

			{/* Subtle obsidian backing bezel for Admin sovereign contrast */}
			{rank === 'admin' && (
				<circle cx='60' cy='60' r='55.2' stroke='#0f172a' strokeWidth='6.4' />
			)}

			{/* Primary sculpted metallic circular ring */}
			<circle
				cx='60'
				cy='60'
				r='54.5'
				stroke={`url(#${gradOuter})`}
				strokeWidth={showcase ? (isRoyal ? '4.4' : '3.8') : '5.2'}
			/>

			{/* Crisp inner precision hairline orbit (slow counter-rotation for NPP & Admin) */}
			<g className={isRoyal ? 's88-av-orbit-ccw' : undefined}>
				<circle cx='60' cy='60' r='54.5' stroke='transparent' strokeWidth='1' />
				<circle
					cx='60'
					cy='60'
					r='50.2'
					stroke={p.innerStroke}
					strokeWidth={showcase ? '1.1' : '1.15'}
					strokeDasharray={isRoyal ? '2.2 3.2' : undefined}
				/>
			</g>

			{/* Animated Luminous Comet Arc(s) orbiting smoothly around the bezel */}
			{hasOrbit && (
				<g className={`s88-av-orbit-cw is-speed-${rank}`}>
					<circle cx='60' cy='60' r='54.5' stroke='transparent' strokeWidth='1' />
					<path
						d='M 60 5.5 A 54.5 54.5 0 0 1 109.5 37'
						stroke={`url(#${gradCometA})`}
						strokeWidth={showcase ? '2.8' : '3.4'}
						strokeLinecap='round'
					/>
					<circle cx='109.5' cy='37' r={showcase ? '2.1' : '2.4'} fill='#ffffff' />
					{hasDualComet && (
						<>
							<path
								d='M 60 114.5 A 54.5 54.5 0 0 1 10.5 83'
								stroke={`url(#${gradCometB})`}
								strokeWidth={showcase ? '2.6' : '3.2'}
								strokeLinecap='round'
							/>
							<circle
								cx='10.5'
								cy='83'
								r={showcase ? '1.9' : '2.2'}
								fill='#ffffff'
							/>
						</>
					)}
				</g>
			)}

			{/* Top specular highlight arc */}
			<path
				d='M 32 13 A 54.5 54.5 0 0 1 88 13'
				stroke={`url(#${gradShine})`}
				strokeWidth='1.6'
				strokeLinecap='round'
			/>

			{/* Cardinal micro ticks for CTV / Agency / Admin */}
			{(rank === 'ctv' || rank === 'agency' || rank === 'admin') && (
				<g stroke={p.gemStroke} strokeWidth={showcase ? '1.6' : '2'} strokeLinecap='round'>
					<line x1='60' y1='111.5' x2='60' y2='116.5' />
					<line x1='3.5' y1='60' x2='8.5' y2='60' />
					<line x1='111.5' y1='60' x2='116.5' y2='60' />
					{!showcase && <line x1='60' y1='3.5' x2='60' y2='8.5' />}
				</g>
			)}

			{/* Top 12h Rank Crest (Showcase sizes >= 56px) */}
			{showcase && rank === 'member' && (
				<polygon
					points='60,0.5 64.5,5.5 60,10.5 55.5,5.5'
					fill={p.gemFill}
					stroke={p.gemStroke}
					strokeWidth='1.2'
				/>
			)}

			{showcase && rank === 'support' && (
				<circle
					cx='60'
					cy='5.5'
					r='4.6'
					fill={p.gemFill}
					stroke={p.gemStroke}
					strokeWidth='1.3'
				/>
			)}

			{showcase && rank === 'ctv' && (
				<g>
					<polygon
						points='60,-1 65.5,5.5 60,12 54.5,5.5'
						fill={p.gemFill}
						stroke={p.gemStroke}
						strokeWidth='1.35'
					/>
					<circle cx='60' cy='5.5' r='1.7' fill='#ffffff' />
				</g>
			)}

			{showcase && rank === 'agency' && (
				<g>
					<path
						d='M 47 7.5 Q 53.5 3.5 60 5.5 Q 66.5 3.5 73 7.5'
						stroke='#e9d5ff'
						strokeWidth='1.4'
						strokeLinecap='round'
					/>
					<polygon
						points='60,-2.5 67,5.2 60,12.5 53,5.2'
						fill={`url(#${gradOuter})`}
						stroke='#faf5ff'
						strokeWidth='1.4'
					/>
					<polygon points='60,1.2 63.2,5.2 60,8.8 56.8,5.2' fill='#ffffff' opacity='0.88' />
				</g>
			)}

			{showcase && rank === 'npp' && (
				<g>
					{/* Minimalist sculpted 3-peak Royal 24K Gold Crown */}
					<path
						d='M 46.5 8.2 L 49.5 -3.5 L 55.6 2.8 L 60 -6.5 L 64.4 2.8 L 70.5 -3.5 L 73.5 8.2 Z'
						fill={`url(#${gradGold})`}
						stroke='#fffbeb'
						strokeWidth='1.25'
						strokeLinejoin='round'
					/>
					<rect
						x='47.5'
						y='7.2'
						width='25'
						height='3.2'
						rx='1.6'
						fill='#b45309'
						stroke='#fef3c7'
						strokeWidth='0.9'
					/>
					<circle className='s88-av-sparkle' cx='60' cy='-7.2' r='2.1' fill='#fffbeb' />
					<circle
						className='s88-av-sparkle is-delay'
						cx='49.2'
						cy='-4.2'
						r='1.6'
						fill='#fef08a'
					/>
					<circle
						className='s88-av-sparkle is-delay'
						cx='70.8'
						cy='-4.2'
						r='1.6'
						fill='#fef08a'
					/>
					<circle cx='60' cy='4.6' r='1.7' fill='#e11d2e' />
				</g>
			)}

			{showcase && rank === 'admin' && (
				<g>
					{/* S88 Sovereign Crimson-Gold Emblem Crest */}
					<path
						d='M 46 6.5 L 52 -2.2 L 60 -7.2 L 68 -2.2 L 74 6.5 L 60 11.8 Z'
						fill='#0f172a'
						stroke={`url(#${gradGold})`}
						strokeWidth='1.6'
						strokeLinejoin='round'
					/>
					<polygon
						points='60,-3.2 66.2,3.2 60,8.6 53.8,3.2'
						fill='#e11d2e'
						stroke='#fef08a'
						strokeWidth='1.15'
					/>
					<circle className='s88-av-sparkle' cx='60' cy='3' r='1.85' fill='#fffbeb' />
				</g>
			)}
		</svg>
	);
};

const UserAvatar: React.FC<IUserAvatarProps> = ({
	user,
	size = 42,
	className = '',
	showTierRing = true,
}) => {
	const [imgError, setImgError] = useState<boolean>(false);
	const rawId = useId();
	const safeUid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
	const avatarUrl = (user?.avatar_url || '').trim();

	useEffect(() => {
		setImgError(false);
	}, [avatarUrl]);

	const meta = getAvatarRankMeta(user);
	const initials = getUserInitials(user);
	const hasVipRing = Boolean(showTierRing && meta.rank !== 'unfunded');
	const isShowcase = size >= 56;

	const innerSize = hasVipRing
		? Math.max(20, Math.round(size * (isShowcase ? 0.8 : 0.79)))
		: showTierRing
		? Math.max(20, size - 4)
		: size;
	const fontSize = Math.max(10, Math.round(innerSize * 0.37));

	return (
		<div
			className={`s88-av-frame is-rank-${meta.rank} ${
				hasVipRing ? 'has-vip-ring' : showTierRing ? 'has-bezel' : ''
			} ${isShowcase ? 'is-showcase' : 'is-compact'} ${className}`}
			style={{
				width: size,
				height: size,
				minWidth: size,
				minHeight: size,
			}}
			title={showTierRing ? `${meta.label} · ${meta.frameName}` : undefined}>
			{/* Circular Avatar Photo / Initials centered cleanly inside the vector metallic bezel */}
			<div
				className='s88-av-core'
				style={{
					width: innerSize,
					height: innerSize,
					background: avatarUrl && !imgError ? '#0f172a' : meta.gradient,
					fontSize: `${fontSize}px`,
				}}>
				{avatarUrl && !imgError ? (
					<img
						src={avatarUrl}
						alt={user?.full_name || user?.username || 'Avatar'}
						onError={() => setImgError(true)}
					/>
				) : (
					<span>{initials}</span>
				)}
			</div>

			{/* Precision Retina SVG Luxury VIP Frame */}
			{hasVipRing && meta.rank !== 'unfunded' && (
				<PrecisionVipFrame rank={meta.rank} uid={safeUid} showcase={isShowcase} />
			)}
		</div>
	);
};

export default UserAvatar;
