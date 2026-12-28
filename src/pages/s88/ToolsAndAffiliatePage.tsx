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

type TApiLang = 'curl' | 'node' | 'python' | 'php';
type TApiAction = 'add' | 'buy_resource' | 'services' | 'balance';

const ToolsAndAffiliatePage = () => {
	const navigate = useNavigate();
	const { currentUser, setCurrentUser, refreshUser } = useContext(AuthContext);
	const { modules } = useContext(SiteConfigContext);

	const [activeTab, setActiveTab] = useState<'affiliate' | 'rewards' | 'childpanel' | 'api'>(
		'affiliate',
	);
	const [payoutMode, setPayoutMode] = useState<'wallet' | 'bank'>('wallet');
	const [historyTab, setHistoryTab] = useState<'refs' | 'commissions' | 'payouts'>('refs');
	const [affiliate, setAffiliate] = useState<IAffiliateSummary | null>(null);
	const [loadingAff, setLoadingAff] = useState<boolean>(true);

	// Unified Affiliate Wallet Transfer & Bank Withdrawal State
	const [transferAmount, setTransferAmount] = useState<number>(10000);
	const [transferring, setTransferring] = useState<boolean>(false);

	const [wdAmount, setWdAmount] = useState<number>(100000);
	const [wdBankName, setWdBankName] = useState<string>('');
	const [wdAccountNo, setWdAccountNo] = useState<string>('');
	const [wdAccountName, setWdAccountName] = useState<string>('');
	const [wdNote, setWdNote] = useState<string>('');
	const [withdrawing, setWithdrawing] = useState<boolean>(false);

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
			if (res.affiliate?.saved_bank) {
				setWdBankName((prev) => prev || res.affiliate.saved_bank?.bank_name || '');
				setWdAccountNo((prev) => prev || res.affiliate.saved_bank?.bank_account_no || '');
				setWdAccountName(
					(prev) => prev || res.affiliate.saved_bank?.bank_account_name || '',
				);
			}
			const loadedAffBal = Number(res.affiliate?.affiliate_balance || 0);
			const minTr = Number(res.affiliate?.withdraw_config?.wallet_transfer_min || 10000);
			const minWd = Number(res.affiliate?.withdraw_config?.min_amount || 100000);
			if (loadedAffBal >= minTr) {
				setTransferAmount(loadedAffBal);
			} else {
				setTransferAmount(minTr);
			}
			if (loadedAffBal >= minWd) {
				setWdAmount(loadedAffBal);
			} else {
				setWdAmount(minWd);
			}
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
	const wdFeeAmount = Math.round((Math.max(0, wdAmount) * wdCfg.fee_percent) / 100);
	const wdNetAmount = Math.max(0, Math.max(0, wdAmount) - wdFeeAmount);
	const trBonusAmount = Math.round((Math.max(0, transferAmount) * wdCfg.wallet_bonus_percent) / 100);
	const trNetAmount = Math.max(0, transferAmount) + trBonusAmount;
	const hasPendingWd = Boolean(affiliate?.has_pending_withdraw);
	const canWithdrawBank =
		Boolean(wdCfg.enabled) &&
		activeRefs >= wdCfg.min_f1 &&
		affBalance >= wdCfg.min_amount &&
		wdAmount >= wdCfg.min_amount &&
		wdAmount <= affBalance &&
		!hasPendingWd;
	const canTransferWallet =
		affBalance >= wdCfg.wallet_transfer_min &&
		transferAmount >= wdCfg.wallet_transfer_min &&
		transferAmount <= affBalance;

	const handleTransferToWallet = async (e: React.FormEvent) => {
		e.preventDefault();
		setTransferring(true);
		try {
			const res = await apiRequest<{ user: ISmmUser; message: string }>(
				'/api/marketing/affiliate/transfer-to-wallet',
				{ method: 'POST', body: { amount: transferAmount } },
			);
			if (res.user) setCurrentUser(res.user);
			showNotification('Chuyển ví thành công', res.message, 'success');
			await loadAffiliate();
		} catch (err: any) {
			showNotification('Không thể chuyển ví', err.message, 'danger');
		} finally {
			setTransferring(false);
		}
	};

	const handleSubmitWithdraw = async (e: React.FormEvent) => {
		e.preventDefault();
		setWithdrawing(true);
		try {
			const res = await apiRequest<{ user: ISmmUser; message: string }>(
				'/api/marketing/affiliate/withdraw',
				{
					method: 'POST',
					body: {
						amount: wdAmount,
						bank_name: wdBankName.trim(),
						bank_account_no: wdAccountNo.trim(),
						bank_account_name: wdAccountName.trim(),
						note: wdNote.trim(),
					},
				},
			);
			if (res.user) setCurrentUser(res.user);
			showNotification('Đã tiếp nhận yêu cầu rút', res.message, 'success');
			setWdNote('');
			await loadAffiliate();
		} catch (err: any) {
			showNotification('Không thể gửi yêu cầu rút', err.message, 'danger');
		} finally {
			setWithdrawing(false);
		}
	};

	const showRewardsTab = Boolean(
		modules.affiliate_rewards !== false && affiliate?.rewards?.enabled !== false,
	);

	return (
		<PageWrapper title='Đối tác & API S88'>
			<SubHeader>
				<SubHeaderLeft>
					<div className='s88-hub-icon-chip is-crimson is-lg me-3'>
						<Icon icon='CardGiftcard' size='2x' />
					</div>
					<div>
						<div className='fw-bold fs-5'>Đối tác &amp; Đại lý S88</div>
						<div className='small text-muted'>
							Hoa hồng đối tác 5 cấp, đổi quà tích điểm, Web Con đại lý &amp; API V2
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
											Đồng hành cùng S88 — Hoa hồng trọn đời đến{' '}
											<span className='s88-partner-gold-text'>
												{affiliate?.max_commission_percent || 15}%
											</span>
										</h3>
										<p className='s88-partner-hero-sub mb-3'>
											Chia sẻ link giới thiệu để nhận hoa hồng tự động theo mỗi
											lần F1 nạp tiền. Chuyển sang Ví S88 thưởng thêm +
											{wdCfg.wallet_bonus_percent}% tức thì hoặc rút thẳng về
											ngân hàng.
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
													VÍ HOA HỒNG KHẢ DỤNG
												</span>
												<span className='s88-aff-chip-badge'>
													S88 PARTNER
												</span>
											</div>
											<div className='s88-aff-vault-bal s88-num mb-3'>
												{formatVnd(affBalance)}
											</div>
											<div className='s88-aff-wallet-stats'>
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
										</div>
									</div>
								</div>
							</div>

							{/* Block 2: Elevated 2-Column Core (Luxury Wallet Payout + Prestige 5-Tier Ladder) */}
							<div className='row g-4 mb-4'>
								<div className='col-lg-6'>
									<div className='s88-vault-hub is-elevated h-100 d-flex flex-column'>
										<div className='s88-vault-hub-head'>
											<div className='d-flex align-items-center gap-2'>
												<div className='s88-hub-icon-chip is-gold'>
													<Icon icon='AccountBalanceWallet' size='2x' />
												</div>
												<h6 className='fw-bold mb-0'>
													Ví Hoa hồng &amp; Rút tiền
												</h6>
											</div>
											<div className='s88-pill-switch'>
												<button
													type='button'
													className={classNames('s88-pill-switch-btn', {
														'is-active': payoutMode === 'wallet',
													})}
													onClick={() => setPayoutMode('wallet')}>
													Ví S88 (+{wdCfg.wallet_bonus_percent}%)
												</button>
												<button
													type='button'
													className={classNames('s88-pill-switch-btn', {
														'is-active': payoutMode === 'bank',
													})}
													onClick={() => setPayoutMode('bank')}>
													Ngân hàng
												</button>
											</div>
										</div>

										{payoutMode === 'wallet' ? (
											<form
												onSubmit={handleTransferToWallet}
												className='s88-vault-pane flex-grow-1'>
												<div className='s88-perk-callout is-emerald mb-3'>
													<Icon icon='Bolt' size='sm' />
													<span>
														Phí <strong>0%</strong> · Tặng thêm{' '}
														<strong>
															+{wdCfg.wallet_bonus_percent}%
														</strong>{' '}
														· Cộng vào Ví S88 trong 1 giây
													</span>
												</div>

												<div className='mb-3'>
													<div className='d-flex justify-content-between align-items-center mb-1'>
														<label
															htmlFor='hub-tr-amt'
															className='small fw-bold mb-0'>
															Số tiền chuyển
														</label>
														<div className='d-flex gap-1'>
															{[
																{
																	lbl: '10K',
																	val: wdCfg.wallet_transfer_min,
																},
																{
																	lbl: '50%',
																	val: Math.max(
																		wdCfg.wallet_transfer_min,
																		Math.floor(
																			(affBalance * 0.5) /
																				1000,
																		) * 1000,
																	),
																},
																{
																	lbl: 'Tối đa',
																	val: affBalance,
																},
															].map((q) => (
																<button
																	key={q.lbl}
																	type='button'
																	disabled={
																		affBalance <
																		wdCfg.wallet_transfer_min
																	}
																	className={classNames(
																		's88-vault-preset',
																		{
																			'is-active':
																				transferAmount ===
																					q.val &&
																				q.val > 0,
																		},
																	)}
																	onClick={() =>
																		setTransferAmount(q.val)
																	}>
																	{q.lbl}
																</button>
															))}
														</div>
													</div>
													<Input
														id='hub-tr-amt'
														type='number'
														className='s88-vault-input'
														min={wdCfg.wallet_transfer_min}
														step={1000}
														value={transferAmount}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) =>
															setTransferAmount(
																Number(e.target.value),
															)
														}
														required
													/>
												</div>

												<div className='s88-vault-receipt-lux mt-auto mb-3'>
													<div className='s88-vault-receipt-row'>
														<span>Số tiền chuyển</span>
														<span className='fw-semibold text-body s88-num'>
															{formatVnd(Math.max(0, transferAmount))}
														</span>
													</div>
													<div className='s88-vault-receipt-row'>
														<span>
															Thưởng cộng thêm (+
															{wdCfg.wallet_bonus_percent}%)
														</span>
														<span className='fw-bold text-success s88-num'>
															+{formatVnd(trBonusAmount)}
														</span>
													</div>
													<div className='s88-vault-receipt-total'>
														<span>Thực nhận Ví S88</span>
														<strong className='s88-accent-text s88-num'>
															{formatVnd(trNetAmount)}
														</strong>
													</div>
												</div>

												<button
													type='submit'
													disabled={transferring || !canTransferWallet}
													className='s88-vault-btn is-gold-lux w-100'>
													{transferring && (
														<Spinner isSmall inButton isGrow />
													)}
													<span>Chuyển ngay vào Ví S88</span>
													<Icon icon='ArrowForward' size='sm' />
												</button>
												{affBalance < wdCfg.wallet_transfer_min && (
													<div className='s88-vault-hint mt-2'>
														Tối thiểu{' '}
														{formatVnd(wdCfg.wallet_transfer_min)} để
														chuyển ví.
													</div>
												)}
											</form>
										) : (
											<form
												onSubmit={handleSubmitWithdraw}
												className='s88-vault-pane flex-grow-1'>
												<div className='s88-perk-callout is-neutral mb-2'>
													<Icon icon='AccountBalance' size='sm' />
													<span>
														Từ{' '}
														<strong>
															{formatVnd(wdCfg.min_amount)}
														</strong>{' '}
														· Phí{' '}
														<strong>{wdCfg.fee_percent}%</strong> ·
														Duyệt 15p – 2h
													</span>
												</div>
												<div className='d-flex flex-wrap gap-2 mb-3'>
													<span
														className={classNames(
															's88-req-pill',
															affBalance >= wdCfg.min_amount
																? 'is-ok'
																: 'is-wait',
														)}>
														<Icon
															icon={
																affBalance >= wdCfg.min_amount
																	? 'CheckCircle'
																	: 'ErrorOutline'
															}
															size='sm'
														/>
														<span>≥ {formatVnd(wdCfg.min_amount)}</span>
													</span>
													<span
														className={classNames(
															's88-req-pill',
															activeRefs >= wdCfg.min_f1
																? 'is-ok'
																: 'is-wait',
														)}>
														<Icon
															icon={
																activeRefs >= wdCfg.min_f1
																	? 'CheckCircle'
																	: 'ErrorOutline'
															}
															size='sm'
														/>
														<span>
															{activeRefs}/{wdCfg.min_f1} F1 nạp
														</span>
													</span>
													<span
														className={classNames(
															's88-req-pill',
															!hasPendingWd ? 'is-ok' : 'is-wait',
														)}>
														<Icon
															icon={
																!hasPendingWd
																	? 'CheckCircle'
																	: 'ErrorOutline'
															}
															size='sm'
														/>
														<span>
															{hasPendingWd
																? 'Đang có lệnh chờ'
																: 'Không lệnh chờ'}
														</span>
													</span>
												</div>

												<div className='row g-2 mb-3'>
													<div className='col-sm-6'>
														<div className='d-flex justify-content-between align-items-center mb-1'>
															<label
																htmlFor='hub-wd-amt'
																className='small fw-bold mb-0'>
																Số tiền
															</label>
															<div className='d-flex gap-1'>
																{[
																	{
																		lbl: '100K',
																		val: wdCfg.min_amount,
																	},
																	{
																		lbl: '50%',
																		val: Math.max(
																			wdCfg.min_amount,
																			Math.floor(
																				(affBalance * 0.5) /
																					10000,
																			) * 10000,
																		),
																	},
																	{
																		lbl: 'Tối đa',
																		val: affBalance,
																	},
																].map((q) => (
																	<button
																		key={q.lbl}
																		type='button'
																		disabled={
																			affBalance <
																			wdCfg.min_amount
																		}
																		className={classNames(
																			's88-vault-preset',
																			{
																				'is-active':
																					wdAmount ===
																						q.val &&
																					q.val > 0,
																			},
																		)}
																		onClick={() =>
																			setWdAmount(q.val)
																		}>
																		{q.lbl}
																	</button>
																))}
															</div>
														</div>
														<Input
															id='hub-wd-amt'
															type='number'
															className='s88-vault-input'
															min={wdCfg.min_amount}
															step={10000}
															value={wdAmount}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) =>
																setWdAmount(Number(e.target.value))
															}
															required
														/>
													</div>
													<div className='col-sm-6'>
														<label
															htmlFor='hub-wd-bank'
															className='small fw-bold mb-1 d-block'>
															Ngân hàng
														</label>
														<Input
															id='hub-wd-bank'
															className='s88-vault-input'
															placeholder='MB Bank, VCB...'
															value={wdBankName}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) => setWdBankName(e.target.value)}
															required
														/>
													</div>
													<div className='col-sm-6'>
														<label
															htmlFor='hub-wd-no'
															className='small fw-bold mb-1 d-block'>
															Số tài khoản
														</label>
														<Input
															id='hub-wd-no'
															className='s88-vault-input font-monospace'
															placeholder='Số tài khoản'
															value={wdAccountNo}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) => setWdAccountNo(e.target.value)}
															required
														/>
													</div>
													<div className='col-sm-6'>
														<label
															htmlFor='hub-wd-name'
															className='small fw-bold mb-1 d-block'>
															Chủ tài khoản
														</label>
														<Input
															id='hub-wd-name'
															className='s88-vault-input text-uppercase'
															placeholder='NGUYEN VAN A'
															value={wdAccountName}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) => setWdAccountName(e.target.value)}
															required
														/>
													</div>
													<div className='col-12'>
														<Input
															id='hub-wd-note'
															className='s88-vault-input is-note'
															placeholder='Ghi chú (tùy chọn) — Hệ thống tự lưu STK cho lần sau'
															value={wdNote}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) => setWdNote(e.target.value)}
														/>
													</div>
												</div>

												<div className='s88-vault-receipt-lux mt-auto mb-3'>
													<div className='s88-vault-receipt-row'>
														<span>Số tiền rút</span>
														<span className='fw-semibold text-body s88-num'>
															{formatVnd(Math.max(0, wdAmount))}
														</span>
													</div>
													<div className='s88-vault-receipt-row'>
														<span>
															Phí đối soát ({wdCfg.fee_percent}%)
														</span>
														<span className='fw-bold text-danger s88-num'>
															-{formatVnd(wdFeeAmount)}
														</span>
													</div>
													<div className='s88-vault-receipt-total'>
														<span>Thực nhận về Bank</span>
														<strong className='s88-num'>
															{formatVnd(wdNetAmount)}
														</strong>
													</div>
												</div>

												<button
													type='submit'
													disabled={withdrawing || !canWithdrawBank}
													className='s88-vault-btn is-crimson-lux w-100'>
													{withdrawing && (
														<Spinner isSmall inButton isGrow />
													)}
													<Icon icon='Payments' size='sm' />
													<span>
														Gửi yêu cầu rút ({formatVnd(wdNetAmount)})
													</span>
												</button>
												<div className='s88-vault-hint mt-2'>
													{!wdCfg.enabled
														? 'Cổng rút tạm đóng — hãy chuyển sang Ví S88.'
														: hasPendingWd
														? 'Bạn đang có 1 lệnh rút chờ đối soát.'
														: activeRefs < wdCfg.min_f1
														? `Cần thêm ${wdCfg.min_f1 - activeRefs} F1 đã nạp.`
														: affBalance < wdCfg.min_amount
														? `Cần tối thiểu ${formatVnd(wdCfg.min_amount)} để rút.`
														: `F1 giao dịch thật (chi tiêu ≥ ${
																wdCfg.f1_min_spend_ratio_percent ||
																20
														  }% tổng nạp, không trùng IP).`}
												</div>
											</form>
										)}
									</div>
								</div>

								{/* Right Column: Prestige 5-Tier Commission Ladder */}
								<div className='col-lg-6'>
									<div className='s88-vault-hub is-elevated h-100 d-flex flex-column'>
										<div className='s88-vault-hub-head'>
											<div className='d-flex align-items-center gap-2'>
												<div className='s88-hub-icon-chip is-crimson'>
													<Icon icon='EmojiEvents' size='2x' />
												</div>
												<h6 className='fw-bold mb-0'>
													Lộ trình 5 Cấp bậc
												</h6>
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
															affiliate?.rewards?.points_available ||
																0,
														)}{' '}
														điểm
													</span>
													<Icon icon='ArrowForward' size='sm' />
												</button>
											)}
										</div>

										<div className='s88-vault-pane flex-grow-1'>
											<div className='s88-rank-spotlight mb-3'>
												<div className='d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2'>
													<div className='d-flex align-items-center gap-2 small fw-bold'>
														<Icon
															icon='TrendingUp'
															size='sm'
															color='warning'
														/>
														<span>
															{nextAffLevel ? (
																<>
																	Đang ở LV.
																	{currentAffLevel.level} →{' '}
																	<span className='s88-accent-text'>
																		LV.{nextAffLevel.level}{' '}
																		{nextAffLevel.name} (
																		{nextAffLevel.percent}%)
																	</span>
																</>
															) : (
																<span className='text-success'>
																	Đã đạt cấp bậc cao nhất
																</span>
															)}
														</span>
													</div>
													<span className='small fw-bold s88-num s88-accent-text'>
														{levelProgressPct}%
													</span>
												</div>
												<div className='s88-partner-progress-track mb-2'>
													<div
														className='s88-partner-progress-fill'
														style={{ width: `${levelProgressPct}%` }}
													/>
												</div>
												{nextAffLevel && (
													<div className='d-flex flex-wrap gap-2'>
														<span className='s88-req-pill is-subtle s88-num'>
															F1: {activeRefs}/
															{nextAffLevel.min_active_refs}
														</span>
														<span className='s88-req-pill is-subtle s88-num'>
															Nạp: {formatVnd(totalF1Dep)}/
															{formatVnd(
																nextAffLevel.min_f1_deposited,
															)}
														</span>
													</div>
												)}
											</div>

											<div className='s88-tier-stack'>
												{affLevels.map((lv) => {
													const isCurrent =
														lv.level === currentAffLevel.level;
													const isUnlocked =
														lv.level < currentAffLevel.level;
													const tierNum = Math.min(
														5,
														Math.max(1, lv.level),
													);
													return (
														<div
															key={lv.level}
															className={classNames(
																's88-tier-card',
																`tier-${tierNum}`,
																{
																	'is-current': isCurrent,
																	'is-unlocked': isUnlocked,
																},
															)}>
															<div className='d-flex align-items-center gap-3 min-w-0'>
																<span className='s88-tier-emblem s88-num'>
																	LV.{lv.level}
																</span>
																<div className='min-w-0'>
																	<div className='d-flex align-items-center gap-2'>
																		<span className='s88-tier-name'>
																			{lv.name}
																		</span>
																		{isCurrent && (
																			<span className='s88-tier-cur-pill'>
																				Đang đạt
																			</span>
																		)}
																		{isUnlocked && (
																			<Icon
																				icon='CheckCircle'
																				size='sm'
																				color='success'
																			/>
																		)}
																	</div>
																	<div className='s88-tier-req'>
																		{lv.level === 1
																			? 'Mở sẵn khi đăng ký'
																			: `${lv.min_active_refs} F1 nạp VÀ ${formatVnd(lv.min_f1_deposited)}`}
																	</div>
																</div>
															</div>
															<div className='s88-tier-pct s88-num'>
																{lv.percent}%
															</div>
														</div>
													);
												})}
											</div>
											<div className='s88-vault-hint mt-auto pt-3'>
												F1 hợp lệ nạp từ{' '}
												{formatVnd(wdCfg.min_f1_deposit || 100000)} · Tổng ưu
												đãi VIP F1 + Hoa hồng tối đa{' '}
												{wdCfg.max_combined_percent || 15}%.
											</div>
										</div>
									</div>
								</div>
							</div>

							{/* Unified Tabbed Activity History Card */}
							<Card className='mb-0'>
								<CardHeader borderSize={1}>
									<CardLabel icon='History' iconColor='info'>
										<CardTitle>Lịch sử đối tác</CardTitle>
										<CardSubTitle>
											Theo dõi bạn bè F1, hoa hồng phát sinh và lệnh rút /
											chuyển ví
										</CardSubTitle>
									</CardLabel>
									<div className='s88-pill-switch'>
										<button
											type='button'
											className={classNames('s88-pill-switch-btn', {
												'is-active': historyTab === 'refs',
											})}
											onClick={() => setHistoryTab('refs')}>
											Bạn bè F1 ({affiliate?.referred_users.length || 0})
										</button>
										<button
											type='button'
											className={classNames('s88-pill-switch-btn', {
												'is-active': historyTab === 'commissions',
											})}
											onClick={() => setHistoryTab('commissions')}>
											Hoa hồng ({affiliate?.commissions.length || 0})
										</button>
										<button
											type='button'
											className={classNames('s88-pill-switch-btn', {
												'is-active': historyTab === 'payouts',
											})}
											onClick={() => setHistoryTab('payouts')}>
											Rút &amp; Chuyển ví (
											{affiliate?.withdrawals?.length || 0})
										</button>
									</div>
								</CardHeader>
								<CardBody>
									<div className='table-responsive'>
										{historyTab === 'refs' && (
											<table className='table table-modern table-hover align-middle mb-0'>
												<thead>
													<tr>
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
															<td
																colSpan={4}
																className='text-center py-4 text-muted small'>
																Chưa có bạn bè đăng ký qua link của
																bạn.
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
											<table className='table table-modern table-hover align-middle mb-0'>
												<thead>
													<tr>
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
											<table className='table table-modern table-hover align-middle mb-0'>
												<thead>
													<tr>
														<th>Mã GD</th>
														<th>Hình thức</th>
														<th>Trừ Ví HH</th>
														<th>Thực nhận</th>
														<th>Trạng thái</th>
														<th>Thời gian</th>
													</tr>
												</thead>
												<tbody>
													{!affiliate?.withdrawals ||
													affiliate.withdrawals.length === 0 ? (
														<tr>
															<td
																colSpan={6}
																className='text-center py-4 text-muted small'>
																Chưa có giao dịch rút tiền hoặc
																chuyển ví nào.
															</td>
														</tr>
													) : (
														affiliate.withdrawals.map((w) => (
															<tr key={w.id}>
																<td className='font-monospace small fw-bold'>
																	{w.code}
																</td>
																<td className='small'>
																	{w.type ===
																	'wallet_transfer' ? (
																		<span className='fw-semibold text-primary'>
																			Chuyển sang Ví S88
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
																				? 'Đã vào Ví S88'
																				: 'Đã chuyển khoản'
																			: w.status ===
																			  'rejected'
																			? 'Đã hoàn ví HH'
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
								</CardBody>
							</Card>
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
										bạn — đồng bộ 100% kho dịch vụ và tự động xử lý từ S88.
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
