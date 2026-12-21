import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import classNames from 'classnames';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../layout/SubHeader/SubHeader';
import Page from '../../layout/Page/Page';
import Card, {
	CardBody,
	CardHeader,
	CardLabel,
	CardSubTitle,
	CardTitle,
} from '../../components/bootstrap/Card';
import Button from '../../components/bootstrap/Button';
import Icon from '../../components/icon/Icon';
import Input from '../../components/bootstrap/forms/Input';
import Spinner from '../../components/bootstrap/Spinner';
import showNotification from '../../components/extras/showNotification';
import AuthContext from '../../contexts/authContext';
import useDarkMode from '../../hooks/useDarkMode';
import {
	apiRequest,
	copyTextToClipboard,
	downloadTextFile,
	formatDateTime,
	formatVnd,
	IAffiliateLevel,
	IAffiliateSummary,
	IChildPanelRequest,
	ISmmUser,
} from '../../services/api';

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

const DEFAULT_AFFILIATE_LEVELS: IAffiliateLevel[] = [
	{
		level: 1,
		key: 'starter',
		name: 'Khởi đầu',
		percent: 3,
		min_active_refs: 0,
		min_f1_deposited: 0,
		badge_color: 'secondary',
	},
	{
		level: 2,
		key: 'connector',
		name: 'Kết nối',
		percent: 5,
		min_active_refs: 3,
		min_f1_deposited: 2000000,
		badge_color: 'info',
	},
	{
		level: 3,
		key: 'partner',
		name: 'Cộng tác',
		percent: 7,
		min_active_refs: 10,
		min_f1_deposited: 10000000,
		badge_color: 'primary',
	},
	{
		level: 4,
		key: 'ambassador',
		name: 'Đại sứ',
		percent: 9,
		min_active_refs: 25,
		min_f1_deposited: 35000000,
		badge_color: 'warning',
	},
	{
		level: 5,
		key: 'diamond',
		name: 'Kim Cương',
		percent: 12,
		min_active_refs: 60,
		min_f1_deposited: 100000000,
		badge_color: 'danger',
	},
];

interface ITotpResult {
	label: string;
	secret: string;
	code: string;
}

type TMmoTool = '2fa' | 'split' | 'uid' | 'password' | 'textclean' | 'qr';
type TApiLang = 'curl' | 'node' | 'python' | 'php';
type TApiAction = 'add' | 'buy_resource' | 'services' | 'balance';

