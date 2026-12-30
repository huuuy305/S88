import React, { useEffect, useMemo, useState } from 'react';
import classNames from 'classnames';
import Button from '../bootstrap/Button';
import Icon from '../icon/Icon';
import Input from '../bootstrap/forms/Input';
import showNotification from '../extras/showNotification';
import { copyTextToClipboard, downloadTextFile } from '../../services/api';

// ==================== PURE BROWSER RFC-6238 TOTP (2FA) ENGINE ====================
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function decodeBase32(raw: string): Uint8Array {
	const cleaned = raw.toUpperCase().replace(/[^A-Z2-7]/g, '');
	if (cleaned.length < 8) return new Uint8Array(0);
	let bits = '';
	for (let i = 0; i < cleaned.length; i += 1) {
		const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
		if (idx >= 0) bits += idx.toString(2).padStart(5, '0');
	}
	const bytes: number[] = [];
	for (let i = 0; i + 8 <= bits.length; i += 8) {
		bytes.push(parseInt(bits.slice(i, i + 8), 2));
	}
	return new Uint8Array(bytes);
}

function extractBase32Secret(line: string): string {
	const trimmed = line.trim();
	if (!trimmed) return '';
	if (trimmed.includes('|')) {
		const parts = trimmed.split('|').map((p) => p.trim());
		const candidate = parts.find((p) => {
			const clean = p.replace(/\s+/g, '').toUpperCase();
			return clean.length >= 16 && /^[A-Z2-7=]+$/.test(clean);
		});
		if (candidate) return candidate.replace(/[^A-Za-z2-7]/g, '').toUpperCase();
	}
	return trimmed.replace(/[^A-Za-z2-7]/g, '').toUpperCase();
}

async function generateTotpCode(secretBase32: string, stepSeconds = 30): Promise<string> {
	const keyBytes = decodeBase32(secretBase32);
	if (keyBytes.length === 0 || !window.crypto?.subtle) return '';
	const counter = Math.floor(Date.now() / 1000 / stepSeconds);
	const counterBuf = new ArrayBuffer(8);
	const view = new DataView(counterBuf);
	view.setUint32(0, Math.floor(counter / 0x100000000), false);
	view.setUint32(4, counter % 0x100000000, false);

	const cryptoKey = await window.crypto.subtle.importKey(
		'raw',
		keyBytes,
		{ name: 'HMAC', hash: 'SHA-1' },
		false,
		['sign'],
	);
	const signature = new Uint8Array(
		await window.crypto.subtle.sign('HMAC', cryptoKey, counterBuf),
	);
	const offset = signature[signature.length - 1] & 0x0f;
	const binary =
		((signature[offset] & 0x7f) << 24) |
		((signature[offset + 1] & 0xff) << 16) |
		((signature[offset + 2] & 0xff) << 8) |
		(signature[offset + 3] & 0xff);
	return String(binary % 1000000).padStart(6, '0');
}

// ==================== SOCIAL LINK -> UID / HANDLE EXTRACTOR ====================
function extractSocialIdentifier(rawLine: string): { platform: string; value: string } | null {
	const line = rawLine.trim();
	if (!line) return null;

	const fbProfileId = line.match(/[?&](?:id|story_fbid|fbid|v)=(\d{6,})/i);
	if (fbProfileId) return { platform: 'Facebook ID', value: fbProfileId[1] };

	const tiktokHandle = line.match(/tiktok\.com\/@([a-zA-Z0-9._]+)/i);
	if (tiktokHandle) return { platform: 'TikTok', value: `@${tiktokHandle[1]}` };

	const igHandle = line.match(/instagram\.com\/(?!p\/|reel\/|stories\/)([a-zA-Z0-9._]+)/i);
	if (igHandle) return { platform: 'Instagram', value: `@${igHandle[1]}` };

	const ytHandle = line.match(/youtube\.com\/(@[a-zA-Z0-9._-]+|channel\/[a-zA-Z0-9_-]+)/i);
	if (ytHandle) return { platform: 'YouTube', value: ytHandle[1] };

	const tgHandle = line.match(/(?:t\.me|telegram\.me)\/([a-zA-Z0-9_]+)/i);
	if (tgHandle) return { platform: 'Telegram', value: `@${tgHandle[1]}` };

	const fbSlug = line.match(
		/(?:facebook\.com|fb\.com)\/(?!watch|groups|share|photo|reel)([a-zA-Z0-9.]+)/i,
	);
	if (fbSlug) return { platform: 'Facebook', value: fbSlug[1] };

	const shopeeSlug = line.match(/shopee\.vn\/([a-zA-Z0-9._-]+)/i);
	if (shopeeSlug) return { platform: 'Shopee', value: shopeeSlug[1] };

	const numericMatch = line.match(/(\d{9,})/);
	if (numericMatch) return { platform: 'Numeric ID', value: numericMatch[1] };

	return { platform: 'Raw', value: line };
}

// ==================== RANDOM PASSWORD GENERATOR ====================
function buildRandomPasswords(
	count: number,
	length: number,
	opts: { upper: boolean; lower: boolean; digits: boolean; symbols: boolean },
): string[] {
	let chars = '';
	if (opts.upper) chars += 'ABCDEFGHJKLMNPQRSTUVWXYZ';
	if (opts.lower) chars += 'abcdefghijkmnopqrstuvwxyz';
	if (opts.digits) chars += '23456789';
	if (opts.symbols) chars += '!@#$%^&*_-';
	if (!chars) chars = 'abcdefghijkmnopqrstuvwxyz23456789';

	const list: string[] = [];
	const buf = new Uint32Array(length);
	for (let i = 0; i < count; i += 1) {
		window.crypto.getRandomValues(buf);
		let pw = '';
		for (let j = 0; j < length; j += 1) {
			pw += chars[buf[j] % chars.length];
		}
		list.push(pw);
	}
	return list;
}

// ==================== UNICODE BIO & CAPTION FONT STYLER ====================
const PLAIN_UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const PLAIN_LOWER = 'abcdefghijklmnopqrstuvwxyz';
const PLAIN_DIGITS = '0123456789';

