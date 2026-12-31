const dns = require('dns').promises;
const net = require('net');

const IG_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

const BROWSER_UA =
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

function instagramShortcodeToMediaId(shortcode) {
	try {
		if (!shortcode || !/^[A-Za-z0-9_-]{5,24}$/.test(shortcode)) return '';
		let id = BigInt(0);
		for (let i = 0; i < shortcode.length; i += 1) {
			const idx = IG_ALPHABET.indexOf(shortcode[i]);
			if (idx < 0) return '';
			id = id * BigInt(64) + BigInt(idx);
		}
		return id.toString();
	} catch {
		return '';
	}
}

function isPrivateIp(ip) {
	if (!ip) return true;
	const clean = ip.replace(/^::ffff:/i, '');
	if (net.isIPv4(clean)) {
		const parts = clean.split('.').map(Number);
		if (parts[0] === 0 || parts[0] === 10 || parts[0] === 127) return true;
		if (parts[0] === 169 && parts[1] === 254) return true;
		if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
		if (parts[0] === 192 && parts[1] === 168) return true;
		if (parts[0] >= 224) return true;
		return false;
	}
	if (net.isIPv6(clean)) {
		const low = clean.toLowerCase();
		if (low === '::1' || low === '::') return true;
		if (low.startsWith('fc') || low.startsWith('fd') || low.startsWith('fe80')) return true;
		return false;
	}
	return true;
}

async function normalizeAndValidateUrl(rawInput) {
	const raw = String(rawInput || '').trim();
	if (!raw) return { ok: false, error: 'Dòng trống' };

	// Allow bare numeric UID directly
	if (/^\d{7,22}$/.test(raw)) {
		return { ok: true, bareUid: raw, url: null };
	}

	let candidate = raw;
	if (!/^https?:\/\//i.test(candidate)) {
		if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/|$|\?)/.test(candidate)) {
			candidate = `https://${candidate}`;
		} else {
			return { ok: false, error: 'Định dạng đường dẫn không hợp lệ' };
		}
	}

	let parsed;
	try {
		parsed = new URL(candidate);
	} catch {
		return { ok: false, error: 'Link sai cú pháp URL' };
	}

	if (!['http:', 'https:'].includes(parsed.protocol)) {
		return { ok: false, error: 'Chỉ hỗ trợ liên kết http:// hoặc https://' };
	}

	const host = parsed.hostname.toLowerCase();
	if (
		host === 'localhost' ||
		host.endsWith('.local') ||
		host.endsWith('.internal') ||
		host.endsWith('.localhost')
	) {
		return { ok: false, error: 'Tên miền nội bộ không hợp lệ' };
	}

	if (net.isIP(host)) {
		if (isPrivateIp(host)) return { ok: false, error: 'Địa chỉ IP nội bộ không được phép' };
	} else {
		try {
			const addrs = await dns.lookup(host, { all: true });
			if (!addrs || addrs.length === 0) {
				return { ok: false, error: 'Không phân giải được tên miền (link lỗi)' };
			}
			if (addrs.some((a) => isPrivateIp(a.address))) {
				return { ok: false, error: 'Tên miền trỏ về IP nội bộ không hợp lệ' };
			}
		} catch {
			return { ok: false, error: 'Tên miền không tồn tại hoặc không kết nối được' };
		}
	}

	return { ok: true, url: parsed };
}

function detectPlatform(hostname) {
	const h = String(hostname || '').toLowerCase();
	if (/(^|\.)(facebook\.com|fb\.com|fb\.watch)$/i.test(h)) return 'Facebook';
	if (/(^|\.)(tiktok\.com)$/i.test(h)) return 'TikTok';
	if (/(^|\.)(instagram\.com|instagr\.am)$/i.test(h)) return 'Instagram';
	if (/(^|\.)(youtube\.com|youtu\.be)$/i.test(h)) return 'YouTube';
	if (/(^|\.)(threads\.net|threads\.com)$/i.test(h)) return 'Threads';
	if (/(^|\.)(x\.com|twitter\.com)$/i.test(h)) return 'X / Twitter';
	if (/(^|\.)(t\.me|telegram\.me|telegram\.dog)$/i.test(h)) return 'Telegram';
	if (/(^|\.)(shopee\.vn|shp\.ee)$/i.test(h)) return 'Shopee';
	if (/(^|\.)(reddit\.com|redd\.it)$/i.test(h)) return 'Reddit';
	if (/(^|\.)(linkedin\.com)$/i.test(h)) return 'LinkedIn';
	return h.replace(/^www\./, '') || 'Website';
}

