import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
import PartnerRewardsSection from '../../components/s88/PartnerRewardsSection';
import AuthContext from '../../contexts/authContext';
import SiteConfigContext from '../../contexts/siteConfigContext';
import {
	apiRequest,
	copyTextToClipboard,
	formatDateTime,
	formatNumber,
	formatVnd,
	IAffiliateLevel,
	IAffiliateSummary,
	IChildPanelRequest,
	ISmmUser,
} from '../../services/api';

const DEFAULT_AFFILIATE_LEVELS: IAffiliateLevel[] = [
	{
		level: 1,
		key: 'starter',
		name: 'Khởi đầu',
		percent: 5,
		min_active_refs: 0,
		min_f1_deposited: 0,
		badge_color: 'secondary',
	},
	{
		level: 2,
		key: 'connector',
		name: 'Kết nối',
		percent: 8,
		min_active_refs: 3,
		min_f1_deposited: 2000000,
		badge_color: 'info',
	},
	{
		level: 3,
		key: 'partner',
		name: 'Cộng tác',
		percent: 10,
		min_active_refs: 8,
		min_f1_deposited: 10000000,
		badge_color: 'success',
	},
	{
		level: 4,
		key: 'ambassador',
		name: 'Đại sứ',
		percent: 12,
		min_active_refs: 20,
		min_f1_deposited: 50000000,
		badge_color: 'danger',
	},
	{
		level: 5,
		key: 'diamond',
		name: 'Kim Cương',
		percent: 15,
		min_active_refs: 40,
		min_f1_deposited: 150000000,
		badge_color: 'warning',
	},
];

const formatCompactVnd = (n: number): string => {
	const v = Math.max(0, Number(n || 0));
	if (v >= 1000000000) {
		const b = v / 1000000000;
		return `${Number.isInteger(b) ? b : b.toFixed(1)}tỷ`;
	}
	if (v >= 1000000) {
		const m = v / 1000000;
		return `${Number.isInteger(m) ? m : m.toFixed(1)}tr`;
	}
	if (v >= 1000) {
		return `${Math.round(v / 1000)}k`;
	}
	return `${v}đ`;
};

type TApiLang = 'curl' | 'node' | 'python' | 'php';
type TApiAction = 'add' | 'buy_resource' | 'services' | 'balance';