const FONT_STYLES: {
	id: string;
	label: string;
	upper?: string[];
	lower?: string[];
	digits?: string[];
	custom?: (text: string) => string;
}[] = [
	{
		id: 'bold-sans',
		label: 'In đậm hiện đại (Sans Bold)',
		upper: Array.from('𝗔𝗕𝗖𝗗𝗘𝗙𝗚𝗛𝗜𝗝𝗞𝗟𝗠𝗡𝗢𝗣𝗤𝗥𝗦𝗧𝗨𝗩𝗪𝗫𝗬𝗭'),
		lower: Array.from('𝗮𝗯𝗰𝗱𝗲𝗳𝗴𝗵𝗶𝗷𝗸𝗹𝗺𝗻𝗼𝗽𝗾𝗿𝘀𝘁𝘂𝘃𝘄𝘅𝘆𝘇'),
		digits: Array.from('𝟬𝟭𝟮𝟯𝟰𝟱𝟲𝟳𝟴𝟵'),
	},
	{
		id: 'bold-serif',
		label: 'In đậm sang trọng (Serif Bold)',
		upper: Array.from('𝐀𝐁𝐂𝐃𝐄𝐅𝐆𝐇𝐈𝐉𝐊𝐋𝐌𝐍𝐎𝐏𝐐𝐑𝐒𝐓𝐔𝐕𝐖𝐗𝐘𝐙'),
		lower: Array.from('𝐚𝐛𝐜𝐝𝐞𝐟𝐠𝐡𝐢𝐣𝐤𝐥𝐦𝐧𝐨𝐩𝐪𝐫𝐬𝐭𝐮𝐯𝐰𝐱𝐲𝐳'),
		digits: Array.from('𝟎𝟏𝟐𝟑𝟒𝟓𝟔𝟕𝟖𝟗'),
	},
	{
		id: 'italic-bold',
		label: 'Nghiêng đậm nổi bật',
		upper: Array.from('𝘼𝘽𝘾𝘿𝙀𝙁𝙂𝙃𝙄𝙅𝙆𝙇𝙈𝙉𝙊𝙋𝙌𝙍𝙎𝙏𝙐𝙑𝙒𝙓𝙔𝙕'),
		lower: Array.from('𝙖𝙗𝙘𝙙𝙚𝙛𝙜𝙝𝙞𝙟𝙠𝙡𝙢𝙣𝙤𝙥𝙦𝙧𝙨𝙩𝙪𝙫𝙬𝙭𝙮𝙯'),
		digits: Array.from('𝟬𝟭𝟮𝟯𝟰𝟱𝟲𝟳𝟴𝟵'),
	},
	{
		id: 'mono',
		label: 'Phong cách Tech (Monospace)',
		upper: Array.from('𝙰𝙱𝙲𝙳𝙴𝙵𝙶𝙷𝙸𝙹𝙺𝙻𝙼𝙽𝙾𝙿𝚀𝚁𝚂𝚃𝚄𝚅𝚆𝚇𝚈𝚉'),
		lower: Array.from('𝚊𝚋𝚌𝚍𝚎𝚏𝚐𝚑𝚒𝚓𝚔𝚕𝚖𝚗𝚘𝚙𝚚𝚛𝚜𝚝𝚞𝚟𝚠𝚡𝚢𝚣'),
		digits: Array.from('𝟶𝟷𝟸𝟹𝟺𝟻𝟼𝟽𝟾𝟿'),
	},
	{
		id: 'small-caps',
		label: 'Chữ hoa nhỏ (Small Caps)',
		lower: Array.from('ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ'),
	},
	{
		id: 'bubble',
		label: 'Chữ bong bóng tròn',
		upper: Array.from('ⒶⒷⒸⒹⒺⒻⒼⒽⒾⒿⓀⓁⓂⓃⓄⓅⓆⓇⓈⓉⓊⓋⓌⓍⓎⓏ'),
		lower: Array.from('ⓐⓑⓒⓓⓔⓕⓖⓗⓘⓙⓚⓛⓜⓝⓞⓟⓠⓡⓢⓣⓤⓥⓦⓧⓨⓩ'),
		digits: Array.from('⓪①②③④⑤⑥⑦⑧⑨'),
	},
	{
		id: 'framed',
		label: 'Khung trang trí Bio',
		custom: (txt) => `『 ${txt.trim()} 』`,
	},
	{
		id: 'sparkle',
		label: 'Nhấn sao nổi bật',
		custom: (txt) => `✦ ${txt.trim()} ✦`,
	},
];

function applyUnicodeStyle(text: string, style: (typeof FONT_STYLES)[number]): string {
	if (!text.trim()) return '';
	if (style.custom) return style.custom(text);
	return Array.from(text)
		.map((ch) => {
			const uIdx = PLAIN_UPPER.indexOf(ch);
			if (uIdx >= 0 && style.upper) return style.upper[uIdx] || ch;
			const lIdx = PLAIN_LOWER.indexOf(ch);
			if (lIdx >= 0 && style.lower) return style.lower[lIdx] || ch;
			const dIdx = PLAIN_DIGITS.indexOf(ch);
			if (dIdx >= 0 && style.digits) return style.digits[dIdx] || ch;
			return ch;
		})
		.join('');
}

export type TFreeToolId =
	| '2fa'
	| 'split'
	| 'uid'
	| 'password'
	| 'textclean'
	| 'qr'
	| 'biofont'
	| 'seo'
	| 'utm';

interface IToolDef {
	id: TFreeToolId;
	title: string;
	shortDesc: string;
	icon: string;
	tone: 'crimson' | 'emerald' | 'cyan' | 'amber' | 'indigo';
	isNew?: boolean;
}

const TOOL_LIST: IToolDef[] = [
	{
		id: '2fa',
		title: 'Lấy mã 2FA (TOTP)',
		shortDesc: 'Tạo mã 6 số trực tiếp & hàng loạt',
		icon: 'PhonelinkLock',
		tone: 'crimson',
	},
	{
		id: 'split',
		title: 'Tách cột Tài nguyên',
		shortDesc: 'Tách UID|PASS|2FA|EMAIL theo cột',
		icon: 'TableChart',
		tone: 'indigo',
	},
	{
		id: 'uid',
		title: 'Tách UID / Link MXH',
		shortDesc: 'Lấy UID Facebook, @TikTok, IG, Tele',
		icon: 'Link',
		tone: 'cyan',
	},
	{
		id: 'password',
		title: 'Tạo Mật khẩu mạnh',
		shortDesc: 'Sinh hàng loạt mật khẩu bảo mật cao',
		icon: 'VpnKey',
		tone: 'emerald',
	},
	{
		id: 'textclean',
		title: 'Lọc & Làm sạch Text',
		shortDesc: 'Xóa trùng, sắp xếp, thêm tiền/hậu tố',
		icon: 'CleaningServices',
		tone: 'amber',
	},
	{
		id: 'qr',
		title: 'Tạo mã QR đa năng',
		shortDesc: 'Tạo & tải ảnh QR cho Link, Zalo, SĐT',
		icon: 'QrCode2',
		tone: 'crimson',
	},
	{
		id: 'biofont',
		title: 'Font chữ Bio & Caption',
		shortDesc: 'Đổi chữ đẹp cho tiểu sử FB, TikTok, IG',
		icon: 'TextFields',
		tone: 'indigo',
		isNew: true,
	},
	{
		id: 'seo',
		title: 'Đếm ký tự & SEO MXH',
		shortDesc: 'Kiểm tra chuẩn độ dài 6 nền tảng',
		icon: 'Analytics',
		tone: 'emerald',
		isNew: true,
	},
	{
		id: 'utm',
		title: 'Tạo Link Zalo / UTM',
		shortDesc: 'Tạo link chat nhanh & link đo chiến dịch',
		icon: 'Share',
		tone: 'cyan',
		isNew: true,
	},
];