function extractUidFromUrl(urlObj) {
	const host = urlObj.hostname.toLowerCase();
	const path = urlObj.pathname || '/';
	const full = urlObj.href;
	const platform = detectPlatform(host);

	// 1. FACEBOOK
	if (platform === 'Facebook') {
		const storyFbid = urlObj.searchParams.get('story_fbid');
		const qId = urlObj.searchParams.get('id');
		const fbid = urlObj.searchParams.get('fbid');
		const vId = urlObj.searchParams.get('v');

		if (storyFbid) {
			return {
				platform,
				kind: 'Bài viết',
				uid: storyFbid,
				secondaryId: qId || '',
				needsHtmlForNumeric: /^pfbid/i.test(storyFbid),
			};
		}
		if (fbid) {
			return { platform, kind: 'Ảnh / Bài viết', uid: fbid, secondaryId: '' };
		}
		if (vId && /^\d+$/.test(vId)) {
			return { platform, kind: 'Video', uid: vId, secondaryId: '' };
		}

		const groupPost = path.match(/\/groups\/([^/]+)\/(?:posts|permalink)\/([^/?#]+)/i);
		if (groupPost) {
			return {
				platform,
				kind: 'Bài viết Nhóm',
				uid: groupPost[2],
				secondaryId: groupPost[1],
				needsHtmlForNumeric: /^pfbid/i.test(groupPost[2]),
			};
		}

		const userPost = path.match(/\/([^/]+)\/posts\/([^/?#]+)/i);
		if (userPost) {
			return {
				platform,
				kind: 'Bài viết',
				uid: userPost[2],
				secondaryId: userPost[1],
				needsHtmlForNumeric: /^pfbid/i.test(userPost[2]),
			};
		}

		const reel = path.match(/\/reels?\/(\d+)/i);
		if (reel) return { platform, kind: 'Reel / Video', uid: reel[1], secondaryId: '' };

		const video = path.match(/\/videos\/(?:[^/]+\/)?(\d+)/i);
		if (video) return { platform, kind: 'Video', uid: video[1], secondaryId: '' };

		const shareMatch = path.match(/\/share\/(p|v|r)\/([^/?#]+)/i);
		if (shareMatch) {
			const kMap = { p: 'Bài viết (Share)', v: 'Video (Share)', r: 'Reel (Share)' };
			return {
				platform,
				kind: kMap[shareMatch[1].toLowerCase()] || 'Bài viết',
				uid: shareMatch[2],
				secondaryId: '',
				isShortShare: true,
			};
		}

		if (host.includes('fb.watch')) {
			const slug = path.replace(/^\/+|\/+$/g, '');
			return { platform, kind: 'Video (fb.watch)', uid: slug, secondaryId: '', isShortShare: true };
		}

		if (qId && /^\d{6,}$/.test(qId)) {
			return { platform, kind: 'Profile / Fanpage', uid: qId, secondaryId: '' };
		}

		const prof = path.match(/^\/(?!watch|groups|share|photo|reel|login|help|pages)([a-zA-Z0-9.]+)/i);
		if (prof) {
			return {
				platform,
				kind: 'Profile / Fanpage',
				uid: prof[1],
				secondaryId: '',
				needsHtmlForNumeric: true,
			};
		}
	}

	// 2. TIKTOK
	if (platform === 'TikTok') {
		const vid = path.match(/\/@([^/]+)\/(video|photo)\/(\d+)/i);
		if (vid) {
			return {
				platform,
				kind: vid[2].toLowerCase() === 'photo' ? 'Bài viết Ảnh' : 'Video TikTok',
				uid: vid[3],
				secondaryId: `@${vid[1]}`,
			};
		}
		const bareVid = path.match(/\/(?:v|video|embed\/v2)\/(\d+)/i);
		if (bareVid) {
			return { platform, kind: 'Video TikTok', uid: bareVid[1], secondaryId: '' };
		}
		const handle = path.match(/\/@([a-zA-Z0-9._]+)/i);
		if (handle) {
			return { platform, kind: 'Kênh TikTok', uid: `@${handle[1]}`, secondaryId: '' };
		}
		if (host.startsWith('vt.') || host.startsWith('vm.') || /\/t\/[A-Za-z0-9]+/i.test(path)) {
			return {
				platform,
				kind: 'Link rút gọn TikTok',
				uid: path.replace(/^\/+|\/+$/g, ''),
				secondaryId: '',
				isShortShare: true,
			};
		}
	}

	// 3. INSTAGRAM
	if (platform === 'Instagram') {
		const post = path.match(/\/(p|reel|reels|tv)\/([A-Za-z0-9_-]+)/i);
		if (post) {
			const shortcode = post[2];
			const numeric = instagramShortcodeToMediaId(shortcode);
			const k = post[1].toLowerCase().startsWith('reel') ? 'Instagram Reel' : 'Bài viết IG';
			return {
				platform,
				kind: k,
				uid: numeric || shortcode,
				secondaryId: numeric ? shortcode : '',
			};
		}
		const story = path.match(/\/stories\/([^/]+)\/(\d+)/i);
		if (story) {
			return { platform, kind: 'Story IG', uid: story[2], secondaryId: `@${story[1]}` };
		}
		const user = path.match(/^\/(?!explore|accounts|direct|reels|p|tv)([a-zA-Z0-9._]+)/i);
		if (user) {
			return { platform, kind: 'Trang cá nhân IG', uid: `@${user[1]}`, secondaryId: '' };
		}
	}

	// 4. YOUTUBE
	if (platform === 'YouTube') {
		const vParam = urlObj.searchParams.get('v');
		if (vParam && /^[A-Za-z0-9_-]{8,15}$/.test(vParam)) {
			return { platform, kind: 'Video YouTube', uid: vParam, secondaryId: '' };
		}
		if (host.includes('youtu.be')) {
			const id = path.replace(/^\/+|\/+$/g, '').split('/')[0];
			if (id) return { platform, kind: 'Video YouTube', uid: id, secondaryId: '' };
		}
		const shorts = path.match(/\/(shorts|live|embed)\/([A-Za-z0-9_-]{8,15})/i);
		if (shorts) {
			return {
				platform,
				kind: shorts[1].toLowerCase() === 'shorts' ? 'YouTube Shorts' : 'Video / Live YT',
				uid: shorts[2],
				secondaryId: '',
			};
		}
		const commPost = path.match(/\/post\/([A-Za-z0-9_-]+)/i);
		if (commPost) {
			return { platform, kind: 'Bài viết Cộng đồng YT', uid: commPost[1], secondaryId: '' };
		}
		const chan = path.match(/\/channel\/(UC[A-Za-z0-9_-]+)/i);
		if (chan) return { platform, kind: 'Kênh YouTube', uid: chan[1], secondaryId: '' };
		const handle = path.match(/\/(@[A-Za-z0-9._-]+)/i);
		if (handle) return { platform, kind: 'Kênh YouTube', uid: handle[1], secondaryId: '' };
	}

	// 5. THREADS
	if (platform === 'Threads') {
		const post = path.match(/\/@([^/]+)\/post\/([A-Za-z0-9_-]+)/i);
		if (post) {
			const numeric = instagramShortcodeToMediaId(post[2]);
			return {
				platform,
				kind: 'Bài viết Threads',
				uid: numeric || post[2],
				secondaryId: numeric ? `${post[2]} (@${post[1]})` : `@${post[1]}`,
			};
		}
		const user = path.match(/\/@([A-Za-z0-9._]+)/i);
		if (user) return { platform, kind: 'Trang Threads', uid: `@${user[1]}`, secondaryId: '' };
	}

	// 6. X / TWITTER
	if (platform === 'X / Twitter') {
		const st = path.match(/\/([^/]+)\/status(?:es)?\/(\d+)/i);
		if (st) return { platform, kind: 'Bài viết X', uid: st[2], secondaryId: `@${st[1]}` };
		const user = path.match(/^\/(?!home|explore|search|i|intent)([A-Za-z0-9_]+)/i);
		if (user) return { platform, kind: 'Tài khoản X', uid: `@${user[1]}`, secondaryId: '' };
	}

	// 7. TELEGRAM
	if (platform === 'Telegram') {
		const msg = path.match(/^\/(?:s\/)?([A-Za-z0-9_]+)\/(\d+)/i);
		if (msg) {
			return {
				platform,
				kind: 'Bài viết Telegram',
				uid: `${msg[1]}/${msg[2]}`,
				secondaryId: msg[2],
			};
		}
		const chan = path.match(/^\/(?:s\/)?([A-Za-z0-9_]+)/i);
		if (chan) return { platform, kind: 'Kênh Telegram', uid: `@${chan[1]}`, secondaryId: '' };
	}

	// 8. SHOPEE
	if (platform === 'Shopee') {
		const item = path.match(/-i\.(\d+)\.(\d+)/i) || path.match(/\/product\/(\d+)\/(\d+)/i);
		if (item) {
			return {
				platform,
				kind: 'Sản phẩm Shopee',
				uid: `${item[1]}.${item[2]}`,
				secondaryId: item[2],
			};
		}
		const shop = path.match(/^\/([a-zA-Z0-9._-]+)/i);
		if (shop) return { platform, kind: 'Gian hàng Shopee', uid: shop[1], secondaryId: '' };
	}

	// 9. REDDIT / LINKEDIN / GENERIC POST URL
	if (platform === 'Reddit') {
		const rd = path.match(/\/comments\/([a-z0-9]+)/i);
		if (rd) return { platform, kind: 'Bài viết Reddit', uid: rd[1], secondaryId: '' };
	}
	if (platform === 'LinkedIn') {
		const li = full.match(/activity[:-](\d{10,})/i) || path.match(/\/in\/([^/?#]+)/i);
		if (li) {
			return {
				platform,
				kind: /^\d+$/.test(li[1]) ? 'Bài viết LinkedIn' : 'Hồ sơ LinkedIn',
				uid: li[1],
				secondaryId: '',
			};
		}
	}

	// Generic fallback: look for numeric post ID or last path segment
	const numericFallback = full.match(/(?:post|status|article|item|video|id|p)[=/_-](\d{5,})/i) ||
		path.match(/\/(\d{6,})(?:\/|$)/);
	if (numericFallback) {
		return { platform, kind: 'Bài viết / ID', uid: numericFallback[1], secondaryId: '' };
	}
	const segs = path.split('/').filter(Boolean);
	return {
		platform,
		kind: 'Liên kết Web',
		uid: segs[segs.length - 1] || host,
		secondaryId: '',
	};
}

function extractMetaTag(html, propName) {
	if (!html) return '';
	const rx1 = new RegExp(
		`<meta[^>]+(?:property|name)=["']${propName}["'][^>]+content=["']([^"']+)["']`,
		'i',
	);
	const rx2 = new RegExp(
		`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${propName}["']`,
		'i',
	);
	const m = html.match(rx1) || html.match(rx2);
	return m ? m[1].replace(/&amp;/g, '&').replace(/&#x27;/g, "'").trim() : '';
}

function extractTitleTag(html) {
	if (!html) return '';
	const m = html.match(/<title[^>]*>([^<]+)<\/title>/i);
	return m ? m[1].replace(/\s+/g, ' ').trim() : '';
}

async function safeFetch(url, options = {}) {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), options.timeoutMs || 7000);
	try {
		const resp = await fetch(url, {
			method: 'GET',
			redirect: 'follow',
			signal: controller.signal,
			headers: {
				'User-Agent': options.ua || BROWSER_UA,
				Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
				'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
				...(options.headers || {}),
			},
		});
		const ct = String(resp.headers.get('content-type') || '').toLowerCase();
		let text = '';
		if (ct.includes('text') || ct.includes('json') || ct.includes('xml') || !ct) {
			const raw = await resp.text();
			text = raw.slice(0, 180000);
		}
		return { ok: true, status: resp.status, finalUrl: resp.url || url, text };
	} catch (err) {
		const isTimeout = err?.name === 'AbortError' || /timeout|abort/i.test(String(err?.message));
		return {
			ok: false,
			status: 0,
			finalUrl: url,
			text: '',
			error: isTimeout ? 'Hết thời gian phản hồi (timeout)' : 'Không thể kết nối tới đường dẫn',
		};
	} finally {
		clearTimeout(timer);
	}
}

async function resolveSingleLink(rawLine) {
	const input = String(rawLine || '').trim();
	const checked = await normalizeAndValidateUrl(input);
	if (!checked.ok) {
		return {
			input,
			platform: 'Không xác định',
			kind: 'Lỗi cú pháp',
			uid: '',
			secondary_id: '',
			status: 'error',
			status_label: 'Link lỗi',
			reason: checked.error,
			title: '',
			final_url: '',
		};
	}

	if (checked.bareUid) {
		return {
			input,
			platform: 'UID gốc',
			kind: 'ID số',
			uid: checked.bareUid,
			secondary_id: '',
			status: 'public',
			status_label: 'UID hợp lệ',
			reason: 'Đã nhận dạng trực tiếp chuỗi UID số',
			title: '',
			final_url: '',
		};
	}

	let parsedUrl = checked.url;
	let info = extractUidFromUrl(parsedUrl);

	// 1) YOUTUBE — fast & rock-solid official oEmbed verification
	if (info.platform === 'YouTube' && ['Video YouTube', 'YouTube Shorts', 'Video / Live YT'].includes(info.kind)) {
		const oembed = await safeFetch(
			`https://www.youtube.com/oembed?url=${encodeURIComponent(parsedUrl.href)}&format=json`,
			{ timeoutMs: 6000 },
		);
		if (oembed.ok && oembed.status === 200) {
			let title = '';
			let author = '';
			try {
				const j = JSON.parse(oembed.text);
				title = String(j.title || '').slice(0, 80);
				author = String(j.author_name || '');
			} catch {
				// ignore
			}
			return {
				input,
				platform: 'YouTube',
				kind: info.kind,
				uid: info.uid,
				secondary_id: author,
				status: 'public',
				status_label: 'Công khai',
				reason: author ? `Công khai · Kênh ${author}` : 'Video công khai, sẵn sàng chạy',
				title,
				final_url: parsedUrl.href,
			};
		}
		if (oembed.ok && (oembed.status === 401 || oembed.status === 403)) {
			return {
				input,
				platform: 'YouTube',
				kind: info.kind,
				uid: info.uid,
				secondary_id: '',
				status: 'private',
				status_label: 'Không công khai',
				reason: 'Video đang để chế độ riêng tư hoặc bị hạn chế nhúng/hiển thị',
				title: '',
				final_url: parsedUrl.href,
			};
		}
		if (oembed.ok && oembed.status === 404) {
			return {
				input,
				platform: 'YouTube',
				kind: info.kind,
				uid: info.uid,
				secondary_id: '',
				status: 'error',
				status_label: 'Link lỗi',
				reason: 'Video YouTube không tồn tại hoặc đã bị xóa',
				title: '',
				final_url: parsedUrl.href,
			};
		}
	}

	// 2) TIKTOK — resolve short links first, then verify via TikTok oEmbed
	if (info.platform === 'TikTok') {
		let targetUrl = parsedUrl.href;
		if (info.isShortShare) {
			const redir = await safeFetch(parsedUrl.href, { timeoutMs: 7000 });
			if (!redir.ok) {
				return {
					input,
					platform: 'TikTok',
					kind: info.kind,
					uid: '',
					secondary_id: '',
					status: 'error',
					status_label: 'Link lỗi',
					reason: redir.error || 'Không mở được link rút gọn TikTok',
					title: '',
					final_url: '',
				};
			}
			try {
				parsedUrl = new URL(redir.finalUrl);
				targetUrl = parsedUrl.href;
				info = extractUidFromUrl(parsedUrl);
			} catch {
				// ignore
			}
		}

		if (info.kind === 'Video TikTok' || info.kind === 'Bài viết Ảnh') {
			const oembed = await safeFetch(
				`https://www.tiktok.com/oembed?url=${encodeURIComponent(targetUrl)}`,
				{ timeoutMs: 6500 },
			);
			if (oembed.ok && oembed.status === 200) {
				try {
					const j = JSON.parse(oembed.text);
					if (j && (j.title || j.author_name || j.embed_product_id)) {
						return {
							input,
							platform: 'TikTok',
							kind: info.kind,
							uid: String(j.embed_product_id || info.uid),
							secondary_id: j.author_unique_id ? `@${j.author_unique_id}` : info.secondaryId,
							status: 'public',
							status_label: 'Công khai',
							reason: j.author_name
								? `Công khai · ${j.author_name}`
								: 'Video TikTok công khai',
							title: String(j.title || '').slice(0, 80),
							final_url: targetUrl,
						};
					}
				} catch {
					// fall through
				}
			}
			if (oembed.ok && oembed.status >= 400) {
				return {
					input,
					platform: 'TikTok',
					kind: info.kind,
					uid: info.uid,
					secondary_id: info.secondaryId,
					status: 'private',
					status_label: 'Riêng tư / Đã xóa',
					reason: 'Video TikTok không công khai, đang để riêng tư hoặc đã bị gỡ',
					title: '',
					final_url: targetUrl,
				};
			}
		}
	}

	// 3) X / TWITTER — official oEmbed check for tweets
	if (info.platform === 'X / Twitter' && info.kind === 'Bài viết X') {
		const oembed = await safeFetch(
			`https://publish.twitter.com/oembed?url=${encodeURIComponent(parsedUrl.href)}`,
			{ timeoutMs: 6500 },
		);
		if (oembed.ok && oembed.status === 200) {
			let author = info.secondaryId;
			try {
				const j = JSON.parse(oembed.text);
				if (j.author_name) author = j.author_name;
			} catch {
				// ignore
			}
			return {
				input,
				platform: 'X / Twitter',
				kind: info.kind,
				uid: info.uid,
				secondary_id: author,
				status: 'public',
				status_label: 'Công khai',
				reason: `Bài viết X công khai (${author})`,
				title: '',
				final_url: parsedUrl.href,
			};
		}
		if (oembed.ok && (oembed.status === 401 || oembed.status === 403)) {
			return {
				input,
				platform: 'X / Twitter',
				kind: info.kind,
				uid: info.uid,
				secondary_id: info.secondaryId,
				status: 'private',
				status_label: 'Riêng tư',
				reason: 'Tài khoản X đang khóa bảo vệ (Protected) nên không công khai',
				title: '',
				final_url: parsedUrl.href,
			};
		}
		if (oembed.ok && oembed.status === 404) {
			return {
				input,
				platform: 'X / Twitter',
				kind: info.kind,
				uid: info.uid,
				secondary_id: info.secondaryId,
				status: 'error',
				status_label: 'Link lỗi',
				reason: 'Bài viết X không tồn tại hoặc đã bị xóa',
				title: '',
				final_url: parsedUrl.href,
			};
		}
	}

	// 4) TELEGRAM — check public preview page t.me/s/...
	if (info.platform === 'Telegram') {
		const checkUrl = parsedUrl.href.includes('/s/')
			? parsedUrl.href
			: parsedUrl.href.replace(/^(https?:\/\/(?:t\.me|telegram\.me))\//i, '$1/s/');
		const res = await safeFetch(checkUrl, { timeoutMs: 6500 });
		if (!res.ok) {
			return {
				input,
				platform: 'Telegram',
				kind: info.kind,
				uid: info.uid,
				secondary_id: info.secondaryId,
				status: 'error',
				status_label: 'Link lỗi',
				reason: res.error,
				title: '',
				final_url: parsedUrl.href,
			};
		}
		const html = res.text || '';
		const ogTitle = extractMetaTag(html, 'og:title');
		if (html.includes('tgme_widget_message_error') || html.includes('Post not found')) {
			return {
				input,
				platform: 'Telegram',
				kind: info.kind,
				uid: info.uid,
				secondary_id: info.secondaryId,
				status: 'error',
				status_label: 'Link lỗi',
				reason: 'Bài viết Telegram không tồn tại hoặc đã bị xóa',
				title: '',
				final_url: parsedUrl.href,
			};
		}
		if (
			html.includes('If you have <strong>Telegram</strong>, you can contact') &&
			!html.includes('tgme_widget_message_wrap') &&
			!html.includes('tgme_channel_info')
		) {
			return {
				input,
				platform: 'Telegram',
				kind: info.kind,
				uid: info.uid,
				secondary_id: info.secondaryId,
				status: 'private',
				status_label: 'Không công khai',
				reason: 'Kênh/nhóm Telegram đang để riêng tư hoặc không hỗ trợ xem công khai',
				title: ogTitle,
				final_url: parsedUrl.href,
			};
		}
		return {
			input,
			platform: 'Telegram',
			kind: info.kind,
			uid: info.uid,
			secondary_id: info.secondaryId,
			status: 'public',
			status_label: 'Công khai',
			reason: ogTitle ? `Công khai · ${ogTitle}` : 'Liên kết Telegram công khai',
			title: ogTitle,
			final_url: parsedUrl.href,
		};
	}

	// 5) FACEBOOK, INSTAGRAM, THREADS, SHOPEE & GENERAL URLs — live HTTP + OG/HTML inspection
	const res = await safeFetch(parsedUrl.href, { timeoutMs: 7500 });
	if (!res.ok) {
		return {
			input,
			platform: info.platform,
			kind: info.kind,
			uid: info.uid,
			secondary_id: info.secondaryId,
			status: 'error',
			status_label: 'Link lỗi',
			reason: res.error || 'Không kết nối được tới đường dẫn',
			title: '',
			final_url: '',
		};
	}

	// Re-parse final redirected URL (resolves /share/p/..., fb.watch/..., shorteners!)
	try {
		const finalUrlObj = new URL(res.finalUrl);
		const finalInfo = extractUidFromUrl(finalUrlObj);
		if (finalInfo.uid && (info.isShortShare || !info.uid || finalInfo.platform === info.platform)) {
			parsedUrl = finalUrlObj;
			info = finalInfo;
		}
	} catch {
		// ignore
	}

	const html = res.text || '';
	const lowHtml = html.toLowerCase();
	const ogUrl = extractMetaTag(html, 'og:url');
	const ogTitle = extractMetaTag(html, 'og:title');
	const pageTitle = extractTitleTag(html);
	const cleanTitle = (ogTitle || pageTitle || '').slice(0, 90);

	// Check og:url for canonical post/video ID if needed
	if (ogUrl && /^https?:\/\//i.test(ogUrl)) {
		try {
			const ogParsed = new URL(ogUrl);
			const ogInfo = extractUidFromUrl(ogParsed);
			if (ogInfo.uid && (info.isShortShare || !info.uid || /^\d+$/.test(ogInfo.uid))) {
				info = { ...info, ...ogInfo };
			}
		} catch {
			// ignore
		}
	}

	// Facebook HTML deep numeric ID extraction (pfbid / share / username -> numeric post/user ID)
	if (info.platform === 'Facebook' && html) {
		const isProfile = info.kind.includes('Profile') || info.kind.includes('Fanpage');
		if (!isProfile) {
			const postNumMatch =
				html.match(/"top_level_post_id":"(\d{8,})"/) ||
				html.match(/"post_id":"(\d{8,})"/) ||
				html.match(/"mf_story_key":"(\d{8,})"/) ||
				html.match(/story_fbid=(\d{8,})/) ||
				html.match(/"video_id":"(\d{8,})"/) ||
				html.match(/"photo_id":"(\d{8,})"/);
			if (postNumMatch) {
				if (info.uid && info.uid !== postNumMatch[1] && !info.secondaryId) {
					info.secondaryId = info.uid;
				}
				info.uid = postNumMatch[1];
			}
		} else if (!/^\d{6,}$/.test(info.uid)) {
			const profNumMatch =
				html.match(/fb:\/\/(?:profile|page|group)\/(\d{6,})/i) ||
				html.match(/"userID":"(\d{6,})"/) ||
				html.match(/"pageID":"(\d{6,})"/) ||
				html.match(/"entity_id":"(\d{6,})"/) ||
				html.match(/"delegate_page_id":"(\d{6,})"/);
			if (profNumMatch) {
				info.secondaryId = info.uid;
				info.uid = profNumMatch[1];
			}
		}
	}

	// HTTP Error Codes
	if (res.status === 404 || res.status === 410) {
		return {
			input,
			platform: info.platform,
			kind: info.kind,
			uid: info.uid,
			secondary_id: info.secondaryId,
			status: 'error',
			status_label: 'Link lỗi (404)',
			reason: 'Bài viết hoặc trang không tồn tại / đã bị xóa',
			title: '',
			final_url: res.finalUrl,
		};
	}

	if (res.status >= 500) {
		return {
			input,
			platform: info.platform,
			kind: info.kind,
			uid: info.uid,
			secondary_id: info.secondaryId,
			status: 'error',
			status_label: `Lỗi máy chủ (${res.status})`,
			reason: 'Nền tảng đích đang phản hồi lỗi, vui lòng kiểm tra lại link',
			title: '',
			final_url: res.finalUrl,
		};
	}

	// Platform-specific privacy / unavailable detection
	const finalLow = String(res.finalUrl || '').toLowerCase();
	const loginRedirected =
		finalLow.includes('/login') ||
		finalLow.includes('/accounts/login') ||
		finalLow.includes('/checkpoint');

	const notFoundSignals = [
		"this content isn't available",
		'nội dung này hiện không hiển thị',
		'page not found',
		'không tìm thấy trang',
		'sorry, this page isn\'t available',
		'rất tiếc, trang này hiện không khả dụng',
		'the link you followed may be broken',
		'liên kết bạn truy cập có thể bị hỏng',
	];
	const privateSignals = [
		'you must log in to continue',
		'bạn phải đăng nhập để tiếp tục',
		'this account is private',
		'tài khoản này ở chế độ riêng tư',
		'private group',
		'nhóm riêng tư',
		'log in or sign up to view',
		'đăng nhập hoặc đăng ký để xem',
	];

	if (notFoundSignals.some((sig) => lowHtml.includes(sig))) {
		return {
			input,
			platform: info.platform,
			kind: info.kind,
			uid: info.uid,
			secondary_id: info.secondaryId,
			status: 'private',
			status_label: 'Không công khai / Đã xóa',
			reason:
				'Nội dung không khả dụng ở chế độ công khai (đã bị xóa, đặt bạn bè/riêng tư hoặc thuộc nhóm kín)',
			title: '',
			final_url: res.finalUrl,
		};
	}

	if (
		res.status === 401 ||
		res.status === 403 ||
		(loginRedirected && !ogTitle) ||
		(privateSignals.some((sig) => lowHtml.includes(sig)) && !ogTitle)
	) {
		return {
			input,
			platform: info.platform,
			kind: info.kind,
			uid: info.uid,
			secondary_id: info.secondaryId,
			status: 'private',
			status_label: 'Chưa công khai',
			reason:
				'Bài viết/Trang đang bật chế độ riêng tư, giới hạn độ tuổi/quốc gia hoặc yêu cầu đăng nhập để xem',
			title: '',
			final_url: res.finalUrl,
		};
	}

	if (!info.uid) {
		return {
			input,
			platform: info.platform,
			kind: info.kind,
			uid: '',
			secondary_id: '',
			status: 'error',
			status_label: 'Không lấy được UID',
			reason: 'Không tìm thấy mã UID bài viết hoặc tài khoản trong đường dẫn này',
			title: cleanTitle,
			final_url: res.finalUrl,
		};
	}

	const isLoginGenericTitle = /^(log in|đăng nhập|facebook|instagram|threads)$/i.test(
		cleanTitle.trim(),
	);
	if (
		(info.platform === 'Facebook' ||
			info.platform === 'Instagram' ||
			info.platform === 'Threads') &&
		(!ogTitle || isLoginGenericTitle)
	) {
		return {
			input,
			platform: info.platform,
			kind: info.kind,
			uid: info.uid,
			secondary_id: info.secondaryId,
			status: 'private',
			status_label: 'Chưa công khai / Đã xóa',
			reason:
				info.platform === 'Instagram'
					? 'Bài viết/Tài khoản Instagram không hiển thị công khai (đang để riêng tư hoặc link không tồn tại)'
					: 'Đã tách được UID nhưng bài viết không mở được ở chế độ công khai (riêng tư, nhóm kín hoặc đã xóa)',
			title: '',
			final_url: res.finalUrl,
		};
	}

	return {
		input,
		platform: info.platform,
		kind: info.kind,
		uid: info.uid,
		secondary_id: info.secondaryId,
		status: 'public',
		status_label: 'Công khai',
		reason: cleanTitle && !isLoginGenericTitle
			? `Công khai · ${cleanTitle}`
			: 'Đường dẫn truy cập công khai bình thường',
		title: isLoginGenericTitle ? '' : cleanTitle,
		final_url: res.finalUrl,
	};
}

async function resolveBatchLinks(rawLinks) {
	const list = (Array.isArray(rawLinks) ? rawLinks : [])
		.map((x) => String(x || '').trim())
		.filter(Boolean)
		.slice(0, 25);

	const results = new Array(list.length);
	const concurrency = 5;
	let cursor = 0;

	async function worker() {
		while (cursor < list.length) {
			const idx = cursor;
			cursor += 1;
			results[idx] = await resolveSingleLink(list[idx]);
		}
	}

	const workers = Array.from({ length: Math.min(concurrency, list.length) }, () => worker());
	await Promise.all(workers);

	const summary = {
		total: results.length,
		public: results.filter((r) => r.status === 'public').length,
		private: results.filter((r) => r.status === 'private').length,
		error: results.filter((r) => r.status === 'error').length,
	};

	return { results, summary };
}

module.exports = {
	resolveSingleLink,
	resolveBatchLinks,
};
