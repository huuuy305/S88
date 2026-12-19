import React, { useId } from 'react';

export interface IBrandVisualMeta {
	key: string;
	label: string;
	accentHex: string;
}

const BRAND_META_MAP: Record<string, IBrandVisualMeta> = {
	facebook: { key: 'facebook', label: 'Facebook', accentHex: '#1877F2' },
	tiktok: { key: 'tiktok', label: 'TikTok', accentHex: '#111827' },
	instagram: { key: 'instagram', label: 'Instagram', accentHex: '#E1306C' },
	youtube: { key: 'youtube', label: 'YouTube', accentHex: '#FF0000' },
	telegram: { key: 'telegram', label: 'Telegram', accentHex: '#26A5E4' },
	shopee: { key: 'shopee', label: 'Shopee', accentHex: '#EE4D2D' },
	threads: { key: 'threads', label: 'Threads', accentHex: '#111827' },
	twitter: { key: 'twitter', label: 'X (Twitter)', accentHex: '#0F1419' },
	spotify: { key: 'spotify', label: 'Spotify', accentHex: '#1DB954' },
	discord: { key: 'discord', label: 'Discord / Twitch', accentHex: '#5865F2' },
	twitch: { key: 'twitch', label: 'Twitch', accentHex: '#9146FF' },
	netflix: { key: 'netflix', label: 'Netflix', accentHex: '#E50914' },
	chatgpt: { key: 'chatgpt', label: 'ChatGPT / AI', accentHex: '#10A37F' },
	canva: { key: 'canva', label: 'Canva', accentHex: '#00C4CC' },
	capcut: { key: 'capcut', label: 'CapCut', accentHex: '#111827' },
	gmail: { key: 'gmail', label: 'Gmail / Google', accentHex: '#EA4335' },
	proxy: { key: 'proxy', label: 'Proxy / VPN', accentHex: '#0284C7' },
	zalo: { key: 'zalo', label: 'Zalo', accentHex: '#0068FF' },
	steam: { key: 'steam', label: 'Game / Steam', accentHex: '#1B2838' },
	premium: { key: 'premium', label: 'Premium', accentHex: '#D97706' },
	software: { key: 'software', label: 'Phần mềm', accentHex: '#4F46E5' },
	favorites: { key: 'favorites', label: 'Yêu thích', accentHex: '#F59E0B' },
	all: { key: 'all', label: 'Tất cả', accentHex: '#D92D20' },
};

export function normalizeBrandKey(raw?: string | null): string {
	const k = String(raw || '')
		.trim()
		.toLowerCase();
	if (!k) return 'other';
	if (k === 'fb' || k.includes('facebook') || k.includes('fanpage')) return 'facebook';
	if (k.includes('tiktok')) return 'tiktok';
	if (k === 'ig' || k.includes('instagram')) return 'instagram';
	if (k === 'yt' || k.includes('youtube')) return 'youtube';
	if (k.includes('telegram') || k === 'tele') return 'telegram';
	if (k.includes('shopee')) return 'shopee';
	if (k.includes('thread')) return 'threads';
	if (k === 'x' || k.includes('twitter')) return 'twitter';
	if (k.includes('spotify')) return 'spotify';
	if (k.includes('twitch') && !k.includes('discord')) return 'twitch';
	if (k.includes('discord')) return 'discord';
	if (k.includes('netflix')) return 'netflix';
	if (k.includes('chatgpt') || k.includes('openai') || k.includes('claude') || k.includes('gpt'))
		return 'chatgpt';
	if (k.includes('canva')) return 'canva';
	if (k.includes('capcut')) return 'capcut';
	if (k.includes('gmail') || k.includes('google') || k.includes('hotmail') || k.includes('mail'))
		return 'gmail';
	if (k.includes('proxy') || k.includes('ipv4') || k.includes('ipv6') || k.includes('vpn'))
		return 'proxy';
	if (k.includes('zalo')) return 'zalo';
	if (k.includes('steam') || k.includes('game')) return 'steam';
	if (k.includes('premium') || k.includes('vip')) return 'premium';
	if (k.includes('software') || k.includes('key') || k.includes('license')) return 'software';
	if (k === 'favorites' || k === 'fav') return 'favorites';
	if (k === 'all') return 'all';
	return k;
}