interface ITotpResult {
	label: string;
	secret: string;
	code: string;
}

const FreeMmoToolsHub: React.FC = () => {
	const [activeTool, setActiveTool] = useState<TFreeToolId>('2fa');

	// Tool 1: 2FA Authenticator
	const [totpInput, setTotpInput] = useState<string>('JBSWY3DPEHPK3PXP');
	const [totpResults, setTotpResults] = useState<ITotpResult[]>([]);
	const [secondsLeft, setSecondsLeft] = useState<number>(
		() => 30 - (Math.floor(Date.now() / 1000) % 30),
	);

	// Tool 2: Resource Format Splitter
	const [splitRaw, setSplitRaw] = useState<string>(
		'100088991122334|S88Pass@123|JBSWY3DPEHPK3PXP|user1@email.com\n100088991122335|S88Pass@456|KRSXG5CTMVRXEZLU|user2@email.com',
	);
	const [splitDelim, setSplitDelim] = useState<string>('|');
	const [splitCols, setSplitCols] = useState<string>('1,2');
	const [splitJoinDelim, setSplitJoinDelim] = useState<string>('|');
	const [splitDedupe, setSplitDedupe] = useState<boolean>(true);

	// Tool 3: Link -> UID Extractor
	const [linkRaw, setLinkRaw] = useState<string>(
		'https://www.facebook.com/profile.php?id=100088123456789\nhttps://www.tiktok.com/@s88socialmedia/video/7399123456789\nhttps://t.me/s88support',
	);

	// Tool 4: Batch Password Generator
	const [pwCount, setPwCount] = useState<number>(10);
	const [pwLength, setPwLength] = useState<number>(14);
	const [pwUpper, setPwUpper] = useState<boolean>(true);
	const [pwLower, setPwLower] = useState<boolean>(true);
	const [pwDigits, setPwDigits] = useState<boolean>(true);
	const [pwSymbols, setPwSymbols] = useState<boolean>(true);
	const [pwSeed, setPwSeed] = useState<number>(1);

	// Tool 5: Text Cleaner
	const [cleanInput, setCleanInput] = useState<string>(
		'Dịch vụ tăng tương tác uy tín\nDịch vụ tăng tương tác uy tín\nGiao hàng tự động siêu tốc\n\nHỗ trợ nhanh chóng',
	);
	const [cleanDedupe, setCleanDedupe] = useState<boolean>(true);
	const [cleanSort, setCleanSort] = useState<boolean>(false);
	const [cleanPrefix, setCleanPrefix] = useState<string>('');
	const [cleanSuffix, setCleanSuffix] = useState<string>('');

	// Tool 6: QR Code
	const [qrText, setQrText] = useState<string>(() => window.location.origin);
	const [qrSize, setQrSize] = useState<number>(240);

	// Tool 7: Bio & Caption Font Styler
	const [bioText, setBioText] = useState<string>('S88 Social Media - Official');

	// Tool 8: Social Character & SEO Counter
	const [seoText, setSeoText] = useState<string>(
		'Bí quyết tăng tương tác tự nhiên cho kênh TikTok & Facebook bán hàng hiệu quả! #s88 #marketing #tiktok',
	);

	// Tool 9: Direct Chat & UTM Link Builder
	const [linkBuilderMode, setLinkBuilderMode] = useState<'chat' | 'utm'>('chat');
	const [chatChannel, setChatChannel] = useState<'zalo' | 'messenger' | 'telegram' | 'whatsapp'>(
		'zalo',
	);
	const [chatTarget, setChatTarget] = useState<string>('0988888888');
	const [utmBaseUrl, setUtmBaseUrl] = useState<string>(() => window.location.origin);
	const [utmSource, setUtmSource] = useState<string>('facebook');
	const [utmMedium, setUtmMedium] = useState<string>('social');
	const [utmCampaign, setUtmCampaign] = useState<string>('khuyen_mai_thang');

	// Live TOTP clock (only ticks when 2FA tool is open!)
	useEffect(() => {
		if (activeTool !== '2fa') return undefined;
		let alive = true;

		const computeAll = async () => {
			const lines = totpInput
				.split(/\r?\n/)
				.map((l) => l.trim())
				.filter(Boolean);
			const next: ITotpResult[] = [];
			for (let i = 0; i < lines.length; i += 1) {
				const rawLine = lines[i];
				const secret = extractBase32Secret(rawLine);
				const label = rawLine.includes('|')
					? rawLine.split('|')[0].trim()
					: `Key #${i + 1}`;
				// eslint-disable-next-line no-await-in-loop
				const code = secret ? await generateTotpCode(secret) : '';
				next.push({ label, secret, code });
			}
			if (alive) setTotpResults(next);
		};

		computeAll();
		const timer = window.setInterval(() => {
			const left = 30 - (Math.floor(Date.now() / 1000) % 30);
			setSecondsLeft(left);
			if (left === 30) computeAll();
		}, 1000);

		return () => {
			alive = false;
			window.clearInterval(timer);
		};
	}, [totpInput, activeTool]);

	const splitOutput = useMemo(() => {
		const delim = splitDelim || '|';
		const colIndices = splitCols
			.split(',')
			.map((n) => parseInt(n.trim(), 10) - 1)
			.filter((n) => Number.isFinite(n) && n >= 0);
		if (colIndices.length === 0) return [];
		const rows = splitRaw
			.split(/\r?\n/)
			.map((l) => l.trim())
			.filter(Boolean)
			.map((line) => {
				const parts = line.split(delim);
				return colIndices.map((idx) => (parts[idx] || '').trim()).join(splitJoinDelim);
			})
			.filter(Boolean);
		return splitDedupe ? Array.from(new Set(rows)) : rows;
	}, [splitRaw, splitDelim, splitCols, splitJoinDelim, splitDedupe]);

	const extractedLinks = useMemo(
		() =>
			linkRaw
				.split(/\r?\n/)
				.map(extractSocialIdentifier)
				.filter((x): x is { platform: string; value: string } => Boolean(x)),
		[linkRaw],
	);

	const generatedPasswords = useMemo(() => {
		const safeCount = Math.max(1, Math.min(50, Number(pwCount) || 10));
		const safeLen = Math.max(6, Math.min(36, Number(pwLength) || 14));
		return buildRandomPasswords(safeCount, safeLen, {
			upper: pwUpper,
			lower: pwLower,
			digits: pwDigits,
			symbols: pwSymbols,
		});
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [pwCount, pwLength, pwUpper, pwLower, pwDigits, pwSymbols, pwSeed]);

	const cleanedLines = useMemo(() => {
		let lines = cleanInput
			.split(/\r?\n/)
			.map((l) => l.trim())
			.filter(Boolean);
		if (cleanDedupe) lines = Array.from(new Set(lines));
		if (cleanSort) lines = [...lines].sort((a, b) => a.localeCompare(b, 'vi'));
		return lines.map((l) => `${cleanPrefix}${l}${cleanSuffix}`);
	}, [cleanInput, cleanDedupe, cleanSort, cleanPrefix, cleanSuffix]);

	const qrImageUrl = useMemo(() => {
		const content = qrText.trim() || window.location.origin;
		return `https://api.qrserver.com/v1/create-qr-code/?size=${qrSize}x${qrSize}&margin=12&data=${encodeURIComponent(
			content,
		)}`;
	}, [qrText, qrSize]);

	const seoStats = useMemo(() => {
		const chars = seoText.length;
		const words = seoText.trim() ? seoText.trim().split(/\s+/).length : 0;
		const lines = seoText ? seoText.split(/\r?\n/).length : 0;
		const hashtags = (seoText.match(/#[\p{L}\p{N}_]+/gu) || []).length;
		const mentions = (seoText.match(/@[a-zA-Z0-9._]+/g) || []).length;
		return { chars, words, lines, hashtags, mentions };
	}, [seoText]);

	const builtLink = useMemo(() => {
		if (linkBuilderMode === 'chat') {
			const clean = chatTarget.trim().replace(/\s+/g, '');
			if (!clean) return '';
			if (chatChannel === 'zalo') return `https://zalo.me/${clean.replace(/^\+/, '')}`;
			if (chatChannel === 'messenger') return `https://m.me/${clean.replace(/^@/, '')}`;
			if (chatChannel === 'telegram') return `https://t.me/${clean.replace(/^@/, '')}`;
			const digits = clean.replace(/[^\d]/g, '');
			const intl = digits.startsWith('0') ? `84${digits.slice(1)}` : digits;
			return `https://wa.me/${intl}`;
		}
		const base = utmBaseUrl.trim();
		if (!base) return '';
		try {
			const u = new URL(/^https?:\/\//i.test(base) ? base : `https://${base}`);
			if (utmSource.trim()) u.searchParams.set('utm_source', utmSource.trim());
			if (utmMedium.trim()) u.searchParams.set('utm_medium', utmMedium.trim());
			if (utmCampaign.trim()) u.searchParams.set('utm_campaign', utmCampaign.trim());
			return u.toString();
		} catch (_e) {
			return base;
		}
	}, [linkBuilderMode, chatChannel, chatTarget, utmBaseUrl, utmSource, utmMedium, utmCampaign]);

	const currentMeta = TOOL_LIST.find((t) => t.id === activeTool) || TOOL_LIST[0];

	const handleCopy = async (label: string, val: string) => {
		if (!val) return;
		await copyTextToClipboard(val);
		showNotification('Đã sao chép', label, 'success');
	};

	return (
		<div className='s88-mmo-shell'>
			{/* Clean Architectural 2-Group Left Tool Rail */}
			<aside className='s88-mmo-rail' aria-label='Danh sách công cụ MMO'>
				{[
					{
						label: 'Tài khoản & dữ liệu',
						ids: ['2fa', 'split', 'uid', 'password', 'textclean'] as TFreeToolId[],
					},
					{
						label: 'Marketing & nội dung',
						ids: ['qr', 'biofont', 'seo', 'utm'] as TFreeToolId[],
					},
				].map((group) => (
					<div key={group.label} className='s88-mmo-rail-group'>
						<div className='s88-mmo-rail-title'>{group.label}</div>
						<div className='s88-mmo-rail-list'>
							{group.ids.map((id) => {
								const tool = TOOL_LIST.find((t) => t.id === id);
								if (!tool) return null;
								const isActive = activeTool === tool.id;
								return (
									<button
										key={tool.id}
										type='button'
										className={classNames('s88-mmo-rail-item', {
											'is-active': isActive,
										})}
										onClick={() => setActiveTool(tool.id)}>
										<span className={`s88-mmo-rail-ico is-${tool.tone}`}>
											<Icon icon={tool.icon} size='sm' />
										</span>
										<span className='text-truncate'>{tool.title}</span>
									</button>
								);
							})}
						</div>
					</div>
				))}
			</aside>

			{/* Right Tool Workspace */}
			<div className='s88-mmo-main'>
				<div className='s88-mmo-main-head'>
					<div className='d-flex align-items-center gap-3 min-w-0'>
						<span className={`s88-ft-studio-ico is-${currentMeta.tone}`}>
							<Icon icon={currentMeta.icon} size='lg' />
						</span>
						<div className='min-w-0'>
							<h5 className='fw-bold mb-0 text-truncate' style={{ fontSize: '1.02rem' }}>
								{currentMeta.title}
							</h5>
							<div className='small text-muted text-truncate'>
								{currentMeta.shortDesc}
							</div>
						</div>
					</div>
					<span className='s88-ft-privacy-pill flex-shrink-0'>
						<Icon icon='Security' size='sm' color='success' />
						<span>Xử lý cục bộ · Miễn phí</span>
					</span>
				</div>

				<div className='s88-ft-studio-body'>
					{/* 1. 2FA TOTP */}
					{activeTool === '2fa' && (
						<div className='row g-4 align-items-stretch'>
							<div className='col-lg-6 d-flex flex-column'>
								<div className='d-flex justify-content-between align-items-center mb-2'>
									<label htmlFor='ft-2fa-in' className='form-label fw-bold small mb-0'>
										Nhập khóa 2FA (mỗi dòng 1 mã hoặc chuỗi UID|PASS|2FA)
									</label>
									<button
										type='button'
										className='btn btn-link btn-sm p-0 text-muted text-decoration-none'
										onClick={() => setTotpInput('')}>
										Xóa trắng
									</button>
								</div>
								<textarea
									id='ft-2fa-in'
									className='form-control font-monospace flex-grow-1 s88-ft-textarea'
									rows={7}
									placeholder='VD: JBSWY3DPEHPK3PXP hoặc 10008899|Pass123|JBSWY3DPEHPK3PXP'
									value={totpInput}
									onChange={(e) => setTotpInput(e.target.value)}
								/>
							</div>

							<div className='col-lg-6 d-flex flex-column'>
								<div className='d-flex justify-content-between align-items-center mb-2'>
									<span className='fw-bold small'>
										Mã 6 số trực tiếp ({totpResults.length})
									</span>
									<span
										className={classNames('badge rounded-pill px-2 py-1', {
											'bg-l10-success text-success': secondsLeft > 7,
											'bg-l10-danger text-danger': secondsLeft <= 7,
										})}>
										Đổi mã sau {secondsLeft}s
									</span>
								</div>
								<div className='progress rounded-pill mb-3' style={{ height: 5 }}>
									<div
										className={`progress-bar rounded-pill ${
											secondsLeft <= 7 ? 'bg-danger' : 'bg-success'
										}`}
										style={{
											width: `${(secondsLeft / 30) * 100}%`,
											transition: 'width 0.9s linear',
										}}
									/>
								</div>
								<div className='s88-ft-result-box flex-grow-1 d-flex flex-column gap-2'>
									{totpResults.length === 0 ? (
										<div className='text-muted small text-center my-auto py-4'>
											Dán khóa Secret 2FA bên trái để lấy mã 6 số ngay.
										</div>
									) : (
										totpResults.map((r, idx) => (
											<div
												key={`${r.secret}-${idx}`}
												className='s88-ft-2fa-row'>
												<div className='min-w-0'>
													<div className='small fw-semibold text-truncate'>
														{r.label}
													</div>
													<div
														className='text-muted font-monospace text-truncate'
														style={{ fontSize: '0.72rem' }}>
														{r.secret || 'Khóa chưa hợp lệ'}
													</div>
												</div>
												<div className='d-flex align-items-center gap-2 flex-shrink-0'>
													<span className='s88-ft-2fa-code s88-num'>
														{r.code
															? `${r.code.slice(0, 3)} ${r.code.slice(
																	3,
															  )}`
															: '------'}
													</span>
													{r.code && (
														<Button
															size='sm'
															color='primary'
															isLight
															icon='ContentCopy'
															onClick={() =>
																handleCopy(
																	`Mã 2FA ${r.code}`,
																	r.code,
																)
															}>
															Copy
														</Button>
													)}
												</div>
											</div>
										))
									)}
								</div>
							</div>
						</div>
					)}

					{/* 2. RESOURCE FORMAT SPLITTER */}
					{activeTool === 'split' && (
						<div className='row g-4 align-items-stretch'>
							<div className='col-lg-6 d-flex flex-column gap-3'>
								<div>
									<label htmlFor='ft-split-in' className='form-label fw-bold small'>
										Danh sách tài nguyên gốc
									</label>
									<textarea
										id='ft-split-in'
										className='form-control font-monospace s88-ft-textarea'
										rows={6}
										value={splitRaw}
										onChange={(e) => setSplitRaw(e.target.value)}
									/>
								</div>
								<div className='row g-2'>
									<div className='col-4'>
										<label htmlFor='ft-split-d' className='form-label small text-muted mb-1'>
											Dấu ngăn cách
										</label>
										<Input
											id='ft-split-d'
											value={splitDelim}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setSplitDelim(e.target.value)
											}
										/>
									</div>
									<div className='col-4'>
										<label htmlFor='ft-split-c' className='form-label small text-muted mb-1'>
											Cột cần lấy
										</label>
										<Input
											id='ft-split-c'
											placeholder='1,2'
											value={splitCols}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setSplitCols(e.target.value)
											}
										/>
									</div>
									<div className='col-4'>
										<label htmlFor='ft-split-j' className='form-label small text-muted mb-1'>
											Nối kết quả bằng
										</label>
										<Input
											id='ft-split-j'
											value={splitJoinDelim}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setSplitJoinDelim(e.target.value)
											}
										/>
									</div>
								</div>
								<div className='d-flex flex-wrap align-items-center justify-content-between gap-2'>
									<div className='d-flex flex-wrap gap-1'>
										{[
											{ lbl: 'UID|PASS', cols: '1,2' },
											{ lbl: 'Chỉ UID', cols: '1' },
											{ lbl: 'Chỉ 2FA', cols: '3' },
											{ lbl: 'Chỉ Email', cols: '4' },
										].map((preset) => (
											<button
												key={preset.lbl}
												type='button'
												className={classNames('s88-qf-chip', {
													'is-active': splitCols === preset.cols,
												})}
												onClick={() => setSplitCols(preset.cols)}>
												{preset.lbl}
											</button>
										))}
									</div>
									<label
										htmlFor='ft-split-dedupe'
										className='form-check d-inline-flex align-items-center gap-2 mb-0 small cursor-pointer'>
										<input
											id='ft-split-dedupe'
											type='checkbox'
											className='form-check-input mt-0'
											checked={splitDedupe}
											onChange={(e) => setSplitDedupe(e.target.checked)}
										/>
										<span>Lọc trùng</span>
									</label>
								</div>
							</div>

							<div className='col-lg-6 d-flex flex-column'>
								<div className='d-flex justify-content-between align-items-center mb-2'>
									<span className='fw-bold small'>
										Kết quả ({splitOutput.length} dòng)
									</span>
									<div className='d-flex gap-2'>
										<Button
											size='sm'
											color='primary'
											isLight
											icon='ContentCopy'
											isDisable={splitOutput.length === 0}
											onClick={() =>
												handleCopy(
													`Đã sao chép ${splitOutput.length} dòng`,
													splitOutput.join('\n'),
												)
											}>
											Sao chép
										</Button>
										<Button
											size='sm'
											color='light'
											className='border'
											icon='Download'
											isDisable={splitOutput.length === 0}
											onClick={() =>
												downloadTextFile(
													's88-tach-cot.txt',
													splitOutput.join('\n'),
												)
											}>
											Tải .TXT
										</Button>
									</div>
								</div>
								<textarea
									readOnly
									className='form-control font-monospace flex-grow-1 s88-ft-textarea'
									rows={8}
									value={splitOutput.join('\n')}
								/>
							</div>
						</div>
					)}

					{/* 3. UID / LINK EXTRACTOR */}
					{activeTool === 'uid' && (
						<div className='row g-4 align-items-stretch'>
							<div className='col-lg-6 d-flex flex-column'>
								<label htmlFor='ft-uid-in' className='form-label fw-bold small'>
									Dán danh sách link Facebook, TikTok, Instagram, YouTube, Telegram
								</label>
								<textarea
									id='ft-uid-in'
									className='form-control font-monospace flex-grow-1 s88-ft-textarea'
									rows={7}
									value={linkRaw}
									onChange={(e) => setLinkRaw(e.target.value)}
								/>
							</div>
							<div className='col-lg-6 d-flex flex-column'>
								<div className='d-flex justify-content-between align-items-center mb-2'>
									<span className='fw-bold small'>
										Kết quả trích xuất ({extractedLinks.length})
									</span>
									<Button
										size='sm'
										color='primary'
										isLight
										icon='ContentCopy'
										isDisable={extractedLinks.length === 0}
										onClick={() =>
											handleCopy(
												`Đã sao chép ${extractedLinks.length} mã`,
												extractedLinks.map((x) => x.value).join('\n'),
											)
										}>
										Copy tất cả
									</Button>
								</div>
								<div className='s88-ft-result-box flex-grow-1 d-flex flex-column gap-2'>
									{extractedLinks.map((item, idx) => (
										<div
											key={`${item.value}-${idx}`}
											className='s88-ft-2fa-row'>
											<div className='d-flex align-items-center gap-2 min-w-0'>
												<span className='badge bg-l10-info text-info flex-shrink-0'>
													{item.platform}
												</span>
												<span className='font-monospace fw-bold small text-truncate'>
													{item.value}
												</span>
											</div>
											<Button
												size='sm'
												color='light'
												className='border flex-shrink-0'
												icon='ContentCopy'
												onClick={() =>
													handleCopy(item.value, item.value)
												}>
												Copy
											</Button>
										</div>
									))}
								</div>
							</div>
						</div>
					)}

					{/* 4. PASSWORD GENERATOR */}
					{activeTool === 'password' && (
						<div className='row g-4 align-items-stretch'>
							<div className='col-lg-6 d-flex flex-column gap-3'>
								<div className='row g-3'>
									<div className='col-6'>
										<label htmlFor='ft-pw-len' className='form-label small fw-bold'>
											Độ dài mật khẩu ({pwLength} ký tự)
										</label>
										<input
											id='ft-pw-len'
											type='range'
											className='form-range'
											min={8}
											max={32}
											value={pwLength}
											onChange={(e) => setPwLength(Number(e.target.value))}
										/>
									</div>
									<div className='col-6'>
										<label htmlFor='ft-pw-cnt' className='form-label small fw-bold'>
											Số lượng tạo (1 - 50)
										</label>
										<Input
											id='ft-pw-cnt'
											type='number'
											min={1}
											max={50}
											value={pwCount}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setPwCount(Number(e.target.value))
											}
										/>
									</div>
								</div>

								<div className='d-flex flex-wrap gap-2'>
									{[
										{ id: 'u', lbl: 'Chữ HOA (A-Z)', val: pwUpper, set: setPwUpper },
										{ id: 'l', lbl: 'Chữ thường (a-z)', val: pwLower, set: setPwLower },
										{ id: 'd', lbl: 'Số (0-9)', val: pwDigits, set: setPwDigits },
										{ id: 's', lbl: 'Ký tự đặc biệt (!@#)', val: pwSymbols, set: setPwSymbols },
									].map((opt) => (
										<button
											key={opt.id}
											type='button'
											className={classNames('s88-qf-chip', {
												'is-active': opt.val,
											})}
											onClick={() => opt.set(!opt.val)}>
											{opt.lbl}
										</button>
									))}
								</div>

								<div className='mt-auto'>
									<Button
										color='primary'
										icon='Refresh'
										className='fw-semibold px-4'
										onClick={() => setPwSeed((s) => s + 1)}>
										Tạo bộ mật khẩu mới
									</Button>
								</div>
							</div>

							<div className='col-lg-6 d-flex flex-column'>
								<div className='d-flex justify-content-between align-items-center mb-2'>
									<span className='fw-bold small'>
										Danh sách mật khẩu ({generatedPasswords.length})
									</span>
									<div className='d-flex gap-2'>
										<Button
											size='sm'
											color='primary'
											isLight
											icon='ContentCopy'
											onClick={() =>
												handleCopy(
													`Đã sao chép ${generatedPasswords.length} mật khẩu`,
													generatedPasswords.join('\n'),
												)
											}>
											Sao chép
										</Button>
										<Button
											size='sm'
											color='light'
											className='border'
											icon='Download'
											onClick={() =>
												downloadTextFile(
													's88-passwords.txt',
													generatedPasswords.join('\n'),
												)
											}>
											Tải .TXT
										</Button>
									</div>
								</div>
								<textarea
									readOnly
									className='form-control font-monospace flex-grow-1 s88-ft-textarea'
									rows={7}
									value={generatedPasswords.join('\n')}
								/>
							</div>
						</div>
					)}

					{/* 5. TEXT CLEANER */}
					{activeTool === 'textclean' && (
						<div className='row g-4 align-items-stretch'>
							<div className='col-lg-6 d-flex flex-column gap-3'>
								<div>
									<label htmlFor='ft-cl-in' className='form-label fw-bold small'>
										Văn bản cần làm sạch
									</label>
									<textarea
										id='ft-cl-in'
										className='form-control s88-ft-textarea'
										rows={6}
										value={cleanInput}
										onChange={(e) => setCleanInput(e.target.value)}
									/>
								</div>
								<div className='row g-2'>
									<div className='col-6'>
										<Input
											placeholder='Thêm tiền tố đầu dòng...'
											value={cleanPrefix}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setCleanPrefix(e.target.value)
											}
										/>
									</div>
									<div className='col-6'>
										<Input
											placeholder='Thêm hậu tố cuối dòng...'
											value={cleanSuffix}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setCleanSuffix(e.target.value)
											}
										/>
									</div>
								</div>
								<div className='d-flex flex-wrap gap-2'>
									<button
										type='button'
										className={classNames('s88-qf-chip', {
											'is-active': cleanDedupe,
										})}
										onClick={() => setCleanDedupe(!cleanDedupe)}>
										Xóa dòng trùng
									</button>
									<button
										type='button'
										className={classNames('s88-qf-chip', {
											'is-active': cleanSort,
										})}
										onClick={() => setCleanSort(!cleanSort)}>
										Sắp xếp A - Z
									</button>
								</div>
							</div>

							<div className='col-lg-6 d-flex flex-column'>
								<div className='d-flex justify-content-between align-items-center mb-2'>
									<span className='fw-bold small'>
										Kết quả ({cleanedLines.length} dòng sạch)
									</span>
									<Button
										size='sm'
										color='primary'
										isLight
										icon='ContentCopy'
										onClick={() =>
											handleCopy(
												`Đã sao chép ${cleanedLines.length} dòng`,
												cleanedLines.join('\n'),
											)
										}>
										Sao chép
									</Button>
								</div>
								<textarea
									readOnly
									className='form-control flex-grow-1 s88-ft-textarea'
									rows={8}
									value={cleanedLines.join('\n')}
								/>
							</div>
						</div>
					)}

					{/* 6. QR CODE GENERATOR */}
					{activeTool === 'qr' && (
						<div className='row g-4 align-items-center'>
							<div className='col-lg-6 d-flex flex-column gap-3'>
								<div>
									<label htmlFor='ft-qr-in' className='form-label fw-bold small'>
										Nhập đường dẫn Website, Zalo, SĐT hoặc văn bản
									</label>
									<Input
										id='ft-qr-in'
										placeholder='https://...'
										value={qrText}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setQrText(e.target.value)
										}
									/>
								</div>
								<div>
									<div className='form-label small fw-bold mb-2'>
										Kích thước ảnh QR
									</div>
									<div className='d-flex flex-wrap gap-2'>
										{[180, 240, 320, 420].map((sz) => (
											<button
												key={sz}
												type='button'
												className={classNames('s88-qf-chip', {
													'is-active': qrSize === sz,
												})}
												onClick={() => setQrSize(sz)}>
												{sz} × {sz} px
											</button>
										))}
									</div>
								</div>
								<div className='d-flex flex-wrap gap-2'>
									<a
										href={qrImageUrl}
										target='_blank'
										rel='noreferrer'
										download='s88-qr-code.png'
										className='btn btn-primary btn-sm px-3 fw-semibold d-inline-flex align-items-center gap-1'>
										<Icon icon='Download' size='sm' />
										<span>Mở / Tải ảnh QR</span>
									</a>
									<Button
										size='sm'
										color='light'
										className='border'
										icon='ContentCopy'
										onClick={() => handleCopy('Link ảnh QR', qrImageUrl)}>
										Copy link ảnh
									</Button>
								</div>
							</div>

							<div className='col-lg-6 text-center'>
								<div className='s88-ft-qr-preview'>
									<div className='s88-qr-paper p-2 rounded-3 d-inline-block'>
										<img
											src={qrImageUrl}
											alt='QR Code Preview'
											width={Math.min(240, qrSize)}
											height={Math.min(240, qrSize)}
											className='rounded-2'
										/>
									</div>
									<div className='small text-muted mt-2 text-truncate'>
										{qrText.trim() || window.location.origin}
									</div>
								</div>
							</div>
						</div>
					)}

					{/* 7. UNICODE BIO & CAPTION FONT STYLER (NEW!) */}
					{activeTool === 'biofont' && (
						<div className='row g-4 align-items-start'>
							<div className='col-lg-5'>
								<label htmlFor='ft-bio-in' className='form-label fw-bold small'>
									Nhập tên kênh, Bio hoặc tiêu đề bài viết
								</label>
								<Input
									id='ft-bio-in'
									placeholder='VD: S88 Social Media - Official'
									value={bioText}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setBioText(e.target.value)
									}
								/>
								<div className='small text-muted mt-2' style={{ lineHeight: 1.55 }}>
									Các kiểu chữ sử dụng chuẩn ký tự Unicode hiển thị tốt trên
									Facebook, TikTok, Instagram, Threads và Telegram. Bấm nút Copy
									để dán trực tiếp.
								</div>
							</div>
							<div className='col-lg-7'>
								<div className='d-flex flex-column gap-2'>
									{FONT_STYLES.map((st) => {
										const styled = applyUnicodeStyle(bioText, st);
										return (
											<div key={st.id} className='s88-ft-2fa-row'>
												<div className='min-w-0'>
													<div
														className='text-muted'
														style={{ fontSize: '0.72rem' }}>
														{st.label}
													</div>
													<div className='fw-semibold text-truncate mt-1'>
														{styled || '...'}
													</div>
												</div>
												<Button
													size='sm'
													color='primary'
													isLight
													className='flex-shrink-0'
													icon='ContentCopy'
													isDisable={!styled}
													onClick={() => handleCopy(st.label, styled)}>
													Copy
												</Button>
											</div>
										);
									})}
								</div>
							</div>
						</div>
					)}

					{/* 8. SOCIAL CHARACTER & SEO COUNTER (NEW!) */}
					{activeTool === 'seo' && (
						<div className='row g-4 align-items-stretch'>
							<div className='col-lg-6 d-flex flex-column gap-3'>
								<div>
									<label htmlFor='ft-seo-in' className='form-label fw-bold small'>
										Nhập nội dung bài đăng, mô tả video hoặc tiểu sử (Bio)
									</label>
									<textarea
										id='ft-seo-in'
										className='form-control s88-ft-textarea'
										rows={7}
										value={seoText}
										onChange={(e) => setSeoText(e.target.value)}
									/>
								</div>
								<div className='row g-2 text-center'>
									{[
										{ lbl: 'Ký tự', val: seoStats.chars },
										{ lbl: 'Số từ', val: seoStats.words },
										{ lbl: 'Số dòng', val: seoStats.lines },
										{ lbl: 'Hashtag', val: seoStats.hashtags },
									].map((st) => (
										<div key={st.lbl} className='col-3'>
											<div className='s88-ft-stat-mini'>
												<div className='fw-bold fs-5 s88-num'>{st.val}</div>
												<div
													className='text-muted'
													style={{ fontSize: '0.72rem' }}>
													{st.lbl}
												</div>
											</div>
										</div>
									))}
								</div>
							</div>
							<div className='col-lg-6'>
								<div className='fw-bold small mb-2'>
									Giới hạn hiển thị chuẩn trên các nền tảng
								</div>
								<div className='s88-ft-result-box d-flex flex-column gap-3'>
									{[
										{ name: 'TikTok Bio', max: 80 },
										{ name: 'YouTube Tiêu đề Video', max: 100 },
										{ name: 'Instagram Bio', max: 150 },
										{ name: 'X (Twitter) Bài đăng', max: 280 },
										{ name: 'Facebook / TikTok / IG Caption', max: 2200 },
									].map((lim) => {
										const pct = Math.min(
											100,
											Math.round((seoStats.chars / lim.max) * 100),
										);
										const over = seoStats.chars > lim.max;
										return (
											<div key={lim.name}>
												<div className='d-flex justify-content-between small mb-1'>
													<span className='fw-semibold'>{lim.name}</span>
													<span
														className={`s88-num fw-bold ${
															over ? 'text-danger' : 'text-success'
														}`}>
														{seoStats.chars} / {lim.max}
													</span>
												</div>
												<div
													className='progress rounded-pill'
													style={{ height: 6 }}>
													<div
														className={`progress-bar rounded-pill ${
															over
																? 'bg-danger'
																: pct > 80
																? 'bg-warning'
																: 'bg-success'
														}`}
														style={{ width: `${pct}%` }}
													/>
												</div>
											</div>
										);
									})}
								</div>
							</div>
						</div>
					)}

					{/* 9. DIRECT CHAT & UTM LINK BUILDER (NEW!) */}
					{activeTool === 'utm' && (
						<div className='row g-4 align-items-stretch'>
							<div className='col-lg-6 d-flex flex-column gap-3'>
								<div className='d-flex gap-2'>
									<button
										type='button'
										className={classNames('s88-qf-chip', {
											'is-active': linkBuilderMode === 'chat',
										})}
										onClick={() => setLinkBuilderMode('chat')}>
										Link nhắn tin nhanh (Zalo / FB / Tele)
									</button>
									<button
										type='button'
										className={classNames('s88-qf-chip', {
											'is-active': linkBuilderMode === 'utm',
										})}
										onClick={() => setLinkBuilderMode('utm')}>
										Link gắn thẻ UTM Marketing
									</button>
								</div>

								{linkBuilderMode === 'chat' ? (
									<>
										<div className='d-flex flex-wrap gap-2'>
											{[
												{ id: 'zalo', lbl: 'Zalo' },
												{ id: 'messenger', lbl: 'Messenger' },
												{ id: 'telegram', lbl: 'Telegram' },
												{ id: 'whatsapp', lbl: 'WhatsApp' },
											].map((c) => (
												<button
													key={c.id}
													type='button'
													className={classNames('s88-qf-chip', {
														'is-active': chatChannel === c.id,
													})}
													onClick={() =>
														setChatChannel(
															c.id as
																| 'zalo'
																| 'messenger'
																| 'telegram'
																| 'whatsapp',
														)
													}>
													{c.lbl}
												</button>
											))}
										</div>
										<div>
											<label
												htmlFor='ft-chat-tgt'
												className='form-label small fw-bold'>
												{chatChannel === 'zalo' || chatChannel === 'whatsapp'
													? 'Số điện thoại'
													: 'Username trang / tài khoản'}
											</label>
											<Input
												id='ft-chat-tgt'
												placeholder={
													chatChannel === 'zalo'
														? 'VD: 0988888888'
														: 'VD: s88support'
												}
												value={chatTarget}
												onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
													setChatTarget(e.target.value)
												}
											/>
										</div>
									</>
								) : (
									<div className='row g-2'>
										<div className='col-12'>
											<label
												htmlFor='ft-utm-url'
												className='form-label small fw-bold'>
												Link đích (Website / Landing)
											</label>
											<Input
												id='ft-utm-url'
												value={utmBaseUrl}
												onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
													setUtmBaseUrl(e.target.value)
												}
											/>
										</div>
										<div className='col-4'>
											<label
												htmlFor='ft-utm-s'
												className='form-label small text-muted mb-1'>
												Nguồn (source)
											</label>
											<Input
												id='ft-utm-s'
												value={utmSource}
												onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
													setUtmSource(e.target.value)
												}
											/>
										</div>
										<div className='col-4'>
											<label
												htmlFor='ft-utm-m'
												className='form-label small text-muted mb-1'>
												Kênh (medium)
											</label>
											<Input
												id='ft-utm-m'
												value={utmMedium}
												onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
													setUtmMedium(e.target.value)
												}
											/>
										</div>
										<div className='col-4'>
											<label
												htmlFor='ft-utm-c'
												className='form-label small text-muted mb-1'>
												Chiến dịch
											</label>
											<Input
												id='ft-utm-c'
												value={utmCampaign}
												onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
													setUtmCampaign(e.target.value)
												}
											/>
										</div>
									</div>
								)}
							</div>

							<div className='col-lg-6 d-flex flex-column justify-content-center'>
								<div className='s88-ft-result-box'>
									<div className='small text-muted fw-semibold mb-2'>
										Đường dẫn hoàn chỉnh sẵn sàng chia sẻ:
									</div>
									<div
										className='p-3 rounded-3 border bg-white font-monospace small mb-3'
										style={{ wordBreak: 'break-all' }}>
										{builtLink || 'Nhập thông tin bên trái để tạo đường dẫn...'}
									</div>
									<div className='d-flex flex-wrap gap-2'>
										<Button
											color='primary'
											size='sm'
											icon='ContentCopy'
											isDisable={!builtLink}
											onClick={() => handleCopy('Đường dẫn', builtLink)}>
											Sao chép link
										</Button>
										<Button
											color='light'
											size='sm'
											className='border'
											icon='QrCode2'
											isDisable={!builtLink}
											onClick={() => {
												setQrText(builtLink);
												setActiveTool('qr');
											}}>
											Tạo mã QR từ link này
										</Button>
									</div>
								</div>
							</div>
						</div>
					)}
				</div>
			</div>
		</div>
	);
};

export default FreeMmoToolsHub;