const ToolsAndAffiliatePage = () => {
	const { currentUser, setCurrentUser, refreshUser } = useContext(AuthContext);
	const { darkModeStatus } = useDarkMode();

	const [activeTab, setActiveTab] = useState<'affiliate' | 'tools' | 'childpanel' | 'api'>(
		'affiliate',
	);
	const [affiliate, setAffiliate] = useState<IAffiliateSummary | null>(null);
	const [loadingAff, setLoadingAff] = useState<boolean>(true);

	// Affiliate earnings simulator
	const [simRefs, setSimRefs] = useState<number>(15);
	const [simAvgDeposit, setSimAvgDeposit] = useState<number>(1000000);

	// Child Panel (White-Label Reseller) state
	const [childPanels, setChildPanels] = useState<IChildPanelRequest[]>([]);
	const [cpPrice, setCpPrice] = useState<number>(299000);
	const [cpNameservers, setCpNameservers] = useState<string[]>([
		'ns1.s88cloud.vn',
		'ns2.s88cloud.vn',
	]);
	const [cpDomain, setCpDomain] = useState<string>('');
	const [cpBrand, setCpBrand] = useState<string>('');
	const [cpAdminUser, setCpAdminUser] = useState<string>('admin');
	const [cpCurrency, setCpCurrency] = useState<'VND' | 'USD'>('VND');
	const [submittingCp, setSubmittingCp] = useState<boolean>(false);
	const [roiRevenue, setRoiRevenue] = useState<number>(30000000);
	const [roiMargin, setRoiMargin] = useState<number>(25);

	// MMO Tools sub-tab
	const [activeMmoTool, setActiveMmoTool] = useState<TMmoTool>('2fa');

	// Tool 1: 2FA Authenticator
	const [totpInput, setTotpInput] = useState<string>('JBSWY3DPEHPK3PXP');
	const [totpResults, setTotpResults] = useState<ITotpResult[]>([]);
	const [secondsLeft, setSecondsLeft] = useState<number>(
		() => 30 - (Math.floor(Date.now() / 1000) % 30),
	);

	// Tool 2: Resource Format Splitter
	const [splitRaw, setSplitRaw] = useState<string>(
		'100088991122334|S88Pass@123|JBSWY3DPEHPK3PXP|user1@s88.vn\n100088991122335|S88Pass@456|KRSXG5CTMVRXEZLU|user2@s88.vn',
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

	// Tool 5: Text Cleaner / Deduplicator / Prefix-Suffix
	const [cleanInput, setCleanInput] = useState<string>(
		'Dịch vụ tăng tương tác uy tín\nDịch vụ tăng tương tác uy tín\nGiao hàng tự động 24/7\n\nHỗ trợ nhanh chóng',
	);
	const [cleanDedupe, setCleanDedupe] = useState<boolean>(true);
	const [cleanSort, setCleanSort] = useState<boolean>(false);
	const [cleanPrefix, setCleanPrefix] = useState<string>('');
	const [cleanSuffix, setCleanSuffix] = useState<string>('');

	// Tool 6: Free QR Code Generator
	const [qrText, setQrText] = useState<string>(() => window.location.origin);
	const [qrSize, setQrSize] = useState<number>(240);

	// Tab 4: API V2 Developer Hub
	const [showApiKey, setShowApiKey] = useState<boolean>(false);
	const [regenApiLoading, setRegenApiLoading] = useState<boolean>(false);
	const [apiLang, setApiLang] = useState<TApiLang>('curl');
	const [apiAction, setApiAction] = useState<TApiAction>('add');
	const [apiTestLoading, setApiTestLoading] = useState<boolean>(false);
	const [apiTestOutput, setApiTestOutput] = useState<string>('');

	const loadAffiliate = useCallback(async () => {
		setLoadingAff(true);
		try {
			const [res, cpRes] = await Promise.all([
				apiRequest<{ affiliate: IAffiliateSummary }>('/api/marketing/affiliate'),
				apiRequest<{
					config: { monthly_price: number; nameservers: string[] };
					panels: IChildPanelRequest[];
				}>('/api/growth/child-panels'),
			]);
			setAffiliate(res.affiliate);
			setChildPanels(cpRes.panels || []);
			if (cpRes.config) {
				setCpPrice(cpRes.config.monthly_price || 299000);
				setCpNameservers(
					cpRes.config.nameservers || ['ns1.s88cloud.vn', 'ns2.s88cloud.vn'],
				);
			}
		} catch (err: any) {
			showNotification('Lỗi tải dữ liệu', err.message, 'danger');
		} finally {
			setLoadingAff(false);
		}
	}, []);

	useEffect(() => {
		loadAffiliate();
	}, [loadAffiliate]);

	const handleSubmitChildPanel = async (e: React.FormEvent) => {
		e.preventDefault();
		setSubmittingCp(true);
		try {
			const res = await apiRequest<{
				panel: IChildPanelRequest;
				user: ISmmUser;
				message: string;
			}>('/api/growth/child-panels', {
				method: 'POST',
				body: {
					domain: cpDomain.trim(),
					brand_name: cpBrand.trim(),
					admin_username: cpAdminUser.trim() || 'admin',
					currency: cpCurrency,
				},
			});
			if (res.user) setCurrentUser(res.user);
			showNotification('Đăng ký Web Con thành công', res.message, 'success');
			setCpDomain('');
			setCpBrand('');
			await loadAffiliate();
		} catch (err: any) {
			showNotification('Không thể đăng ký Web Con', err.message, 'danger');
		} finally {
			setSubmittingCp(false);
		}
	};

	// Refresh 2FA TOTP codes every second when Tools tab is visible
	useEffect(() => {
		if (activeTab !== 'tools' || activeMmoTool !== '2fa') return undefined;
		let cancelled = false;
		const computeAll = async () => {
			const rem = 30 - (Math.floor(Date.now() / 1000) % 30);
			if (!cancelled) setSecondsLeft(rem);

			const lines = totpInput
				.split('\n')
				.map((l) => l.trim())
				.filter(Boolean)
				.slice(0, 30);

			const computed: ITotpResult[] = [];
			for (let i = 0; i < lines.length; i += 1) {
				const raw = lines[i];
				const secret = extractBase32Secret(raw);
				const label = raw.includes('|') ? raw.split('|')[0].trim() : `Key #${i + 1}`;
				if (secret.length >= 8) {
					// eslint-disable-next-line no-await-in-loop
					const code = await generateTotpCode(secret);
					computed.push({ label, secret, code });
				}
			}
			if (!cancelled) setTotpResults(computed);
		};

		computeAll();
		const timer = setInterval(computeAll, 1000);
		return () => {
			cancelled = true;
			clearInterval(timer);
		};
	}, [totpInput, activeTab, activeMmoTool]);

	const splitOutput = useMemo(() => {
		const colIndices = splitCols
			.split(',')
			.map((c) => Number(c.trim()) - 1)
			.filter((idx) => Number.isInteger(idx) && idx >= 0);

		const lines = splitRaw
			.split('\n')
			.map((l) => l.trim())
			.filter(Boolean);

		const delim = splitDelim === '\\t' ? '\t' : splitDelim;
		const joiner = splitJoinDelim === '\\t' ? '\t' : splitJoinDelim;

		const mapped = lines
			.map((line) => {
				const parts = line.split(delim).map((p) => p.trim());
				if (colIndices.length === 0) return line;
				return colIndices.map((idx) => parts[idx] || '').join(joiner);
			})
			.filter((l) => l.replace(/[|:;\s]/g, '').length > 0);

		return splitDedupe ? Array.from(new Set(mapped)) : mapped;
	}, [splitRaw, splitDelim, splitCols, splitJoinDelim, splitDedupe]);

	const extractedLinks = useMemo(() => {
		return linkRaw
			.split('\n')
			.map(extractSocialIdentifier)
			.filter((item): item is { platform: string; value: string } => Boolean(item));
	}, [linkRaw]);

	const generatedPasswords = useMemo(() => {
		void pwSeed;
		return buildRandomPasswords(
			Math.max(1, Math.min(100, pwCount)),
			Math.max(6, Math.min(48, pwLength)),
			{ upper: pwUpper, lower: pwLower, digits: pwDigits, symbols: pwSymbols },
		);
	}, [pwCount, pwLength, pwUpper, pwLower, pwDigits, pwSymbols, pwSeed]);

	const cleanedLines = useMemo(() => {
		let list = cleanInput
			.split('\n')
			.map((l) => l.trim())
			.filter(Boolean);
		if (cleanDedupe) list = Array.from(new Set(list));
		if (cleanSort) list = [...list].sort((a, b) => a.localeCompare(b, 'vi'));
		if (cleanPrefix || cleanSuffix) {
			list = list.map((l) => `${cleanPrefix}${l}${cleanSuffix}`);
		}
		return list;
	}, [cleanInput, cleanDedupe, cleanSort, cleanPrefix, cleanSuffix]);

	const affLevels = affiliate?.levels?.length ? affiliate.levels : DEFAULT_AFFILIATE_LEVELS;
	const currentAffLevel = affiliate?.current_level || affLevels[0];
	const nextAffLevel = affiliate?.next_level || null;
	const activeRefs = Number(affiliate?.active_referred_count || 0);
	const totalF1Dep = Number(affiliate?.total_f1_deposited || 0);

	const levelProgressPct = useMemo(() => {
		if (!nextAffLevel) return 100;
		const refPct =
			nextAffLevel.min_active_refs > 0
				? (activeRefs / nextAffLevel.min_active_refs) * 100
				: 0;
		const volPct =
			nextAffLevel.min_f1_deposited > 0
				? (totalF1Dep / nextAffLevel.min_f1_deposited) * 100
				: 0;
		return Math.min(100, Math.max(4, Math.round(Math.max(refPct, volPct))));
	}, [nextAffLevel, activeRefs, totalF1Dep]);

	// Earnings simulator computation
	const simResult = useMemo(() => {
		const monthlyVol = simRefs * simAvgDeposit;
		let matched = affLevels[0];
		affLevels.forEach((lv) => {
			if (
				lv.level === 1 ||
				simRefs >= lv.min_active_refs ||
				monthlyVol >= lv.min_f1_deposited
			) {
				matched = lv;
			}
		});
		const monthlyIncome = Math.round((monthlyVol * matched.percent) / 100);
		return { level: matched, monthlyVol, monthlyIncome };
	}, [affLevels, simRefs, simAvgDeposit]);

	// Child Panel ROI computation
	const roiProfit = useMemo(() => {
		const gross = Math.round((roiRevenue * roiMargin) / 100);
		const net = Math.max(0, gross - cpPrice);
		return { gross, net };
	}, [roiRevenue, roiMargin, cpPrice]);

	const referralLink = affiliate
		? `${window.location.origin}/register?ref=${encodeURIComponent(affiliate.referral_code)}`
		: '';

	const shareCaption = `Mình đang dùng hệ thống S88 Social Media — dịch vụ Facebook, TikTok, Instagram, YouTube & Kho Tài Nguyên giao tự động 24/7, giá cực tốt. Đăng ký miễn phí tại đây: ${referralLink}`;

	const apiEndpoint = `${window.location.origin}/api/v2`;
	const displayKey = showApiKey ? currentUser?.api_key || 'YOUR_S88_API_KEY' : 'YOUR_S88_API_KEY';

	const apiPayloadObj = useMemo(() => {
		if (apiAction === 'balance') return { key: displayKey, action: 'balance' };
		if (apiAction === 'services') return { key: displayKey, action: 'services' };
		if (apiAction === 'buy_resource') {
			return { key: displayKey, action: 'buy_resource', product_id: 1, quantity: 2 };
		}
		return {
			key: displayKey,
			action: 'add',
			service: 68,
			link: `${window.location.origin}/post/demo`,
			quantity: 1000,
		};
	}, [apiAction, displayKey]);

	const apiCodeSnippet = useMemo(() => {
		const jsonCompact = JSON.stringify(apiPayloadObj);
		const jsonPretty = JSON.stringify(apiPayloadObj, null, 2);
		if (apiLang === 'curl') {
			return `curl -X POST "${apiEndpoint}" \\\n  -H "Content-Type: application/json" \\\n  -d '${jsonCompact}'`;
		}
		if (apiLang === 'node') {
			return `const res = await fetch("${apiEndpoint}", {\n  method: "POST",\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify(${jsonPretty}),\n});\nconst data = await res.json();\nconsole.log(data);`;
		}
		if (apiLang === 'python') {
			return `import requests\n\nres = requests.post(\n    "${apiEndpoint}",\n    json=${jsonPretty}\n)\nprint(res.json())`;
		}
		return `<?php\n$ch = curl_init("${apiEndpoint}");\ncurl_setopt($ch, CURLOPT_POST, true);\ncurl_setopt($ch, CURLOPT_RETURNTRANSFER, true);\ncurl_setopt($ch, CURLOPT_HTTPHEADER, ["Content-Type: application/json"]);\ncurl_setopt($ch, CURLOPT_POSTFIELDS, '${jsonCompact}');\n$response = curl_exec($ch);\ncurl_close($ch);\necho $response;`;
	}, [apiEndpoint, apiLang, apiPayloadObj]);

	const handleRegenApiKey = async () => {
		setRegenApiLoading(true);
		try {
			await apiRequest<{ api_key: string }>('/api/auth/regenerate-api-key', {
				method: 'POST',
			});
			await refreshUser();
			showNotification('Đã đổi API Key mới', 'Key cũ đã bị vô hiệu hóa.', 'success');
		} catch (err: any) {
			showNotification('Lỗi đổi Key', err.message, 'danger');
		} finally {
			setRegenApiLoading(false);
		}
	};

	const handleRunApiTest = async (action: 'balance' | 'services' | 'resource_products') => {
		setApiTestLoading(true);
		try {
			const res = await fetch('/api/v2', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ key: currentUser?.api_key || '', action }),
			});
			const data = await res.json();
			const preview = Array.isArray(data) ? data.slice(0, 3) : data;
			setApiTestOutput(
				JSON.stringify(preview, null, 2) +
					(Array.isArray(data) && data.length > 3
						? `\n// ... còn ${data.length - 3} mục khác`
						: ''),
			);
		} catch (err: any) {
			setApiTestOutput(`Error: ${err.message}`);
		} finally {
			setApiTestLoading(false);
		}
	};

	const handleCopy = async (label: string, text: string) => {
		if (!text) return;
		await copyTextToClipboard(text);
		showNotification('Đã sao chép', label, 'info');
	};

	const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=${qrSize}x${qrSize}&margin=10&data=${encodeURIComponent(
		qrText.trim() || window.location.origin,
	)}`;

	return (
		<PageWrapper title='Tiện ích & Đại lý S88'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='CardGiftcard' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Tiện ích &amp; Đại lý S88</div>
						<div className='small text-muted'>
							Hoa hồng cấp bậc, công cụ MMO miễn phí, thuê Web Con &amp; API V2
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<div className='s88-hub-bar'>
						<button
							type='button'
							className={`s88-hub-tab ${
								activeTab === 'affiliate' ? 'is-active' : ''
							}`}
							onClick={() => setActiveTab('affiliate')}>
							<Icon icon='Share' size='sm' />
							<span>Hoa hồng Level</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'tools' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('tools')}>
							<Icon icon='Build' size='sm' />
							<span>Công cụ MMO</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${
								activeTab === 'childpanel' ? 'is-active' : ''
							}`}
							onClick={() => setActiveTab('childpanel')}>
							<Icon icon='Public' size='sm' />
							<span>Thuê Web Con</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'api' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('api')}>
							<Icon icon='Code' size='sm' />
							<span>API V2</span>
						</button>
					</div>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				{/* ==================== TAB 1: 5-LEVEL AFFILIATE PARTNER ==================== */}
				{activeTab === 'affiliate' &&
					(loadingAff ? (
						<div className='text-center py-5'>
							<Spinner color='primary' size='3rem' />
						</div>
					) : (
						<>
							{/* Partner Hero Card */}
							<Card className='mb-4 s88-profile-hero-card'>
								<CardBody className='p-4'>
									<div className='row g-4 align-items-center'>
										<div className='col-lg-7'>
											<div className='d-flex flex-wrap align-items-center gap-2 mb-2'>
												<span className='badge bg-dark text-white px-3 py-2 rounded-pill'>
													Level {currentAffLevel.level} •{' '}
													{currentAffLevel.name}
												</span>
												<span className='badge bg-l10-success text-success px-3 py-2 rounded-pill fw-bold'>
													Đang hưởng {currentAffLevel.percent}% trọn đời
												</span>
											</div>
											<h3 className='fw-bold mb-2'>
												Mời bạn bè lên cấp — Nhận tới{' '}
												<span className='text-primary'>
													{affiliate?.max_commission_percent || 12}% hoa
													hồng
												</span>
											</h3>
											<p className='text-muted small mb-3'>
												Mỗi khi bạn bè đăng ký qua link của bạn và nạp tiền,
												hoa hồng cộng thẳng vào ví chính. Càng nhiều F1 nạp,
												cấp đối tác tự động tăng vĩnh viễn.
											</p>

											{affiliate && !affiliate.enabled && (
												<div className='alert alert-warning small py-2 mb-3'>
													Chương trình hoa hồng hiện đang tạm tắt bởi quản
													trị viên.
												</div>
											)}

											<label
												htmlFor='aff-ref-link'
												className='form-label s88-field-label'>
												<span>Link giới thiệu riêng của bạn</span>
											</label>
											<div className='d-flex gap-2 flex-wrap'>
												<Input
													id='aff-ref-link'
													className='flex-grow-1 font-monospace'
													value={referralLink}
													readOnly
												/>
												<Button
													color='primary'
													icon='ContentCopy'
													className='fw-bold px-3'
													onClick={() =>
														handleCopy(
															'Đã sao chép link giới thiệu',
															referralLink,
														)
													}>
													Copy Link
												</Button>
												<Button
													color='dark'
													isOutline={!darkModeStatus}
													icon='Share'
													className='fw-semibold'
													onClick={() =>
														handleCopy(
															'Đã sao chép mẫu bài đăng chia sẻ',
															shareCaption,
														)
													}>
													Copy mẫu bài đăng
												</Button>
											</div>
										</div>

										<div className='col-lg-5'>
											<div className='row g-3'>
												<div className='col-6'>
													<div className='s88-profile-stat-pill'>
														<div className='s88-profile-stat-label'>
															F1 đã mời / đã nạp
														</div>
														<div className='s88-profile-stat-value text-info'>
															{affiliate?.referred_count || 0}{' '}
															<span className='small text-muted fw-normal'>
																({activeRefs} nạp)
															</span>
														</div>
													</div>
												</div>
												<div className='col-6'>
													<div className='s88-profile-stat-pill'>
														<div className='s88-profile-stat-label'>
															Tổng F1 đã nạp
														</div>
														<div className='s88-profile-stat-value text-primary'>
															{formatVnd(totalF1Dep)}
														</div>
													</div>
												</div>
												<div className='col-12'>
													<div className='s88-profile-stat-pill d-flex justify-content-between align-items-center'>
														<div>
															<div className='s88-profile-stat-label'>
																Tổng hoa hồng đã nhận về ví
															</div>
															<div className='fs-4 fw-bold text-success mt-1'>
																+
																{formatVnd(
																	affiliate?.total_earned || 0,
																)}
															</div>
														</div>
														<Icon
															icon='AccountBalanceWallet'
															size='2x'
															color='success'
														/>
													</div>
												</div>
											</div>
										</div>
									</div>

									{/* Progress to Next Level */}
									<div className='mt-4 pt-3 border-top'>
										<div className='d-flex flex-wrap justify-content-between align-items-center gap-2 small mb-2'>
											<span className='fw-bold'>
												Tiến độ nâng cấp Hoa hồng
											</span>
											<span className='text-muted'>
												{nextAffLevel ? (
													<>
														Đạt{' '}
														<strong className='text-body'>
															{nextAffLevel.min_active_refs} F1 nạp
														</strong>{' '}
														hoặc{' '}
														<strong className='text-body'>
															{formatVnd(
																nextAffLevel.min_f1_deposited,
															)}
														</strong>{' '}
														để mở khóa{' '}
														<strong className='text-primary'>
															Level {nextAffLevel.level} (
															{nextAffLevel.percent}%)
														</strong>
													</>
												) : (
													<strong className='text-success'>
														Bạn đã đạt cấp Kim Cương cao nhất!
													</strong>
												)}
											</span>
										</div>
										<div
											className='progress'
											style={{ height: 8, borderRadius: 999 }}>
											<div
												className='progress-bar bg-primary'
												style={{ width: `${levelProgressPct}%` }}
											/>
										</div>
									</div>
								</CardBody>
							</Card>

							{/* 5-Level Affiliate Ladder */}
							<div className='row row-cols-2 row-cols-md-3 row-cols-xl-5 g-3 mb-4'>
								{affLevels.map((lv) => {
									const isCurrent = lv.level === currentAffLevel.level;
									const isUnlocked = lv.level <= currentAffLevel.level;
									return (
										<div className='col' key={lv.level}>
											<div
												className={classNames('s88-aff-level-card h-100', {
													'is-current': isCurrent,
													'is-unlocked': isUnlocked && !isCurrent,
												})}>
												<div className='d-flex justify-content-between align-items-center mb-2'>
													<span className='badge bg-dark text-white'>
														LV.{lv.level}
													</span>
													{isCurrent ? (
														<span className='badge bg-primary rounded-pill'>
															Hiện tại
														</span>
													) : isUnlocked ? (
														<Icon
															icon='CheckCircle'
															size='sm'
															color='success'
														/>
													) : (
														<Icon icon='Lock' size='sm' color='light' />
													)}
												</div>
												<div className='fw-bold mb-1'>{lv.name}</div>
												<div className='fs-3 fw-bold text-primary mb-2'>
													{lv.percent}%
												</div>
												<div
													className='text-muted'
													style={{ fontSize: '0.75rem' }}>
													{lv.level === 1 ? (
														'Mở sẵn khi đăng ký'
													) : (
														<>
															{lv.min_active_refs} F1 nạp
															<br />
															hoặc {formatVnd(lv.min_f1_deposited)}
														</>
													)}
												</div>
											</div>
										</div>
									);
								})}
							</div>

							{/* Interactive Passive Income Simulator */}
							<Card className='mb-4'>
								<CardHeader borderSize={1}>
									<CardLabel icon='Calculate' iconColor='success'>
										<CardTitle>Ước tính thu nhập thụ động hàng tháng</CardTitle>
										<CardSubTitle>
											Kéo thanh trượt để tính nhanh mức hoa hồng theo cấp bậc
										</CardSubTitle>
									</CardLabel>
								</CardHeader>
								<CardBody>
									<div className='row g-4 align-items-center'>
										<div className='col-lg-7 d-flex flex-column gap-3'>
											<div>
												<div className='d-flex justify-content-between small mb-1'>
													<span className='fw-semibold'>
														Số bạn bè nạp tiền mỗi tháng
													</span>
													<strong className='text-primary'>
														{simRefs} người
													</strong>
												</div>
												<input
													type='range'
													className='form-range'
													min={1}
													max={80}
													step={1}
													value={simRefs}
													onChange={(e) =>
														setSimRefs(Number(e.target.value))
													}
												/>
											</div>
											<div>
												<div className='d-flex justify-content-between small mb-1'>
													<span className='fw-semibold'>
														Mức nạp trung bình / người / tháng
													</span>
													<strong className='text-primary'>
														{formatVnd(simAvgDeposit)}
													</strong>
												</div>
												<input
													type='range'
													className='form-range'
													min={200000}
													max={5000000}
													step={200000}
													value={simAvgDeposit}
													onChange={(e) =>
														setSimAvgDeposit(Number(e.target.value))
													}
												/>
											</div>
										</div>
										<div className='col-lg-5'>
											<div className='s88-sim-result-box'>
												<div className='small text-muted mb-1'>
													Mở khóa{' '}
													<strong className='text-body'>
														Level {simResult.level.level} (
														{simResult.level.name}) •{' '}
														{simResult.level.percent}%
													</strong>
												</div>
												<div className='fs-2 fw-bold text-success mb-1'>
													+{formatVnd(simResult.monthlyIncome)}
													<span className='fs-6 fw-normal text-muted'>
														{' '}
														/ tháng
													</span>
												</div>
												<div className='small text-muted'>
													Tổng doanh số F1:{' '}
													<strong>
														{formatVnd(simResult.monthlyVol)}
													</strong>
												</div>
											</div>
										</div>
									</div>
								</CardBody>
							</Card>

							{/* Referred Friends & Commission History */}
							<div className='row g-4'>
								<div className='col-lg-6'>
									<Card stretch className='mb-0'>
										<CardHeader borderSize={1}>
											<CardLabel icon='People' iconColor='info'>
												<CardTitle>
													Bạn bè đã mời (
													{affiliate?.referred_users.length || 0})
												</CardTitle>
											</CardLabel>
										</CardHeader>
										<CardBody>
											<div className='table-responsive'>
												<table className='table table-modern table-hover align-middle mb-0'>
													<thead>
														<tr>
															<th>Tài khoản</th>
															<th>Tổng nạp</th>
															<th>Ngày tham gia</th>
														</tr>
													</thead>
													<tbody>
														{!affiliate ||
														affiliate.referred_users.length === 0 ? (
															<tr>
																<td
																	colSpan={3}
																	className='text-center py-4 text-muted small'>
																	Chưa có bạn bè đăng ký qua link
																	của bạn.
																</td>
															</tr>
														) : (
															affiliate.referred_users.map((u) => (
																<tr key={u.id}>
																	<td>
																		<div className='fw-bold'>
																			@{u.username}
																		</div>
																		<div className='small text-muted'>
																			{u.full_name}
																		</div>
																	</td>
																	<td className='fw-semibold text-primary'>
																		{formatVnd(
																			u.total_deposited,
																		)}
																	</td>
																	<td className='small text-muted'>
																		{formatDateTime(
																			u.created_at,
																		)}
																	</td>
																</tr>
															))
														)}
													</tbody>
												</table>
											</div>
										</CardBody>
									</Card>
								</div>

								<div className='col-lg-6'>
									<Card stretch className='mb-0'>
										<CardHeader borderSize={1}>
											<CardLabel icon='Payments' iconColor='success'>
												<CardTitle>
													Lịch sử hoa hồng (
													{affiliate?.commissions.length || 0})
												</CardTitle>
											</CardLabel>
										</CardHeader>
										<CardBody>
											<div className='table-responsive'>
												<table className='table table-modern table-hover align-middle mb-0'>
													<thead>
														<tr>
															<th>Thành viên</th>
															<th>Nạp</th>
															<th>Hoa hồng</th>
															<th>Thời gian</th>
														</tr>
													</thead>
													<tbody>
														{!affiliate ||
														affiliate.commissions.length === 0 ? (
															<tr>
																<td
																	colSpan={4}
																	className='text-center py-4 text-muted small'>
																	Chưa có giao dịch hoa hồng.
																</td>
															</tr>
														) : (
															affiliate.commissions.map((c) => (
																<tr key={c.id}>
																	<td className='fw-semibold'>
																		@{c.referred_username}
																	</td>
																	<td className='small text-muted'>
																		{formatVnd(
																			c.deposit_amount,
																		)}
																	</td>
																	<td className='fw-bold text-success'>
																		+
																		{formatVnd(
																			c.commission_amount,
																		)}{' '}
																		<span className='badge bg-l10-success text-success'>
																			{c.commission_percent}%
																		</span>
																	</td>
																	<td className='small text-muted'>
																		{formatDateTime(
																			c.created_at,
																		)}
																	</td>
																</tr>
															))
														)}
													</tbody>
												</table>
											</div>
										</CardBody>
									</Card>
								</div>
							</div>
						</>
					))}

				{/* ==================== TAB 2: 6 FREE MMO TOOLS HUB (SEO MAGNET) ==================== */}
				{activeTab === 'tools' && (
					<>
						<Card className='mb-4'>
							<CardBody className='py-3'>
								<div className='d-flex flex-wrap align-items-center justify-content-between gap-3'>
									<div className='d-flex flex-wrap gap-2'>
										{(
											[
												{
													key: '2fa',
													icon: 'Security',
													label: 'Lấy mã 2FA',
												},
												{
													key: 'split',
													icon: 'Tune',
													label: 'Tách định dạng',
												},
												{
													key: 'uid',
													icon: 'Link',
													label: 'Tách UID / Link',
												},
												{
													key: 'password',
													icon: 'Password',
													label: 'Tạo mật khẩu',
												},
												{
													key: 'textclean',
													icon: 'FormatListBulleted',
													label: 'Lọc trùng & Đếm dòng',
												},
												{
													key: 'qr',
													icon: 'QrCode2',
													label: 'Tạo mã QR',
												},
											] as const
										).map((t) => (
											<button
												key={t.key}
												type='button'
												className={classNames('s88-mmo-tool-pill', {
													'is-active': activeMmoTool === t.key,
												})}
												onClick={() => setActiveMmoTool(t.key)}>
												<Icon icon={t.icon as any} size='sm' />
												<span>{t.label}</span>
											</button>
										))}
									</div>
									<span className='badge bg-l10-success text-success px-3 py-2 rounded-pill'>
										100% Miễn phí • Xử lý tại trình duyệt
									</span>
								</div>
							</CardBody>
						</Card>

						{/* TOOL 1: 2FA AUTHENTICATOR */}
						{activeMmoTool === '2fa' && (
							<Card className='mb-0'>
								<CardHeader borderSize={1}>
									<CardLabel icon='Security' iconColor='primary'>
										<CardTitle>Lấy mã 2FA Authenticator (TOTP 6 số)</CardTitle>
										<CardSubTitle>
											Hỗ trợ dán mã Secret hoặc nguyên dòng{' '}
											<code>UID|PASS|2FA|MAIL</code> — không gửi dữ liệu lên
											máy chủ
										</CardSubTitle>
									</CardLabel>
									<span className='badge bg-l10-primary text-primary px-3 py-2 rounded-pill'>
										Đổi mã sau <strong>{secondsLeft}s</strong>
									</span>
								</CardHeader>
								<CardBody>
									<div className='row g-4'>
										<div className='col-lg-5'>
											<label
												htmlFor='mmo-2fa-input'
												className='form-label s88-field-label'>
												<span>Nhập mã 2FA (tối đa 30 dòng)</span>
											</label>
											<textarea
												id='mmo-2fa-input'
												className='form-control font-monospace small'
												rows={6}
												placeholder={
													'JBSWY3DPEHPK3PXP\n100088123|Pass123|JBSWY3DPEHPK3PXP|mail@s88.vn'
												}
												value={totpInput}
												onChange={(e) => setTotpInput(e.target.value)}
											/>
											<div
												className='progress mt-2'
												style={{ height: 6, borderRadius: 999 }}>
												<div
													className={classNames('progress-bar', {
														'bg-primary': secondsLeft > 7,
														'bg-danger': secondsLeft <= 7,
													})}
													style={{
														width: `${(secondsLeft / 30) * 100}%`,
														transition: 'width 0.4s linear',
													}}
												/>
											</div>
										</div>
										<div className='col-lg-7'>
											<div className='form-label s88-field-label'>
												<span>Mã 6 số hiện tại ({totpResults.length})</span>
											</div>
											{totpResults.length === 0 ? (
												<div className='p-4 rounded-3 border text-center text-muted small'>
													Nhập chuỗi 2FA Base32 hợp lệ (tối thiểu 8 ký tự
													A–Z, 2–7).
												</div>
											) : (
												<div className='d-flex flex-column gap-2'>
													{totpResults.map((item, idx) => (
														<div
															key={`${item.secret}-${idx}`}
															className='p-3 rounded-3 border d-flex align-items-center justify-content-between flex-wrap gap-2 bg-light'>
															<div>
																<div className='small fw-bold'>
																	{item.label}
																</div>
																<div className='small text-muted font-monospace'>
																	{item.secret.slice(0, 18)}
																	{item.secret.length > 18
																		? '...'
																		: ''}
																</div>
															</div>
															<div className='d-flex align-items-center gap-3'>
																<span
																	className='fs-3 fw-bold text-primary font-monospace'
																	style={{ letterSpacing: 4 }}>
																	{item.code
																		? `${item.code.slice(
																				0,
																				3,
																		  )} ${item.code.slice(3)}`
																		: '------'}
																</span>
																<Button
																	size='sm'
																	color='primary'
																	icon='ContentCopy'
																	onClick={() =>
																		handleCopy(
																			`Mã 2FA: ${item.code}`,
																			item.code,
																		)
																	}>
																	Copy
																</Button>
															</div>
														</div>
													))}
												</div>
											)}
										</div>
									</div>
								</CardBody>
							</Card>
						)}

						{/* TOOL 2: RESOURCE SPLITTER */}
						{activeMmoTool === 'split' && (
							<Card className='mb-0'>
								<CardHeader borderSize={1}>
									<CardLabel icon='Tune' iconColor='info'>
										<CardTitle>
											Tách &amp; Lọc định dạng Tài nguyên (UID|PASS|2FA|MAIL)
										</CardTitle>
										<CardSubTitle>
											Trích xuất nhanh cột cần dùng và lọc trùng hàng loạt
										</CardSubTitle>
									</CardLabel>
								</CardHeader>
								<CardBody>
									<div className='row g-4'>
										<div className='col-lg-6'>
											<label
												htmlFor='mmo-split-raw'
												className='form-label s88-field-label'>
												<span>Dữ liệu gốc (mỗi tài khoản 1 dòng)</span>
											</label>
											<textarea
												id='mmo-split-raw'
												className='form-control font-monospace small mb-3'
												rows={6}
												value={splitRaw}
												onChange={(e) => setSplitRaw(e.target.value)}
											/>

											<div className='row g-3 align-items-end mb-3'>
												<div className='col-sm-4'>
													<label
														htmlFor='mmo-split-delim'
														className='form-label s88-field-label'>
														<span>Dấu tách gốc</span>
													</label>
													<select
														id='mmo-split-delim'
														className='form-select'
														value={splitDelim}
														onChange={(e) =>
															setSplitDelim(e.target.value)
														}>
														<option value='|'>Gạch đứng ( | )</option>
														<option value=':'>Hai chấm ( : )</option>
														<option value=';'>Chấm phẩy ( ; )</option>
														<option value='\t'>Tab</option>
													</select>
												</div>
												<div className='col-sm-4'>
													<label
														htmlFor='mmo-split-cols'
														className='form-label s88-field-label'>
														<span>Cột lấy (VD: 1,2)</span>
													</label>
													<Input
														id='mmo-split-cols'
														value={splitCols}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setSplitCols(e.target.value)}
													/>
												</div>
												<div className='col-sm-4'>
													<label
														htmlFor='mmo-split-join'
														className='form-label s88-field-label'>
														<span>Dấu ghép mới</span>
													</label>
													<select
														id='mmo-split-join'
														className='form-select'
														value={splitJoinDelim}
														onChange={(e) =>
															setSplitJoinDelim(e.target.value)
														}>
														<option value='|'>|</option>
														<option value=':'>:</option>
														<option value=' '>Khoảng trắng</option>
														<option value='\t'>Tab</option>
													</select>
												</div>
											</div>

											<div className='d-flex flex-wrap align-items-center justify-content-between gap-2'>
												<div className='d-flex flex-wrap gap-1'>
													{[
														{ label: 'UID (1)', cols: '1' },
														{ label: 'UID|PASS (1,2)', cols: '1,2' },
														{ label: '1,2,3', cols: '1,2,3' },
														{ label: 'Chỉ 2FA (3)', cols: '3' },
														{ label: 'Chỉ Mail (4)', cols: '4' },
													].map((preset) => (
														<Button
															key={preset.cols}
															size='sm'
															color={
																splitCols === preset.cols
																	? 'dark'
																	: 'light'
															}
															className={
																splitCols !== preset.cols
																	? 'border'
																	: ''
															}
															onClick={() =>
																setSplitCols(preset.cols)
															}>
															{preset.label}
														</Button>
													))}
												</div>
												<div className='form-check m-0'>
													<input
														id='mmo-split-dedupe'
														type='checkbox'
														className='form-check-input'
														checked={splitDedupe}
														onChange={(e) =>
															setSplitDedupe(e.target.checked)
														}
													/>
													<label
														htmlFor='mmo-split-dedupe'
														className='form-check-label small fw-semibold'>
														Lọc trùng
													</label>
												</div>
											</div>
										</div>

										<div className='col-lg-6'>
											<div className='d-flex justify-content-between align-items-center mb-1'>
												<label
													htmlFor='mmo-split-out'
													className='form-label mb-0'>
													Kết quả ({splitOutput.length} dòng)
												</label>
												<div className='d-flex gap-2'>
													<Button
														size='sm'
														color='primary'
														isLight
														icon='ContentCopy'
														onClick={() =>
															handleCopy(
																`Đã sao chép ${splitOutput.length} dòng`,
																splitOutput.join('\n'),
															)
														}>
														Copy
													</Button>
													<Button
														size='sm'
														color='success'
														isLight
														icon='Download'
														onClick={() =>
															downloadTextFile(
																`s88-filtered-${Date.now()}.txt`,
																splitOutput.join('\n'),
															)
														}>
														Tải .TXT
													</Button>
												</div>
											</div>
											<textarea
												id='mmo-split-out'
												className='form-control font-monospace small'
												rows={10}
												readOnly
												value={splitOutput.join('\n')}
											/>
										</div>
									</div>
								</CardBody>
							</Card>
						)}

						{/* TOOL 3: UID / LINK EXTRACTOR */}
						{activeMmoTool === 'uid' && (
							<Card className='mb-0'>
								<CardHeader borderSize={1}>
									<CardLabel icon='Link' iconColor='success'>
										<CardTitle>Tách nhanh UID / Handle từ Link MXH</CardTitle>
										<CardSubTitle>
											Hỗ trợ Facebook, TikTok, Instagram, YouTube, Telegram,
											Shopee
										</CardSubTitle>
									</CardLabel>
								</CardHeader>
								<CardBody>
									<div className='row g-4'>
										<div className='col-lg-6'>
											<label
												htmlFor='mmo-link-raw'
												className='form-label s88-field-label'>
												<span>Dán danh sách Link (mỗi link 1 dòng)</span>
											</label>
											<textarea
												id='mmo-link-raw'
												className='form-control font-monospace small'
												rows={8}
												value={linkRaw}
												onChange={(e) => setLinkRaw(e.target.value)}
											/>
										</div>
										<div className='col-lg-6'>
											<div className='d-flex justify-content-between align-items-center mb-1'>
												<span className='form-label mb-0'>
													Đã trích xuất ({extractedLinks.length})
												</span>
												<Button
													size='sm'
													color='success'
													isLight
													icon='ContentCopy'
													onClick={() =>
														handleCopy(
															`Đã sao chép ${extractedLinks.length} UID`,
															extractedLinks
																.map((x) => x.value)
																.join('\n'),
														)
													}>
													Copy tất cả
												</Button>
											</div>
											<div
												className='border rounded-3 p-2'
												style={{
													minHeight: 200,
													maxHeight: 260,
													overflowY: 'auto',
												}}>
												{extractedLinks.length === 0 ? (
													<div className='text-center text-muted small py-4'>
														Dán link vào cột bên trái để trích xuất.
													</div>
												) : (
													extractedLinks.map((item, idx) => (
														<div
															key={`${item.value}-${idx}`}
															className='d-flex justify-content-between align-items-center py-2 px-2 border-bottom'>
															<div className='d-flex align-items-center gap-2'>
																<span className='badge bg-l10-primary text-primary'>
																	{item.platform}
																</span>
																<code className='fw-bold'>
																	{item.value}
																</code>
															</div>
															<Button
																size='sm'
																color='light'
																icon='ContentCopy'
																onClick={() =>
																	handleCopy(
																		item.value,
																		item.value,
																	)
																}
															/>
														</div>
													))
												)}
											</div>
										</div>
									</div>
								</CardBody>
							</Card>
						)}

						{/* TOOL 4: BATCH PASSWORD GENERATOR */}
						{activeMmoTool === 'password' && (
							<Card className='mb-0'>
								<CardHeader borderSize={1}>
									<CardLabel icon='Password' iconColor='warning'>
										<CardTitle>
											Tạo mật khẩu mạnh &amp; Chuỗi ngẫu nhiên hàng loạt
										</CardTitle>
										<CardSubTitle>
											Sinh nhanh mật khẩu bảo mật cao (Web Crypto API) cho tài
											khoản &amp; nuôi nick
										</CardSubTitle>
									</CardLabel>
									<Button
										size='sm'
										color='primary'
										icon='Refresh'
										onClick={() => setPwSeed((s) => s + 1)}>
										Tạo bộ mới
									</Button>
								</CardHeader>
								<CardBody>
									<div className='row g-4'>
										<div className='col-lg-5'>
											<div className='row g-3 mb-3'>
												<div className='col-6'>
													<label
														htmlFor='pw-count'
														className='form-label s88-field-label'>
														<span>Số lượng (1–100)</span>
													</label>
													<Input
														id='pw-count'
														type='number'
														min={1}
														max={100}
														value={pwCount}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setPwCount(Number(e.target.value))}
													/>
												</div>
												<div className='col-6'>
													<label
														htmlFor='pw-len'
														className='form-label s88-field-label'>
														<span>Độ dài (6–48)</span>
													</label>
													<Input
														id='pw-len'
														type='number'
														min={6}
														max={48}
														value={pwLength}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setPwLength(Number(e.target.value))}
													/>
												</div>
											</div>
											<div className='d-flex flex-column gap-2 small'>
												{[
													{
														id: 'pw-up',
														lbl: 'Chữ in hoa (A–Z)',
														val: pwUpper,
														set: setPwUpper,
													},
													{
														id: 'pw-lo',
														lbl: 'Chữ thường (a–z)',
														val: pwLower,
														set: setPwLower,
													},
													{
														id: 'pw-di',
														lbl: 'Chữ số (0–9)',
														val: pwDigits,
														set: setPwDigits,
													},
													{
														id: 'pw-sy',
														lbl: 'Ký tự đặc biệt (!@#$%...)',
														val: pwSymbols,
														set: setPwSymbols,
													},
												].map((opt) => (
													<div className='form-check' key={opt.id}>
														<input
															id={opt.id}
															type='checkbox'
															className='form-check-input'
															checked={opt.val}
															onChange={(e) =>
																opt.set(e.target.checked)
															}
														/>
														<label
															htmlFor={opt.id}
															className='form-check-label fw-semibold'>
															{opt.lbl}
														</label>
													</div>
												))}
											</div>
										</div>
										<div className='col-lg-7'>
											<div className='d-flex justify-content-between align-items-center mb-1'>
												<span className='form-label mb-0'>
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
														Copy tất cả
													</Button>
													<Button
														size='sm'
														color='success'
														isLight
														icon='Download'
														onClick={() =>
															downloadTextFile(
																`s88-passwords-${Date.now()}.txt`,
																generatedPasswords.join('\n'),
															)
														}>
														Tải .TXT
													</Button>
												</div>
											</div>
											<textarea
												className='form-control font-monospace small'
												rows={9}
												readOnly
												value={generatedPasswords.join('\n')}
											/>
										</div>
									</div>
								</CardBody>
							</Card>
						)}

						{/* TOOL 5: TEXT CLEANER / DEDUPLICATOR */}
						{activeMmoTool === 'textclean' && (
							<Card className='mb-0'>
								<CardHeader borderSize={1}>
									<CardLabel icon='FormatListBulleted' iconColor='info'>
										<CardTitle>
											Lọc trùng, Sắp xếp &amp; Chuẩn hóa danh sách
										</CardTitle>
										<CardSubTitle>
											Tiện lợi khi chuẩn bị danh sách bình luận seeding hoặc
											lọc danh sách tài khoản
										</CardSubTitle>
									</CardLabel>
								</CardHeader>
								<CardBody>
									<div className='row g-4'>
										<div className='col-lg-6'>
											<label
												htmlFor='clean-in'
												className='form-label s88-field-label'>
												<span>Nội dung gốc</span>
												<span className='text-muted fw-normal'>
													{cleanInput.length} ký tự
												</span>
											</label>
											<textarea
												id='clean-in'
												className='form-control small mb-3'
												rows={7}
												value={cleanInput}
												onChange={(e) => setCleanInput(e.target.value)}
											/>
											<div className='row g-2 mb-2'>
												<div className='col-6'>
													<label
														htmlFor='clean-pre'
														className='form-label s88-field-label'>
														<span>Thêm đầu dòng</span>
													</label>
													<Input
														id='clean-pre'
														placeholder='VD: https://fb.com/'
														value={cleanPrefix}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setCleanPrefix(e.target.value)}
													/>
												</div>
												<div className='col-6'>
													<label
														htmlFor='clean-suf'
														className='form-label s88-field-label'>
														<span>Thêm cuối dòng</span>
													</label>
													<Input
														id='clean-suf'
														placeholder='VD: |2026'
														value={cleanSuffix}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setCleanSuffix(e.target.value)}
													/>
												</div>
											</div>
											<div className='d-flex gap-4 small pt-1'>
												<div className='form-check'>
													<input
														id='clean-dedupe'
														type='checkbox'
														className='form-check-input'
														checked={cleanDedupe}
														onChange={(e) =>
															setCleanDedupe(e.target.checked)
														}
													/>
													<label
														htmlFor='clean-dedupe'
														className='form-check-label fw-semibold'>
														Xóa dòng trùng
													</label>
												</div>
												<div className='form-check'>
													<input
														id='clean-sort'
														type='checkbox'
														className='form-check-input'
														checked={cleanSort}
														onChange={(e) =>
															setCleanSort(e.target.checked)
														}
													/>
													<label
														htmlFor='clean-sort'
														className='form-check-label fw-semibold'>
														Sắp xếp A → Z
													</label>
												</div>
											</div>
										</div>
										<div className='col-lg-6'>
											<div className='d-flex justify-content-between align-items-center mb-1'>
												<span className='form-label mb-0'>
													Kết quả sau lọc ({cleanedLines.length} dòng)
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
													Copy kết quả
												</Button>
											</div>
											<textarea
												className='form-control small'
												rows={11}
												readOnly
												value={cleanedLines.join('\n')}
											/>
										</div>
									</div>
								</CardBody>
							</Card>
						)}

						{/* TOOL 6: FREE QR CODE GENERATOR */}
						{activeMmoTool === 'qr' && (
							<Card className='mb-0'>
								<CardHeader borderSize={1}>
									<CardLabel icon='QrCode2' iconColor='primary'>
										<CardTitle>
											Tạo mã QR miễn phí (Link / Zalo / Shop)
										</CardTitle>
										<CardSubTitle>
											Tạo nhanh mã QR sắc nét cho link bán hàng, bio TikTok
											hoặc fanpage
										</CardSubTitle>
									</CardLabel>
								</CardHeader>
								<CardBody>
									<div className='row g-4 align-items-center'>
										<div className='col-lg-7'>
											<div className='mb-3'>
												<label
													htmlFor='qr-text-in'
													className='form-label s88-field-label'>
													<span>Đường dẫn URL hoặc nội dung mã QR</span>
												</label>
												<Input
													id='qr-text-in'
													placeholder={`VD: ${window.location.origin}`}
													value={qrText}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setQrText(e.target.value)}
												/>
											</div>
											<div className='mb-3'>
												<label
													htmlFor='qr-size-sel'
													className='form-label s88-field-label'>
													<span>Kích thước ảnh xuất</span>
												</label>
												<select
													id='qr-size-sel'
													className='form-select'
													value={qrSize}
													onChange={(e) =>
														setQrSize(Number(e.target.value))
													}>
													<option value={200}>200 × 200 px (Nhỏ)</option>
													<option value={240}>
														240 × 240 px (Tiêu chuẩn)
													</option>
													<option value={360}>
														360 × 360 px (Sắc nét)
													</option>
												</select>
											</div>
											<div className='d-flex gap-2'>
												<Button
													color='primary'
													icon='OpenInNew'
													tag='a'
													href={qrImageUrl}
													target='_blank'>
													Mở ảnh PNG để lưu
												</Button>
												<Button
													color='light'
													isLight
													className='border'
													icon='ContentCopy'
													onClick={() =>
														handleCopy(
															'Đã copy link ảnh QR',
															qrImageUrl,
														)
													}>
													Copy link QR
												</Button>
											</div>
										</div>
										<div className='col-lg-5 text-center'>
											<div className='s88-2fa-qr-stage'>
												<div className='s88-2fa-qr-paper'>
													<img
														src={qrImageUrl}
														alt='Mã QR tạo tự động'
														width={200}
														height={200}
													/>
												</div>
												<div className='small text-muted mt-2 text-truncate'>
													{qrText || window.location.origin}
												</div>
											</div>
										</div>
									</div>
								</CardBody>
							</Card>
						)}
					</>
				)}

				{/* ==================== TAB 3: WHITE-LABEL CHILD PANEL (INVESTOR FRIENDLY) ==================== */}
				{activeTab === 'childpanel' && (
					<>
						{/* 4-Pillar Value Proposition */}
						<div className='row g-3 mb-4'>
							{[
								{
									icon: 'Public',
									color: 'primary',
									title: 'Tên miền & Thương hiệu riêng',
									desc: 'Chạy 100% trên tên miền, logo và thông tin liên hệ của riêng bạn.',
								},
								{
									icon: 'TrendingUp',
									color: 'success',
									title: 'Tự đặt bảng giá & Lợi nhuận',
									desc: 'Tự chỉnh % chênh lệch từng dịch vụ, thu tiền trực tiếp về ngân hàng bạn.',
								},
								{
									icon: 'SyncAlt',
									color: 'info',
									title: 'Đồng bộ trọn gói kho S88',
									desc: 'Kế thừa ngay toàn bộ dịch vụ MXH & Kho Tài Nguyên sẵn có 24/7.',
								},
								{
									icon: 'Bolt',
									color: 'warning',
									title: 'Không cần biết lập trình',
									desc: 'Trỏ DNS xong là đội kỹ thuật S88 bàn giao website hoàn chỉnh.',
								},
							].map((item) => (
								<div className='col-sm-6 col-xl-3' key={item.title}>
									<Card stretch className='mb-0'>
										<CardBody className='p-3'>
											<div className='d-flex align-items-center gap-2 mb-2'>
												<Icon
													icon={item.icon as any}
													size='lg'
													color={item.color as any}
												/>
												<span className='fw-bold small'>{item.title}</span>
											</div>
											<div className='small text-muted'>{item.desc}</div>
										</CardBody>
									</Card>
								</div>
							))}
						</div>

						{/* Interactive Investor Profit Simulator */}
						<Card className='mb-4'>
							<CardHeader borderSize={1}>
								<CardLabel icon='Calculate' iconColor='warning'>
									<CardTitle>Ước tính lợi nhuận khi mở Web Con S88</CardTitle>
									<CardSubTitle>
										Phí hạ tầng cố định chỉ {formatVnd(cpPrice)}/tháng — toàn bộ
										chênh lệch thuộc về bạn
									</CardSubTitle>
								</CardLabel>
							</CardHeader>
							<CardBody>
								<div className='row g-4 align-items-center'>
									<div className='col-lg-7 d-flex flex-column gap-3'>
										<div>
											<div className='d-flex justify-content-between small mb-1'>
												<span className='fw-semibold'>
													Doanh số bán hàng dự kiến / tháng
												</span>
												<strong className='text-primary'>
													{formatVnd(roiRevenue)}
												</strong>
											</div>
											<input
												type='range'
												className='form-range'
												min={5000000}
												max={200000000}
												step={5000000}
												value={roiRevenue}
												onChange={(e) =>
													setRoiRevenue(Number(e.target.value))
												}
											/>
										</div>
										<div>
											<div className='d-flex justify-content-between small mb-1'>
												<span className='fw-semibold'>
													Biên lợi nhuận bạn tự cài đặt (%)
												</span>
												<strong className='text-primary'>
													{roiMargin}%
												</strong>
											</div>
											<input
												type='range'
												className='form-range'
												min={10}
												max={60}
												step={5}
												value={roiMargin}
												onChange={(e) =>
													setRoiMargin(Number(e.target.value))
												}
											/>
										</div>
									</div>
									<div className='col-lg-5'>
										<div className='s88-sim-result-box'>
											<div className='small text-muted mb-1'>
												Lãi ròng dự kiến (đã trừ phí {formatVnd(cpPrice)})
											</div>
											<div className='fs-2 fw-bold text-success mb-1'>
												+{formatVnd(roiProfit.net)}
												<span className='fs-6 fw-normal text-muted'>
													{' '}
													/ tháng
												</span>
											</div>
											<div className='small text-muted'>
												Lợi nhuận gộp:{' '}
												<strong>{formatVnd(roiProfit.gross)}</strong>
											</div>
										</div>
									</div>
								</div>
							</CardBody>
						</Card>

						<div className='row g-4'>
							<div className='col-lg-5'>
								<Card className='mb-0'>
									<CardHeader borderSize={1}>
										<CardLabel icon='Public' iconColor='primary'>
											<CardTitle>Đăng ký khởi tạo Web Con</CardTitle>
										</CardLabel>
										<span className='badge bg-l10-warning text-warning fw-bold px-2 py-1'>
											{formatVnd(cpPrice)} / tháng
										</span>
									</CardHeader>
									<CardBody>
										<div className='p-3 rounded-3 border bg-light mb-3 small'>
											<div className='fw-bold mb-1'>
												Bước 1: Trỏ Nameservers tên miền về S88 Cloud
											</div>
											<div className='d-flex flex-column gap-1'>
												{cpNameservers.map((ns) => (
													<div
														key={ns}
														className='d-flex justify-content-between align-items-center'>
														<code className='fw-bold text-primary'>
															{ns}
														</code>
														<button
															type='button'
															className='btn btn-link btn-sm p-0 text-decoration-none'
															onClick={() => handleCopy(ns, ns)}>
															Copy
														</button>
													</div>
												))}
											</div>
										</div>

										<form onSubmit={handleSubmitChildPanel} className='row g-3'>
											<div className='col-12'>
												<label
													htmlFor='cp-domain'
													className='form-label s88-field-label'>
													<span>Tên miền của bạn</span>
												</label>
												<Input
													id='cp-domain'
													placeholder='VD: daily.s88social.vn'
													value={cpDomain}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setCpDomain(e.target.value)}
													required
												/>
											</div>
											<div className='col-12'>
												<label
													htmlFor='cp-brand'
													className='form-label s88-field-label'>
													<span>Tên thương hiệu hiển thị</span>
												</label>
												<Input
													id='cp-brand'
													placeholder='VD: S88 Partner Agency'
													value={cpBrand}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setCpBrand(e.target.value)}
													required
												/>
											</div>
											<div className='col-sm-6'>
												<label
													htmlFor='cp-admin'
													className='form-label s88-field-label'>
													<span>Tài khoản Admin</span>
												</label>
												<Input
													id='cp-admin'
													placeholder='admin'
													value={cpAdminUser}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setCpAdminUser(e.target.value)}
													required
												/>
											</div>
											<div className='col-sm-6'>
												<label
													htmlFor='cp-cur'
													className='form-label s88-field-label'>
													<span>Tiền tệ mặc định</span>
												</label>
												<select
													id='cp-cur'
													className='form-select'
													value={cpCurrency}
													onChange={(e) =>
														setCpCurrency(
															e.target.value as 'VND' | 'USD',
														)
													}>
													<option value='VND'>VND (Việt Nam)</option>
													<option value='USD'>USD (Quốc tế)</option>
												</select>
											</div>
											<div className='col-12 pt-1'>
												<Button
													type='submit'
													className='w-100 fw-bold py-2 s88-hero-btn-primary'
													isDisable={submittingCp}>
													{submittingCp && (
														<Spinner isSmall inButton isGrow />
													)}
													Khởi tạo Web Con ({formatVnd(cpPrice)}/tháng)
												</Button>
											</div>
										</form>
									</CardBody>
								</Card>
							</div>

							<div className='col-lg-7'>
								<Card stretch className='mb-0'>
									<CardHeader borderSize={1}>
										<CardLabel icon='ListAlt' iconColor='primary'>
											<CardTitle>
												Web Con của bạn ({childPanels.length})
											</CardTitle>
										</CardLabel>
									</CardHeader>
									<CardBody>
										<div className='table-responsive'>
											<table className='table table-modern table-hover align-middle mb-0'>
												<thead>
													<tr>
														<th>Tên miền &amp; Thương hiệu</th>
														<th>Admin</th>
														<th>Trạng thái</th>
														<th>Hạn dùng</th>
													</tr>
												</thead>
												<tbody>
													{childPanels.length === 0 ? (
														<tr>
															<td
																colSpan={4}
																className='text-center py-5 text-muted small'>
																Chưa có Web Con nào. Điền thông tin
																bên trái để mở website kinh doanh
																riêng ngay hôm nay.
															</td>
														</tr>
													) : (
														childPanels.map((p) => (
															<tr key={p.id}>
																<td>
																	<div className='fw-bold text-primary'>
																		{p.domain}
																	</div>
																	<div className='small text-muted'>
																		{p.brand_name} ({p.currency}
																		)
																	</div>
																	{p.admin_note && (
																		<div className='small text-info'>
																			{p.admin_note}
																		</div>
																	)}
																</td>
																<td className='small'>
																	<code>{p.admin_username}</code>
																</td>
																<td>
																	{p.status === 'active' && (
																		<span className='badge bg-l10-success text-success'>
																			Hoạt động
																		</span>
																	)}
																	{p.status === 'pending' && (
																		<span className='badge bg-l10-warning text-warning'>
																			Đang cài đặt
																		</span>
																	)}
																	{p.status === 'suspended' && (
																		<span className='badge bg-l10-secondary text-secondary'>
																			Tạm ngưng
																		</span>
																	)}
																	{p.status === 'rejected' && (
																		<span className='badge bg-l10-danger text-danger'>
																			Đã hoàn phí
																		</span>
																	)}
																</td>
																<td className='small text-muted'>
																	{formatDateTime(p.expires_at)}
																</td>
															</tr>
														))
													)}
												</tbody>
											</table>
										</div>
									</CardBody>
								</Card>
							</div>
						</div>
					</>
				)}

				{/* ==================== TAB 4: S88 API V2 DEVELOPER & RESELLER HUB ==================== */}
				{activeTab === 'api' && (
					<>
						{/* Credentials Bar */}
						<Card className='mb-4'>
							<CardHeader borderSize={1}>
								<CardLabel icon='Code' iconColor='primary'>
									<CardTitle>Kết nối API V2 — S88 Social Media</CardTitle>
									<CardSubTitle>
										Tích hợp đặt đơn MXH &amp; mua Kho Tài Nguyên tự động 24/7
									</CardSubTitle>
								</CardLabel>
								<span className='badge bg-l10-success text-success px-3 py-2 rounded-pill'>
									POST • JSON • VND
								</span>
							</CardHeader>
							<CardBody>
								<div className='row g-3 align-items-end'>
									<div className='col-lg-5'>
										<label
											htmlFor='s88-api-endpoint'
											className='form-label s88-field-label'>
											<span>API Endpoint</span>
										</label>
										<div className='d-flex gap-2'>
											<Input
												id='s88-api-endpoint'
												className='font-monospace'
												readOnly
												value={apiEndpoint}
											/>
											<Button
												color='light'
												isLight
												className='border flex-shrink-0'
												icon='ContentCopy'
												onClick={() =>
													handleCopy('API Endpoint', apiEndpoint)
												}>
												Copy
											</Button>
										</div>
									</div>
									<div className='col-lg-7'>
										<label
											htmlFor='s88-api-key'
											className='form-label s88-field-label'>
											<span>API Key cá nhân (Bảo mật)</span>
										</label>
										<div className='d-flex gap-2 flex-wrap flex-sm-nowrap'>
											<div className='s88-input-wrap flex-grow-1'>
												<Input
													id='s88-api-key'
													className='font-monospace'
													type={showApiKey ? 'text' : 'password'}
													readOnly
													value={currentUser?.api_key || ''}
												/>
												<button
													type='button'
													className='s88-input-eye'
													aria-label='Ẩn hoặc hiện API Key'
													onClick={() => setShowApiKey((v) => !v)}>
													<Icon
														icon={
															showApiKey
																? 'VisibilityOff'
																: 'Visibility'
														}
														size='sm'
													/>
												</button>
											</div>
											<Button
												color='primary'
												icon='ContentCopy'
												className='flex-shrink-0'
												onClick={() =>
													handleCopy(
														'API Key',
														currentUser?.api_key || '',
													)
												}>
												Copy Key
											</Button>
											<Button
												color='light'
												isLight
												className='border flex-shrink-0'
												icon='Refresh'
												isDisable={regenApiLoading}
												onClick={handleRegenApiKey}>
												{regenApiLoading && (
													<Spinner isSmall inButton isGrow />
												)}
												Đổi Key
											</Button>
										</div>
									</div>
								</div>
							</CardBody>
						</Card>

						<div className='row g-4'>
							{/* Interactive Code Examples */}
							<div className='col-lg-7'>
								<Card stretch className='mb-0'>
									<CardHeader borderSize={1}>
										<CardLabel icon='Terminal' iconColor='info'>
											<CardTitle>Mã nguồn tích hợp mẫu</CardTitle>
										</CardLabel>
										<div className='s88-pill-switch'>
											{(
												[
													{ k: 'curl', lbl: 'cURL' },
													{ k: 'node', lbl: 'Node.js' },
													{ k: 'python', lbl: 'Python' },
													{ k: 'php', lbl: 'PHP' },
												] as const
											).map((lg) => (
												<button
													key={lg.k}
													type='button'
													className={classNames('s88-pill-switch-btn', {
														'is-active': apiLang === lg.k,
													})}
													onClick={() => setApiLang(lg.k)}>
													{lg.lbl}
												</button>
											))}
										</div>
									</CardHeader>
									<CardBody>
										<div className='d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3'>
											<div className='d-flex flex-wrap gap-1'>
												{(
													[
														{ k: 'add', lbl: 'Đặt đơn MXH' },
														{
															k: 'buy_resource',
															lbl: 'Mua Tài nguyên',
														},
														{ k: 'services', lbl: 'DS Dịch vụ' },
														{ k: 'balance', lbl: 'Số dư ví' },
													] as const
												).map((ac) => (
													<Button
														key={ac.k}
														size='sm'
														color={
															apiAction === ac.k ? 'dark' : 'light'
														}
														className={
															apiAction !== ac.k ? 'border' : ''
														}
														onClick={() => setApiAction(ac.k)}>
														{ac.lbl}
													</Button>
												))}
											</div>
											<Button
												size='sm'
												color='primary'
												isLight
												icon='ContentCopy'
												onClick={() =>
													handleCopy(
														'Đã sao chép code mẫu',
														apiCodeSnippet,
													)
												}>
												Copy Code
											</Button>
										</div>

										<pre
											className='p-3 rounded-3 bg-dark text-light small mb-0 font-monospace'
											style={{
												minHeight: 190,
												overflowX: 'auto',
												lineHeight: 1.55,
											}}>
											{apiCodeSnippet}
										</pre>
									</CardBody>
								</Card>
							</div>

							{/* Live API Tester */}
							<div className='col-lg-5'>
								<Card stretch className='mb-0'>
									<CardHeader borderSize={1}>
										<CardLabel icon='Bolt' iconColor='success'>
											<CardTitle>Kiểm tra API trực tiếp</CardTitle>
										</CardLabel>
									</CardHeader>
									<CardBody>
										<div className='d-flex flex-wrap gap-2 mb-3'>
											<Button
												size='sm'
												color='success'
												isLight
												isDisable={apiTestLoading}
												onClick={() => handleRunApiTest('balance')}>
												Test Số dư
											</Button>
											<Button
												size='sm'
												color='info'
												isLight
												isDisable={apiTestLoading}
												onClick={() => handleRunApiTest('services')}>
												Test Dịch vụ
											</Button>
											<Button
												size='sm'
												color='primary'
												isLight
												isDisable={apiTestLoading}
												onClick={() =>
													handleRunApiTest('resource_products')
												}>
												Test Kho Tài Nguyên
											</Button>
										</div>
										<pre
											className='p-3 rounded-3 bg-dark text-light small mb-0 font-monospace'
											style={{
												minHeight: 190,
												maxHeight: 240,
												overflowY: 'auto',
											}}>
											{apiTestLoading
												? 'Đang gọi API S88...'
												: apiTestOutput ||
												  '// Bấm nút bên trên để nhận phản hồi JSON trực tiếp từ máy chủ S88'}
										</pre>
									</CardBody>
								</Card>
							</div>
						</div>
					</>
				)}
			</Page>
		</PageWrapper>
	);
};

export default ToolsAndAffiliatePage;