export function inferResourceBrand(product: {
	name?: string;
	category?: string;
	group_slug?: string;
}): string {
	const haystack = `${product.name || ''} ${product.category || ''}`.toLowerCase();
	if (haystack.includes('netflix')) return 'netflix';
	if (haystack.includes('chatgpt') || haystack.includes('openai') || haystack.includes('claude'))
		return 'chatgpt';
	if (haystack.includes('canva')) return 'canva';
	if (haystack.includes('capcut')) return 'capcut';
	if (haystack.includes('youtube')) return 'youtube';
	if (haystack.includes('spotify')) return 'spotify';
	if (haystack.includes('tiktok')) return 'tiktok';
	if (
		haystack.includes('facebook') ||
		haystack.includes('fanpage') ||
		haystack.includes('via ') ||
		haystack.includes('clone') ||
		haystack.includes('bm ')
	) {
		return 'facebook';
	}
	if (haystack.includes('instagram')) return 'instagram';
	if (haystack.includes('telegram')) return 'telegram';
	if (haystack.includes('shopee')) return 'shopee';
	if (haystack.includes('discord')) return 'discord';
	if (haystack.includes('twitter') || haystack.includes(' x ')) return 'twitter';
	if (haystack.includes('zalo')) return 'zalo';
	if (haystack.includes('gmail') || haystack.includes('google') || haystack.includes('hotmail'))
		return 'gmail';
	if (
		haystack.includes('proxy') ||
		haystack.includes('ipv4') ||
		haystack.includes('ipv6') ||
		haystack.includes('vpn')
	) {
		return 'proxy';
	}
	if (haystack.includes('steam') || haystack.includes('game')) return 'steam';

	const grp = String(product.group_slug || '').toLowerCase();
	if (grp === 'proxy') return 'proxy';
	if (grp === 'premium') return 'premium';
	if (grp === 'software') return 'software';
	return 'marketing';
}

export function getBrandVisualMeta(brand?: string | null): IBrandVisualMeta {
	const key = normalizeBrandKey(brand);
	return (
		BRAND_META_MAP[key] || {
			key,
			label: brand || 'Dịch vụ',
			accentHex: '#0E7490',
		}
	);
}

interface IBrandLogoProps {
	brand?: string | null;
	size?: number;
	className?: string;
}

