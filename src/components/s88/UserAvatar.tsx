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
	shortTag: string;
	ringClass: string;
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
				label: 'Khung Admin',
				shortTag: 'ADM',
				ringClass: 's88-av-ring-admin',
			};
		case 'support':
			return {
				rank,
				label: 'Khung CSKH',
				shortTag: 'CSKH',
				ringClass: 's88-av-ring-support',
			};
		case 'npp':
			return {
				rank,
				label: 'Khung VIP Gold',
				shortTag: 'NPP',
				ringClass: 's88-av-ring-npp',
			};
		case 'agency':
			return {
				rank,
				label: 'Khung Đại lý',
				shortTag: 'ĐL',
				ringClass: 's88-av-ring-agency',
			};
		case 'ctv':
			return {
				rank,
				label: 'Khung CTV',
				shortTag: 'CTV',
				ringClass: 's88-av-ring-ctv',
			};
		case 'member':
			return {
				rank,
				label: 'Khung Thành viên',
				shortTag: '',
				ringClass: 's88-av-ring-member',
			};
		default:
			return {
				rank: 'unfunded',
				label: 'Mặc định',
				shortTag: '',
				ringClass: 's88-av-ring-unfunded',
			};
	}
};

interface IUserAvatarProps {
	user?: IAvatarUserLike | null;
	size?: number;
	className?: string;
	showTierRing?: boolean;
	showRankPill?: boolean;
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

const UserAvatar: React.FC<IUserAvatarProps> = ({
	user,
	size = 42,
	className = '',
	showTierRing = true,
	showRankPill = false,
}) => {
	const [imgError, setImgError] = useState<boolean>(false);
	const avatarUrl = (user?.avatar_url || '').trim();

	useEffect(() => {
		setImgError(false);
	}, [avatarUrl]);

	const meta = getAvatarRankMeta(user);
	const initials = getUserInitials(user);
	const ringPad = showTierRing ? (size >= 72 ? 4 : 3) : 0;
	const innerSize = Math.max(24, size - ringPad * 2);
	const fontSize = Math.max(11, Math.round(innerSize * 0.37));

	return (
		<div
			className={`s88-av-frame ${showTierRing ? meta.ringClass : ''} ${className}`}
			style={{
				width: size,
				height: size,
				minWidth: size,
				minHeight: size,
				padding: ringPad,
			}}
			title={showTierRing ? meta.label : undefined}>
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

			{showRankPill && meta.shortTag && (
				<span className={`s88-av-rank-pill is-${meta.rank}`}>{meta.shortTag}</span>
			)}
		</div>
	);
};

export default UserAvatar;
