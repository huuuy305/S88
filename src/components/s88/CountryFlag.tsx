import React from 'react';

export interface ICountryMeta {
	code: string;
	label: string;
	shortLabel: string;
}

export const COUNTRY_OPTIONS: ICountryMeta[] = [
	{ code: 'VN', label: 'Việt Nam', shortLabel: 'Việt Nam' },
	{ code: 'GLOBAL', label: 'Quốc tế', shortLabel: 'Quốc tế' },
	{ code: 'US', label: 'Mỹ (US)', shortLabel: 'Mỹ (US)' },
	{ code: 'PH', label: 'Philippines', shortLabel: 'Philippines' },
	{ code: 'ID', label: 'Indonesia', shortLabel: 'Indonesia' },
	{ code: 'TH', label: 'Thái Lan', shortLabel: 'Thái Lan' },
	{ code: 'SG', label: 'Singapore', shortLabel: 'Singapore' },
	{ code: 'KR', label: 'Hàn Quốc', shortLabel: 'Hàn Quốc' },
	{ code: 'JP', label: 'Nhật Bản', shortLabel: 'Nhật Bản' },
	{ code: 'UK', label: 'Anh (UK)', shortLabel: 'Anh (UK)' },
	{ code: 'DE', label: 'Đức (DE)', shortLabel: 'Đức (DE)' },
	{ code: 'FR', label: 'Pháp (FR)', shortLabel: 'Pháp (FR)' },
	{ code: 'CA', label: 'Canada', shortLabel: 'Canada' },
	{ code: 'AU', label: 'Úc (AU)', shortLabel: 'Úc (AU)' },
	{ code: 'TW', label: 'Đài Loan', shortLabel: 'Đài Loan' },
	{ code: 'HK', label: 'Hồng Kông', shortLabel: 'Hồng Kông' },
	{ code: 'MY', label: 'Malaysia', shortLabel: 'Malaysia' },
	{ code: 'IN', label: 'Ấn Độ', shortLabel: 'Ấn Độ' },
	{ code: 'BR', label: 'Brazil', shortLabel: 'Brazil' },
	{ code: 'EU', label: 'Châu Âu (EU)', shortLabel: 'Châu Âu' },
];

const COUNTRY_MAP: Record<string, ICountryMeta> = COUNTRY_OPTIONS.reduce((acc, c) => {
	acc[c.code] = c;
	return acc;
}, {} as Record<string, ICountryMeta>);

/**
 * Strips raw Unicode Regional Indicator flag emojis (e.g. 🇻🇳, 🇺🇸) which render
 * as ugly plain letters "VN"/"US" on Windows browsers, since we render crisp SVG flags instead.
 */
export function stripRawFlagEmoji(text?: string | null): string {
	return String(text || '')
		.replace(/[\uD83C][\uDDE6-\uDDFF][\uD83C][\uDDE6-\uDDFF]/g, '')
		.replace(/\s{2,}/g, ' ')
		.trim();
}

