import React, { useEffect, useMemo, useState } from 'react';
import classNames from 'classnames';
import Icon from '../icon/Icon';
import Input from '../bootstrap/forms/Input';
import showNotification from '../extras/showNotification';
import { apiRequest, copyTextToClipboard, downloadTextFile } from '../../services/api';

// ==================== 1. PURE BROWSER RFC-6238 TOTP (2FA) ENGINE ====================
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

// ==================== 2. COOKIE PARSER & CONVERTER (HEADER <-> JSON <-> NETSCAPE) ====================
interface ICookieItem {
	name: string;
	value: string;
	domain: string;
	path: string;
	secure: boolean;
	httpOnly: boolean;
	expirationDate?: number;
}

function parseCookiesAuto(raw: string, fallbackDomain: string): {
	detected: 'json' | 'netscape' | 'header' | 'empty';
	items: ICookieItem[];
} {
	const txt = raw.trim();
	if (!txt) return { detected: 'empty', items: [] };

	// 1. Try JSON array (EditThisCookie / Cookie-Editor / GPM / AdsPower)
	if (txt.startsWith('[') || txt.startsWith('{')) {
		try {
			const parsed = JSON.parse(txt);
			const arr = Array.isArray(parsed)
				? parsed
				: Array.isArray(parsed?.cookies)
				? parsed.cookies
				: [];
			if (arr.length > 0) {
				const items: ICookieItem[] = arr
					.filter((x: any) => x && typeof x.name === 'string' && x.name.trim())
					.map((x: any) => ({
						name: String(x.name).trim(),
						value: String(x.value ?? ''),
						domain: String(x.domain || fallbackDomain || '.facebook.com'),
						path: String(x.path || '/'),
						secure: x.secure !== false,
						httpOnly: Boolean(x.httpOnly),
						expirationDate:
							typeof x.expirationDate === 'number'
								? x.expirationDate
								: Math.floor(Date.now() / 1000) + 86400 * 365,
					}));
				if (items.length > 0) return { detected: 'json', items };
			}
		} catch {
			// fall through
		}
	}

	// 2. Try Netscape tab-separated format (7 columns)
	const lines = txt.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('#'));
	const tabLines = lines.filter((l) => l.split('\t').length >= 7);
	if (tabLines.length >= Math.max(1, Math.floor(lines.length * 0.6))) {
		const items: ICookieItem[] = tabLines.map((l) => {
			const cols = l.split('\t');
			return {
				domain: cols[0] || fallbackDomain || '.facebook.com',
				path: cols[2] || '/',
				secure: cols[3]?.toUpperCase() === 'TRUE',
				expirationDate: Number(cols[4]) || Math.floor(Date.now() / 1000) + 86400 * 365,
				name: cols[5] || '',
				value: cols.slice(6).join('\t'),
				httpOnly: false,
			};
		});
		if (items.length > 0) return { detected: 'netscape', items };
	}

	// 3. Header Cookie string (also handles UID|PASS|2FA|c_user=...; xs=...)
	let cookieSegment = txt;
	if (txt.includes('|')) {
		const parts = txt.split('|');
		const best = parts.find((p) => p.includes('=') && p.includes(';'));
		if (best) cookieSegment = best;
	}
	const pairs = cookieSegment
		.replace(/\r?\n/g, ';')
		.split(';')
		.map((s) => s.trim())
		.filter(Boolean);
	const items: ICookieItem[] = [];
	const seen = new Set<string>();
	pairs.forEach((pair) => {
		const eqIdx = pair.indexOf('=');
		if (eqIdx <= 0) return;
		const name = pair.slice(0, eqIdx).trim();
		const value = pair.slice(eqIdx + 1).trim();
		if (!name || seen.has(name)) return;
		seen.add(name);
		items.push({
			name,
			value,
			domain: fallbackDomain || '.facebook.com',
			path: '/',
			secure: true,
			httpOnly: ['xs', 'fr', 'datr', 'sb'].includes(name.toLowerCase()),
			expirationDate: Math.floor(Date.now() / 1000) + 86400 * 365,
		});
	});
	return { detected: items.length > 0 ? 'header' : 'empty', items };
}

// ==================== 3. PROXY PARSER & BATCH FORMATTER ====================
interface IParsedProxy {
	raw: string;
	scheme: string;
	host: string;
	port: string;
	user: string;
	pass: string;
	valid: boolean;
}

