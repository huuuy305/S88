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
	const [roiRevenue, setRoiRevenue] = useState<number>(30000000);
	const [roiMargin, setRoiMargin] = useState<number>(25);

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

	// Child Panel ROI computation
	const roiProfit = useMemo(() => {
		const gross = Math.round((roiRevenue * roiMargin) / 100);
		const net = Math.max(0, gross - cpPrice);
		return { gross, net };
	}, [roiRevenue, roiMargin, cpPrice]);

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
						<Icon icon='MilitaryTech' size='2x' />
					</div>
					<div>
						<div className='fw-bold fs-5'>Đặc quyền &amp; Hợp tác S88</div>
						<div className='small text-muted'>
							Hoa hồng 5 cấp • Đổi quà tích điểm • Web Con &amp; API V2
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
							{/* Block 1: Obsidian-Gold Fintech Partner Hero */}
							<div className='s88-aff-hero-lux mb-4'>
								<div className='s88-aff-hero-glow-a' aria-hidden='true' />
								<div className='s88-aff-hero-glow-b' aria-hidden='true' />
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
													<Icon icon='AutoAwesome' size='lg' />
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
											Chia sẻ link giới thiệu để tự động nhận hoa hồng khi F1
											nạp tiền và tích điểm đổi Vàng 9999, công nghệ VIP.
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
								const estTierNum = Math.min(
									5,
									Math.max(1, estResult.level.level),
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
																F1 nạp từ{' '}
																{formatVnd(
																	wdCfg.min_f1_deposit || 100000,
																)}{' '}
																· Tổng ưu đãi tối đa{' '}
																{wdCfg.max_combined_percent || 15}%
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
																				? 'Mở sẵn cho mọi thành viên'
																				: `Yêu cầu ${lv.min_active_refs} F1 hợp lệ · ${formatCompactVnd(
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
																	Chọn mốc nhanh hoặc kéo thanh
																	trượt để tính thưởng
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

												<div
													className={classNames(
														's88-est-result is-rich',
														`is-tier-${estTierNum}`,
													)}>
													<svg
														className='s88-est-result-pattern'
														viewBox='0 0 420 180'
														fill='none'
														preserveAspectRatio='xMidYMid slice'
														aria-hidden='true'>
														<circle
															cx='370'
															cy='24'
															r='112'
															stroke='rgba(255,255,255,0.07)'
															strokeWidth='1'
														/>
														<circle
															cx='370'
															cy='24'
															r='76'
															stroke='rgba(253,224,71,0.1)'
															strokeWidth='1'
														/>
														<path
															d='M-10 148 C90 105, 195 170, 310 120 C365 95, 400 106, 435 84'
															stroke='rgba(255,255,255,0.065)'
															strokeWidth='1.1'
														/>
														<path
															d='M-10 166 C100 124, 205 182, 325 138 C375 114, 405 124, 435 104'
															stroke='rgba(253,224,71,0.08)'
															strokeWidth='1'
														/>
													</svg>

													<div className='position-relative'>
														<div className='d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2'>
															<span className='s88-est-rank-pill'>
																<Icon icon='Stars' size='sm' />
																<span>
																	LV.{estResult.level.level} ·{' '}
																	{estResult.level.name} ·{' '}
																	{estResult.level.percent}%
																</span>
															</span>
															{showRewardsTab &&
																estResult.monthlyPoints > 0 && (
																	<button
																		type='button'
																		className='s88-est-pts-pill s88-num'
																		onClick={() =>
																			setActiveTab('rewards')
																		}>
																		+
																		{formatNumber(
																			estResult.monthlyPoints,
																		)}{' '}
																		điểm / tháng
																	</button>
																)}
														</div>

														<div className='s88-est-money s88-num mb-2'>
															+{formatVnd(estResult.monthlyIncome)}
															<span className='s88-est-unit'>
																{' '}
																/ tháng
															</span>
														</div>

														<div className='s88-est-subline mb-3'>
															<span>
																Quy đổi TK chính (+
																{wdCfg.wallet_bonus_percent}%):{' '}
																<strong className='s88-num'>
																	+
																	{formatVnd(
																		estResult.mainAccountIncome,
																	)}
																</strong>
															</span>
														</div>

														{showRewardsTab &&
															estResult.unlockedGift && (
																<button
																	type='button'
																	className='s88-est-gift-card'
																	onClick={() =>
																		setActiveTab('rewards')
																	}>
																	<img
																		src={giftThumbSrc}
																		alt={
																			estResult.unlockedGift
																				.name
																		}
																		className='s88-est-gift-thumb'
																	/>
																	<div className='min-w-0 text-start flex-grow-1'>
																		<div className='s88-est-gift-kicker'>
																			ĐỦ ĐIỂM ĐỔI QUÀ MỖI
																			THÁNG
																		</div>
																		<div className='s88-est-gift-name text-truncate'>
																			{
																				estResult
																					.unlockedGift
																					.name
																			}
																		</div>
																	</div>
																	<span className='s88-est-gift-go'>
																		<Icon
																			icon='ArrowForward'
																			size='sm'
																		/>
																	</span>
																</button>
															)}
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
												Theo dõi bạn bè F1, hoa hồng phát sinh và lệnh rút
												/ quy đổi số dư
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

				{/* ==================== TAB 2: WHITE-LABEL CHILD PANEL (INVESTOR FRIENDLY) ==================== */}
				{activeTab === 'childpanel' && (
					<>
						{/* Turnkey Reseller Hero Strip */}
						<div className='s88-reseller-hero mb-4'>
							<div className='row g-3 align-items-center'>
								<div className='col-lg-8'>
									<span className='s88-partner-rank-pill mb-2'>
										<Icon icon='Public' size='sm' />
										<span>WHITE-LABEL CHILD PANEL</span>
									</span>
									<h3 className='s88-partner-hero-title mb-1'>
										Sở hữu Website dịch vụ MXH mang thương hiệu riêng
									</h3>
									<div className='s88-partner-hero-sub'>
										Tự cài giá bán &amp; nhận tiền trực tiếp về ngân hàng của
										bạn - đồng bộ 100% kho dịch vụ và tự động xử lý từ S88.
									</div>
								</div>
								<div className='col-lg-4 text-lg-end'>
									<div className='s88-reseller-price-tag'>
										<span className='small text-white-50'>
											Phí hạ tầng trọn gói
										</span>
										<div className='fs-2 fw-bold s88-partner-gold-text s88-num'>
											{formatVnd(cpPrice)}
											<span className='fs-6 fw-normal text-white-50'>
												/tháng
											</span>
										</div>
									</div>
								</div>
							</div>
						</div>

						{/* 4-Pillar Value Proposition */}
						<div className='row g-3 mb-4'>
							{[
								{
									icon: 'Public',
									cls: 'is-crimson',
									title: 'Tên miền & Thương hiệu riêng',
									desc: 'Chạy 100% trên tên miền, logo và thông tin liên hệ của riêng bạn.',
								},
								{
									icon: 'TrendingUp',
									cls: 'is-emerald',
									title: 'Tự đặt bảng giá & Lợi nhuận',
									desc: 'Tự chỉnh % chênh lệch từng dịch vụ, thu tiền trực tiếp về ngân hàng bạn.',
								},
								{
									icon: 'SyncAlt',
									cls: 'is-cyan',
									title: 'Đồng bộ trọn gói kho S88',
									desc: 'Kế thừa ngay toàn bộ dịch vụ MXH & Kho Tài Nguyên sẵn có tự động.',
								},
								{
									icon: 'Bolt',
									cls: 'is-amber',
									title: 'Không cần biết lập trình',
									desc: 'Trỏ DNS xong là đội kỹ thuật S88 bàn giao website hoàn chỉnh.',
								},
							].map((item) => (
								<div className='col-sm-6 col-xl-3' key={item.title}>
									<div className={classNames('s88-pillar-card h-100', item.cls)}>
										<span className='s88-pillar-ico mb-3'>
											<Icon icon={item.icon as any} size='lg' />
										</span>
										<div className='fw-bold small mb-1'>{item.title}</div>
										<div className='small text-muted'>{item.desc}</div>
									</div>
								</div>
							))}
						</div>

						{/* Interactive Investor Profit Simulator */}
						<Card className='mb-4 s88-sim-card'>
							<CardHeader borderSize={1}>
								<CardLabel icon='Calculate' iconColor='warning'>
									<CardTitle>Ước tính lợi nhuận khi mở Web Con S88</CardTitle>
									<CardSubTitle>
										Phí hạ tầng cố định chỉ {formatVnd(cpPrice)}/tháng - toàn bộ
										chênh lệch thuộc về bạn
									</CardSubTitle>
								</CardLabel>
							</CardHeader>
							<CardBody>
								<div className='row g-4 align-items-center'>
									<div className='col-lg-7 d-flex flex-column gap-4'>
										<div>
											<div className='d-flex justify-content-between align-items-center small mb-2'>
												<span className='fw-semibold'>
													Doanh số bán hàng dự kiến / tháng
												</span>
												<span className='s88-sim-val-pill s88-num'>
													{formatVnd(roiRevenue)}
												</span>
											</div>
											<input
												type='range'
												className='form-range s88-range-slider'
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
											<div className='d-flex justify-content-between align-items-center small mb-2'>
												<span className='fw-semibold'>
													Biên lợi nhuận bạn tự cài đặt (%)
												</span>
												<span className='s88-sim-val-pill s88-num'>
													{roiMargin}%
												</span>
											</div>
											<input
												type='range'
												className='form-range s88-range-slider'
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
											<div className='s88-sim-result-badge mb-2'>
												<Icon icon='TrendingUp' size='sm' />
												<span>Lãi ròng sau phí {formatVnd(cpPrice)}</span>
											</div>
											<div className='s88-sim-result-money s88-num'>
												+{formatVnd(roiProfit.net)}
												<span className='s88-sim-result-unit'>
													{' '}
													/ tháng
												</span>
											</div>
											<div className='s88-sim-result-meta mt-2'>
												<span>
													Lợi nhuận gộp:{' '}
													<strong>{formatVnd(roiProfit.gross)}</strong>
												</span>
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
										<div className='s88-ns-box mb-3 small'>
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
													placeholder='VD: daily.tenmien.vn'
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
												{(currentUser?.balance || 0) < cpPrice && (
													<div className='small text-danger fw-semibold mb-2'>
														Số dư hiện tại thiếu{' '}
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
														Khởi tạo Web Con ({formatVnd(cpPrice)}
														/tháng)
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
									<CardTitle>Kết nối API V2 - S88 Social Media</CardTitle>
									<CardSubTitle>
										Tích hợp đặt đơn MXH &amp; mua Kho Tài Nguyên tự động tốc độ
										cao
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
										<CardLabel icon='Code' iconColor='info'>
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

										<div className='s88-dev-terminal'>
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
											<pre
												className='p-3 text-light small mb-0 font-monospace'
												style={{
													minHeight: 190,
													overflowX: 'auto',
													lineHeight: 1.55,
												}}>
												{apiCodeSnippet}
											</pre>
										</div>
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
										<span className='badge bg-l10-success text-success rounded-pill'>
											Live 99.9%
										</span>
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
										<div className='s88-dev-terminal'>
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
											<pre
												className='p-3 text-light small mb-0 font-monospace'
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