export function normalizeCountryCode(raw?: string | null): string {
	const s = String(raw || '')
		.trim()
		.toUpperCase();
	if (!s) return 'GLOBAL';
	if (s === 'VN' || s.includes('VIET') || s.includes('VIỆT')) return 'VN';
	if (s === 'US' || s === 'USA' || s.includes('MỸ') || s.includes('UNITED STATES')) return 'US';
	if (s === 'PH' || s.includes('PHI')) return 'PH';
	if (s === 'ID' || s.includes('INDO')) return 'ID';
	if (s === 'TH' || s.includes('THAI') || s.includes('THÁI')) return 'TH';
	if (s === 'SG' || s.includes('SING')) return 'SG';
	if (s === 'KR' || s.includes('KOREA') || s.includes('HÀN')) return 'KR';
	if (s === 'JP' || s.includes('JAPAN') || s.includes('NHẬT')) return 'JP';
	if (s === 'UK' || s === 'GB' || s.includes('ANH') || s.includes('BRITAIN')) return 'UK';
	if (s === 'DE' || s.includes('GERMAN') || s.includes('ĐỨC')) return 'DE';
	if (s === 'FR' || s.includes('FRANCE') || s.includes('PHÁP')) return 'FR';
	if (s === 'CA' || s.includes('CANADA')) return 'CA';
	if (s === 'AU' || s.includes('AUSTRALIA') || s === 'ÚC') return 'AU';
	if (s === 'TW' || s.includes('TAIWAN') || s.includes('ĐÀI LOAN')) return 'TW';
	if (s === 'HK' || s.includes('HONG KONG') || s.includes('HỒNG KÔNG')) return 'HK';
	if (s === 'MY' || s.includes('MALAY')) return 'MY';
	if (s === 'IN' || s.includes('INDIA') || s.includes('ẤN ĐỘ')) return 'IN';
	if (s === 'BR' || s.includes('BRAZIL')) return 'BR';
	if (s === 'EU' || s.includes('EURO') || s.includes('CHÂU ÂU')) return 'EU';
	if (
		s === 'GLOBAL' ||
		s === 'INTL' ||
		s === 'ALL' ||
		s === 'MIX' ||
		s.includes('QUỐC TẾ') ||
		s.includes('NGOẠI') ||
		s.includes('TOÀN CẦU')
	) {
		return 'GLOBAL';
	}
	return COUNTRY_MAP[s] ? s : 'GLOBAL';
}

export function getCountryMeta(raw?: string | null): ICountryMeta {
	const code = normalizeCountryCode(raw);
	return COUNTRY_MAP[code] || COUNTRY_MAP.GLOBAL;
}

/**
 * Infers origin country (Vietnam vs specific country vs Global/International) from
 * an SMM service's platform, category, and name.
 */
export function inferServiceOrigin(svc: {
	name?: string;
	category?: string;
	platform?: string;
	country?: string;
}): ICountryMeta {
	if (svc.country) return getCountryMeta(svc.country);
	const raw = `${svc.name || ''} ${svc.category || ''}`;
	const text = raw.toLowerCase();

	if (
		raw.includes('🇻🇳') ||
		text.includes('việt nam') ||
		text.includes('vietnam') ||
		text.includes('việt') ||
		/\bvn\b/.test(text) ||
		(svc.platform || '').toLowerCase() === 'shopee'
	) {
		return COUNTRY_MAP.VN;
	}
	if (raw.includes('🇺🇸') || /\busa?\b/.test(text) || text.includes('người mỹ')) {
		return COUNTRY_MAP.US;
	}
	if (raw.includes('🇵🇭') || text.includes('philippines') || text.includes('via phi')) {
		return COUNTRY_MAP.PH;
	}
	if (raw.includes('🇮🇩') || text.includes('indonesia') || text.includes('indo')) {
		return COUNTRY_MAP.ID;
	}
	if (raw.includes('🇹🇭') || text.includes('thailand') || text.includes('thái lan')) {
		return COUNTRY_MAP.TH;
	}
	if (raw.includes('🇰🇷') || text.includes('korea') || text.includes('hàn quốc')) {
		return COUNTRY_MAP.KR;
	}
	if (raw.includes('🇯🇵') || text.includes('japan') || text.includes('nhật bản')) {
		return COUNTRY_MAP.JP;
	}
	if (raw.includes('🇸🇬') || text.includes('singapore')) {
		return COUNTRY_MAP.SG;
	}
	if (raw.includes('🇬🇧') || /\buk\b/.test(text)) {
		return COUNTRY_MAP.UK;
	}
	if (raw.includes('🇩🇪') || text.includes('germany')) {
		return COUNTRY_MAP.DE;
	}
	return COUNTRY_MAP.GLOBAL;
}

interface ICountryFlagProps {
	code?: string | null;
	width?: number;
	className?: string;
}