function parseProxyLine(rawLine: string): IParsedProxy | null {
	const raw = rawLine.trim();
	if (!raw) return null;

	let rest = raw;
	let scheme = 'http';
	const schemeMatch = rest.match(/^(https?|socks4|socks5):\/\//i);
	if (schemeMatch) {
		scheme = schemeMatch[1].toLowerCase();
		rest = rest.slice(schemeMatch[0].length);
	}

	let host = '';
	let port = '';
	let user = '';
	let pass = '';

	// Case A: user:pass@host:port
	if (rest.includes('@')) {
		const [authPart, hostPart] = rest.split('@');
		const hp = hostPart.split(':');
		host = (hp[0] || '').trim();
		port = (hp[1] || '').trim();
		const ap = authPart.split(':');
		user = (ap[0] || '').trim();
		pass = ap.slice(1).join(':').trim();
	} else {
		// Case B: delimited by : or | or ; or whitespace
		const sep = rest.includes('|') ? '|' : rest.includes(';') ? ';' : ':';
		const parts = rest.split(sep).map((p) => p.trim());
		if (parts.length >= 4) {
			[host, port, user] = parts;
			pass = parts.slice(3).join(sep);
		} else if (parts.length === 2) {
			[host, port] = parts;
		} else if (parts.length === 3) {
			[host, port, user] = parts;
		}
	}

	const portNum = Number(port);
	const hostOk =
		/^(\d{1,3}\.){3}\d{1,3}$/.test(host) ||
		/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(host);
	const portOk = Number.isInteger(portNum) && portNum >= 1 && portNum <= 65535;
	return { raw, scheme, host, port, user, pass, valid: hostOk && portOk };
}

// ==================== 4. SOCIAL POST & PROFILE UID EXTRACTOR (ALL PLATFORMS) ====================
const IG_SC_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function igShortcodeToNumericId(sc: string): string {
	if (!sc || !/^[A-Za-z0-9_-]{5,24}$/.test(sc)) return '';
	// Pure ES5-safe base64 -> decimal string conversion (exact 64-bit Instagram Media ID)
	let digits = [0];
	for (let i = 0; i < sc.length; i += 1) {
		const val = IG_SC_ALPHABET.indexOf(sc[i]);
		if (val < 0) return '';
		let carry = val;
		for (let j = 0; j < digits.length; j += 1) {
			const cur = digits[j] * 64 + carry;
			digits[j] = cur % 10;
			carry = Math.floor(cur / 10);
		}
		while (carry > 0) {
			digits.push(carry % 10);
			carry = Math.floor(carry / 10);
		}
	}
	return digits.reverse().join('');
}

interface IResolvedUidRow {
	input: string;
	platform: string;
	kind: string;
	uid: string;
	secondary_id: string;
	status: 'public' | 'private' | 'error' | 'offline';
	status_label: string;
	reason: string;
	title?: string;
	final_url?: string;
}

function extractSocialIdentifier(rawLine: string): IResolvedUidRow | null {
	const line = rawLine.trim();
	if (!line) return null;

	if (/^\d{7,22}$/.test(line)) {
		return {
			input: line,
			platform: 'UID gốc',
			kind: 'ID số',
			uid: line,
			secondary_id: '',
			status: 'offline',
			status_label: 'Nhận diện nhanh',
			reason: 'Chuỗi UID số trực tiếp',
		};
	}

	let candidate = line;
	if (!/^https?:\/\//i.test(candidate) && /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/|$|\?)/.test(candidate)) {
		candidate = `https://${candidate}`;
	}

	let u: URL | null = null;
	try {
		u = new URL(candidate);
	} catch {
		return {
			input: line,
			platform: 'Không xác định',
			kind: 'Sai định dạng',
			uid: '',
			secondary_id: '',
			status: 'error',
			status_label: 'Link lỗi',
			reason: 'Đường dẫn không đúng cú pháp URL',
		};
	}

	const host = u.hostname.toLowerCase();
	const path = u.pathname || '/';
	const full = u.href;

	// Facebook (Post, Reel, Video, Photo, Group Post, Share, Profile)
	if (/(^|\.)(facebook\.com|fb\.com|fb\.watch)$/i.test(host)) {
		const storyFbid = u.searchParams.get('story_fbid');
		const qId = u.searchParams.get('id');
		const fbid = u.searchParams.get('fbid');
		const vId = u.searchParams.get('v');
		if (storyFbid) {
			return {
				input: line,
				platform: 'Facebook',
				kind: 'Bài viết',
				uid: storyFbid,
				secondary_id: qId || '',
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: 'Bấm "Kiểm tra công khai" để xác minh trạng thái bài viết',
			};
		}
		if (fbid) {
			return {
				input: line,
				platform: 'Facebook',
				kind: 'Ảnh / Bài viết',
				uid: fbid,
				secondary_id: '',
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: 'Ảnh / bài viết Facebook',
			};
		}
		if (vId && /^\d+$/.test(vId)) {
			return {
				input: line,
				platform: 'Facebook',
				kind: 'Video',
				uid: vId,
				secondary_id: '',
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: 'Video Facebook Watch',
			};
		}
		const grp = path.match(/\/groups\/([^/]+)\/(?:posts|permalink)\/([^/?#]+)/i);
		if (grp) {
			return {
				input: line,
				platform: 'Facebook',
				kind: 'Bài viết Nhóm',
				uid: grp[2],
				secondary_id: grp[1],
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: 'Bài viết trong Nhóm Facebook',
			};
		}
		const post = path.match(/\/([^/]+)\/posts\/([^/?#]+)/i);
		if (post) {
			return {
				input: line,
				platform: 'Facebook',
				kind: 'Bài viết',
				uid: post[2],
				secondary_id: post[1],
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: 'Bấm "Kiểm tra công khai" để đổi pfbid & kiểm tra quyền xem',
			};
		}
		const reel = path.match(/\/reels?\/(\d+)/i);
		if (reel) {
			return {
				input: line,
				platform: 'Facebook',
				kind: 'Reel / Video',
				uid: reel[1],
				secondary_id: '',
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: 'Facebook Reel',
			};
		}
		const vid = path.match(/\/videos\/(?:[^/]+\/)?(\d+)/i);
		if (vid) {
			return {
				input: line,
				platform: 'Facebook',
				kind: 'Video',
				uid: vid[1],
				secondary_id: '',
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: 'Facebook Video',
			};
		}
		const sh = path.match(/\/share\/(p|v|r)\/([^/?#]+)/i);
		if (sh || host.includes('fb.watch')) {
			return {
				input: line,
				platform: 'Facebook',
				kind: 'Link Share rút gọn',
				uid: sh ? sh[2] : path.replace(/^\/+|\/+$/g, ''),
				secondary_id: '',
				status: 'offline',
				status_label: 'Cần giải mã',
				reason: 'Bấm "Kiểm tra công khai" để giải link rút gọn lấy UID bài viết',
			};
		}
		if (qId && /^\d{6,}$/.test(qId)) {
			return {
				input: line,
				platform: 'Facebook',
				kind: 'Profile / Fanpage',
				uid: qId,
				secondary_id: '',
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: 'Trang cá nhân / Fanpage',
			};
		}
		const prof = path.match(/^\/(?!watch|groups|share|photo|reel)([a-zA-Z0-9.]+)/i);
		if (prof) {
			return {
				input: line,
				platform: 'Facebook',
				kind: 'Profile / Fanpage',
				uid: prof[1],
				secondary_id: '',
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: 'Bấm "Kiểm tra công khai" để dò UID số',
			};
		}
	}

	// TikTok (Video, Photo, Shortlink, Channel)
	if (/(^|\.)tiktok\.com$/i.test(host)) {
		const vid = path.match(/\/@([^/]+)\/(video|photo)\/(\d+)/i);
		if (vid) {
			return {
				input: line,
				platform: 'TikTok',
				kind: vid[2].toLowerCase() === 'photo' ? 'Bài viết Ảnh' : 'Video TikTok',
				uid: vid[3],
				secondary_id: `@${vid[1]}`,
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: `Kênh @${vid[1]}`,
			};
		}
		const handle = path.match(/\/@([a-zA-Z0-9._]+)/i);
		if (handle) {
			return {
				input: line,
				platform: 'TikTok',
				kind: 'Kênh TikTok',
				uid: `@${handle[1]}`,
				secondary_id: '',
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: 'Trang kênh TikTok',
			};
		}
		return {
			input: line,
			platform: 'TikTok',
			kind: 'Link rút gọn TikTok',
			uid: path.replace(/^\/+|\/+$/g, ''),
			secondary_id: '',
			status: 'offline',
			status_label: 'Cần giải mã',
			reason: 'Bấm "Kiểm tra công khai" để mở link rút gọn lấy ID video',
		};
	}

	// Instagram (Post, Reel, Story, Profile — converts Shortcode -> Numeric Media ID)
	if (/(^|\.)(instagram\.com|instagr\.am)$/i.test(host)) {
		const post = path.match(/\/(p|reel|reels|tv)\/([A-Za-z0-9_-]+)/i);
		if (post) {
			const num = igShortcodeToNumericId(post[2]);
			return {
				input: line,
				platform: 'Instagram',
				kind: post[1].toLowerCase().startsWith('reel') ? 'Instagram Reel' : 'Bài viết IG',
				uid: num || post[2],
				secondary_id: num ? post[2] : '',
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: num ? `Shortcode: ${post[2]}` : 'Bài viết Instagram',
			};
		}
		const st = path.match(/\/stories\/([^/]+)\/(\d+)/i);
		if (st) {
			return {
				input: line,
				platform: 'Instagram',
				kind: 'Story IG',
				uid: st[2],
				secondary_id: `@${st[1]}`,
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: `Story của @${st[1]}`,
			};
		}
		const usr = path.match(/^\/(?!explore|accounts|direct|reels|p|tv)([a-zA-Z0-9._]+)/i);
		if (usr) {
			return {
				input: line,
				platform: 'Instagram',
				kind: 'Trang cá nhân IG',
				uid: `@${usr[1]}`,
				secondary_id: '',
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: 'Tài khoản Instagram',
			};
		}
	}

	// YouTube (Video, Shorts, Live, Community Post, Channel)
	if (/(^|\.)(youtube\.com|youtu\.be)$/i.test(host)) {
		const v = u.searchParams.get('v');
		const sh = path.match(/\/(shorts|live|embed)\/([A-Za-z0-9_-]{8,15})/i);
		const pst = path.match(/\/post\/([A-Za-z0-9_-]+)/i);
		if (v) {
			return {
				input: line,
				platform: 'YouTube',
				kind: 'Video YouTube',
				uid: v,
				secondary_id: '',
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: 'Video YouTube',
			};
		}
		if (host.includes('youtu.be')) {
			const id = path.replace(/^\/+|\/+$/g, '').split('/')[0];
			if (id) {
				return {
					input: line,
					platform: 'YouTube',
					kind: 'Video YouTube',
					uid: id,
					secondary_id: '',
					status: 'offline',
					status_label: 'Chưa kiểm tra',
					reason: 'Video YouTube',
				};
			}
		}
		if (sh) {
			return {
				input: line,
				platform: 'YouTube',
				kind: sh[1].toLowerCase() === 'shorts' ? 'YouTube Shorts' : 'Video / Live YT',
				uid: sh[2],
				secondary_id: '',
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: 'Video YouTube',
			};
		}
		if (pst) {
			return {
				input: line,
				platform: 'YouTube',
				kind: 'Bài viết Cộng đồng YT',
				uid: pst[1],
				secondary_id: '',
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: 'Bài đăng cộng đồng',
			};
		}
		const ch = path.match(/\/(@[A-Za-z0-9._-]+|channel\/UC[A-Za-z0-9_-]+)/i);
		if (ch) {
			return {
				input: line,
				platform: 'YouTube',
				kind: 'Kênh YouTube',
				uid: ch[1].replace(/^channel\//, ''),
				secondary_id: '',
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: 'Kênh YouTube',
			};
		}
	}

	// Threads
	if (/(^|\.)(threads\.net|threads\.com)$/i.test(host)) {
		const pst = path.match(/\/@([^/]+)\/post\/([A-Za-z0-9_-]+)/i);
		if (pst) {
			const num = igShortcodeToNumericId(pst[2]);
			return {
				input: line,
				platform: 'Threads',
				kind: 'Bài viết Threads',
				uid: num || pst[2],
				secondary_id: `@${pst[1]}`,
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: `Bài viết của @${pst[1]}`,
			};
		}
	}

	// X / Twitter
	if (/(^|\.)(x\.com|twitter\.com)$/i.test(host)) {
		const st = path.match(/\/([^/]+)\/status(?:es)?\/(\d+)/i);
		if (st) {
			return {
				input: line,
				platform: 'X / Twitter',
				kind: 'Bài viết X',
				uid: st[2],
				secondary_id: `@${st[1]}`,
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: `Bài viết của @${st[1]}`,
			};
		}
	}

	// Telegram
	if (/(^|\.)(t\.me|telegram\.me)$/i.test(host)) {
		const msg = path.match(/^\/(?:s\/)?([A-Za-z0-9_]+)\/(\d+)/i);
		if (msg) {
			return {
				input: line,
				platform: 'Telegram',
				kind: 'Bài viết Telegram',
				uid: `${msg[1]}/${msg[2]}`,
				secondary_id: msg[2],
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: `Kênh @${msg[1]} · Bài #${msg[2]}`,
			};
		}
		const ch = path.match(/^\/(?:s\/)?([A-Za-z0-9_]+)/i);
		if (ch) {
			return {
				input: line,
				platform: 'Telegram',
				kind: 'Kênh Telegram',
				uid: `@${ch[1]}`,
				secondary_id: '',
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: 'Kênh / Nhóm Telegram',
			};
		}
	}

	// Shopee
	if (/(^|\.)shopee\.vn$/i.test(host)) {
		const item = path.match(/-i\.(\d+)\.(\d+)/i) || path.match(/\/product\/(\d+)\/(\d+)/i);
		if (item) {
			return {
				input: line,
				platform: 'Shopee',
				kind: 'Sản phẩm Shopee',
				uid: `${item[1]}.${item[2]}`,
				secondary_id: item[2],
				status: 'offline',
				status_label: 'Chưa kiểm tra',
				reason: 'Shop ID . Item ID',
			};
		}
	}

	// Generic post / website link
	const numId = full.match(/(?:post|status|article|item|video|id|p)[=/_-](\d{5,})/i) ||
		path.match(/\/(\d{6,})(?:\/|$)/);
	const segs = path.split('/').filter(Boolean);
	return {
		input: line,
		platform: host.replace(/^www\./, ''),
		kind: numId ? 'Bài viết / ID' : 'Liên kết Web',
		uid: numId ? numId[1] : segs[segs.length - 1] || host,
		secondary_id: '',
		status: 'offline',
		status_label: 'Chưa kiểm tra',
		reason: 'Bấm "Kiểm tra công khai" để xác minh liên kết',
	};
}

export type TFreeToolId = '2fa' | 'split' | 'cookie' | 'proxy' | 'uid' | 'dedup';

interface IToolDef {
	id: TFreeToolId;
	title: string;
	shortDesc: string;
	icon: string;
	tone: 'crimson' | 'emerald' | 'cyan' | 'amber' | 'indigo';
}

const TOOL_LIST: IToolDef[] = [
	{
		id: '2fa',
		title: 'Lấy mã 2FA (TOTP)',
		shortDesc: 'Tạo mã 6 số trực tiếp & trích tự động từ chuỗi UID|PASS|2FA',
		icon: 'PhonelinkLock',
		tone: 'crimson',
	},
	{
		id: 'split',
		title: 'Tách cột Tài nguyên',
		shortDesc: 'Lọc, đảo thứ tự & đổi dấu ngăn cách file VIA / Clone / Mail',
		icon: 'TableChart',
		tone: 'indigo',
	},
	{
		id: 'cookie',
		title: 'Chuyển đổi Cookie',
		shortDesc: 'Đổi qua lại Header String ↔ JSON (Cookie-Editor) ↔ Netscape',
		icon: 'SwapHoriz',
		tone: 'amber',
	},
	{
		id: 'proxy',
		title: 'Chuẩn hóa Proxy',
		shortDesc: 'Kiểm tra cú pháp & đổi chuẩn IP:PORT:USER:PASS / HTTP / SOCKS5',
		icon: 'Dns',
		tone: 'cyan',
	},
	{
		id: 'uid',
		title: 'Lấy UID Bài viết & Link',
		shortDesc: 'Trích UID bài viết, video, reel đa nền tảng & kiểm tra link lỗi / riêng tư',
		icon: 'Link',
		tone: 'emerald',
	},
	{
		id: 'dedup',
		title: 'Lọc trùng & Trừ danh sách',
		shortDesc: 'Loại trùng, trừ tập đã chạy (A − B), thêm tiền tố & chia lô',
		icon: 'FilterAlt',
		tone: 'indigo',
	},
];

const FreeMmoToolsHub: React.FC = () => {
	const [activeTool, setActiveTool] = useState<TFreeToolId>('2fa');
	const [railQuery, setRailQuery] = useState<string>('');

	// 1. 2FA TOTP state
	const [totpInput, setTotpInput] = useState<string>('JBSWY3DPEHPK3PXP');
	const [totpResults, setTotpResults] = useState<
		{ raw: string; label: string; secret: string; code: string }[]
	>([]);
	const [secondsLeft, setSecondsLeft] = useState<number>(30 - (Math.floor(Date.now() / 1000) % 30));

	// 2. Column Splitter state
	const [splitInput, setSplitInput] = useState<string>(
		'100088991122|MatKhau123|JBSWY3DPEHPK3PXP|mail01@domain.com|PassMail1\n100088993344|MatKhau456|KRSXG5CTMVRXEZLU|mail02@domain.com|PassMail2',
	);
	const [splitInDelim, setSplitInDelim] = useState<string>('|');
	const [splitOutDelim, setSplitOutDelim] = useState<string>('|');
	const [selectedCols, setSelectedCols] = useState<number[]>([0, 1, 2]);

	// 3. Cookie Converter state
	const [cookieInput, setCookieInput] = useState<string>(
		'c_user=100088991122334; xs=42%3AabcXYZ987%3A2%3A1735600000; datr=AbCdEfGhIjKlMnOp; fr=0x1234567890abcdef',
	);
	const [cookieDomain, setCookieDomain] = useState<string>('.facebook.com');
	const [cookieOutFormat, setCookieOutFormat] = useState<'json' | 'header' | 'netscape'>('json');

	// 4. Proxy Formatter state
	const [proxyInput, setProxyInput] = useState<string>(
		'103.142.24.18:8080:user01:pass01\nhttp://user02:pass02@45.119.82.44:3128\n171.244.10.5|9000|user03|pass03',
	);
	const [proxyOutFormat, setProxyOutFormat] = useState<
		'ip_port_user_pass' | 'user_pass_at_ip_port' | 'http_url' | 'socks5_url' | 'ip_port'
	>('ip_port_user_pass');
	const [proxyOnlyValid, setProxyOnlyValid] = useState<boolean>(true);

	// 5. Post & Profile UID Extractor + Live Public/Error Checker state
	const [uidInput, setUidInput] = useState<string>(
		'https://www.facebook.com/s88social/posts/pfbid02xSamplePostId123456\nhttps://www.tiktok.com/@tiktok/video/7345678901234567890\nhttps://www.instagram.com/p/C8abc123XYZ/\nhttps://www.youtube.com/watch?v=dQw4w9WgXcQ\nhttps://t.me/telegram/215',
	);
	const [uidViewMode, setUidViewMode] = useState<'detail' | 'text'>('detail');
	const [uidOnlyValid, setUidOnlyValid] = useState<boolean>(true);
	const [uidChecking, setUidChecking] = useState<boolean>(false);
	const [uidLiveRows, setUidLiveRows] = useState<IResolvedUidRow[] | null>(null);

	// 6. Dedup & List Diff (A - B) state
	const [dedupMode, setDedupMode] = useState<'clean' | 'diff'>('clean');
	const [dedupInputA, setDedupInputA] = useState<string>('');
	const [dedupInputB, setDedupInputB] = useState<string>('');
	const [diffOp, setDiffOp] = useState<'sub' | 'intersect'>('sub');
	const [dedupPrefix, setDedupPrefix] = useState<string>('');
	const [dedupSuffix, setDedupSuffix] = useState<string>('');
	const [dedupSort, setDedupSort] = useState<'keep' | 'az' | 'shuffle'>('keep');
	const [shuffleSeed, setShuffleSeed] = useState<number>(0);

	// Live TOTP refresh every 1s
	useEffect(() => {
		if (activeTool !== '2fa') return undefined;
		let alive = true;
		const compute = async () => {
			const nowSec = Math.floor(Date.now() / 1000);
			if (alive) setSecondsLeft(30 - (nowSec % 30));
			const lines = totpInput
				.split(/\r?\n/)
				.map((l) => l.trim())
				.filter(Boolean)
				.slice(0, 100);
			const next = await Promise.all(
				lines.map(async (raw, idx) => {
					const secret = extractBase32Secret(raw);
					const code = secret ? await generateTotpCode(secret) : '';
					const label = raw.includes('|') ? raw.split('|')[0].trim() : `Key #${idx + 1}`;
					return { raw, label, secret, code };
				}),
			);
			if (alive) setTotpResults(next);
		};
		compute();
		const id = window.setInterval(compute, 1000);
		return () => {
			alive = false;
			window.clearInterval(id);
		};
	}, [activeTool, totpInput]);

	// 2. Column splitter computed
	const splitMaxCols = useMemo(() => {
		const lines = splitInput.split(/\r?\n/).filter((l) => l.trim());
		let mx = 0;
		const sep = splitInDelim === '\\t' ? '\t' : splitInDelim;
		lines.slice(0, 50).forEach((l) => {
			const c = l.split(sep).length;
			if (c > mx) mx = c;
		});
		return Math.min(Math.max(mx, 5), 12);
	}, [splitInput, splitInDelim]);

	const splitOutput = useMemo(() => {
		const lines = splitInput.split(/\r?\n/).filter((l) => l.trim());
		const inSep = splitInDelim === '\\t' ? '\t' : splitInDelim;
		const outSep = splitOutDelim === '\\t' ? '\t' : splitOutDelim;
		return lines
			.map((l) => {
				const parts = l.split(inSep);
				return selectedCols.map((idx) => (parts[idx] ?? '').trim()).join(outSep);
			})
			.join('\n');
	}, [splitInput, splitInDelim, splitOutDelim, selectedCols]);

	// 3. Cookie parsed & formatted
	const cookieParsed = useMemo(
		() => parseCookiesAuto(cookieInput, cookieDomain),
		[cookieInput, cookieDomain],
	);

	const cookieMeta = useMemo(() => {
		const map = new Map<string, string>();
		cookieParsed.items.forEach((c) => map.set(c.name.toLowerCase(), c.value));
		return {
			uid: map.get('c_user') || '',
			hasXs: Boolean(map.get('xs')),
			hasDatr: Boolean(map.get('datr')),
			count: cookieParsed.items.length,
		};
	}, [cookieParsed]);

	const cookieOutput = useMemo(() => {
		if (cookieParsed.items.length === 0) return '';
		if (cookieOutFormat === 'header') {
			return cookieParsed.items.map((c) => `${c.name}=${c.value}`).join('; ');
		}
		if (cookieOutFormat === 'netscape') {
			const header = '# Netscape HTTP Cookie File\n# Generated locally by S88 MMO Tools\n';
			const rows = cookieParsed.items.map((c) =>
				[
					c.domain,
					c.domain.startsWith('.') ? 'TRUE' : 'FALSE',
					c.path || '/',
					c.secure ? 'TRUE' : 'FALSE',
					c.expirationDate || 0,
					c.name,
					c.value,
				].join('\t'),
			);
			return header + rows.join('\n');
		}
		return JSON.stringify(cookieParsed.items, null, 2);
	}, [cookieParsed, cookieOutFormat]);

	// 4. Proxy batch parsed & formatted
	const proxyParsedList = useMemo(() => {
		return proxyInput
			.split(/\r?\n/)
			.map((l) => parseProxyLine(l))
			.filter((x): x is IParsedProxy => Boolean(x));
	}, [proxyInput]);

	const proxyStats = useMemo(() => {
		const valid = proxyParsedList.filter((p) => p.valid).length;
		return { total: proxyParsedList.length, valid, invalid: proxyParsedList.length - valid };
	}, [proxyParsedList]);

	const proxyOutput = useMemo(() => {
		const target = proxyOnlyValid ? proxyParsedList.filter((p) => p.valid) : proxyParsedList;
		return target
			.map((p) => {
				const hasAuth = Boolean(p.user || p.pass);
				if (proxyOutFormat === 'ip_port') return `${p.host}:${p.port}`;
				if (proxyOutFormat === 'user_pass_at_ip_port') {
					return hasAuth ? `${p.user}:${p.pass}@${p.host}:${p.port}` : `${p.host}:${p.port}`;
				}
				if (proxyOutFormat === 'http_url') {
					return hasAuth
						? `http://${p.user}:${p.pass}@${p.host}:${p.port}`
						: `http://${p.host}:${p.port}`;
				}
				if (proxyOutFormat === 'socks5_url') {
					return hasAuth
						? `socks5://${p.user}:${p.pass}@${p.host}:${p.port}`
						: `socks5://${p.host}:${p.port}`;
				}
				return hasAuth ? `${p.host}:${p.port}:${p.user}:${p.pass}` : `${p.host}:${p.port}`;
			})
			.join('\n');
	}, [proxyParsedList, proxyOnlyValid, proxyOutFormat]);

	// 5. Post & Profile UID Extractor computed (Instant Offline + Live Checked Override)
	const uidOfflineRows = useMemo(() => {
		return uidInput
			.split(/\r?\n/)
			.map((l) => extractSocialIdentifier(l))
			.filter((x): x is IResolvedUidRow => Boolean(x));
	}, [uidInput]);

	const uidDisplayRows = uidLiveRows ?? uidOfflineRows;

	const uidSummary = useMemo(() => {
		return {
			total: uidDisplayRows.length,
			publicCount: uidDisplayRows.filter((r) => r.status === 'public').length,
			privateCount: uidDisplayRows.filter((r) => r.status === 'private').length,
			errorCount: uidDisplayRows.filter((r) => r.status === 'error').length,
			hasChecked: uidLiveRows !== null,
		};
	}, [uidDisplayRows, uidLiveRows]);

	const uidOutputText = useMemo(() => {
		const target = uidOnlyValid
			? uidDisplayRows.filter(
					(r) => r.uid && (uidLiveRows ? r.status === 'public' : r.status !== 'error'),
			  )
			: uidDisplayRows.filter((r) => r.uid);
		return target.map((r) => r.uid).join('\n');
	}, [uidDisplayRows, uidOnlyValid, uidLiveRows]);

	const handleLiveCheckUids = async () => {
		const links = uidInput
			.split(/\r?\n/)
			.map((x) => x.trim())
			.filter(Boolean)
			.slice(0, 25);
		if (links.length === 0) {
			showNotification('Chưa có đường dẫn', 'Vui lòng dán ít nhất 1 link bài viết hoặc trang.', 'warning');
			return;
		}
		setUidChecking(true);
		try {
			const res = await apiRequest<{
				results: IResolvedUidRow[];
				summary: { total: number; public: number; private: number; error: number };
			}>('/api/growth/tools/resolve-uid', {
				method: 'POST',
				body: { links },
			});
			setUidLiveRows(res.results || []);
			const s = res.summary;
			if (s) {
				showNotification(
					'Hoàn tất kiểm tra liên kết',
					`Công khai: ${s.public} · Riêng tư/Hạn chế: ${s.private} · Link lỗi: ${s.error}`,
					s.error > 0 || s.private > 0 ? 'warning' : 'success',
				);
			}
		} catch (err: any) {
			showNotification('Không thể kiểm tra trực tiếp', err.message, 'danger');
		} finally {
			setUidChecking(false);
		}
	};

	// 6. Dedup & Diff computed
	const dedupResult = useMemo(() => {
		const listA = dedupInputA
			.split(/\r?\n/)
			.map((l) => l.trim())
			.filter(Boolean);
		const uniqueA = Array.from(new Set(listA));

		let rows = uniqueA;
		if (dedupMode === 'diff') {
			const setB = new Set(
				dedupInputB
					.split(/\r?\n/)
					.map((l) => l.trim())
					.filter(Boolean),
			);
			rows =
				diffOp === 'sub'
					? uniqueA.filter((x) => !setB.has(x))
					: uniqueA.filter((x) => setB.has(x));
		}

		if (dedupSort === 'az') {
			rows = [...rows].sort((a, b) => a.localeCompare(b));
		} else if (dedupSort === 'shuffle') {
			const copy = [...rows];
			let s = shuffleSeed + 1;
			for (let i = copy.length - 1; i > 0; i -= 1) {
				s = (s * 16807) % 2147483647;
				const j = s % (i + 1);
				[copy[i], copy[j]] = [copy[j], copy[i]];
			}
			rows = copy;
		}

		const formatted = rows.map((r) => `${dedupPrefix}${r}${dedupSuffix}`);
		return {
			inputCount: listA.length,
			removedDup: listA.length - uniqueA.length,
			outputCount: formatted.length,
			text: formatted.join('\n'),
		};
	}, [dedupMode, dedupInputA, dedupInputB, diffOp, dedupPrefix, dedupSuffix, dedupSort, shuffleSeed]);

	const currentMeta = TOOL_LIST.find((t) => t.id === activeTool) || TOOL_LIST[0];

	const toolGroups = useMemo(() => {
		const q = railQuery.trim().toLowerCase();
		return [
			{
				label: 'Tài khoản & Bảo mật',
				ids: ['2fa', 'split', 'cookie'] as TFreeToolId[],
			},
			{
				label: 'Proxy & Xử lý đơn MXH',
				ids: ['proxy', 'uid', 'dedup'] as TFreeToolId[],
			},
		]
			.map((group) => ({
				...group,
				items: group.ids
					.map((id) => TOOL_LIST.find((t) => t.id === id))
					.filter((t): t is IToolDef => {
						if (!t) return false;
						if (!q) return true;
						return (
							t.title.toLowerCase().includes(q) ||
							t.shortDesc.toLowerCase().includes(q)
						);
					}),
			}))
			.filter((g) => g.items.length > 0);
	}, [railQuery]);

	const handleCopy = async (label: string, val: string) => {
		if (!val) return;
		await copyTextToClipboard(val);
		showNotification('Đã sao chép', label, 'success');
	};

	const toggleSplitCol = (idx: number) => {
		setSelectedCols((prev) =>
			prev.includes(idx) ? prev.filter((c) => c !== idx) : [...prev, idx],
		);
	};

	return (
		<div className='s88-mmo-shell'>
			{/* Clean 2-Group Left Tool Rail (6 High-Utility MMO Power Tools) */}
			<aside className='s88-mmo-rail' aria-label='Danh sách công cụ MMO'>
				<div className='s88-mmo-rail-search'>
					<Icon icon='Search' size='sm' className='s88-mmo-rail-search-ico' />
					<input
						type='text'
						className='s88-mmo-rail-search-input'
						placeholder='Tìm nhanh công cụ...'
						value={railQuery}
						onChange={(e) => setRailQuery(e.target.value)}
						aria-label='Tìm nhanh công cụ MMO'
					/>
					{railQuery && (
						<button
							type='button'
							className='s88-mmo-rail-search-clear'
							onClick={() => setRailQuery('')}
							aria-label='Xóa từ khóa tìm kiếm'>
							<Icon icon='Close' size='sm' />
						</button>
					)}
				</div>

				{toolGroups.length === 0 ? (
					<div className='s88-mmo-rail-empty'>Không tìm thấy công cụ phù hợp</div>
				) : (
					toolGroups.map((group) => (
						<div key={group.label} className='s88-mmo-rail-group'>
							<div className='s88-mmo-rail-title'>{group.label}</div>
							<div className='s88-mmo-rail-list'>
								{group.items.map((tool) => {
									const isActive = activeTool === tool.id;
									return (
										<button
											key={tool.id}
											type='button'
											className={classNames(
												's88-mmo-rail-item',
												`is-${tool.tone}`,
												{ 'is-active': isActive },
											)}
											onClick={() => setActiveTool(tool.id)}>
											<span className={`s88-mmo-rail-ico is-${tool.tone}`}>
												<Icon icon={tool.icon} size='sm' />
											</span>
											<span className='min-w-0 flex-grow-1'>
												<span className='s88-mmo-rail-name text-truncate d-block'>
													{tool.title}
												</span>
											</span>
											{isActive && (
												<Icon
													icon='ChevronRight'
													size='sm'
													className='s88-mmo-rail-chev flex-shrink-0'
												/>
											)}
										</button>
									);
								})}
							</div>
						</div>
					))
				)}

				<div className='s88-mmo-rail-foot'>
					<Icon icon='VerifiedUser' size='sm' className='text-success flex-shrink-0' />
					<span>Xử lý 100% tại trình duyệt · Không lưu dữ liệu lên máy chủ</span>
				</div>
			</aside>

			{/* Right Tool Workspace */}
			<div className='s88-mmo-main'>
				<div className={`s88-mmo-main-head is-tone-${currentMeta.tone}`}>
					<div className='d-flex align-items-center gap-3 min-w-0'>
						<span className={`s88-ft-studio-ico is-${currentMeta.tone}`}>
							<Icon icon={currentMeta.icon} size='lg' />
						</span>
						<div className='min-w-0'>
							<h5 className='fw-bold mb-0 text-truncate' style={{ fontSize: '1.05rem' }}>
								{currentMeta.title}
							</h5>
							<div className='small text-muted text-truncate'>
								{currentMeta.shortDesc}
							</div>
						</div>
					</div>
					<span className='s88-ft-privacy-pill flex-shrink-0'>
						<span className='s88-ft-live-dot' aria-hidden='true' />
						<span>Trực tiếp trên trình duyệt · Miễn phí</span>
					</span>
				</div>

				<div className='s88-ft-studio-body'>
					{/* 1. 2FA TOTP LIVE & BATCH */}
					{activeTool === '2fa' && (
						<div className='row g-3 align-items-stretch'>
							<div className='col-lg-6 d-flex'>
								<div className='s88-ft-pane w-100'>
									<div className='s88-ft-pane-head'>
										<div className='d-flex align-items-center gap-2 min-w-0'>
											<label
												htmlFor='ft-2fa-in'
												className='s88-ft-pane-title mb-0 text-truncate'>
												Khóa 2FA đầu vào
											</label>
											<span className='s88-ft-pane-cnt s88-num'>
												{totpResults.length} dòng
											</span>
										</div>
										<div className='d-flex align-items-center gap-1 flex-shrink-0'>
											<button
												type='button'
												className='s88-ft-mini-btn'
												onClick={() =>
													setTotpInput(
														'100088991122|Pass123|JBSWY3DPEHPK3PXP\nKRSXG5CTMVRXEZLU',
													)
												}>
												Dán mẫu
											</button>
											<button
												type='button'
												className='s88-ft-mini-btn is-muted'
												disabled={!totpInput}
												onClick={() => setTotpInput('')}>
												Xóa
											</button>
										</div>
									</div>
									<textarea
										id='ft-2fa-in'
										className='s88-ft-pane-textarea font-monospace'
										placeholder='Mỗi dòng 1 khóa Secret 2FA hoặc chuỗi UID|PASS|2FA...'
										value={totpInput}
										onChange={(e) => setTotpInput(e.target.value)}
									/>
									<div className='s88-ft-pane-foot'>
										Hỗ trợ nhập hàng loạt tối đa 100 dòng (tự lọc cột chứa khóa
										Base32).
									</div>
								</div>
							</div>

							<div className='col-lg-6 d-flex'>
								<div className='s88-ft-pane w-100'>
									<div className='s88-ft-pane-head'>
										<div className='d-flex align-items-center gap-2 min-w-0'>
											<span className='s88-ft-pane-title text-truncate'>
												Mã 6 số trực tiếp
											</span>
											<span
												className={classNames(
													's88-ft-pane-cnt s88-num',
													secondsLeft <= 7 ? 'is-danger' : 'is-success',
												)}>
												{secondsLeft}s
											</span>
										</div>
										<button
											type='button'
											className='s88-ft-mini-btn is-primary flex-shrink-0'
											disabled={!totpResults.some((r) => r.code)}
											onClick={() =>
												handleCopy(
													'Tất cả mã 2FA',
													totpResults
														.filter((r) => r.code)
														.map((r) => `${r.label} | ${r.code}`)
														.join('\n'),
												)
											}>
											<Icon icon='ContentCopy' size='sm' />
											<span>Copy tất cả</span>
										</button>
									</div>
									<div className='s88-ft-2fa-bar' aria-hidden='true'>
										<div
											className={classNames('s88-ft-2fa-bar-fill', {
												'is-urgent': secondsLeft <= 7,
											})}
											style={{ width: `${(secondsLeft / 30) * 100}%` }}
										/>
									</div>
									<div className='s88-ft-pane-scroll s88-slim-scroll'>
										{totpResults.length === 0 ? (
											<div className='s88-ft-empty-note'>
												Dán khóa Secret 2FA bên trái để nhận mã xác thực 6 số
												tức thì.
											</div>
										) : (
											<div className='d-flex flex-column gap-2'>
												{totpResults.map((r, idx) => (
													<div
														key={`${r.secret}-${idx}`}
														className='s88-ft-2fa-row'>
														<div className='min-w-0'>
															<div className='small fw-bold text-truncate'>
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
																	? `${r.code.slice(0, 3)} ${r.code.slice(3)}`
																	: '------'}
															</span>
															{r.code && (
																<button
																	type='button'
																	className='s88-ft-copy-chip'
																	title='Sao chép mã 6 số'
																	onClick={() =>
																		handleCopy(
																			`Mã 2FA ${r.label}`,
																			r.code,
																		)
																	}>
																	<Icon
																		icon='ContentCopy'
																		size='sm'
																	/>
																</button>
															)}
														</div>
													</div>
												))}
											</div>
										)}
									</div>
									<div className='s88-ft-pane-foot'>
										Mã tự động cập nhật theo chuẩn RFC-6238 mỗi 30 giây.
									</div>
								</div>
							</div>
						</div>
					)}

					{/* 2. COLUMN SPLITTER */}
					{activeTool === 'split' && (
						<div className='d-flex flex-column gap-3'>
							<div className='s88-ft-toolbar'>
								<div className='s88-ft-toolbar-group'>
									<span className='s88-ft-toolbar-lbl'>Cột xuất:</span>
									<div className='d-flex flex-wrap gap-1'>
										{Array.from({ length: splitMaxCols }, (_, i) => (
											<button
												key={i}
												type='button'
												className={classNames('s88-ft-chip-btn', {
													'is-active': selectedCols.includes(i),
												})}
												onClick={() => toggleSplitCol(i)}>
												Cột {i + 1}
											</button>
										))}
									</div>
								</div>
								<div className='s88-ft-toolbar-group'>
									<span className='s88-ft-toolbar-lbl'>Ngăn cách:</span>
									<select
										aria-label='Ký tự ngăn cách đầu vào'
										className='form-select form-select-sm s88-ft-select'
										value={splitInDelim}
										onChange={(e) => setSplitInDelim(e.target.value)}>
										<option value='|'>Vào: |</option>
										<option value=':'>Vào: :</option>
										<option value=';'>Vào: ;</option>
										<option value='\t'>Vào: Tab</option>
									</select>
									<Icon icon='ArrowForward' size='sm' className='text-muted' />
									<select
										aria-label='Ký tự ngăn cách đầu ra'
										className='form-select form-select-sm s88-ft-select'
										value={splitOutDelim}
										onChange={(e) => setSplitOutDelim(e.target.value)}>
										<option value='|'>Ra: |</option>
										<option value=':'>Ra: :</option>
										<option value=';'>Ra: ;</option>
										<option value='\t'>Ra: Tab</option>
									</select>
								</div>
							</div>

							<div className='row g-3 align-items-stretch'>
								<div className='col-lg-6 d-flex'>
									<div className='s88-ft-pane w-100'>
										<div className='s88-ft-pane-head'>
											<div className='d-flex align-items-center gap-2 min-w-0'>
												<label
													htmlFor='ft-sp-in'
													className='s88-ft-pane-title mb-0 text-truncate'>
													Danh sách tài nguyên gốc
												</label>
												<span className='s88-ft-pane-cnt s88-num'>
													{
														splitInput
															.split(/\r?\n/)
															.filter((l) => l.trim()).length
													}{' '}
													dòng
												</span>
											</div>
											<button
												type='button'
												className='s88-ft-mini-btn is-muted'
												disabled={!splitInput}
												onClick={() => setSplitInput('')}>
												Xóa
											</button>
										</div>
										<textarea
											id='ft-sp-in'
											className='s88-ft-pane-textarea font-monospace'
											placeholder='Dán danh sách UID|PASS|2FA|MAIL|PASSMAIL...'
											value={splitInput}
											onChange={(e) => setSplitInput(e.target.value)}
										/>
									</div>
								</div>

								<div className='col-lg-6 d-flex'>
									<div className='s88-ft-pane w-100'>
										<div className='s88-ft-pane-head'>
											<div className='d-flex align-items-center gap-2 min-w-0'>
												<span className='s88-ft-pane-title text-truncate'>
													Kết quả tách
												</span>
												<span className='s88-ft-pane-cnt s88-num'>
													{selectedCols
														.map((c) => `C${c + 1}`)
														.join(
															splitOutDelim === '\\t'
																? ' ⇥ '
																: splitOutDelim,
														) || 'Chưa chọn'}
												</span>
											</div>
											<div className='d-flex align-items-center gap-1 flex-shrink-0'>
												<button
													type='button'
													className='s88-ft-mini-btn is-primary'
													disabled={!splitOutput}
													onClick={() =>
														handleCopy('Danh sách đã tách', splitOutput)
													}>
													<Icon icon='ContentCopy' size='sm' />
													<span>Sao chép</span>
												</button>
												<button
													type='button'
													className='s88-ft-mini-btn'
													disabled={!splitOutput}
													onClick={() =>
														downloadTextFile(
															's88-tach-cot.txt',
															splitOutput,
														)
													}>
													<Icon icon='Download' size='sm' />
													<span>.TXT</span>
												</button>
											</div>
										</div>
										<textarea
											className='s88-ft-pane-textarea font-monospace is-readonly'
											readOnly
											placeholder='Kết quả sau khi tách cột hiển thị tại đây...'
											value={splitOutput}
										/>
									</div>
								</div>
							</div>
						</div>
					)}

					{/* 3. COOKIE CONVERTER (STRING <-> JSON <-> NETSCAPE) */}
					{activeTool === 'cookie' && (
						<div className='d-flex flex-column gap-3'>
							<div className='s88-ft-toolbar'>
								<div className='s88-ft-toolbar-group'>
									<span className='s88-ft-toolbar-lbl'>Xuất định dạng:</span>
									<div className='d-flex flex-wrap gap-1'>
										{(
											[
												{ id: 'json', label: 'JSON (Cookie-Editor)' },
												{ id: 'header', label: 'Header String' },
												{ id: 'netscape', label: 'Netscape (.txt)' },
											] as const
										).map((fmt) => (
											<button
												key={fmt.id}
												type='button'
												className={classNames('s88-ft-chip-btn', {
													'is-active': cookieOutFormat === fmt.id,
												})}
												onClick={() => setCookieOutFormat(fmt.id)}>
												{fmt.label}
											</button>
										))}
									</div>
								</div>
								<div className='s88-ft-toolbar-group'>
									<span className='s88-ft-toolbar-lbl'>Domain:</span>
									<Input
										size='sm'
										className='s88-ft-inline-input'
										style={{ width: 148 }}
										value={cookieDomain}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setCookieDomain(e.target.value)
										}
										placeholder='.facebook.com'
									/>
								</div>
							</div>

							<div className='row g-3 align-items-stretch'>
								<div className='col-lg-6 d-flex'>
									<div className='s88-ft-pane w-100'>
										<div className='s88-ft-pane-head'>
											<div className='d-flex align-items-center gap-2 min-w-0'>
												<label
													htmlFor='ft-ck-in'
													className='s88-ft-pane-title mb-0 text-truncate'>
													Cookie đầu vào
												</label>
												<span className='s88-ft-pane-cnt'>
													{cookieParsed.detected === 'json'
														? 'JSON'
														: cookieParsed.detected === 'netscape'
														? 'Netscape'
														: cookieParsed.detected === 'header'
														? 'Header'
														: 'Trống'}
												</span>
											</div>
											<button
												type='button'
												className='s88-ft-mini-btn is-muted'
												disabled={!cookieInput}
												onClick={() => setCookieInput('')}>
												Xóa
											</button>
										</div>
										<textarea
											id='ft-ck-in'
											className='s88-ft-pane-textarea font-monospace'
											placeholder='Dán String (c_user=...; xs=...), JSON hoặc dòng UID|PASS|COOKIE...'
											value={cookieInput}
											onChange={(e) => setCookieInput(e.target.value)}
										/>
										<div className='s88-ft-pane-foot d-flex flex-wrap align-items-center justify-content-between gap-2'>
											<span className='s88-num'>
												Nhận diện: <strong>{cookieMeta.count}</strong> cặp
												cookie {cookieMeta.hasXs ? '· Có phiên xs' : ''}
											</span>
											{cookieMeta.uid && (
												<button
													type='button'
													className='s88-ft-mini-btn is-success s88-num'
													onClick={() =>
														handleCopy(
															'Facebook UID (c_user)',
															cookieMeta.uid,
														)
													}>
													UID: {cookieMeta.uid} · Copy
												</button>
											)}
										</div>
									</div>
								</div>

								<div className='col-lg-6 d-flex'>
									<div className='s88-ft-pane w-100'>
										<div className='s88-ft-pane-head'>
											<div className='d-flex align-items-center gap-2 min-w-0'>
												<span className='s88-ft-pane-title text-truncate'>
													Kết quả chuyển đổi
												</span>
												<span className='s88-ft-pane-cnt text-uppercase'>
													{cookieOutFormat}
												</span>
											</div>
											<div className='d-flex align-items-center gap-1 flex-shrink-0'>
												<button
													type='button'
													className='s88-ft-mini-btn is-primary'
													disabled={!cookieOutput}
													onClick={() =>
														handleCopy(
															'Cookie đã chuyển đổi',
															cookieOutput,
														)
													}>
													<Icon icon='ContentCopy' size='sm' />
													<span>Sao chép</span>
												</button>
												<button
													type='button'
													className='s88-ft-mini-btn'
													disabled={!cookieOutput}
													onClick={() =>
														downloadTextFile(
															cookieOutFormat === 'json'
																? 's88-cookie.json'
																: 's88-cookie.txt',
															cookieOutput,
														)
													}>
													<Icon icon='Download' size='sm' />
													<span>Tải file</span>
												</button>
											</div>
										</div>
										<textarea
											className='s88-ft-pane-textarea font-monospace is-readonly'
											readOnly
											placeholder='Cookie sau khi chuyển đổi hiển thị tại đây...'
											value={cookieOutput}
										/>
									</div>
								</div>
							</div>
						</div>
					)}

					{/* 4. PROXY BATCH FORMATTER & VALIDATOR */}
					{activeTool === 'proxy' && (
						<div className='d-flex flex-column gap-3'>
							<div className='s88-ft-toolbar'>
								<div className='s88-ft-toolbar-group'>
									<span className='s88-ft-toolbar-lbl'>Xuất chuẩn:</span>
									<div className='d-flex flex-wrap gap-1'>
										{(
											[
												{
													id: 'ip_port_user_pass',
													label: 'IP:PORT:USER:PASS',
												},
												{
													id: 'user_pass_at_ip_port',
													label: 'USER:PASS@IP:PORT',
												},
												{ id: 'http_url', label: 'http://...' },
												{ id: 'socks5_url', label: 'socks5://...' },
												{ id: 'ip_port', label: 'Chỉ IP:PORT' },
											] as const
										).map((opt) => (
											<button
												key={opt.id}
												type='button'
												className={classNames(
													's88-ft-chip-btn font-monospace',
													{ 'is-active': proxyOutFormat === opt.id },
												)}
												onClick={() => setProxyOutFormat(opt.id)}>
												{opt.label}
											</button>
										))}
									</div>
								</div>
								<label className='form-check d-inline-flex align-items-center gap-2 mb-0 flex-shrink-0'>
									<input
										type='checkbox'
										className='form-check-input'
										checked={proxyOnlyValid}
										onChange={(e) => setProxyOnlyValid(e.target.checked)}
									/>
									<span className='small fw-semibold'>Loại dòng lỗi</span>
								</label>
							</div>

							<div className='row g-3 align-items-stretch'>
								<div className='col-lg-6 d-flex'>
									<div className='s88-ft-pane w-100'>
										<div className='s88-ft-pane-head'>
											<div className='d-flex align-items-center gap-2 min-w-0'>
												<label
													htmlFor='ft-px-in'
													className='s88-ft-pane-title mb-0 text-truncate'>
													Danh sách Proxy gốc
												</label>
												<span className='s88-ft-pane-cnt s88-num'>
													{proxyStats.total} dòng
												</span>
											</div>
											<button
												type='button'
												className='s88-ft-mini-btn is-muted'
												disabled={!proxyInput}
												onClick={() => setProxyInput('')}>
												Xóa
											</button>
										</div>
										<textarea
											id='ft-px-in'
											className='s88-ft-pane-textarea font-monospace'
											placeholder='ip:port:user:pass hoặc http://user:pass@ip:port hoặc ip|port|user|pass'
											value={proxyInput}
											onChange={(e) => setProxyInput(e.target.value)}
										/>
										<div className='s88-ft-pane-foot d-flex align-items-center gap-3 s88-num'>
											<span className='text-success fw-semibold'>
												Hợp lệ: {proxyStats.valid}
											</span>
											{proxyStats.invalid > 0 && (
												<span className='text-danger fw-semibold'>
													Sai cú pháp: {proxyStats.invalid}
												</span>
											)}
										</div>
									</div>
								</div>

								<div className='col-lg-6 d-flex'>
									<div className='s88-ft-pane w-100'>
										<div className='s88-ft-pane-head'>
											<div className='d-flex align-items-center gap-2 min-w-0'>
												<span className='s88-ft-pane-title text-truncate'>
													Kết quả chuẩn hóa
												</span>
												<span className='s88-ft-pane-cnt is-success s88-num'>
													{proxyOnlyValid
														? proxyStats.valid
														: proxyStats.total}{' '}
													proxy
												</span>
											</div>
											<div className='d-flex align-items-center gap-1 flex-shrink-0'>
												<button
													type='button'
													className='s88-ft-mini-btn is-primary'
													disabled={!proxyOutput}
													onClick={() =>
														handleCopy('Danh sách Proxy', proxyOutput)
													}>
													<Icon icon='ContentCopy' size='sm' />
													<span>Sao chép</span>
												</button>
												<button
													type='button'
													className='s88-ft-mini-btn'
													disabled={!proxyOutput}
													onClick={() =>
														downloadTextFile(
															's88-proxies.txt',
															proxyOutput,
														)
													}>
													<Icon icon='Download' size='sm' />
													<span>.TXT</span>
												</button>
											</div>
										</div>
										<textarea
											className='s88-ft-pane-textarea font-monospace is-readonly'
											readOnly
											placeholder='Proxy đã chuẩn hóa hiển thị tại đây...'
											value={proxyOutput}
										/>
									</div>
								</div>
							</div>
						</div>
					)}

					{/* 5. POST & PROFILE UID EXTRACTOR + LIVE PUBLIC/ERROR CHECKER */}
					{activeTool === 'uid' && (
						<div className='d-flex flex-column gap-3'>
							<div className='s88-ft-toolbar'>
								<div className='s88-ft-toolbar-group'>
									<button
										type='button'
										className='s88-ft-check-btn'
										disabled={uidChecking || uidOfflineRows.length === 0}
										onClick={handleLiveCheckUids}>
										<Icon icon={uidChecking ? 'Sync' : 'VerifiedUser'} size='sm' />
										<span>
											{uidChecking
												? 'Đang kiểm tra link...'
												: 'Kiểm tra công khai & Lấy UID chuẩn'}
										</span>
									</button>
									<div className='d-flex flex-wrap gap-1'>
										<button
											type='button'
											className={classNames('s88-ft-chip-btn', {
												'is-active': uidViewMode === 'detail',
											})}
											onClick={() => setUidViewMode('detail')}>
											Chi tiết trạng thái
										</button>
										<button
											type='button'
											className={classNames('s88-ft-chip-btn', {
												'is-active': uidViewMode === 'text',
											})}
											onClick={() => setUidViewMode('text')}>
											Danh sách UID sạch
										</button>
									</div>
								</div>

								<label className='form-check d-inline-flex align-items-center gap-2 mb-0 flex-shrink-0'>
									<input
										type='checkbox'
										className='form-check-input'
										checked={uidOnlyValid}
										onChange={(e) => setUidOnlyValid(e.target.checked)}
									/>
									<span className='small fw-semibold'>
										Chỉ copy link hợp lệ / công khai
									</span>
								</label>
							</div>

							<div className='row g-3 align-items-stretch'>
								<div className='col-lg-5 d-flex'>
									<div className='s88-ft-pane w-100'>
										<div className='s88-ft-pane-head'>
											<div className='d-flex align-items-center gap-2 min-w-0'>
												<label
													htmlFor='ft-uid-in'
													className='s88-ft-pane-title mb-0 text-truncate'>
													Link bài viết / Video / Profile
												</label>
												<span className='s88-ft-pane-cnt s88-num'>
													{uidOfflineRows.length}/25
												</span>
											</div>
											<button
												type='button'
												className='s88-ft-mini-btn is-muted'
												disabled={!uidInput}
												onClick={() => {
													setUidInput('');
													setUidLiveRows(null);
												}}>
												Xóa
											</button>
										</div>
										<textarea
											id='ft-uid-in'
											className='s88-ft-pane-textarea font-monospace'
											placeholder='Dán mỗi dòng 1 link bài viết, Reel, Video, Short, Share (Facebook, TikTok, IG, YouTube, Threads, X, Telegram, Shopee...)'
											value={uidInput}
											onChange={(e) => {
												setUidInput(e.target.value);
												if (uidLiveRows) setUidLiveRows(null);
											}}
										/>
										<div className='s88-ft-pane-foot'>
											Hỗ trợ mọi nền tảng (FB, TikTok, IG, YT, Threads, X,
											Telegram, Shopee...) &amp; tự giải mã link rút gọn.
										</div>
									</div>
								</div>

								<div className='col-lg-7 d-flex'>
									<div className='s88-ft-pane w-100'>
										<div className='s88-ft-pane-head'>
											<div className='d-flex align-items-center gap-2 flex-wrap min-w-0'>
												<span className='s88-ft-pane-title text-truncate'>
													Kết quả lấy UID
												</span>
												{uidSummary.hasChecked ? (
													<div className='d-flex align-items-center gap-1 flex-wrap'>
														<span className='s88-ft-pane-cnt is-success s88-num'>
															Công khai: {uidSummary.publicCount}
														</span>
														{uidSummary.privateCount > 0 && (
															<span className='s88-ft-pane-cnt is-warn s88-num'>
																Riêng tư: {uidSummary.privateCount}
															</span>
														)}
														{uidSummary.errorCount > 0 && (
															<span className='s88-ft-pane-cnt is-danger s88-num'>
																Lỗi: {uidSummary.errorCount}
															</span>
														)}
													</div>
												) : (
													<span className='s88-ft-pane-cnt s88-num'>
														{uidSummary.total} liên kết
													</span>
												)}
											</div>
											<div className='d-flex align-items-center gap-1 flex-shrink-0'>
												<button
													type='button'
													className='s88-ft-mini-btn is-primary'
													disabled={!uidOutputText}
													onClick={() =>
														handleCopy(
															'Danh sách UID bài viết',
															uidOutputText,
														)
													}>
													<Icon icon='ContentCopy' size='sm' />
													<span>Copy UID</span>
												</button>
												<button
													type='button'
													className='s88-ft-mini-btn'
													disabled={!uidOutputText}
													onClick={() =>
														downloadTextFile(
															's88-uid-bai-viet.txt',
															uidOutputText,
														)
													}>
													<Icon icon='Download' size='sm' />
													<span>.TXT</span>
												</button>
											</div>
										</div>

										{uidViewMode === 'text' ? (
											<textarea
												className='s88-ft-pane-textarea font-monospace is-readonly'
												readOnly
												placeholder='Danh sách UID sạch sẽ hiển thị tại đây...'
												value={uidOutputText}
											/>
										) : (
											<div className='s88-ft-pane-scroll s88-slim-scroll'>
												{uidDisplayRows.length === 0 ? (
													<div className='s88-ft-empty-note'>
														Dán đường dẫn bài viết hoặc trang cá nhân
														bên trái, sau đó bấm{' '}
														<strong>Kiểm tra công khai</strong> để lấy
														UID chuẩn &amp; phát hiện link lỗi / riêng
														tư.
													</div>
												) : (
													<div className='d-flex flex-column gap-2'>
														{uidDisplayRows.map((row, idx) => (
															<div
																key={`${row.input}-${idx}`}
																className={`s88-uid-row is-${row.status}`}>
																<div className='min-w-0 flex-grow-1'>
																	<div className='d-flex align-items-center gap-2 flex-wrap mb-1'>
																		<span className='s88-uid-plat'>
																			{row.platform}
																		</span>
																		<span className='s88-uid-kind'>
																			{row.kind}
																		</span>
																		<span
																			className={`s88-uid-status is-${row.status}`}>
																			{row.status === 'public'
																				? '✓ '
																				: row.status ===
																				  'private'
																				? '⚠ '
																				: row.status ===
																				  'error'
																				? '✕ '
																				: ''}
																			{row.status_label}
																		</span>
																	</div>
																	<div className='d-flex align-items-center gap-2 flex-wrap'>
																		{row.uid ? (
																			<code className='s88-uid-val'>
																				{row.uid}
																			</code>
																		) : (
																			<span className='small text-danger fw-semibold'>
																				Không lấy được UID
																			</span>
																		)}
																		{row.secondary_id && (
																			<span className='s88-uid-sec'>
																				({row.secondary_id})
																			</span>
																		)}
																	</div>
																	<div className='s88-uid-reason text-truncate'>
																		{row.reason}
																	</div>
																</div>
																{row.uid && (
																	<button
																		type='button'
																		className='s88-ft-copy-chip flex-shrink-0'
																		title='Sao chép UID này'
																		onClick={() =>
																			handleCopy(
																				`UID ${row.platform}`,
																				row.uid,
																			)
																		}>
																		<Icon
																			icon='ContentCopy'
																			size='sm'
																		/>
																	</button>
																)}
															</div>
														))}
													</div>
												)}
											</div>
										)}
										<div className='s88-ft-pane-foot'>
											{uidSummary.hasChecked
												? 'Đã kiểm tra trực tiếp trạng thái công khai & giải mã link rút gọn từ máy chủ.'
												: 'Mẹo: Bấm "Kiểm tra công khai & Lấy UID chuẩn" để kiểm tra link có bị xóa hay đặt riêng tư không.'}
										</div>
									</div>
								</div>
							</div>
						</div>
					)}

					{/* 6. DEDUP & LIST DIFF (A - B) */}
					{activeTool === 'dedup' && (
						<div className='d-flex flex-column gap-3'>
							<div className='s88-ft-toolbar'>
								<div className='s88-ft-toolbar-group'>
									<button
										type='button'
										className={classNames('s88-ft-chip-btn', {
											'is-active': dedupMode === 'clean',
										})}
										onClick={() => setDedupMode('clean')}>
										Lọc trùng &amp; Định dạng
									</button>
									<button
										type='button'
										className={classNames('s88-ft-chip-btn', {
											'is-active': dedupMode === 'diff',
										})}
										onClick={() => setDedupMode('diff')}>
										Trừ danh sách (A − B)
									</button>
									{dedupMode === 'diff' && (
										<select
											aria-label='Phép so sánh tập hợp'
											className='form-select form-select-sm s88-ft-select'
											value={diffOp}
											onChange={(e) =>
												setDiffOp(e.target.value as 'sub' | 'intersect')
											}>
											<option value='sub'>Giữ dòng có ở A, không ở B</option>
											<option value='intersect'>
												Chỉ giữ dòng trùng cả A &amp; B
											</option>
										</select>
									)}
								</div>

								<div className='s88-ft-toolbar-group'>
									<Input
										size='sm'
										className='s88-ft-inline-input'
										style={{ width: 132 }}
										placeholder='Tiền tố...'
										value={dedupPrefix}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setDedupPrefix(e.target.value)
										}
									/>
									<Input
										size='sm'
										className='s88-ft-inline-input'
										style={{ width: 108 }}
										placeholder='Hậu tố...'
										value={dedupSuffix}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setDedupSuffix(e.target.value)
										}
									/>
									<select
										aria-label='Thứ tự sắp xếp'
										className='form-select form-select-sm s88-ft-select'
										value={dedupSort}
										onChange={(e) => {
											const v = e.target.value as 'keep' | 'az' | 'shuffle';
											setDedupSort(v);
											if (v === 'shuffle') setShuffleSeed((s) => s + 1);
										}}>
										<option value='keep'>Giữ thứ tự</option>
										<option value='az'>Sắp xếp A→Z</option>
										<option value='shuffle'>Trộn ngẫu nhiên</option>
									</select>
								</div>
							</div>

							<div className='row g-3 align-items-stretch'>
								<div
									className={
										dedupMode === 'diff'
											? 'col-lg-4 d-flex'
											: 'col-lg-6 d-flex'
									}>
									<div className='s88-ft-pane w-100'>
										<div className='s88-ft-pane-head'>
											<div className='d-flex align-items-center gap-2 min-w-0'>
												<label
													htmlFor='ft-dd-a'
													className='s88-ft-pane-title mb-0 text-truncate'>
													{dedupMode === 'diff'
														? 'Danh sách A (Tập gốc)'
														: 'Danh sách đầu vào'}
												</label>
												<span className='s88-ft-pane-cnt s88-num'>
													{dedupResult.inputCount}
												</span>
											</div>
											<button
												type='button'
												className='s88-ft-mini-btn is-muted'
												disabled={!dedupInputA}
												onClick={() => setDedupInputA('')}>
												Xóa
											</button>
										</div>
										<textarea
											id='ft-dd-a'
											className='s88-ft-pane-textarea font-monospace'
											placeholder='Dán mỗi UID / Link / Mail / Proxy một dòng...'
											value={dedupInputA}
											onChange={(e) => setDedupInputA(e.target.value)}
										/>
									</div>
								</div>

								{dedupMode === 'diff' && (
									<div className='col-lg-4 d-flex'>
										<div className='s88-ft-pane w-100'>
											<div className='s88-ft-pane-head'>
												<label
													htmlFor='ft-dd-b'
													className='s88-ft-pane-title mb-0 text-truncate'>
													Danh sách B (Cần loại trừ)
												</label>
												<button
													type='button'
													className='s88-ft-mini-btn is-muted'
													disabled={!dedupInputB}
													onClick={() => setDedupInputB('')}>
													Xóa
												</button>
											</div>
											<textarea
												id='ft-dd-b'
												className='s88-ft-pane-textarea font-monospace'
												placeholder='Dán các dòng đã chạy để trừ khỏi tập A...'
												value={dedupInputB}
												onChange={(e) => setDedupInputB(e.target.value)}
											/>
										</div>
									</div>
								)}

								<div
									className={
										dedupMode === 'diff'
											? 'col-lg-4 d-flex'
											: 'col-lg-6 d-flex'
									}>
									<div className='s88-ft-pane w-100'>
										<div className='s88-ft-pane-head'>
											<div className='d-flex align-items-center gap-2 min-w-0'>
												<span className='s88-ft-pane-title text-truncate'>
													Kết quả
												</span>
												<span className='s88-ft-pane-cnt is-success s88-num'>
													{dedupResult.outputCount} dòng
												</span>
											</div>
											<div className='d-flex align-items-center gap-1 flex-shrink-0'>
												<button
													type='button'
													className='s88-ft-mini-btn is-primary'
													disabled={!dedupResult.text}
													onClick={() =>
														handleCopy(
															'Danh sách đã lọc',
															dedupResult.text,
														)
													}>
													<Icon icon='ContentCopy' size='sm' />
													<span>Copy</span>
												</button>
												<button
													type='button'
													className='s88-ft-mini-btn'
													disabled={!dedupResult.text}
													onClick={() =>
														downloadTextFile(
															's88-clean-list.txt',
															dedupResult.text,
														)
													}>
													<Icon icon='Download' size='sm' />
													<span>.TXT</span>
												</button>
											</div>
										</div>
										<textarea
											className='s88-ft-pane-textarea font-monospace is-readonly'
											readOnly
											placeholder='Kết quả đã loại trùng sẽ hiển thị tại đây...'
											value={dedupResult.text}
										/>
										{dedupResult.removedDup > 0 && (
											<div className='s88-ft-pane-foot text-success fw-semibold s88-num'>
												Đã tự động loại bỏ {dedupResult.removedDup} dòng
												trùng lặp.
											</div>
										)}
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
