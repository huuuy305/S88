import React, { useEffect, useState } from 'react';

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
				label: 'Admin VIP',
				frameName: 'Titan Đen & Vàng 18K',
				accentColor: '#c99b44',
			};
		case 'support':
			return {
				rank,
				label: 'CSKH',
				frameName: 'Bạch Kim Phay Xước',
				accentColor: '#64748b',
			};
		case 'npp':
			return {
				rank,
				label: 'Nhà phân phối',
				frameName: 'Hoàng Kim 18K Vương Miện',
				accentColor: '#c59843',
			};
		case 'agency':
			return {
				rank,
				label: 'Đại lý',
				frameName: 'Vàng Hồng 18K Kim Cương',
				accentColor: '#b77965',
			};
		case 'ctv':
			return {
				rank,
				label: 'Cộng tác viên',
				frameName: 'Bạch Kim Phay Xước',
				accentColor: '#64748b',
			};
		case 'member':
			return {
				rank,
				label: 'Thành viên',
				frameName: 'Bạc Titan Phay Xước',
				accentColor: '#94a3b8',
			};
		default:
			return {
				rank: 'unfunded',
				label: 'Mặc định',
				frameName: 'Viền tối giản',
				accentColor: '#94a3b8',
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

const FRAME_3D_ASSETS: Partial<Record<TAvatarRank, { path: string; coreRatio: number }>> = {
	member: { path: '/assets/s88/avatars/frame-member.png', coreRatio: 0.825 },
	ctv: { path: '/assets/s88/avatars/frame-ctv.png', coreRatio: 0.745 },
	agency: { path: '/assets/s88/avatars/frame-agency.png', coreRatio: 0.745 },
	npp: { path: '/assets/s88/avatars/frame-npp.png', coreRatio: 0.765 },
	admin: { path: '/assets/s88/avatars/frame-admin.png', coreRatio: 0.755 },
	support: { path: '/assets/s88/avatars/frame-ctv.png', coreRatio: 0.745 },
};

const AVATAR_GRADIENTS = [
	'linear-gradient(145deg, #111827 0%, #334155 100%)',
	'linear-gradient(145deg, #1f2937 0%, #4b5563 100%)',
	'linear-gradient(145deg, #18181b 0%, #3f3f46 100%)',
	'linear-gradient(145deg, #1e293b 0%, #475569 100%)',
	'linear-gradient(145deg, #27201a 0%, #574534 100%)',
	'linear-gradient(145deg, #231b1c 0%, #4c3538 100%)',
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

const UserAvatar: React.FC<IUserAvatarProps> = ({
	user,
	size = 42,
	className = '',
	showTierRing = true,
}) => {
	const [imgError, setImgError] = useState<boolean>(false);
	const [frameError, setFrameError] = useState<boolean>(false);
	const avatarUrl = (user?.avatar_url || '').trim();
	const publicBase = process.env.PUBLIC_URL || '';

	useEffect(() => {
		setImgError(false);
	}, [avatarUrl]);

	const meta = getAvatarRankMeta(user);
	const initials = getUserInitials(user);
	const frameCfg = showTierRing ? FRAME_3D_ASSETS[meta.rank] : undefined;
	const use3DFrame = Boolean(frameCfg && !frameError);

	useEffect(() => {
		setFrameError(false);
	}, [meta.rank]);

	const innerSize = use3DFrame
		? Math.max(18, Math.round(size * (frameCfg?.coreRatio || 0.76)))
		: showTierRing && meta.rank === 'unfunded'
		? Math.max(20, size - 4)
		: size;
	const fontSize = Math.max(10, Math.round(innerSize * 0.37));

	return (
		<div
			className={`s88-av-frame is-rank-${meta.rank} ${
				use3DFrame ? 'has-3d-frame' : showTierRing ? 'has-bezel' : ''
			} ${className}`}
			style={{
				width: size,
				height: size,
				minWidth: size,
				minHeight: size,
			}}
			title={showTierRing ? `${meta.label} - ${meta.frameName}` : undefined}>
			{/* Circular Avatar Photo / Initials tucked cleanly behind the 3D metal inner bevel */}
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

			{/* Studio-Rendered Photorealistic 3D Brushed-Metal Circular Frame */}
			{use3DFrame && frameCfg && (
				<img
					src={`${publicBase}${frameCfg.path}`}
					alt=''
					aria-hidden='true'
					className='s88-av-3d-ring'
					draggable={false}
					onError={() => setFrameError(true)}
				/>
			)}
		</div>
	);
};

export default UserAvatar;