export const CountryFlag: React.FC<ICountryFlagProps> = ({ code, width = 18, className = '' }) => {
	const norm = normalizeCountryCode(code);
	const height = Math.round((width * 2) / 3);

	const renderFlag = () => {
		switch (norm) {
			case 'VN':
				return (
					<>
						<rect width='24' height='16' rx='2' fill='#DA251D' />
						<path
							d='M12 3.3L13.1 6.7H16.7L13.8 8.8L14.9 12.2L12 10.1L9.1 12.2L10.2 8.8L7.3 6.7H10.9L12 3.3Z'
							fill='#FFCD00'
						/>
					</>
				);

			case 'US':
				return (
					<>
						<rect width='24' height='16' rx='2' fill='#FFFFFF' />
						<rect y='0' width='24' height='2.2' fill='#B22234' />
						<rect y='4.6' width='24' height='2.2' fill='#B22234' />
						<rect y='9.2' width='24' height='2.2' fill='#B22234' />
						<rect y='13.8' width='24' height='2.2' fill='#B22234' />
						<rect width='10.8' height='8.8' fill='#3C3B6E' />
						<circle cx='2.7' cy='2.4' r='0.75' fill='#FFFFFF' />
						<circle cx='5.4' cy='2.4' r='0.75' fill='#FFFFFF' />
						<circle cx='8.1' cy='2.4' r='0.75' fill='#FFFFFF' />
						<circle cx='4.0' cy='4.5' r='0.75' fill='#FFFFFF' />
						<circle cx='6.8' cy='4.5' r='0.75' fill='#FFFFFF' />
						<circle cx='2.7' cy='6.6' r='0.75' fill='#FFFFFF' />
						<circle cx='5.4' cy='6.6' r='0.75' fill='#FFFFFF' />
						<circle cx='8.1' cy='6.6' r='0.75' fill='#FFFFFF' />
					</>
				);

			case 'PH':
				return (
					<>
						<rect width='24' height='8' fill='#0038A8' />
						<rect y='8' width='24' height='8' fill='#CE1126' />
						<path d='M0 0L11 8L0 16V0Z' fill='#FFFFFF' />
						<circle cx='4.1' cy='8' r='1.9' fill='#FCD116' />
						<circle cx='1.8' cy='3' r='0.6' fill='#FCD116' />
						<circle cx='1.8' cy='13' r='0.6' fill='#FCD116' />
						<circle cx='8.6' cy='8' r='0.6' fill='#FCD116' />
					</>
				);

			case 'ID':
				return (
					<>
						<rect width='24' height='8' fill='#CE1126' />
						<rect y='8' width='24' height='8' fill='#FFFFFF' />
					</>
				);

			case 'TH':
				return (
					<>
						<rect width='24' height='16' fill='#A51931' />
						<rect y='2.6' width='24' height='10.8' fill='#F4F5F8' />
						<rect y='5.3' width='24' height='5.4' fill='#2D2A4A' />
					</>
				);

			case 'SG':
				return (
					<>
						<rect width='24' height='8' fill='#EF3340' />
						<rect y='8' width='24' height='8' fill='#FFFFFF' />
						<circle cx='5.5' cy='4' r='2.4' fill='#FFFFFF' />
						<circle cx='6.5' cy='4' r='2.1' fill='#EF3340' />
						<circle cx='7.8' cy='2.8' r='0.5' fill='#FFFFFF' />
						<circle cx='9.1' cy='3.7' r='0.5' fill='#FFFFFF' />
						<circle cx='8.6' cy='5.2' r='0.5' fill='#FFFFFF' />
						<circle cx='7.0' cy='5.2' r='0.5' fill='#FFFFFF' />
					</>
				);

			case 'KR':
				return (
					<>
						<rect width='24' height='16' fill='#FFFFFF' />
						<circle cx='12' cy='8' r='4' fill='#CD2E3A' />
						<path
							d='M8 8A4 4 0 0 0 16 8A2 2 0 0 1 12 8A2 2 0 0 0 8 8Z'
							fill='#0047A0'
						/>
						<path
							d='M4 3.5L6.5 1.8M4.8 4.6L7.3 2.9'
							stroke='#111827'
							strokeWidth='0.8'
						/>
						<path
							d='M17.5 1.8L20 3.5M16.7 2.9L19.2 4.6'
							stroke='#111827'
							strokeWidth='0.8'
						/>
						<path
							d='M4 12.5L6.5 14.2M4.8 11.4L7.3 13.1'
							stroke='#111827'
							strokeWidth='0.8'
						/>
						<path
							d='M17.5 14.2L20 12.5M16.7 13.1L19.2 11.4'
							stroke='#111827'
							strokeWidth='0.8'
						/>
					</>
				);

			case 'JP':
				return (
					<>
						<rect width='24' height='16' fill='#FFFFFF' />
						<circle cx='12' cy='8' r='4.5' fill='#BC002D' />
					</>
				);

			case 'UK':
				return (
					<>
						<rect width='24' height='16' fill='#012169' />
						<path d='M0 0L24 16M24 0L0 16' stroke='#FFFFFF' strokeWidth='3' />
						<path d='M0 0L24 16M24 0L0 16' stroke='#C8102E' strokeWidth='1.3' />
						<path d='M12 0V16M0 8H24' stroke='#FFFFFF' strokeWidth='4.6' />
						<path d='M12 0V16M0 8H24' stroke='#C8102E' strokeWidth='2.6' />
					</>
				);

			case 'DE':
				return (
					<>
						<rect width='24' height='5.4' fill='#111827' />
						<rect y='5.3' width='24' height='5.4' fill='#DD0000' />
						<rect y='10.6' width='24' height='5.4' fill='#FFCE00' />
					</>
				);

			case 'FR':
				return (
					<>
						<rect width='8' height='16' fill='#0055A4' />
						<rect x='8' width='8' height='16' fill='#FFFFFF' />
						<rect x='16' width='8' height='16' fill='#EF4135' />
					</>
				);

			case 'CA':
				return (
					<>
						<rect width='6' height='16' fill='#D80621' />
						<rect x='6' width='12' height='16' fill='#FFFFFF' />
						<rect x='18' width='6' height='16' fill='#D80621' />
						<path
							d='M12 4.2L13 6.8L15 6.4L14 8.6L15.4 9.5L13.2 10.2L13.5 11.4L12.4 11V12.5H11.6V11L10.5 11.4L10.8 10.2L8.6 9.5L10 8.6L9 6.4L11 6.8L12 4.2Z'
							fill='#D80621'
						/>
					</>
				);

			case 'AU':
				return (
					<>
						<rect width='24' height='16' fill='#012169' />
						<path d='M0 0L11 7.5M11 0L0 7.5' stroke='#FFFFFF' strokeWidth='1.4' />
						<path d='M5.5 0V7.5M0 3.75H11' stroke='#FFFFFF' strokeWidth='2.4' />
						<path d='M5.5 0V7.5M0 3.75H11' stroke='#C8102E' strokeWidth='1.3' />
						<circle cx='5.5' cy='11.8' r='1.3' fill='#FFFFFF' />
						<circle cx='18.5' cy='4.5' r='0.9' fill='#FFFFFF' />
						<circle cx='16' cy='8.2' r='0.9' fill='#FFFFFF' />
						<circle cx='20.5' cy='8.8' r='0.8' fill='#FFFFFF' />
						<circle cx='18.2' cy='12.2' r='1' fill='#FFFFFF' />
					</>
				);

			case 'TW':
				return (
					<>
						<rect width='24' height='16' fill='#FE0000' />
						<rect width='11.5' height='8.5' fill='#000095' />
						<circle cx='5.75' cy='4.25' r='2.1' fill='#FFFFFF' />
					</>
				);

			case 'HK':
				return (
					<>
						<rect width='24' height='16' fill='#DE2910' />
						<circle
							cx='12'
							cy='8'
							r='3.6'
							stroke='#FFFFFF'
							strokeWidth='1.3'
							strokeDasharray='2 1.2'
						/>
						<circle cx='12' cy='8' r='1.2' fill='#FFFFFF' />
					</>
				);

			case 'MY':
				return (
					<>
						<rect width='24' height='16' fill='#FFFFFF' />
						<rect y='0' width='24' height='2.2' fill='#CC0001' />
						<rect y='4.6' width='24' height='2.2' fill='#CC0001' />
						<rect y='9.2' width='24' height='2.2' fill='#CC0001' />
						<rect y='13.8' width='24' height='2.2' fill='#CC0001' />
						<rect width='11.5' height='9' fill='#010066' />
						<circle cx='5.2' cy='4.5' r='2.4' fill='#FFCC00' />
						<circle cx='6.2' cy='4.5' r='2' fill='#010066' />
						<circle cx='8.4' cy='4.5' r='1.1' fill='#FFCC00' />
					</>
				);

			case 'IN':
				return (
					<>
						<rect width='24' height='5.4' fill='#FF9933' />
						<rect y='5.3' width='24' height='5.4' fill='#FFFFFF' />
						<rect y='10.6' width='24' height='5.4' fill='#138808' />
						<circle cx='12' cy='8' r='1.8' stroke='#000080' strokeWidth='0.8' />
					</>
				);

			case 'BR':
				return (
					<>
						<rect width='24' height='16' fill='#009C3B' />
						<path d='M12 2L21.5 8L12 14L2.5 8L12 2Z' fill='#FFDF00' />
						<circle cx='12' cy='8' r='3.1' fill='#002776' />
						<path
							d='M9.2 7.5C11 6.8 13.3 7.2 14.9 8.4'
							stroke='#FFFFFF'
							strokeWidth='0.8'
						/>
					</>
				);

			case 'EU':
				return (
					<>
						<rect width='24' height='16' fill='#003399' />
						<circle
							cx='12'
							cy='8'
							r='4.6'
							stroke='#FFCC00'
							strokeWidth='1.2'
							strokeDasharray='1.2 1.8'
						/>
					</>
				);

			default:
				// Crisp Global / International icon
				return (
					<>
						<rect width='24' height='16' rx='2' fill='#0EA5E9' />
						<circle cx='12' cy='8' r='5.6' stroke='#FFFFFF' strokeWidth='1.15' />
						<ellipse
							cx='12'
							cy='8'
							rx='2.7'
							ry='5.6'
							stroke='#FFFFFF'
							strokeWidth='1'
						/>
						<path
							d='M6.6 8H17.4M7.7 5.2H16.3M7.7 10.8H16.3'
							stroke='#FFFFFF'
							strokeWidth='0.95'
						/>
					</>
				);
		}
	};

	return (
		<svg
			width={width}
			height={height}
			viewBox='0 0 24 16'
			fill='none'
			xmlns='http://www.w3.org/2000/svg'
			className={`s88-flag-svg ${className}`.trim()}
			aria-hidden='true'>
			{renderFlag()}
		</svg>
	);
};

interface ICountryBadgeProps {
	code?: string | null;
	label?: string;
	compact?: boolean;
	className?: string;
}

export const CountryBadge: React.FC<ICountryBadgeProps> = ({
	code,
	label,
	compact = false,
	className = '',
}) => {
	const meta = getCountryMeta(code);
	const isVn = meta.code === 'VN';
	return (
		<span
			className={`s88-country-pill ${isVn ? 'is-vn' : 'is-intl'} ${
				compact ? 'is-compact' : ''
			} ${className}`.trim()}
			title={`Khu vực / Xuất xứ: ${label || meta.label}`}>
			<CountryFlag code={meta.code} width={compact ? 15 : 17} />
			<span>{label || (compact ? meta.shortLabel : meta.label)}</span>
		</span>
	);
};

export default CountryFlag;