const ToolsAndAffiliatePage = () => {
	const navigate = useNavigate();
	const { currentUser, setCurrentUser, refreshUser } = useContext(AuthContext);
	const { modules } = useContext(SiteConfigContext);

	const [activeTab, setActiveTab] = useState<'affiliate' | 'rewards' | 'childpanel' | 'api'>(
		'affiliate',
	);
	const [historyTab, setHistoryTab] = useState<'refs' | 'commissions' | 'payouts'>('refs');
	const [affiliate, setAffiliate] = useState<IAffiliateSummary | null>(null);
	const [loadingAff, setLoadingAff] = useState<boolean>(true);

	// Compact Free-Slide Estimator State
	const [estRefs, setEstRefs] = useState<number>(8);
	const [estAvgDeposit, setEstAvgDeposit] = useState<number>(1500000);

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

	// Tab: API V2 Developer Hub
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

	const affLevels = affiliate?.levels?.length ? affiliate.levels : DEFAULT_AFFILIATE_LEVELS;
	const currentAffLevel = affiliate?.current_level || affLevels[0];
	const nextAffLevel = affiliate?.next_level || null;
	const activeRefs = Number(affiliate?.active_referred_count || 0);
	const totalF1Dep = Number(affiliate?.total_f1_deposited || 0);

	const levelProgressPct = useMemo(() => {
		if (!nextAffLevel) return 100;
		const refRatio =
			nextAffLevel.min_active_refs > 0
				? Math.min(1, activeRefs / nextAffLevel.min_active_refs)
				: 1;
		const volRatio =
			nextAffLevel.min_f1_deposited > 0
				? Math.min(1, totalF1Dep / nextAffLevel.min_f1_deposited)
				: 1;
		return Math.min(100, Math.max(4, Math.round(((refRatio + volRatio) / 2) * 100)));
	}, [nextAffLevel, activeRefs, totalF1Dep]);

	// Compact Free-Slide Affiliate Estimator (reaches max gift / 10k+ points at max ping)
	const estBounds = useMemo(() => {
		const vndPerPoint = Math.max(10000, Number(affiliate?.rewards?.vnd_per_point || 100000));
		const maxGiftPts = Math.max(
			10000,
			...(affiliate?.rewards?.gifts || []).map((g) => Number(g.points_cost || 0)),
		);
		const maxRefs = 100;
		const targetVol = maxGiftPts * vndPerPoint;
		const maxAvgDep = Math.max(
			10000000,
			Math.ceil(targetVol / maxRefs / 1000000) * 1000000,
		);
		return { vndPerPoint, maxGiftPts, maxRefs, maxAvgDep };
	}, [affiliate]);

	const estResult = useMemo(() => {
		const clampedAvg = Math.min(estAvgDeposit, estBounds.maxAvgDep);
		const monthlyVol = estRefs * clampedAvg;
		let matched = affLevels[0];
		for (const lv of affLevels) {
			if (estRefs >= lv.min_active_refs && monthlyVol >= lv.min_f1_deposited) {
				matched = lv;
			}
		}
		const monthlyIncome = Math.round((monthlyVol * matched.percent) / 100);
		const bonusPct = Number(affiliate?.withdraw_config?.wallet_bonus_percent ?? 2);
		const mainAccountIncome = Math.round(monthlyIncome * (1 + bonusPct / 100));
		const monthlyPoints = Math.floor(monthlyVol / estBounds.vndPerPoint);
		const sortedGifts = [...(affiliate?.rewards?.gifts || [])]
			.filter((g) => g.points_cost > 0)
			.sort((a, b) => a.points_cost - b.points_cost);
		const unlockedGift =
			[...sortedGifts].reverse().find((g) => monthlyPoints >= g.points_cost) || null;
		return {
			level: matched,
			monthlyVol,
			monthlyIncome,
			mainAccountIncome,
			monthlyPoints,
			unlockedGift,
		};
	}, [estRefs, estAvgDeposit, estBounds, affLevels, affiliate]);

	const referralLink = affiliate
		? `${window.location.origin}/register?ref=${encodeURIComponent(affiliate.referral_code)}`
		: '';

	const f1WelcomePct = Number(affiliate?.f1_welcome_bonus?.percent ?? 5);
	const f1WelcomeMax = Number(affiliate?.f1_welcome_bonus?.max_amount ?? 200000);
	const shareCaption = `Mình đang dùng hệ thống S88 Social Media - dịch vụ Facebook, TikTok, Instagram, YouTube & Kho Tài Nguyên giao tự động, giá cực tốt.${
		f1WelcomePct > 0 ? ` Đăng ký qua link của mình để nhận thêm +${f1WelcomePct}% ưu đãi lần nạp đầu:` : ' Đăng ký miễn phí tại đây:'
	} ${referralLink}`;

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
		const jsonPretty = JSON.stringify(apiPayloadObj, null, 2);
		if (apiLang === 'curl') {
			return `curl -X POST "${apiEndpoint}" \\\n  -H "Content-Type: application/json" \\\n  -d '${jsonPretty}'`;
		}
		if (apiLang === 'node') {
			return `const res = await fetch("${apiEndpoint}", {\n  method: "POST",\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify(${jsonPretty}),\n});\nconst data = await res.json();\nconsole.log(data);`;
		}
		if (apiLang === 'python') {
			return `import requests\n\nres = requests.post(\n    "${apiEndpoint}",\n    json=${jsonPretty}\n)\nprint(res.json())`;
		}
		return `<?php\n$payload = '${jsonPretty}';\n\n$ch = curl_init("${apiEndpoint}");\ncurl_setopt($ch, CURLOPT_POST, true);\ncurl_setopt($ch, CURLOPT_RETURNTRANSFER, true);\ncurl_setopt($ch, CURLOPT_HTTPHEADER, [\n    "Content-Type: application/json"\n]);\ncurl_setopt($ch, CURLOPT_POSTFIELDS, $payload);\n$response = curl_exec($ch);\ncurl_close($ch);\necho $response;`;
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

	const affBalance = Number(affiliate?.affiliate_balance ?? currentUser?.affiliate_balance ?? 0);
	const wdCfg = affiliate?.withdraw_config || {
		enabled: true,
		min_amount: 100000,
		fee_percent: 10,
		min_f1: 2,
		wallet_transfer_min: 10000,
		wallet_bonus_percent: 2,
		min_f1_deposit: 100000,
		max_combined_percent: 15,
		block_same_ip: true,
		f1_min_spend_ratio_percent: 20,
	};

	const showRewardsTab = Boolean(
		modules.affiliate_rewards !== false && affiliate?.rewards?.enabled !== false,
	);

	return (
		<PageWrapper title='Đặc quyền S88'>
			<SubHeader>
				<SubHeaderLeft>
					<div className='s88-hub-icon-chip is-crimson is-lg me-3'>
						<Icon icon='BusinessCenter' size='2x' />
					</div>
					<div>
						<div className='fw-bold fs-5'>Đặc quyền &amp; Hợp tác S88</div>
						<div className='small text-muted'>
							Hoa hồng 5 cấp · Tích điểm đổi quà · Web Con &amp; API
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
							<Icon icon='TrendingUp' size='sm' />
							<span>Hoa hồng Level</span>
						</button>
						{modules.affiliate_rewards !== false && (
							<button
								type='button'
								className={`s88-hub-tab ${
									activeTab === 'rewards' ? 'is-active' : ''
								}`}
								onClick={() => setActiveTab('rewards')}>
								<Icon icon='CardGiftcard' size='sm' />
								<span>Tích điểm &amp; Đổi quà</span>
							</button>
						)}
						<button
							type='button'
							className={`s88-hub-tab ${
								activeTab === 'childpanel' ? 'is-active' : ''
							}`}
							onClick={() => setActiveTab('childpanel')}>
							<Icon icon='Language' size='sm' />
							<span>Thuê Web Con</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'api' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('api')}>
							<Icon icon='Api' size='sm' />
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
							{/* Block 1: Priority Banking Burgundy-Plum & Champagne Gold Vector Partner Hero */}
							<div className='s88-aff-hero-lux mb-4'>
								<svg
									className='s88-aff-priority-svg'
									viewBox='0 0 1200 340'
									preserveAspectRatio='xMidYMid slice'
									fill='none'
									aria-hidden='true'>
									<defs>
										<linearGradient
											id='s88PrioWaveGrad'
											x1='0%'
											y1='100%'
											x2='100%'
											y2='0%'>
											<stop
												offset='0%'
												stopColor='#f6e3b4'
												stopOpacity='0.02'
											/>
											<stop
												offset='36%'
												stopColor='#e2bd74'
												stopOpacity='0.14'
											/>
											<stop
												offset='72%'
												stopColor='#f6e3b4'
												stopOpacity='0.34'
											/>
											<stop
												offset='100%'
												stopColor='#a67c32'
												stopOpacity='0.16'
											/>
										</linearGradient>
										<linearGradient
											id='s88PrioPetalGrad'
											x1='0%'
											y1='0%'
											x2='100%'
											y2='100%'>
											<stop
												offset='0%'
												stopColor='#fdf0c9'
												stopOpacity='0.48'
											/>
											<stop
												offset='50%'
												stopColor='#d8af60'
												stopOpacity='0.32'
											/>
											<stop
												offset='100%'
												stopColor='#9e6e2c'
												stopOpacity='0.14'
											/>
										</linearGradient>
										<radialGradient
											id='s88PrioLotusGlow'
											cx='64%'
											cy='52%'
											r='28%'>
											<stop
												offset='0%'
												stopColor='#f6ce78'
												stopOpacity='0.18'
											/>
											<stop
												offset='55%'
												stopColor='#b45309'
												stopOpacity='0.06'
											/>
											<stop
												offset='100%'
												stopColor='#000000'
												stopOpacity='0'
											/>
										</radialGradient>
									</defs>

									{/* Warm focal aura behind the lotus motif */}
									<rect
										x='0'
										y='0'
										width='1200'
										height='340'
										fill='url(#s88PrioLotusGlow)'
									/>

									{/* Layer 1: Sweeping Imperial Dragon-Wave / Silk Guilloché Ribbons */}
									<g
										stroke='url(#s88PrioWaveGrad)'
										strokeLinecap='round'>
										<path
											d='M-40 315 C190 250, 390 328, 635 208 C830 112, 995 148, 1240 42'
											strokeWidth='1.1'
											opacity='0.95'
										/>
										<path
											d='M-40 296 C198 232, 404 304, 646 190 C840 98, 1006 132, 1240 24'
											strokeWidth='0.95'
											opacity='0.82'
										/>
										<path
											d='M-40 278 C206 214, 418 282, 658 172 C850 84, 1018 118, 1240 8'
											strokeWidth='0.85'
											opacity='0.68'
										/>
										<path
											d='M-40 258 C215 198, 434 258, 670 156 C862 72, 1030 104, 1240 -8'
											strokeWidth='0.8'
											opacity='0.52'
										/>
										<path
											d='M-40 334 C220 282, 460 332, 710 226 C900 144, 1055 186, 1240 96'
											strokeWidth='0.9'
											opacity='0.65'
										/>
										<path
											d='M-40 350 C235 300, 480 342, 728 242 C922 162, 1072 204, 1240 120'
											strokeWidth='0.8'
											opacity='0.48'
										/>
										<path
											d='M180 360 C410 270, 560 198, 760 175 C945 154, 1070 258, 1240 220'
											strokeWidth='0.9'
											opacity='0.56'
										/>
										<path
											d='M260 360 C455 256, 590 176, 775 158 C960 140, 1090 226, 1240 190'
											strokeWidth='0.75'
											opacity='0.38'
										/>
									</g>

									{/* Layer 2: Subtle Guilloché Medallion Arcs */}
									<g
										stroke='url(#s88PrioPetalGrad)'
										fill='none'>
										<circle
											cx='748'
											cy='172'
											r='188'
											strokeWidth='0.85'
											opacity='0.36'
										/>
										<circle
											cx='748'
											cy='172'
											r='156'
											strokeWidth='0.8'
											strokeDasharray='3 6'
											opacity='0.42'
										/>
										<circle
											cx='748'
											cy='172'
											r='126'
											strokeWidth='0.9'
											opacity='0.32'
										/>
									</g>

									{/* Layer 3: Blooming Layered Priority Lotus Petals */}
									<g
										transform='translate(748 172)'
										stroke='url(#s88PrioPetalGrad)'
										strokeLinejoin='round'
										fill='none'>
										{/* Outer halo petals (12 petals rotated cleanly) */}
										{[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map(
											(deg) => (
												<g
													key={`lp-out-${deg}`}
													transform={`rotate(${deg})`}>
													<path
														d='M0 -34 C22 -64, 24 -102, 0 -132 C-24 -102, -22 -64, 0 -34 Z'
														strokeWidth='0.9'
														opacity='0.44'
													/>
													<path
														d='M0 -42 L0 -122'
														strokeWidth='0.65'
														opacity='0.26'
													/>
												</g>
											),
										)}
										{/* Mid filigree petals offset 15° */}
										{[15, 45, 75, 105, 135, 165, 195, 225, 255, 285, 315, 345].map(
											(deg) => (
												<g
													key={`lp-mid-${deg}`}
													transform={`rotate(${deg})`}>
													<path
														d='M0 -24 C17 -46, 16 -78, 0 -100 C-16 -78, -17 -46, 0 -24 Z'
														strokeWidth='0.95'
														opacity='0.52'
													/>
												</g>
											),
										)}
										{/* Inner crisp lotus core */}
										{[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
											<path
												key={`lp-in-${deg}`}
												transform={`rotate(${deg})`}
												d='M0 -12 C11 -26, 10 -46, 0 -62 C-10 -46, -11 -26, 0 -12 Z'
												strokeWidth='1.05'
												opacity='0.62'
											/>
										))}
										<circle
											cx='0'
											cy='0'
											r='10'
											strokeWidth='1.05'
											opacity='0.66'
										/>
										<circle
											cx='0'
											cy='0'
											r='3.5'
											fill='#f6e3b4'
											fillOpacity='0.55'
											stroke='none'
										/>
									</g>
								</svg>
								<div className='row g-4 align-items-center position-relative'>
									<div className='col-lg-7'>
										<div className='d-flex flex-wrap align-items-center gap-2 mb-3'>
											<span className='s88-partner-rank-pill'>
												<Icon icon='MilitaryTech' size='lg' />
												<span>
													LV.{currentAffLevel.level} ·{' '}
													{currentAffLevel.name} ·{' '}
													{currentAffLevel.percent}%
												</span>
											</span>
											{f1WelcomePct > 0 && (
												<span className='s88-partner-live-pill'>
													<Icon icon='CardGiftcard' size='lg' />
													<span>
														F1 nạp đầu +{f1WelcomePct}%
														{f1WelcomeMax > 0
															? ` (tối đa ${formatVnd(f1WelcomeMax)})`
															: ''}
													</span>
												</span>
											)}
											{affiliate && !affiliate.enabled && (
												<span className='badge bg-l10-warning text-warning'>
													Tạm tắt bởi quản trị viên
												</span>
											)}
										</div>
										<h3 className='s88-partner-hero-title mb-2'>
											Hoa hồng trọn đời đến{' '}
											<span className='s88-partner-gold-text'>
												{affiliate?.max_commission_percent || 15}%
											</span>
										</h3>
										<p className='s88-partner-hero-sub mb-3'>
											Giới thiệu F1 nhận hoa hồng tự động, tích điểm đổi Vàng
											24K &amp; quà VIP.
										</p>
										<div className='s88-aff-ref-capsule'>
											<Input
												id='aff-ref-link'
												className='s88-partner-ref-input font-monospace'
												value={referralLink}
												readOnly
											/>
											<button
												type='button'
												className='s88-partner-copy-btn'
												onClick={() =>
													handleCopy(
														'Đã sao chép link giới thiệu',
														referralLink,
													)
												}>
												<Icon icon='ContentCopy' size='sm' />
												<span>Sao chép link</span>
											</button>
											<button
												type='button'
												className='s88-partner-share-btn'
												onClick={() =>
													handleCopy(
														'Đã sao chép mẫu bài đăng chia sẻ',
														shareCaption,
													)
												}>
												<Icon icon='Share' size='sm' />
												<span className='d-none d-sm-inline'>
													Mẫu chia sẻ
												</span>
											</button>
										</div>
									</div>

									<div className='col-lg-5'>
										<div className='s88-aff-wallet-card'>
											<div className='d-flex align-items-center justify-content-between gap-2 mb-2'>
												<span className='s88-aff-vault-lbl mb-0'>
													HOA HỒNG KHẢ DỤNG
												</span>
												<span className='s88-aff-chip-badge'>
													S88 PARTNER
												</span>
											</div>
											<div className='s88-aff-vault-bal s88-num mb-3'>
												{formatVnd(affBalance)}
											</div>
											<div className='s88-aff-card-prog mb-3'>
												<div className='d-flex justify-content-between align-items-center gap-2 mb-1'>
													<span className='s88-aff-card-prog-lbl'>
														{nextAffLevel
															? `Tiến độ lên LV.${nextAffLevel.level} ${nextAffLevel.name} (${nextAffLevel.percent}%)`
															: 'Đã đạt cấp bậc cao nhất'}
													</span>
													<span className='s88-aff-card-prog-pct s88-num'>
														{levelProgressPct}%
													</span>
												</div>
												<div className='s88-partner-progress-track'>
													<div
														className='s88-partner-progress-fill'
														style={{ width: `${levelProgressPct}%` }}
													/>
												</div>
											</div>
											<div className='s88-aff-wallet-stats mb-3'>
												<div className='s88-aff-vault-stat'>
													<span className='s88-aff-vault-stat-lbl'>
														F1 đã nạp
													</span>
													<span className='s88-aff-vault-stat-val s88-num'>
														{activeRefs}/{affiliate?.referred_count || 0}
													</span>
												</div>
												<div className='s88-aff-vault-stat'>
													<span className='s88-aff-vault-stat-lbl'>
														Tổng nạp F1
													</span>
													<span className='s88-aff-vault-stat-val s88-num'>
														{formatVnd(totalF1Dep)}
													</span>
												</div>
												<div className='s88-aff-vault-stat'>
													<span className='s88-aff-vault-stat-lbl'>
														Tổng đã nhận
													</span>
													<span className='s88-aff-vault-stat-val is-gold s88-num'>
														{formatVnd(affiliate?.total_earned || 0)}
													</span>
												</div>
											</div>
											<div className='s88-aff-card-actions'>
												<button
													type='button'
													className='s88-aff-card-btn is-gold'
													onClick={() =>
														navigate('/deposit?tab=withdraw&mode=wallet')
													}>
													<Icon icon='Bolt' size='sm' />
													<span>
														Quy đổi (+{wdCfg.wallet_bonus_percent}%)
													</span>
												</button>
												<button
													type='button'
													className='s88-aff-card-btn is-outline'
													onClick={() =>
														navigate('/deposit?tab=withdraw&mode=bank')
													}>
													<Icon icon='AccountBalance' size='sm' />
													<span>Rút ngân hàng</span>
												</button>
											</div>
										</div>
									</div>
								</div>
							</div>

							{/* Block 2 + 3: Richly Ornamented Parallel 5-Tier Roadmap (6 cols) & Income + Gift Estimator (6 cols) */}
							{(() => {
								const publicBase = process.env.PUBLIC_URL || '';
								const clampedAvgDep = Math.min(estAvgDeposit, estBounds.maxAvgDep);
								const refsPct = Math.max(
									0,
									Math.min(
										100,
										((estRefs - 1) / Math.max(1, estBounds.maxRefs - 1)) * 100,
									),
								);
								const avgDepPct = Math.max(
									0,
									Math.min(
										100,
										((clampedAvgDep - 200000) /
											Math.max(1, estBounds.maxAvgDep - 200000)) *
											100,
									),
								);
								const tierIcons = [
									'Stars',
									'Bolt',
									'Verified',
									'MilitaryTech',
									'EmojiEvents',
								] as const;
								const quickScenarios = [
									{ label: 'Mới (3 F1)', refs: 3, avg: 1000000 },
									{ label: 'Cộng tác (10 F1)', refs: 10, avg: 2000000 },
									{ label: 'Đại sứ (25 F1)', refs: 25, avg: 3000000 },
									{ label: 'Kim Cương (50 F1)', refs: 50, avg: 4000000 },
								];
								const giftThumbSrc = estResult.unlockedGift?.image_url
									? estResult.unlockedGift.image_url.startsWith('/assets/')
										? `${publicBase}${estResult.unlockedGift.image_url}?v=9`
										: estResult.unlockedGift.image_url
									: `${publicBase}/assets/s88/rewards/gold-1-phan.jpg?v=9`;

								return (
									<div className='row g-4 mb-4 align-items-stretch'>
										{/* Left Card (6 cols): Ornate Vertical 5-Tier Roadmap */}
										<div className='col-xl-6 d-flex'>
											<div className='s88-tier-rail-card is-ornate w-100 d-flex flex-column'>
												<svg
													className='s88-card-ornament'
													viewBox='0 0 260 220'
													fill='none'
													aria-hidden='true'>
													<circle
														cx='220'
														cy='30'
														r='120'
														stroke='rgba(217,119,6,0.14)'
														strokeWidth='1'
													/>
													<circle
														cx='220'
														cy='30'
														r='86'
														stroke='rgba(225,29,46,0.12)'
														strokeWidth='1'
														strokeDasharray='4 5'
													/>
													<circle
														cx='220'
														cy='30'
														r='52'
														stroke='rgba(217,119,6,0.16)'
														strokeWidth='1'
													/>
												</svg>

												<div className='s88-tier-rail-head position-relative'>
													<div className='d-flex align-items-center gap-2'>
														<span className='s88-est-ico is-crimson'>
															<Icon icon='EmojiEvents' size='sm' />
														</span>
														<div>
															<div className='s88-est-title'>
																Lộ trình 5 Cấp bậc hoa hồng
															</div>
															<div className='s88-est-sub d-none d-sm-block'>
																Tự động nâng cấp khi đủ F1 nạp từ{' '}
																{formatVnd(
																	wdCfg.min_f1_deposit || 100000,
																)}
															</div>
														</div>
													</div>
													{showRewardsTab && (
														<button
															type='button'
															className='s88-vault-rewards-link'
															onClick={() => setActiveTab('rewards')}>
															<Icon icon='CardGiftcard' size='sm' />
															<span>
																Kho Quà ·{' '}
																{formatNumber(
																	affiliate?.rewards
																		?.points_available || 0,
																)}{' '}
																đ
															</span>
															<Icon icon='ArrowForward' size='sm' />
														</button>
													)}
												</div>

												<div className='s88-tier-vlist flex-grow-1 position-relative'>
													{affLevels.map((lv, idx) => {
														const isCurrent =
															lv.level === currentAffLevel.level;
														const isUnlocked =
															lv.level < currentAffLevel.level;
														const tierNum = Math.min(
															5,
															Math.max(1, lv.level),
														);
														const rowIcon =
															tierIcons[idx] || 'Stars';
														return (
															<div
																key={lv.level}
																className={classNames(
																	's88-tier-vrow',
																	`tier-${tierNum}`,
																	{
																		'is-current': isCurrent,
																		'is-unlocked': isUnlocked,
																	},
																)}>
																<span
																	className='s88-tier-vrow-motif'
																	aria-hidden='true'
																/>
																<div className='d-flex align-items-center gap-3 min-w-0 position-relative'>
																	<span className='s88-tier-vico'>
																		<Icon
																			icon={rowIcon}
																			size='sm'
																		/>
																	</span>
																	<div className='min-w-0 lh-sm'>
																		<div className='d-flex align-items-center gap-2'>
																			<span className='s88-tier-vcode s88-num'>
																				LV.{lv.level}
																			</span>
																			<span className='s88-tier-vname text-truncate'>
																				{lv.name}
																			</span>
																		</div>
																		<div className='s88-tier-vreq s88-num text-truncate'>
																			{lv.level === 1
																				? 'Mở sẵn khi đăng ký · Không cần điều kiện'
																				: `Từ ${lv.min_active_refs} F1 đã nạp · Tổng nạp F1 từ ${formatVnd(
																						lv.min_f1_deposited,
																				  )}`}
																		</div>
																	</div>
																</div>
																<div className='d-flex align-items-center gap-2 flex-shrink-0 position-relative'>
																	{isCurrent ? (
																		<span className='s88-tier-cur-pill'>
																			<span
																				className='s88-tier-live-dot'
																				aria-hidden='true'
																			/>
																			Đang đạt
																		</span>
																	) : isUnlocked ? (
																		<span className='s88-tier-done-ico'>
																			<Icon
																				icon='CheckCircle'
																				size='sm'
																			/>
																		</span>
																	) : tierNum === 5 ? (
																		<span className='s88-tier-max-pill'>
																			MAX
																		</span>
																	) : null}
																	<span className='s88-tier-vpct s88-num'>
																		{lv.percent}%
																	</span>
																</div>
															</div>
														);
													})}
												</div>
											</div>
										</div>

										{/* Right Card (6 cols): Ornate Income & Gift Unlock Estimator */}
										<div className='col-xl-6 d-flex'>
											<div className='s88-est-strip is-ornate w-100 d-flex flex-column justify-content-between gap-3'>
												<svg
													className='s88-card-ornament'
													viewBox='0 0 260 220'
													fill='none'
													aria-hidden='true'>
													<circle
														cx='225'
														cy='25'
														r='115'
														stroke='rgba(225,29,46,0.12)'
														strokeWidth='1'
													/>
													<circle
														cx='225'
														cy='25'
														r='78'
														stroke='rgba(245,158,11,0.16)'
														strokeWidth='1'
														strokeDasharray='3 5'
													/>
												</svg>

												<div className='position-relative'>
													<div className='s88-est-head-row mb-2'>
														<div className='d-flex align-items-center gap-2'>
															<span className='s88-est-ico'>
																<Icon icon='Calculate' size='sm' />
															</span>
															<div>
																<div className='s88-est-title'>
																	Ước tính thu nhập &amp; điểm quà
																</div>
																<div className='s88-est-sub d-none d-sm-block'>
																	Kéo thanh trượt để tính hoa hồng
																	&amp; điểm quà dự kiến
																</div>
															</div>
														</div>
														<span className='s88-est-vol-chip s88-num'>
															Doanh số:{' '}
															<strong>
																{formatCompactVnd(
																	estResult.monthlyVol,
																)}
															</strong>
															/th
														</span>
													</div>

													{/* 4 Instant Scenario Pills */}
													<div className='s88-est-presets mb-3'>
														{quickScenarios.map((sc) => {
															const isSel =
																estRefs === sc.refs &&
																clampedAvgDep === sc.avg;
															return (
																<button
																	key={sc.label}
																	type='button'
																	className={classNames(
																		's88-est-preset s88-num',
																		{ 'is-active': isSel },
																	)}
																	onClick={() => {
																		setEstRefs(sc.refs);
																		setEstAvgDeposit(sc.avg);
																	}}>
																	{sc.label}
																</button>
															);
														})}
													</div>

													<div className='row g-2'>
														<div className='col-sm-6'>
															<div className='s88-est-control'>
																<div className='d-flex justify-content-between align-items-center mb-2'>
																	<span className='s88-est-lbl'>
																		Số F1 nạp / tháng
																	</span>
																	<span className='s88-est-val s88-num'>
																		{estRefs} F1
																	</span>
																</div>
																<input
																	type='range'
																	className='s88-range-slider'
																	min={1}
																	max={estBounds.maxRefs}
																	step={1}
																	value={estRefs}
																	style={
																		{
																			'--range-pct': `${refsPct}%`,
																		} as React.CSSProperties
																	}
																	onChange={(e) =>
																		setEstRefs(
																			Number(e.target.value),
																		)
																	}
																/>
															</div>
														</div>
														<div className='col-sm-6'>
															<div className='s88-est-control'>
																<div className='d-flex justify-content-between align-items-center mb-2'>
																	<span className='s88-est-lbl'>
																		Mức nạp TB / F1
																	</span>
																	<span className='s88-est-val s88-num'>
																		{formatVnd(clampedAvgDep)}
																	</span>
																</div>
																<input
																	type='range'
																	className='s88-range-slider'
																	min={200000}
																	max={estBounds.maxAvgDep}
																	step={200000}
																	value={clampedAvgDep}
																	style={
																		{
																			'--range-pct': `${avgDepPct}%`,
																		} as React.CSSProperties
																	}
																	onChange={(e) =>
																		setEstAvgDeposit(
																			Number(e.target.value),
																		)
																	}
																/>
															</div>
														</div>
													</div>
												</div>

												{/* Unified Theme-Consistent Revenue + Points + Gift + Guide Stack */}
												<div className='s88-est-unified-stack'>
													{/* Primary 3-Metric Result Strip */}
													<div className='s88-est-kpi-band'>
														<div className='s88-est-kpi-cell is-main'>
															<div className='s88-est-kpi-lbl'>
																Hoa hồng dự kiến / tháng
															</div>
															<div className='s88-est-kpi-val is-primary s88-num'>
																+{formatVnd(estResult.monthlyIncome)}
															</div>
															<span className='s88-est-kpi-badge'>
																LV.{estResult.level.level} ·{' '}
																{estResult.level.name} ·{' '}
																{estResult.level.percent}%
															</span>
														</div>

														<div className='s88-est-kpi-cell'>
															<div className='s88-est-kpi-lbl'>
																Đổi về Ví (+
																{affiliate?.withdraw_config
																	?.wallet_bonus_percent ?? 2}
																%)
															</div>
															<div className='s88-est-kpi-val is-emerald s88-num'>
																+
																{formatVnd(
																	estResult.mainAccountIncome,
																)}
															</div>
															<span className='s88-est-kpi-sub'>
																Cộng ngay 0% phí
															</span>
														</div>

														{showRewardsTab && (
															<div className='s88-est-kpi-cell'>
																<div className='s88-est-kpi-lbl'>
																	Điểm quà / tháng
																</div>
																<div className='s88-est-kpi-val is-amber s88-num'>
																	+
																	{formatNumber(
																		estResult.monthlyPoints,
																	)}{' '}
																	điểm
																</div>
																<span className='s88-est-kpi-sub'>
																	Tự động tích lũy
																</span>
															</div>
														)}
													</div>

													{/* Matching Gift Unlock Preview Row */}
													{showRewardsTab && estResult.unlockedGift && (
														<button
															type='button'
															className='s88-est-gift-row'
															onClick={() => setActiveTab('rewards')}>
															<div className='s88-est-gift-thumb'>
																<img
																	src={giftThumbSrc}
																	alt={
																		estResult.unlockedGift.name
																	}
																/>
															</div>
															<div className='min-w-0 text-start flex-grow-1'>
																<div className='d-flex flex-wrap align-items-center justify-content-between gap-2 mb-1'>
																	<span className='s88-est-gift-kicker'>
																		Đủ điểm đổi quà mỗi tháng
																	</span>
																	<span className='s88-est-gift-cost s88-num'>
																		{formatNumber(
																			estResult.unlockedGift
																				.points_cost,
																		)}{' '}
																		điểm
																	</span>
																</div>
																<div className='d-flex flex-wrap align-items-center justify-content-between gap-2'>
																	<span className='s88-est-gift-name text-truncate'>
																		{
																			estResult.unlockedGift
																				.name
																		}
																	</span>
																	<span className='s88-est-gift-link'>
																		Mở Kho Quà →
																	</span>
																</div>
															</div>
														</button>
													)}

													{/* Concise Formula & Partner Earnings Guide */}
													<div className='s88-est-guide-box'>
														<div className='s88-est-guide-head'>
															<Icon icon='Info' size='sm' />
															<span>
																Cách tính hoa hồng &amp; điểm quà đối
																tác
															</span>
														</div>
														<ul className='s88-est-guide-list'>
															<li>
																<strong>Hoa hồng trọn đời:</strong>{' '}
																Tự động cộng ngay khi F1 nạp tiền
																thành công (từ{' '}
																<strong>5% đến 15%</strong> tùy cấp
																bậc).
															</li>
															<li>
																<strong>Điểm đổi quà VIP:</strong>{' '}
																Mỗi{' '}
																<strong className='s88-num'>
																	{formatVnd(
																		estBounds.vndPerPoint,
																	)}
																</strong>{' '}
																F1 nạp tích lũy{' '}
																<strong>+1 điểm</strong> đổi tiền
																ví, thiết bị Apple hoặc Vàng 9999.
															</li>
															<li>
																<strong>Rút &amp; Quy đổi:</strong>{' '}
																Đổi sang Tài khoản chính nhận thêm{' '}
																<strong>
																	+
																	{affiliate?.withdraw_config
																		?.wallet_bonus_percent ?? 2}
																	%
																</strong>{' '}
																hoặc rút trực tiếp về ngân hàng.
															</li>
														</ul>
													</div>
												</div>
											</div>
										</div>
									</div>
								);
							})()}

							{/* Block 4: Unified Tabbed Partner Activity History */}
							<div className='s88-partner-history-card mb-0'>
								<div className='s88-partner-history-head'>
									<div className='d-flex align-items-center gap-2'>
										<span className='s88-est-ico is-indigo'>
											<Icon icon='History' size='sm' />
										</span>
										<div>
											<div className='s88-est-title'>Lịch sử đối tác</div>
											<div className='s88-est-sub'>
												Theo dõi F1, hoa hồng phát sinh và lịch sử rút tiền
											</div>
										</div>
									</div>
									<div className='s88-pill-switch s88-partner-switch'>
										<button
											type='button'
											className={classNames('s88-pill-switch-btn', {
												'is-active': historyTab === 'refs',
											})}
											onClick={() => setHistoryTab('refs')}>
											Bạn bè F1
										</button>
										<button
											type='button'
											className={classNames('s88-pill-switch-btn', {
												'is-active': historyTab === 'commissions',
											})}
											onClick={() => setHistoryTab('commissions')}>
											Hoa hồng
										</button>
										<button
											type='button'
											className={classNames('s88-pill-switch-btn', {
												'is-active': historyTab === 'payouts',
											})}
											onClick={() => setHistoryTab('payouts')}>
											Rút &amp; Quy đổi
										</button>
									</div>
								</div>

								<div className='s88-partner-table-wrap'>
									<div className='table-responsive'>
										{historyTab === 'refs' && (
											<table className='table table-modern table-hover align-middle mb-0 s88-partner-table'>
												<thead>
													<tr>
														<th
															className='text-center'
															style={{ width: 64 }}>
															STT
														</th>
														<th>Tài khoản</th>
														<th>Tổng nạp</th>
														<th>Chi tiêu thật</th>
														<th>Ngày tham gia</th>
													</tr>
												</thead>
												<tbody>
													{!affiliate ||
													affiliate.referred_users.length === 0 ? (
														<tr>
															<td colSpan={5} className='border-0'>
																<div className='s88-partner-empty'>
																	<span className='s88-partner-empty-ico'>
																		<Icon
																			icon='People'
																			size='sm'
																		/>
																	</span>
																	<span>
																		Chưa có bạn bè đăng ký qua
																		link của bạn.
																	</span>
																</div>
															</td>
														</tr>
													) : (
														affiliate.referred_users.map((u, idx) => (
															<tr key={u.id}>
																<td className='text-center'>
																	<span className='s88-stt-badge s88-num'>
																		{idx + 1}
																	</span>
																</td>
																<td>
																	<div className='fw-bold'>
																		@{u.username}
																	</div>
																	<div className='small text-muted'>
																		{u.full_name}
																	</div>
																</td>
																<td className='fw-semibold text-primary s88-num'>
																	{formatVnd(u.total_deposited)}
																</td>
																<td className='fw-semibold text-success s88-num'>
																	{formatVnd(u.total_spent || 0)}
																</td>
																<td className='small text-muted'>
																	{formatDateTime(u.created_at)}
																</td>
															</tr>
														))
													)}
												</tbody>
											</table>
										)}

										{historyTab === 'commissions' && (
											<table className='table table-modern table-hover align-middle mb-0 s88-partner-table'>
												<thead>
													<tr>
														<th
															className='text-center'
															style={{ width: 64 }}>
															STT
														</th>
														<th>Thành viên</th>
														<th>Số tiền nạp</th>
														<th>Hoa hồng nhận</th>
														<th>Thời gian</th>
													</tr>
												</thead>
												<tbody>
													{!affiliate ||
													affiliate.commissions.length === 0 ? (
														<tr>
															<td colSpan={5} className='border-0'>
																<div className='s88-partner-empty'>
																	<span className='s88-partner-empty-ico'>
																		<Icon
																			icon='Payments'
																			size='sm'
																		/>
																	</span>
																	<span>
																		Chưa có giao dịch hoa hồng
																		phát sinh.
																	</span>
																</div>
															</td>
														</tr>
													) : (
														affiliate.commissions.map((c, idx) => (
															<tr key={c.id}>
																<td className='text-center'>
																	<span className='s88-stt-badge s88-num'>
																		{idx + 1}
																	</span>
																</td>
																<td className='fw-semibold'>
																	@{c.referred_username}
																</td>
																<td className='small text-muted s88-num'>
																	{formatVnd(c.deposit_amount)}
																</td>
																<td className='fw-bold text-success s88-num'>
																	+{formatVnd(c.commission_amount)}{' '}
																	<span className='badge bg-l10-success text-success ms-1'>
																		{c.commission_percent}%
																	</span>
																</td>
																<td className='small text-muted'>
																	{formatDateTime(c.created_at)}
																</td>
															</tr>
														))
													)}
												</tbody>
											</table>
										)}

										{historyTab === 'payouts' && (
											<table className='table table-modern table-hover align-middle mb-0 s88-partner-table'>
												<thead>
													<tr>
														<th
															className='text-center'
															style={{ width: 64 }}>
															STT
														</th>
														<th>Mã GD</th>
														<th>Hình thức</th>
														<th>Trừ Hoa hồng</th>
														<th>Thực nhận</th>
														<th>Trạng thái</th>
														<th>Thời gian</th>
													</tr>
												</thead>
												<tbody>
													{!affiliate?.withdrawals ||
													affiliate.withdrawals.length === 0 ? (
														<tr>
															<td colSpan={7} className='border-0'>
																<div className='s88-partner-empty'>
																	<span className='s88-partner-empty-ico'>
																		<Icon
																			icon='ReceiptLong'
																			size='sm'
																		/>
																	</span>
																	<span>
																		Chưa có lệnh rút tiền hoặc
																		quy đổi số dư nào.
																	</span>
																</div>
															</td>
														</tr>
													) : (
														affiliate.withdrawals.map((w, idx) => (
															<tr key={w.id}>
																<td className='text-center'>
																	<span className='s88-stt-badge s88-num'>
																		{idx + 1}
																	</span>
																</td>
																<td className='font-monospace small fw-bold'>
																	{w.code}
																</td>
																<td className='small'>
																	{w.type ===
																	'wallet_transfer' ? (
																		<span className='fw-semibold text-primary'>
																			Quy đổi về Tài khoản
																			chính
																		</span>
																	) : (
																		<div>
																			<div className='fw-semibold'>
																				Rút về {w.bank_name}
																			</div>
																			<div className='text-muted font-monospace'>
																				{w.bank_account_no}
																			</div>
																		</div>
																	)}
																</td>
																<td className='small fw-semibold s88-num'>
																	-{formatVnd(w.gross_amount)}
																</td>
																<td className='small fw-bold text-success s88-num'>
																	+{formatVnd(w.net_amount)}
																	{w.bonus_amount > 0 && (
																		<span className='badge bg-l10-success text-success ms-1'>
																			+
																			{formatVnd(
																				w.bonus_amount,
																			)}
																		</span>
																	)}
																	{w.fee_amount > 0 && (
																		<span className='text-muted ms-1'>
																			(phí {w.fee_percent}%)
																		</span>
																	)}
																</td>
																<td>
																	<span
																		className={`badge bg-l10-${
																			w.status === 'approved'
																				? 'success'
																				: w.status ===
																				  'rejected'
																				? 'danger'
																				: 'warning'
																		} text-${
																			w.status === 'approved'
																				? 'success'
																				: w.status ===
																				  'rejected'
																				? 'danger'
																				: 'warning'
																		}`}>
																		{w.status === 'approved'
																			? w.type ===
																			  'wallet_transfer'
																				? 'Đã cộng TK chính'
																				: 'Đã chuyển khoản'
																			: w.status ===
																			  'rejected'
																			? 'Đã hoàn số dư HH'
																			: 'Đang đối soát'}
																	</span>
																</td>
																<td className='small text-muted'>
																	{formatDateTime(w.created_at)}
																</td>
															</tr>
														))
													)}
												</tbody>
											</table>
										)}
									</div>
								</div>
							</div>
						</>
					))}

				{/* ==================== TAB 1B: REWARD QUEST (POINTS & 8 GIFTS) ==================== */}
				{activeTab === 'rewards' &&
					(loadingAff ? (
						<div className='text-center py-5'>
							<Spinner color='primary' size='3rem' />
						</div>
					) : affiliate?.rewards ? (
						<PartnerRewardsSection
							rewards={affiliate.rewards}
							activeRefs={activeRefs}
							totalF1Deposited={totalF1Dep}
							totalF1Spent={Number(affiliate.total_f1_spent || 0)}
							currentLevelLabel={`LV.${currentAffLevel.level} ${currentAffLevel.name}`}
							onRedeemed={loadAffiliate}
						/>
					) : null)}

				{/* ==================== TAB 2: WHITE-LABEL CHILD PANEL (SYMMETRIC 50/50 + FULL-WIDTH LIST) ==================== */}
				{activeTab === 'childpanel' && (
					<>
						<div className='row g-4 align-items-stretch mb-4'>
							{/* LEFT (6/12): Turnkey Setup Form */}
							<div className='col-lg-6 d-flex'>
								<Card stretch className='w-100 mb-0'>
									<CardHeader borderSize={1}>
										<CardLabel icon='Language' iconColor='primary'>
											<CardTitle>Khởi tạo Web Con</CardTitle>
											<CardSubTitle>
												Tên miền riêng · Tự cài giá bán · Đồng bộ kho S88
											</CardSubTitle>
										</CardLabel>
										<span className='badge bg-l10-warning text-warning fw-bold px-3 py-2 rounded-pill s88-num flex-shrink-0'>
											{formatVnd(cpPrice)}/tháng
										</span>
									</CardHeader>
									<CardBody className='d-flex flex-column'>
										<form
											onSubmit={handleSubmitChildPanel}
											className='d-flex flex-column justify-content-between gap-3 flex-grow-1'>
											<div>
												<div className='s88-ns-box mb-3 small'>
													<div className='fw-bold mb-1'>
														Bước 1: Trỏ Nameservers về S88 Cloud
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
																	className='btn btn-link btn-sm p-0 text-decoration-none fw-semibold'
																	onClick={() =>
																		handleCopy(ns, ns)
																	}>
																	Copy
																</button>
															</div>
														))}
													</div>
												</div>

												<div className='row g-3'>
													<div className='col-sm-6'>
														<label
															htmlFor='cp-domain'
															className='form-label s88-field-label'>
															<span>Tên miền của bạn</span>
														</label>
														<Input
															id='cp-domain'
															placeholder='VD: daily.tenmien.vn'
															value={cpDomain}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) => setCpDomain(e.target.value)}
															required
														/>
													</div>
													<div className='col-sm-6'>
														<label
															htmlFor='cp-brand'
															className='form-label s88-field-label'>
															<span>Tên thương hiệu</span>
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
															<span>Tiền tệ hiển thị</span>
														</label>
														<select
															id='cp-cur'
															className='form-select'
															value={cpCurrency}
															onChange={(e) =>
																setCpCurrency(
																	e.target.value as
																		| 'VND'
																		| 'USD',
																)
															}>
															<option value='VND'>
																VND (Việt Nam)
															</option>
															<option value='USD'>
																USD (Quốc tế)
															</option>
														</select>
													</div>
												</div>
											</div>

											<div className='pt-1'>
												{(currentUser?.balance || 0) < cpPrice && (
													<div className='small text-danger fw-semibold mb-2'>
														Số dư thiếu{' '}
														{formatVnd(
															Math.max(
																0,
																cpPrice -
																	(currentUser?.balance || 0),
															),
														)}{' '}
														để khởi tạo Web Con.
													</div>
												)}
												<div className='d-flex gap-2'>
													<Button
														type='submit'
														className='flex-grow-1 fw-bold py-2 s88-hero-btn-primary'
														isDisable={
															submittingCp ||
															(currentUser?.balance || 0) < cpPrice
														}>
														{submittingCp && (
															<Spinner isSmall inButton isGrow />
														)}
														Khởi tạo ngay ({formatVnd(cpPrice)}/tháng)
													</Button>
													{(currentUser?.balance || 0) < cpPrice && (
														<Button
															color='success'
															icon='QrCode2'
															className='fw-bold'
															onClick={() => navigate('/deposit')}>
															Nạp tiền
														</Button>
													)}
												</div>
											</div>
										</form>
									</CardBody>
								</Card>
							</div>

							{/* RIGHT (6/12): Active Child Panels — Balanced Height With Setup Form */}
							<div className='col-lg-6 d-flex'>
								<Card stretch className='w-100 mb-0'>
									<CardHeader borderSize={1}>
										<CardLabel icon='Dns' iconColor='primary'>
											<CardTitle>
												Web Con của bạn ({childPanels.length})
											</CardTitle>
											<CardSubTitle>
												Theo dõi trạng thái kích hoạt &amp; thời hạn vận
												hành
											</CardSubTitle>
										</CardLabel>
										<span className='badge bg-l10-success text-success fw-bold px-3 py-2 rounded-pill s88-num flex-shrink-0'>
											{
												childPanels.filter((p) => p.status === 'active')
													.length
											}{' '}
											đang chạy
										</span>
									</CardHeader>
									<CardBody className='d-flex flex-column justify-content-between gap-3'>
										{childPanels.length === 0 ? (
											<>
												<div className='s88-cp-empty-stage'>
													<span className='s88-cp-empty-ico'>
														<Icon icon='Language' size='lg' />
													</span>
													<div className='fw-bold fs-6 mb-1'>
														Chưa có Web Con nào được khởi tạo
													</div>
													<p className='small text-muted mb-0'>
														Trỏ 2 Nameserver bên trái về S88 Cloud, nhập
														tên miền và bấm <strong>Khởi tạo ngay</strong>{' '}
														để đội ngũ kích hoạt hệ thống riêng cho bạn.
													</p>
												</div>

												<div className='s88-cp-perks-grid'>
													{[
														{
															icon: 'AccountBalance',
															label: 'Thương hiệu & Bank riêng',
														},
														{
															icon: 'SyncAlt',
															label: 'Đồng bộ kho S88 tự động',
														},
														{
															icon: 'VerifiedUser',
															label: 'Cài SSL & bàn giao trọn gói',
														},
													].map((item) => (
														<div
															key={item.label}
															className='s88-cp-perk-item'>
															<span className='s88-cp-perk-ico'>
																<Icon
																	icon={item.icon as any}
																	size='sm'
																/>
															</span>
															<span>{item.label}</span>
														</div>
													))}
												</div>
											</>
										) : (
											<div className='table-responsive s88-slim-scroll flex-grow-1'>
												<table className='table table-modern table-hover align-middle mb-0'>
													<thead>
														<tr>
															<th>Tên miền &amp; Thương hiệu</th>
															<th>Admin</th>
															<th>Trạng thái</th>
															<th className='text-end'>Hạn dùng</th>
														</tr>
													</thead>
													<tbody>
														{childPanels.map((p) => (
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
																<td className='small text-muted text-end s88-num'>
																	{formatDateTime(p.expires_at)}
																</td>
															</tr>
														))}
													</tbody>
												</table>
											</div>
										)}
									</CardBody>
								</Card>
							</div>
						</div>

						{/* BOTTOM FULL-WIDTH: 4-Step Setup & Operations Guide */}
						<Card className='w-100 mb-0'>
							<CardHeader borderSize={1}>
								<CardLabel icon='MenuBook' iconColor='info'>
									<CardTitle>Hướng dẫn khởi tạo &amp; vận hành Web Con</CardTitle>
									<CardSubTitle>
										Quy trình 4 bước sở hữu website kinh doanh dịch vụ mang
										thương hiệu riêng
									</CardSubTitle>
								</CardLabel>
								<span className='badge bg-l10-info text-info fw-bold px-3 py-2 rounded-pill flex-shrink-0'>
									Bàn giao trong 15 – 30 phút
								</span>
							</CardHeader>
							<CardBody>
								<div className='row g-3'>
									{[
										{
											step: '01',
											icon: 'Dns',
											tone: 'is-crimson',
											title: 'Trỏ Nameserver về S88 Cloud',
											desc: `Đăng nhập trang quản trị tên miền (Tenten, Mắt Bão, Namecheap, Cloudflare...) và đổi Nameserver sang ${cpNameservers.join(
												' / ',
											)}.`,
										},
										{
											step: '02',
											icon: 'EditNote',
											tone: 'is-cyan',
											title: 'Điền thông tin & Khởi tạo',
											desc: 'Nhập chính xác tên miền, tên thương hiệu hiển thị, tài khoản Admin và chọn đơn vị tiền tệ (VND hoặc USD) ở biểu mẫu phía trên.',
										},
										{
											step: '03',
											icon: 'VerifiedUser',
											tone: 'is-emerald',
											title: 'Cài SSL & Đồng bộ kho tự động',
											desc: 'Hệ thống tự cấp chứng chỉ bảo mật HTTPS, kết nối sẵn toàn bộ kho Dịch vụ MXH, Kho Tài Nguyên MMO và Phần mềm & AI từ S88.',
										},
										{
											step: '04',
											icon: 'AccountBalance',
											tone: 'is-gold',
											title: 'Tự cài giá bán & Bank nạp riêng',
											desc: 'Đăng nhập trang quản trị Web Con để gắn logo, tài khoản ngân hàng VietQR của riêng bạn và tự do điều chỉnh % lợi nhuận bán lẻ.',
										},
									].map((g) => (
										<div className='col-md-6 col-xl-3' key={g.step}>
											<div className='s88-cp-guide-step h-100'>
												<div className='d-flex align-items-center justify-content-between mb-2'>
													<span
														className={`s88-cp-guide-ico ${g.tone}`}>
														<Icon icon={g.icon as any} size='sm' />
													</span>
													<span className='s88-cp-guide-num s88-num'>
														BƯỚC {g.step}
													</span>
												</div>
												<div className='fw-bold small mb-1'>{g.title}</div>
												<div className='s88-cp-guide-desc'>{g.desc}</div>
											</div>
										</div>
									))}
								</div>

								<div className='s88-cp-guide-foot mt-3'>
									<div className='d-flex align-items-center gap-2 small'>
										<Icon icon='SupportAgent' size='sm' color='success' />
										<span>
											<strong>Cam kết hỗ trợ 1-1:</strong> Miễn phí bảo trì hạ
											tầng, cập nhật tính năng mới cùng hệ thống chính và hỗ
											trợ xử lý DNS 24/7 qua Ticket / Telegram.
										</span>
									</div>
								</div>
							</CardBody>
						</Card>
					</>
				)}

				{/* ==================== TAB 4: S88 API V2 DEVELOPER & RESELLER HUB ==================== */}
				{activeTab === 'api' && (
					<>
						{/* Credentials Bar */}
						<Card className='mb-4'>
							<CardHeader borderSize={1}>
								<CardLabel icon='Api' iconColor='primary'>
									<CardTitle>Kết nối API V2</CardTitle>
									<CardSubTitle>
										Đặt đơn MXH &amp; mua tài nguyên tự động qua POST JSON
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
											<span>API Key cá nhân</span>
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

						<div className='row g-4 align-items-stretch'>
							{/* Interactive Code Examples (Symmetric 6/12) */}
							<div className='col-lg-6 d-flex min-w-0'>
								<Card stretch className='w-100 mb-0 min-w-0'>
									<CardHeader borderSize={1}>
										<CardLabel icon='IntegrationInstructions' iconColor='info'>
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
									<CardBody className='d-flex flex-column min-w-0'>
										<div className='s88-api-toolbar mb-3'>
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

										<div className='s88-dev-terminal is-balanced flex-grow-1 d-flex flex-column'>
											<div className='s88-dev-terminal-bar'>
												<div className='d-flex align-items-center gap-1'>
													<span className='s88-term-dot is-red' />
													<span className='s88-term-dot is-amber' />
													<span className='s88-term-dot is-green' />
												</div>
												<span className='s88-term-title'>
													POST /api/v2 • {apiLang.toUpperCase()}
												</span>
											</div>
											<pre className='s88-dev-terminal-pre font-monospace flex-grow-1'>
												{apiCodeSnippet}
											</pre>
										</div>
									</CardBody>
								</Card>
							</div>

							{/* Live API Tester (Symmetric 6/12) */}
							<div className='col-lg-6 d-flex min-w-0'>
								<Card stretch className='w-100 mb-0 min-w-0'>
									<CardHeader borderSize={1}>
										<CardLabel icon='Bolt' iconColor='success'>
											<CardTitle>Kiểm tra API trực tiếp</CardTitle>
										</CardLabel>
										<span className='badge bg-l10-success text-success rounded-pill'>
											Live 99.9%
										</span>
									</CardHeader>
									<CardBody className='d-flex flex-column min-w-0'>
										<div className='s88-api-toolbar mb-3'>
											<div className='d-flex flex-wrap gap-2'>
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
											{apiTestOutput && (
												<Button
													size='sm'
													color='light'
													icon='ContentCopy'
													className='border'
													onClick={() =>
														handleCopy('JSON Response', apiTestOutput)
													}>
													Copy JSON
												</Button>
											)}
										</div>
										<div className='s88-dev-terminal is-balanced flex-grow-1 d-flex flex-column'>
											<div className='s88-dev-terminal-bar'>
												<div className='d-flex align-items-center gap-1'>
													<span className='s88-term-dot is-red' />
													<span className='s88-term-dot is-amber' />
													<span className='s88-term-dot is-green' />
												</div>
												<span className='s88-term-title'>
													JSON Response
												</span>
											</div>
											<pre className='s88-dev-terminal-pre font-monospace flex-grow-1'>
												{apiTestLoading
													? 'Đang gọi API S88...'
													: apiTestOutput ||
													  '// Chọn một lệnh phía trên để xem phản hồi JSON trực tiếp'}
											</pre>
										</div>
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
