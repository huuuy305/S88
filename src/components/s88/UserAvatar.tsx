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
	accentColor: string;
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
			return { rank, label: 'Admin VIP', accentColor: '#d92d20' };
		case 'support':
			return { rank, label: 'CSKH', accentColor: '#0d9488' };
		case 'npp':
			return { rank, label: 'Nhà phân phối', accentColor: '#d97706' };
		case 'agency':
			return { rank, label: 'Đại lý', accentColor: '#7c3aed' };
		case 'ctv':
			return { rank, label: 'Cộng tác viên', accentColor: '#0284c7' };
		case 'member':
			return { rank, label: 'Thành viên', accentColor: '#059669' };
		default:
			return { rank: 'unfunded', label: 'Mặc định', accentColor: '#94a3b8' };
	}
};

interface IUserAvatarProps {
	user?: IAvatarUserLike | null;
	size?: number;
	className?: string;
	showTierRing?: boolean;
	showCrest?: boolean;
}

const AVATAR_GRADIENTS = [
	'linear-gradient(135deg, #0f172a 0%, #334155 100%)',
	'linear-gradient(135deg, #b42318 0%, #d92d20 100%)',
	'linear-gradient(135deg, #0e7490 0%, #0284c7 100%)',
	'linear-gradient(135deg, #047857 0%, #059669 100%)',
	'linear-gradient(135deg, #b45309 0%, #d97706 100%)',
	'linear-gradient(135deg, #4338ca 0%, #6366f1 100%)',
];

export const getUserInitials = (user?: IAvatarUserLike | null): string => {
	const raw = (user?.full_name || user?.username || 'S8').trim();
	const parts = raw.split(/\s+/).filter(Boolean);
	if (parts.length >= 2) {
		return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
	}
	return raw.slice(0, 2).toUpperCase() || 'S8';
};

const getGradientForUser = (user?: IAvatarUserLike | null): string => {
	const seed = (user?.username || user?.full_name || 's88').toLowerCase();
	let hash = 0;
	for (let i = 0; i < seed.length; i += 1) {
		hash = (hash * 31 + seed.charCodeAt(i)) % 997;
	}
	return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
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

const RING_STOPS: Record<TAvatarRank, [string, string, string]> = {
	unfunded: ['#cbd5e1', '#94a3b8', '#cbd5e1'],
	member: ['#34d399', '#10b981', '#059669'],
	ctv: ['#38bdf8', '#0284c7', '#0e7490'],
	agency: ['#818cf8', '#9333ea', '#ec4899'],
	npp: ['#fde047', '#f59e0b', '#b45309'],
	support: ['#22d3ee', '#0d9488', '#0f766e'],
	admin: ['#f59e0b', '#d92d20', '#991b1b'],
};

const UserAvatar: React.FC<IUserAvatarProps> = ({
	user,
	size = 42,
	className = '',
	showTierRing = true,
	showCrest = false,
}) => {
	const [imgError, setImgError] = useState<boolean>(false);
	const rawId = useId();
	const gradId = `s88av-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;
	const avatarUrl = (user?.avatar_url || '').trim();

	useEffect(() => {
		setImgError(false);
	}, [avatarUrl]);

	const meta = getAvatarRankMeta(user);
	const initials = getUserInitials(user);
	const stops = RING_STOPS[meta.rank];

	// Crisp mathematical proportions so the ring never feels bulky or off-center
	const ringInset = showTierRing ? (size >= 72 ? 6 : size >= 40 ? 4 : 3) : 0;
	const innerSize = Math.max(22, size - ringInset * 2);
	const fontSize = Math.max(11, Math.round(innerSize * 0.37));
	const isPrestige = meta.rank === 'admin' || meta.rank === 'npp' || meta.rank === 'agency';
	const strokeWidth = showTierRing
		? meta.rank === 'unfunded'
			? 1.8
			: size >= 72
			? 2.8
			: 2.3
		: 0;
	const renderCrest =
		showCrest &&
		size >= 68 &&
		(meta.rank === 'admin' ||
			meta.rank === 'npp' ||
			meta.rank === 'agency' ||
			meta.rank === 'ctv');

	return (
		<div
			className={`s88-av-frame is-rank-${meta.rank} ${className}`}
			style={{
				width: size,
				height: size,
				minWidth: size,
				minHeight: size,
			}}
			title={showTierRing ? meta.label : undefined}>
			{/* Symmetric Crisp Vector Ring */}
			{showTierRing && (
				<svg
					className='s88-av-svg'
					viewBox='0 0 100 100'
					width={size}
					height={size}
					aria-hidden='true'>
					<defs>
						<linearGradient id={gradId} x1='0%' y1='0%' x2='100%' y2='100%'>
							<stop offset='0%' stopColor={stops[0]} />
							<stop offset='52%' stopColor={stops[1]} />
							<stop offset='100%' stopColor={stops[2]} />
						</linearGradient>
					</defs>

					{/* Subtle secondary hairline for Agency / NPP / Admin */}
					{isPrestige && size >= 64 && (
						<circle
							cx='50'
							cy='50'
							r='48.2'
							fill='none'
							stroke={stops[0]}
							strokeWidth='0.8'
							strokeOpacity='0.55'
						/>
					)}

					{/* Main crisp metallic ring */}
					<circle
						cx='50'
						cy='50'
						r='45.5'
						fill='none'
						stroke={`url(#${gradId})`}
						strokeWidth={strokeWidth * (100 / size)}
					/>

					{/* Subtle symmetric specular tick marks for Admin & NPP on hero sizes */}
					{(meta.rank === 'admin' || meta.rank === 'npp') && size >= 68 && (
						<>
							<circle cx='50' cy='4.5' r='2.1' fill={stops[0]} />
							<circle cx='50' cy='95.5' r='1.7' fill={stops[1]} />
						</>
					)}
				</svg>
			)}

			{/* Perfectly centered circular avatar photo or initials */}
			<div
				className='s88-av-core'
				style={{
					width: innerSize,
					height: innerSize,
					background: avatarUrl && !imgError ? '#0f172a' : getGradientForUser(user),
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

			{/* Perfectly centered top jewel/crown emblem for VIP ranks on hero size */}
			{renderCrest && (
				<span className={`s88-av-crest is-${meta.rank}`} aria-hidden='true'>
					{meta.rank === 'admin' || meta.rank === 'npp' ? (
						<svg width='13' height='10' viewBox='0 0 16 12' fill='none'>
							<path
								d='M1.5 9.8L2.8 3.2L6.2 6.2L8 1.6L9.8 6.2L13.2 3.2L14.5 9.8H1.5Z'
								fill='currentColor'
								stroke='currentColor'
								strokeWidth='0.8'
								strokeLinejoin='round'
							/>
						</svg>
					) : (
						<svg width='10' height='10' viewBox='0 0 12 12' fill='none'>
							<path d='M6 1L11 6L6 11L1 6L6 1Z' fill='currentColor' />
						</svg>
					)}
				</span>
			)}
		</div>
	);
};

export default UserAvatar;