const BrandLogo: React.FC<IBrandLogoProps> = ({ brand, size = 22, className = '' }) => {
	const uid = useId().replace(/:/g, '');
	const key = normalizeBrandKey(brand);

	const renderGlyph = () => {
		switch (key) {
			case 'facebook':
				return (
					<>
						<rect width='32' height='32' rx='9' fill='#1877F2' />
						<path
							d='M21.2 20.6L21.9 16H17.6V13C17.6 11.7 18.2 10.5 20.2 10.5H22.1V6.6C22.1 6.6 20.3 6.3 18.6 6.3C15.1 6.3 12.8 8.4 12.8 12.3V16H8.9V20.6H12.8V32H17.6V20.6H21.2Z'
							fill='#FFFFFF'
						/>
					</>
				);

			case 'tiktok':
				return (
					<>
						<rect width='32' height='32' rx='9' fill='#0F172A' />
						<path
							d='M22.2 11.4C20.5 11.4 19.1 10.1 18.9 8.4V7.5H16.2V19.6C16.2 21.1 15 22.3 13.5 22.3C12 22.3 10.8 21.1 10.8 19.6C10.8 18.1 12 16.9 13.5 16.9C13.8 16.9 14.1 17 14.4 17.1V14.3C14.1 14.2 13.8 14.2 13.5 14.2C10.5 14.2 8.1 16.6 8.1 19.6C8.1 22.6 10.5 25 13.5 25C16.5 25 18.9 22.6 18.9 19.6V13.3C20 14.1 21.4 14.6 22.9 14.6V11.9C22.7 11.9 22.4 11.5 22.2 11.4Z'
							fill='#25F4EE'
							transform='translate(-1, -0.7)'
						/>
						<path
							d='M22.2 11.4C20.5 11.4 19.1 10.1 18.9 8.4V7.5H16.2V19.6C16.2 21.1 15 22.3 13.5 22.3C12 22.3 10.8 21.1 10.8 19.6C10.8 18.1 12 16.9 13.5 16.9C13.8 16.9 14.1 17 14.4 17.1V14.3C14.1 14.2 13.8 14.2 13.5 14.2C10.5 14.2 8.1 16.6 8.1 19.6C8.1 22.6 10.5 25 13.5 25C16.5 25 18.9 22.6 18.9 19.6V13.3C20 14.1 21.4 14.6 22.9 14.6V11.9C22.7 11.9 22.4 11.5 22.2 11.4Z'
							fill='#FE2C55'
							transform='translate(1, 0.8)'
						/>
						<path
							d='M22.2 11.4C20.5 11.4 19.1 10.1 18.9 8.4V7.5H16.2V19.6C16.2 21.1 15 22.3 13.5 22.3C12 22.3 10.8 21.1 10.8 19.6C10.8 18.1 12 16.9 13.5 16.9C13.8 16.9 14.1 17 14.4 17.1V14.3C14.1 14.2 13.8 14.2 13.5 14.2C10.5 14.2 8.1 16.6 8.1 19.6C8.1 22.6 10.5 25 13.5 25C16.5 25 18.9 22.6 18.9 19.6V13.3C20 14.1 21.4 14.6 22.9 14.6V11.9C22.7 11.9 22.4 11.5 22.2 11.4Z'
							fill='#FFFFFF'
						/>
					</>
				);

			case 'instagram':
				return (
					<>
						<defs>
							<radialGradient id={`ig-${uid}`} cx='28%' cy='102%' r='125%'>
								<stop offset='0%' stopColor='#FFDD55' />
								<stop offset='32%' stopColor='#FF543E' />
								<stop offset='64%' stopColor='#C837AB' />
								<stop offset='100%' stopColor='#5851DB' />
							</radialGradient>
						</defs>
						<rect width='32' height='32' rx='9' fill={`url(#ig-${uid})`} />
						<rect
							x='7.5'
							y='7.5'
							width='17'
							height='17'
							rx='5'
							stroke='#FFFFFF'
							strokeWidth='2.1'
						/>
						<circle cx='16' cy='16' r='4.1' stroke='#FFFFFF' strokeWidth='2.1' />
						<circle cx='21.1' cy='10.9' r='1.25' fill='#FFFFFF' />
					</>
				);

			case 'youtube':
				return (
					<>
						<rect width='32' height='32' rx='9' fill='#FF0000' />
						<path
							d='M24.8 12.1C24.6 11.3 24 10.7 23.2 10.5C21.8 10.1 16 10.1 16 10.1C16 10.1 10.2 10.1 8.8 10.5C8 10.7 7.4 11.3 7.2 12.1C6.8 13.5 6.8 16 6.8 16C6.8 16 6.8 18.5 7.2 19.9C7.4 20.7 8 21.3 8.8 21.5C10.2 21.9 16 21.9 16 21.9C16 21.9 21.8 21.9 23.2 21.5C24 21.3 24.6 20.7 24.8 19.9C25.2 18.5 25.2 16 25.2 16C25.2 16 25.2 13.5 24.8 12.1Z'
							fill='#FFFFFF'
						/>
						<path d='M14.1 18.7L19 16L14.1 13.3V18.7Z' fill='#FF0000' />
					</>
				);

			case 'telegram':
				return (
					<>
						<defs>
							<linearGradient id={`tg-${uid}`} x1='0' y1='0' x2='32' y2='32'>
								<stop offset='0%' stopColor='#37AEE2' />
								<stop offset='100%' stopColor='#1E96C8' />
							</linearGradient>
						</defs>
						<rect width='32' height='32' rx='9' fill={`url(#tg-${uid})`} />
						<path
							d='M24.2 9.4L21.3 23.1C21.1 24 20.5 24.2 19.7 23.8L15.3 20.5L13.2 22.5C12.9 22.8 12.7 23 12.2 23L12.5 18.5L20.7 11.1C21.1 10.8 20.6 10.6 20.1 10.9L10 17.2L5.6 15.8C4.7 15.5 4.7 14.9 5.8 14.4L22.9 7.8C23.7 7.5 24.4 8 24.2 9.4Z'
							fill='#FFFFFF'
						/>
					</>
				);

			case 'shopee':
				return (
					<>
						<defs>
							<linearGradient id={`sp-${uid}`} x1='0' y1='0' x2='32' y2='32'>
								<stop offset='0%' stopColor='#FF6633' />
								<stop offset='100%' stopColor='#EE4D2D' />
							</linearGradient>
						</defs>
						<rect width='32' height='32' rx='9' fill={`url(#sp-${uid})`} />
						<path
							d='M12.2 11.5C12.2 9.2 13.9 7.5 16 7.5C18.1 7.5 19.8 9.2 19.8 11.5'
							stroke='#FFFFFF'
							strokeWidth='2'
							strokeLinecap='round'
						/>
						<rect x='8.4' y='11.2' width='15.2' height='13.6' rx='3' fill='#FFFFFF' />
						<path
							d='M18.6 15.2C18.2 14.6 17.3 14.2 16.1 14.2C14.6 14.2 13.7 14.9 13.7 15.9C13.7 16.9 14.5 17.4 16.1 17.7C17.8 18 18.9 18.7 18.9 20.1C18.9 21.6 17.7 22.5 15.9 22.5C14.3 22.5 13.1 21.8 12.6 20.8'
							stroke='#EE4D2D'
							strokeWidth='2.1'
							strokeLinecap='round'
						/>
					</>
				);

			case 'threads':
				return (
					<>
						<rect width='32' height='32' rx='9' fill='#111827' />
						<path
							d='M16.2 24.4C11.4 24.4 8.2 21.3 8.2 16C8.2 10.7 11.4 7.6 16.2 7.6C19.8 7.6 22.5 9.5 23.4 12.6L21.1 13.2C20.4 11 18.6 9.8 16.2 9.8C12.7 9.8 10.6 12.1 10.6 16C10.6 19.9 12.7 22.2 16.2 22.2C18.9 22.2 20.8 20.8 21.1 18.6C21.3 17 20.3 16 18.7 15.5C18.5 17.9 17 19.3 14.9 19.3C13.1 19.3 11.9 18.1 11.9 16.5C11.9 14.8 13.2 13.6 15.3 13.6C16.1 13.6 16.8 13.7 17.4 13.9C17.2 12.6 16.4 12 15.1 12C14.1 12 13.4 12.4 12.9 13.1L11.2 11.9C12.1 10.6 13.4 10 15.2 10C17.9 10 19.5 11.5 19.6 14.2C22 15 23.5 16.7 23.2 19C22.8 22.4 20 24.4 16.2 24.4ZM15.2 17.4C16.3 17.4 17 16.7 17.2 15.5C16.6 15.3 16 15.2 15.4 15.2C14.4 15.2 13.9 15.7 13.9 16.4C13.9 17 14.4 17.4 15.2 17.4Z'
							fill='#FFFFFF'
						/>
					</>
				);

			case 'twitter':
				return (
					<>
						<rect width='32' height='32' rx='9' fill='#0F1419' />
						<path
							d='M17.8 14.6L24.1 7.4H22.2L16.9 13.5L12.7 7.4H7.6L14.2 16.9L7.6 24.6H9.5L15.1 18.1L19.6 24.6H24.7L17.8 14.6ZM15.9 17L15.1 15.9L10.2 8.9H12L16.1 14.8L16.9 15.9L22.1 23.3H20.3L15.9 17Z'
							fill='#FFFFFF'
						/>
					</>
				);

			case 'spotify':
				return (
					<>
						<rect width='32' height='32' rx='9' fill='#1DB954' />
						<path
							d='M9.4 13.1C13.6 11.9 18.6 12.1 22.6 14.2'
							stroke='#FFFFFF'
							strokeWidth='2.3'
							strokeLinecap='round'
						/>
						<path
							d='M10.4 17.1C13.9 16.1 18 16.3 21.4 18.1'
							stroke='#FFFFFF'
							strokeWidth='2'
							strokeLinecap='round'
						/>
						<path
							d='M11.4 20.8C14.3 20 17.6 20.2 20.3 21.6'
							stroke='#FFFFFF'
							strokeWidth='1.75'
							strokeLinecap='round'
						/>
					</>
				);

			case 'discord':
				return (
					<>
						<rect width='32' height='32' rx='9' fill='#5865F2' />
						<path
							d='M22.2 10.6C20.9 10 19.6 9.6 18.2 9.4C18 9.7 17.8 10.1 17.7 10.5C16.2 10.3 14.8 10.3 13.3 10.5C13.2 10.1 13 9.7 12.8 9.4C11.4 9.6 10.1 10 8.8 10.6C6.3 14.3 5.6 17.9 6 21.5C7.6 22.7 9.2 23.4 10.7 23.9C11.1 23.4 11.4 22.8 11.7 22.2C11.1 22 10.6 21.7 10.1 21.4C10.2 21.3 10.4 21.2 10.5 21.1C13.7 22.6 17.3 22.6 20.5 21.1C20.6 21.2 20.8 21.3 20.9 21.4C20.4 21.7 19.9 22 19.3 22.2C19.6 22.8 19.9 23.4 20.3 23.9C21.8 23.4 23.4 22.7 25 21.5C25.5 17.4 24.3 13.8 22.2 10.6ZM12.5 19.3C11.5 19.3 10.7 18.4 10.7 17.3C10.7 16.2 11.5 15.3 12.5 15.3C13.5 15.3 14.3 16.2 14.3 17.3C14.3 18.4 13.5 19.3 12.5 19.3ZM18.5 19.3C17.5 19.3 16.7 18.4 16.7 17.3C16.7 16.2 17.5 15.3 18.5 15.3C19.5 15.3 20.3 16.2 20.3 17.3C20.3 18.4 19.5 19.3 18.5 19.3Z'
							fill='#FFFFFF'
						/>
					</>
				);

			case 'twitch':
				return (
					<>
						<rect width='32' height='32' rx='9' fill='#9146FF' />
						<path
							d='M9.5 7.5L8 11.2V22.5H12.2V25H14.6L17.1 22.5H20.5L24.5 18.5V7.5H9.5ZM22.2 17.4L19.6 20H15.5L13.2 22.2V20H10.2V9.6H22.2V17.4Z'
							fill='#FFFFFF'
						/>
						<rect x='18.2' y='12.2' width='1.8' height='4.6' rx='0.6' fill='#FFFFFF' />
						<rect x='14' y='12.2' width='1.8' height='4.6' rx='0.6' fill='#FFFFFF' />
					</>
				);

			case 'netflix':
				return (
					<>
						<rect width='32' height='32' rx='9' fill='#141414' />
						<path d='M10.5 7.5H13.8V24.5H10.5V7.5Z' fill='#B20710' />
						<path d='M18.2 7.5H21.5V24.5H18.2V7.5Z' fill='#B20710' />
						<path d='M10.5 7.5H14L21.5 24.5H18L10.5 7.5Z' fill='#E50914' />
					</>
				);

			case 'chatgpt':
				return (
					<>
						<rect width='32' height='32' rx='9' fill='#10A37F' />
						<path
							d='M16 9.2L21.6 12.4V18.8L16 22L10.4 18.8V12.4L16 9.2Z'
							stroke='#FFFFFF'
							strokeWidth='2'
							strokeLinejoin='round'
						/>
						<circle cx='16' cy='15.6' r='2.5' fill='#FFFFFF' />
						<path
							d='M16 9.2V13.1M21.6 12.4L18.2 14.3M21.6 18.8L18.2 16.9M16 22V18.1M10.4 18.8L13.8 16.9M10.4 12.4L13.8 14.3'
							stroke='#FFFFFF'
							strokeWidth='1.6'
							strokeLinecap='round'
						/>
					</>
				);

			case 'canva':
				return (
					<>
						<defs>
							<linearGradient id={`cv-${uid}`} x1='0' y1='0' x2='32' y2='32'>
								<stop offset='0%' stopColor='#00C4CC' />
								<stop offset='55%' stopColor='#2563EB' />
								<stop offset='100%' stopColor='#7D2AE8' />
							</linearGradient>
						</defs>
						<rect width='32' height='32' rx='9' fill={`url(#cv-${uid})`} />
						<path
							d='M21.3 19.7C20.2 21.6 18.2 22.8 15.8 22.8C12.2 22.8 9.8 20.2 9.8 16.2C9.8 12.1 12.5 9.2 16.3 9.2C18.8 9.2 20.6 10.4 21.3 12.3L18.8 13.2C18.4 12.1 17.5 11.4 16.2 11.4C13.9 11.4 12.4 13.3 12.4 16.1C12.4 18.8 13.8 20.5 16 20.5C17.4 20.5 18.4 19.8 19.1 18.6L21.3 19.7Z'
							fill='#FFFFFF'
						/>
					</>
				);

			case 'capcut':
				return (
					<>
						<rect width='32' height='32' rx='9' fill='#111827' />
						<path
							d='M9 11.2L23 19.8M9 20.8L23 12.2'
							stroke='#FFFFFF'
							strokeWidth='2.3'
							strokeLinecap='round'
						/>
						<path
							d='M9.5 10.5H16.5C18.2 10.5 19.5 11.7 19.5 13.2M9.5 21.5H16.5C18.2 21.5 19.5 20.3 19.5 18.8'
							stroke='#FFFFFF'
							strokeWidth='2'
							strokeLinecap='round'
						/>
					</>
				);

			case 'gmail':
				return (
					<>
						<rect
							width='32'
							height='32'
							rx='9'
							fill='#FFFFFF'
							stroke='#E2E8F0'
							strokeWidth='1.5'
						/>
						<path
							d='M7.5 11.6L16 17.6L24.5 11.6V22H21.3V15.8L16 19.6L10.7 15.8V22H7.5V11.6Z'
							fill='#EA4335'
						/>
						<path d='M7.5 11.6V22H10.7V15.8L7.5 11.6Z' fill='#4285F4' />
						<path d='M24.5 11.6V22H21.3V15.8L24.5 11.6Z' fill='#34A853' />
						<path
							d='M21.3 15.8L24.5 11.6C24.5 10.4 23.2 9.7 22.2 10.4L21.3 11.1V15.8Z'
							fill='#FBBC05'
						/>
					</>
				);

			case 'proxy':
				return (
					<>
						<defs>
							<linearGradient id={`px-${uid}`} x1='0' y1='0' x2='32' y2='32'>
								<stop offset='0%' stopColor='#0EA5E9' />
								<stop offset='100%' stopColor='#0369A1' />
							</linearGradient>
						</defs>
						<rect width='32' height='32' rx='9' fill={`url(#px-${uid})`} />
						<path
							d='M16 7.5L23 10.4V15.8C23 20.1 19.9 23.5 16 24.8C12.1 23.5 9 20.1 9 15.8V10.4L16 7.5Z'
							stroke='#FFFFFF'
							strokeWidth='2'
							strokeLinejoin='round'
						/>
						<circle cx='16' cy='15.6' r='2.3' fill='#FFFFFF' />
						<path
							d='M16 11.5V13.3M16 17.9V20'
							stroke='#FFFFFF'
							strokeWidth='1.7'
							strokeLinecap='round'
						/>
					</>
				);

			case 'zalo':
				return (
					<>
						<rect width='32' height='32' rx='9' fill='#0068FF' />
						<path
							d='M11 11.2H21L11.3 20.8H21.2'
							stroke='#FFFFFF'
							strokeWidth='2.6'
							strokeLinecap='round'
							strokeLinejoin='round'
						/>
					</>
				);

			case 'steam':
				return (
					<>
						<rect width='32' height='32' rx='9' fill='#1B2838' />
						<circle cx='19.5' cy='12.5' r='3.6' stroke='#FFFFFF' strokeWidth='2' />
						<circle cx='12' cy='20' r='2.8' stroke='#FFFFFF' strokeWidth='2' />
						<path
							d='M14.3 18.2L17.3 15.1'
							stroke='#FFFFFF'
							strokeWidth='2.3'
							strokeLinecap='round'
						/>
					</>
				);

			case 'premium':
				return (
					<>
						<defs>
							<linearGradient id={`pr-${uid}`} x1='0' y1='0' x2='32' y2='32'>
								<stop offset='0%' stopColor='#F59E0B' />
								<stop offset='100%' stopColor='#D97706' />
							</linearGradient>
						</defs>
						<rect width='32' height='32' rx='9' fill={`url(#pr-${uid})`} />
						<path
							d='M8.5 21.5L10.2 11.5L14.2 15.2L16 10L17.8 15.2L21.8 11.5L23.5 21.5H8.5Z'
							fill='#FFFFFF'
						/>
					</>
				);

			case 'software':
				return (
					<>
						<rect width='32' height='32' rx='9' fill='#4F46E5' />
						<circle cx='12.8' cy='16' r='3.6' stroke='#FFFFFF' strokeWidth='2.1' />
						<path
							d='M16.4 16H24.2M21.5 16V19.2M19 16V18.4'
							stroke='#FFFFFF'
							strokeWidth='2.1'
							strokeLinecap='round'
						/>
					</>
				);

			case 'favorites':
				return (
					<>
						<defs>
							<linearGradient id={`fv-${uid}`} x1='0' y1='0' x2='32' y2='32'>
								<stop offset='0%' stopColor='#FBBF24' />
								<stop offset='100%' stopColor='#F59E0B' />
							</linearGradient>
						</defs>
						<rect width='32' height='32' rx='9' fill={`url(#fv-${uid})`} />
						<path
							d='M16 7.8L18.5 12.9L24.1 13.7L20 17.7L21 23.3L16 20.6L11 23.3L12 17.7L7.9 13.7L13.5 12.9L16 7.8Z'
							fill='#FFFFFF'
						/>
					</>
				);

			case 'all':
				return (
					<>
						<defs>
							<linearGradient id={`al-${uid}`} x1='0' y1='0' x2='32' y2='32'>
								<stop offset='0%' stopColor='#D92D20' />
								<stop offset='100%' stopColor='#991B1B' />
							</linearGradient>
						</defs>
						<rect width='32' height='32' rx='9' fill={`url(#al-${uid})`} />
						<rect x='8.5' y='8.5' width='6.2' height='6.2' rx='1.8' fill='#FFFFFF' />
						<rect
							x='17.3'
							y='8.5'
							width='6.2'
							height='6.2'
							rx='1.8'
							fill='#FFFFFF'
							opacity='0.85'
						/>
						<rect
							x='8.5'
							y='17.3'
							width='6.2'
							height='6.2'
							rx='1.8'
							fill='#FFFFFF'
							opacity='0.85'
						/>
						<rect x='17.3' y='17.3' width='6.2' height='6.2' rx='1.8' fill='#FFFFFF' />
					</>
				);

			default:
				return (
					<>
						<defs>
							<linearGradient id={`df-${uid}`} x1='0' y1='0' x2='32' y2='32'>
								<stop offset='0%' stopColor='#0E7490' />
								<stop offset='100%' stopColor='#1E293B' />
							</linearGradient>
						</defs>
						<rect width='32' height='32' rx='9' fill={`url(#df-${uid})`} />
						<path
							d='M17.4 8L10.5 17.4H15.6L14.6 24L21.5 14.6H16.4L17.4 8Z'
							fill='#FFFFFF'
						/>
					</>
				);
		}
	};

	return (
		<svg
			width={size}
			height={size}
			viewBox='0 0 32 32'
			fill='none'
			xmlns='http://www.w3.org/2000/svg'
			className={`s88-brand-svg ${className}`.trim()}
			aria-hidden='true'>
			{renderGlyph()}
		</svg>
	);
};

export default BrandLogo;
