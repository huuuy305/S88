import React, { useEffect, useState } from 'react';

export interface IAvatarUserLike {
	full_name?: string;
	username?: string;
	avatar_url?: string;
}

interface IUserAvatarProps {
	user?: IAvatarUserLike | null;
	size?: number;
	className?: string;
	borderRing?: boolean;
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
			reject(new Error('Vui lòng chọn ảnh định dạng PNG, JPG hoặc WEBP.'));
			return;
		}
		if (file.size > 8 * 1024 * 1024) {
			reject(new Error('Ảnh gốc quá lớn (tối đa 8MB). Vui lòng chọn ảnh nhẹ hơn.'));
			return;
		}

		const reader = new FileReader();
		reader.onerror = () => reject(new Error('Không thể đọc file ảnh đã chọn.'));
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
						reject(new Error('Ảnh sau nén vẫn vượt dung lượng cho phép.'));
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
	borderRing = false,
}) => {
	const [imgError, setImgError] = useState<boolean>(false);
	const avatarUrl = (user?.avatar_url || '').trim();

	useEffect(() => {
		setImgError(false);
	}, [avatarUrl]);

	const initials = getUserInitials(user);
	const fontSize = Math.max(11, Math.round(size * 0.36));

	const baseStyle: React.CSSProperties = {
		width: size,
		height: size,
		minWidth: size,
		minHeight: size,
		borderRadius: '999px',
		overflow: 'hidden',
		boxShadow: borderRing
			? '0 0 0 3px rgba(255, 255, 255, 0.9), 0 6px 16px rgba(15, 23, 42, 0.14)'
			: undefined,
	};

	if (avatarUrl && !imgError) {
		return (
			<div
				className={`d-inline-flex align-items-center justify-content-center flex-shrink-0 ${className}`}
				style={baseStyle}>
				<img
					src={avatarUrl}
					alt={user?.full_name || user?.username || 'Avatar'}
					onError={() => setImgError(true)}
					style={{
						width: '100%',
						height: '100%',
						objectFit: 'cover',
						display: 'block',
					}}
				/>
			</div>
		);
	}

	return (
		<div
			className={`d-inline-flex align-items-center justify-content-center flex-shrink-0 fw-bold text-white select-none ${className}`}
			style={{
				...baseStyle,
				background: getGradientForUser(user),
				fontSize: `${fontSize}px`,
				letterSpacing: '0.02em',
				lineHeight: 1,
			}}>
			{initials}
		</div>
	);
};

export default UserAvatar;
