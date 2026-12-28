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
import Modal, {
	ModalBody,
	ModalFooter,
	ModalHeader,
	ModalTitle,
} from '../../components/bootstrap/Modal';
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
		min_active_refs: 2,
		min_f1_deposited: 1000000,
		badge_color: 'info',
	},
	{
		level: 3,
		key: 'partner',
		name: 'Cộng tác',
		percent: 10,
		min_active_refs: 5,
		min_f1_deposited: 5000000,
		badge_color: 'success',
	},
	{
		level: 4,
		key: 'ambassador',
		name: 'Đại sứ',
		percent: 12,
		min_active_refs: 15,
		min_f1_deposited: 20000000,
		badge_color: 'danger',
	},
	{
		level: 5,
		key: 'diamond',
		name: 'Kim Cương',
		percent: 15,
		min_active_refs: 30,
		min_f1_deposited: 50000000,
		badge_color: 'warning',
	},
];

const AFF_RANK_ICONS = ['FlashOn', 'Share', 'Stars', 'MilitaryTech', 'EmojiEvents'];
const SIM_REF_PRESETS = [5, 15, 30, 60];

type TApiLang = 'curl' | 'node' | 'python' | 'php';
type TApiAction = 'add' | 'buy_resource' | 'services' | 'balance';

const ToolsAndAffiliatePage = () => {
	const { currentUser, setCurrentUser, refreshUser } = useContext(AuthContext);
	const { modules } = useContext(SiteConfigContext);

	const [activeTab, setActiveTab] = useState<'affiliate' | 'rewards' | 'childpanel' | 'api'>(
		'affiliate',
	);
	const [affiliate, setAffiliate] = useState<IAffiliateSummary | null>(null);
	const [loadingAff, setLoadingAff] = useState<boolean>(true);

	// Affiliate Wallet Transfer & Bank Withdrawal Modals
	const [transferOpen, setTransferOpen] = useState<boolean>(false);
	const [transferAmount, setTransferAmount] = useState<number>(10000);
	const [transferring, setTransferring] = useState<boolean>(false);

	const [withdrawOpen, setWithdrawOpen] = useState<boolean>(false);
	const [wdAmount, setWdAmount] = useState<number>(100000);
	const [wdBankName, setWdBankName] = useState<string>('');
	const [wdAccountNo, setWdAccountNo] = useState<string>('');
	const [wdAccountName, setWdAccountName] = useState<string>('');
	const [wdNote, setWdNote] = useState<string>('');
	const [withdrawing, setWithdrawing] = useState<boolean>(false);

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

	const shareCaption = `Mình đang dùng hệ thống S88 Social Media - dịch vụ Facebook, TikTok, Instagram, YouTube & Kho Tài Nguyên giao tự động, giá cực tốt. Đăng ký miễn phí tại đây: ${referralLink}`;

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
		wallet_bonus_percent: 5,
	};
	const wdFeeAmount = Math.round((Math.max(0, wdAmount) * wdCfg.fee_percent) / 100);
	const wdNetAmount = Math.max(0, Math.max(0, wdAmount) - wdFeeAmount);
	const trBonusAmount = Math.round((Math.max(0, transferAmount) * wdCfg.wallet_bonus_percent) / 100);
	const trNetAmount = Math.max(0, transferAmount) + trBonusAmount;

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
			setTransferOpen(false);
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
			setWithdrawOpen(false);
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
					<Icon icon='CardGiftcard' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Đối tác &amp; Đại lý S88</div>
						<div className='small text-muted'>
							Hoa hồng giới thiệu cấp bậc, thuê Web Con đại lý &amp; tích hợp API V2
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
							{/* Partner Command Hero Banner (Flagship Obsidian-Crimson-Gold) */}
							<div className='s88-partner-hero mb-4'>
								<div className='s88-partner-hero-orb' aria-hidden='true' />
								<div className='row g-4 align-items-center position-relative'>
									<div className='col-lg-7'>
										<div className='d-flex flex-wrap align-items-center gap-2 mb-3'>
											<span className='s88-partner-rank-pill'>
												<Icon
													icon={
														AFF_RANK_ICONS[
															Math.min(
																Math.max(
																	0,
																	currentAffLevel.level - 1,
																),
																AFF_RANK_ICONS.length - 1,
															)
														]
													}
													size='sm'
												/>
												<span>
													Level {currentAffLevel.level} •{' '}
													{currentAffLevel.name}
												</span>
											</span>
											<span className='s88-partner-live-pill'>
												<span className='s88-pulse-dot' />
												<span>
													Đang hưởng {currentAffLevel.percent}% trọn đời
												</span>
											</span>
										</div>
										<h3 className='s88-partner-hero-title mb-2'>
											Mời bạn bè lên cấp - Nhận tới{' '}
											<span className='s88-partner-gold-text'>
												{affiliate?.max_commission_percent || 12}% hoa hồng
											</span>
										</h3>
										<p className='s88-partner-hero-sub mb-3'>
											Mỗi khi bạn bè đăng ký qua link và nạp tiền, hoa hồng
											được ghi nhận vào <strong>Ví Hoa hồng riêng</strong>{' '}
											để chuyển sang Ví S88 (+{wdCfg.wallet_bonus_percent}%),
											rút về ngân hàng hoặc tích điểm đổi quà S88.
										</p>

										{affiliate && !affiliate.enabled && (
											<div className='alert alert-warning small py-2 mb-3'>
												Chương trình hoa hồng hiện đang tạm tắt bởi quản trị
												viên.
											</div>
										)}

										<label
											htmlFor='aff-ref-link'
											className='s88-partner-ref-label'>
											Link giới thiệu riêng của bạn
										</label>
										<div className='s88-partner-ref-box'>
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
												<span>Copy Link</span>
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
													Mẫu bài đăng
												</span>
											</button>
										</div>
									</div>

									<div className='col-lg-5'>
										<div className='row g-3'>
											<div className='col-6'>
												<div className='s88-partner-kpi'>
													<span className='s88-partner-kpi-ico is-cyan'>
														<Icon icon='People' size='sm' />
													</span>
													<div className='s88-partner-kpi-label'>
														F1 đã mời / đã nạp
													</div>
													<div className='s88-partner-kpi-val is-cyan s88-num'>
														{affiliate?.referred_count || 0}{' '}
														<span className='s88-partner-kpi-unit'>
															({activeRefs} nạp)
														</span>
													</div>
												</div>
											</div>
											<div className='col-6'>
												<div className='s88-partner-kpi'>
													<span className='s88-partner-kpi-ico is-amber'>
														<Icon icon='Savings' size='sm' />
													</span>
													<div className='s88-partner-kpi-label'>
														Tổng F1 đã nạp
													</div>
													<div className='s88-partner-kpi-val is-amber s88-num'>
														{formatVnd(totalF1Dep)}
													</div>
												</div>
											</div>
											<div className='col-12'>
												<div className='s88-partner-kpi is-featured'>
													<div className='d-flex justify-content-between align-items-center mb-3'>
														<div>
															<div className='s88-partner-kpi-label'>
																Số dư Ví Hoa hồng khả dụng
															</div>
															<div className='s88-partner-kpi-hero s88-num'>
																{formatVnd(affBalance)}
															</div>
															<div className='small text-white-50 mt-1'>
																Tổng đã nhận:{' '}
																<strong className='text-white s88-num'>
																	{formatVnd(
																		affiliate?.total_earned ||
																			0,
																	)}
																</strong>
															</div>
														</div>
														<span className='s88-partner-kpi-ico is-emerald is-lg'>
															<Icon
																icon='AccountBalanceWallet'
																size='lg'
															/>
														</span>
													</div>
													<div className='s88-aff-wallet-actions'>
														<button
															type='button'
															className='s88-aff-act-btn is-gold'
															onClick={() => {
																setTransferAmount(
																	Math.min(
																		Math.max(
																			wdCfg.wallet_transfer_min,
																			affBalance,
																		),
																		affBalance ||
																			wdCfg.wallet_transfer_min,
																	),
																);
																setTransferOpen(true);
															}}>
															<Icon icon='SyncAlt' size='sm' />
															<span>
																Đổi sang Ví (+
																{wdCfg.wallet_bonus_percent}%)
															</span>
														</button>
														{wdCfg.enabled && (
															<button
																type='button'
																className='s88-aff-act-btn is-outline'
																onClick={() => {
																	setWdAmount(
																		Math.max(
																			wdCfg.min_amount,
																			Math.min(
																				affBalance,
																				wdCfg.min_amount,
																			),
																		),
																	);
																	setWithdrawOpen(true);
																}}>
																<Icon
																	icon='AccountBalance'
																	size='sm'
																/>
																<span>Rút về Bank</span>
															</button>
														)}
														{showRewardsTab && (
															<button
																type='button'
																className='s88-aff-act-btn is-crimson'
																onClick={() =>
																	setActiveTab('rewards')
																}>
																<Icon
																	icon='CardGiftcard'
																	size='sm'
																/>
																<span>
																	Quà (
																	{formatNumber(
																		affiliate?.rewards
																			?.points_available || 0,
																	)}{' '}
																	đ)
																</span>
															</button>
														)}
													</div>
												</div>
											</div>
										</div>
									</div>
								</div>

								{/* Progress to Next Level */}
								<div className='s88-partner-progress-wrap mt-4 pt-3'>
									<div className='d-flex flex-wrap justify-content-between align-items-center gap-2 small mb-2'>
										<span className='fw-bold text-white d-inline-flex align-items-center gap-1'>
											<Icon icon='TrendingUp' size='sm' color='warning' />
											<span>Tiến độ nâng cấp Hoa hồng</span>
										</span>
										<span className='s88-partner-progress-hint'>
											{nextAffLevel ? (
												<>
													Đạt{' '}
													<strong className='text-white'>
														{nextAffLevel.min_active_refs} F1 nạp
													</strong>{' '}
													hoặc{' '}
													<strong className='text-white'>
														{formatVnd(nextAffLevel.min_f1_deposited)}
													</strong>{' '}
													để mở khóa{' '}
													<strong className='s88-partner-gold-text'>
														Level {nextAffLevel.level} (
														{nextAffLevel.percent}%)
													</strong>
												</>
											) : (
												<strong className='s88-partner-gold-text'>
													Bạn đã đạt cấp Kim Cương cao nhất!
												</strong>
											)}
										</span>
									</div>
									<div className='s88-partner-progress-track'>
										<div
											className='s88-partner-progress-fill'
											style={{ width: `${levelProgressPct}%` }}
										/>
									</div>
								</div>
							</div>

							{/* 5-Level Escalating Metallic Affiliate Ladder */}
							<div className='row row-cols-2 row-cols-md-3 row-cols-xl-5 g-3 mb-4'>
								{affLevels.map((lv, idx) => {
									const isCurrent = lv.level === currentAffLevel.level;
									const isUnlocked = lv.level <= currentAffLevel.level;
									const isTop = idx === affLevels.length - 1;
									const maxPctVal = Math.max(
										12,
										...affLevels.map((item) => item.percent),
									);
									const fillPct = Math.max(
										20,
										Math.min(100, Math.round((lv.percent / maxPctVal) * 100)),
									);
									return (
										<div className='col' key={lv.level}>
											<div
												className={classNames(
													's88-aff-rank-card h-100',
													`is-lv-${Math.min(5, idx + 1)}`,
													{
														'is-current': isCurrent,
														'is-unlocked': isUnlocked && !isCurrent,
														'is-top': isTop,
													},
												)}>
												<div className='d-flex justify-content-between align-items-center mb-3'>
													<span className='s88-aff-rank-emblem'>
														<Icon
															icon={
																AFF_RANK_ICONS[
																	Math.min(
																		idx,
																		AFF_RANK_ICONS.length - 1,
																	)
																]
															}
															size='sm'
														/>
													</span>
													{isCurrent ? (
														<span className='s88-aff-now-badge'>
															<span className='s88-pulse-dot is-sm' />
															<span>Hiện tại</span>
														</span>
													) : isTop ? (
														<span className='m4y-lv-max-badge'>
															<Icon icon='EmojiEvents' size='sm' />
															<span>MAX</span>
														</span>
													) : isUnlocked ? (
														<Icon
															icon='CheckCircle'
															size='sm'
															color='success'
														/>
													) : (
														<span className='s88-aff-lv-tag'>
															LV.{lv.level}
														</span>
													)}
												</div>

												<div className='s88-aff-rank-pct s88-num'>
													{lv.percent}%
												</div>
												<div className='s88-aff-rank-name mb-2'>
													LV.{lv.level} • {lv.name}
												</div>
												<div className='s88-aff-rank-req mt-auto mb-2'>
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
												<div className='m4y-lv-bar'>
													<span
														className='m4y-lv-bar-fill'
														style={{ width: `${fillPct}%` }}
													/>
												</div>
											</div>
										</div>
									);
								})}
							</div>

							{/* Interactive Passive Income Simulator */}
							<Card className='mb-4 s88-sim-card'>
								<CardHeader borderSize={1}>
									<CardLabel icon='Calculate' iconColor='success'>
										<CardTitle>Ước tính thu nhập thụ động hàng tháng</CardTitle>
										<CardSubTitle>
											Kéo thanh trượt hoặc chọn nhanh số lượng F1 để tính hoa
											hồng tự động
										</CardSubTitle>
									</CardLabel>
									<div className='d-flex flex-wrap gap-1'>
										{SIM_REF_PRESETS.map((n) => (
											<button
												key={n}
												type='button'
												className={classNames('s88-sim-preset-btn', {
													'is-active': simRefs === n,
												})}
												onClick={() => setSimRefs(n)}>
												{n} F1
											</button>
										))}
									</div>
								</CardHeader>
								<CardBody>
									<div className='row g-4 align-items-center'>
										<div className='col-lg-7 d-flex flex-column gap-4'>
											<div>
												<div className='d-flex justify-content-between align-items-center small mb-2'>
													<span className='fw-semibold'>
														Số bạn bè nạp tiền mỗi tháng
													</span>
													<span className='s88-sim-val-pill s88-num'>
														{simRefs} người
													</span>
												</div>
												<input
													type='range'
													className='form-range s88-range-slider'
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
												<div className='d-flex justify-content-between align-items-center small mb-2'>
													<span className='fw-semibold'>
														Mức nạp trung bình / người / tháng
													</span>
													<span className='s88-sim-val-pill s88-num'>
														{formatVnd(simAvgDeposit)}
													</span>
												</div>
												<input
													type='range'
													className='form-range s88-range-slider'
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
												<div className='s88-sim-result-badge mb-2'>
													<Icon icon='Stars' size='sm' />
													<span>
														Level {simResult.level.level} (
														{simResult.level.name}) •{' '}
														{simResult.level.percent}%
													</span>
												</div>
												<div className='s88-sim-result-money s88-num'>
													+{formatVnd(simResult.monthlyIncome)}
													<span className='s88-sim-result-unit'>
														{' '}
														/ tháng
													</span>
												</div>
												<div className='s88-sim-result-meta mt-2'>
													<span>
														Doanh số F1:{' '}
														<strong>
															{formatVnd(simResult.monthlyVol)}
														</strong>
													</span>
													<span>•</span>
													<span>
														≈{' '}
														<strong>
															{formatVnd(
																simResult.monthlyIncome * 12,
															)}
														</strong>
														/năm
													</span>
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

							{/* Withdrawal & Wallet Transfer History */}
							<Card className='mt-4 mb-0'>
								<CardHeader borderSize={1}>
									<CardLabel icon='AccountBalance' iconColor='warning'>
										<CardTitle>
											Lịch sử rút tiền &amp; chuyển ví Hoa hồng (
											{affiliate?.withdrawals?.length || 0})
										</CardTitle>
									</CardLabel>
								</CardHeader>
								<CardBody>
									<div className='table-responsive'>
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
															Chưa có giao dịch rút tiền hoặc chuyển
															ví nào.
														</td>
													</tr>
												) : (
													affiliate.withdrawals.map((w) => (
														<tr key={w.id}>
															<td className='font-monospace small fw-bold'>
																{w.code}
															</td>
															<td className='small'>
																{w.type === 'wallet_transfer' ? (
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
																		{formatVnd(w.bonus_amount)}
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
																		: w.status === 'rejected'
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

			{/* Convert Affiliate Wallet -> Main S88 Wallet Modal */}
			<Modal
				isOpen={transferOpen}
				setIsOpen={setTransferOpen}
				isCentered>
				<ModalHeader setIsOpen={setTransferOpen}>
					<ModalTitle id='aff-transfer-modal-title'>
						Chuyển Ví Hoa hồng sang Ví S88 (+{wdCfg.wallet_bonus_percent}%)
					</ModalTitle>
				</ModalHeader>
				<form onSubmit={handleTransferToWallet}>
					<ModalBody>
						<div className='p-3 rounded-3 border bg-light small mb-3 d-flex justify-content-between'>
							<span className='text-muted'>Số dư Ví Hoa hồng hiện có:</span>
							<strong className='text-success s88-num'>{formatVnd(affBalance)}</strong>
						</div>
						<label htmlFor='tr-amt' className='form-label small fw-bold'>
							Số tiền muốn chuyển (tối thiểu {formatVnd(wdCfg.wallet_transfer_min)})
						</label>
						<Input
							id='tr-amt'
							type='number'
							min={wdCfg.wallet_transfer_min}
							step={1000}
							value={transferAmount}
							onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
								setTransferAmount(Number(e.target.value))
							}
							required
						/>
						<div className='p-3 rounded-3 border mt-3 small'>
							<div className='d-flex justify-content-between mb-1'>
								<span className='text-muted'>Phí chuyển đổi:</span>
								<strong className='text-success'>Miễn phí 0%</strong>
							</div>
							<div className='d-flex justify-content-between mb-1'>
								<span className='text-muted'>
									Thưởng chuyển ví (+{wdCfg.wallet_bonus_percent}%):
								</span>
								<strong className='text-success s88-num'>
									+{formatVnd(trBonusAmount)}
								</strong>
							</div>
							<hr className='my-2' />
							<div className='d-flex justify-content-between align-items-center'>
								<span className='fw-bold'>Tổng nhận vào Ví S88:</span>
								<strong className='text-primary fs-5 s88-num'>
									{formatVnd(trNetAmount)}
								</strong>
							</div>
						</div>
					</ModalBody>
					<ModalFooter>
						<Button
							type='button'
							color='light'
							className='border'
							onClick={() => setTransferOpen(false)}>
							Hủy
						</Button>
						<Button
							type='submit'
							color='success'
							icon='SyncAlt'
							className='fw-bold'
							isDisable={transferring || affBalance < wdCfg.wallet_transfer_min}>
							{transferring && <Spinner isSmall inButton isGrow />}
							Chuyển ngay vào Ví S88
						</Button>
					</ModalFooter>
				</form>
			</Modal>

			{/* Bank Withdrawal Modal (10% processing fee, subtle reconciliation copy) */}
			<Modal
				isOpen={withdrawOpen}
				setIsOpen={setWithdrawOpen}
				isCentered>
				<ModalHeader setIsOpen={setWithdrawOpen}>
					<ModalTitle id='aff-withdraw-modal-title'>
						Rút Hoa hồng về Tài khoản Ngân hàng
					</ModalTitle>
				</ModalHeader>
				<form onSubmit={handleSubmitWithdraw}>
					<ModalBody>
						<div className='p-3 rounded-3 border bg-light small mb-3'>
							<div className='d-flex justify-content-between mb-1'>
								<span className='text-muted'>Số dư Ví Hoa hồng:</span>
								<strong className='text-success s88-num'>
									{formatVnd(affBalance)}
								</strong>
							</div>
							<div className='d-flex justify-content-between'>
								<span className='text-muted'>Điều kiện F1 nạp hợp lệ:</span>
								<strong
									className={
										activeRefs >= wdCfg.min_f1 ? 'text-success' : 'text-warning'
									}>
									{activeRefs} / {wdCfg.min_f1} F1
								</strong>
							</div>
						</div>

						<div className='row g-3'>
							<div className='col-12'>
								<label htmlFor='wd-amt' className='form-label small fw-bold'>
									Số tiền rút (tối thiểu {formatVnd(wdCfg.min_amount)})
								</label>
								<Input
									id='wd-amt'
									type='number'
									min={wdCfg.min_amount}
									step={10000}
									value={wdAmount}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setWdAmount(Number(e.target.value))
									}
									required
								/>
							</div>
							<div className='col-sm-6'>
								<label htmlFor='wd-bank' className='form-label small fw-bold'>
									Ngân hàng nhận
								</label>
								<Input
									id='wd-bank'
									placeholder='VD: MB Bank, Vietcombank...'
									value={wdBankName}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setWdBankName(e.target.value)
									}
									required
								/>
							</div>
							<div className='col-sm-6'>
								<label htmlFor='wd-acc-no' className='form-label small fw-bold'>
									Số tài khoản
								</label>
								<Input
									id='wd-acc-no'
									placeholder='Nhập số tài khoản...'
									value={wdAccountNo}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setWdAccountNo(e.target.value)
									}
									required
								/>
							</div>
							<div className='col-12'>
								<label htmlFor='wd-acc-name' className='form-label small fw-bold'>
									Tên chủ tài khoản (Không dấu)
								</label>
								<Input
									id='wd-acc-name'
									placeholder='VD: NGUYEN VAN A'
									value={wdAccountName}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setWdAccountName(e.target.value)
									}
									required
								/>
							</div>
							<div className='col-12'>
								<label htmlFor='wd-note' className='form-label small fw-bold'>
									Ghi chú (tùy chọn)
								</label>
								<Input
									id='wd-note'
									placeholder='Ghi chú thêm nếu cần...'
									value={wdNote}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setWdNote(e.target.value)
									}
								/>
							</div>
						</div>

						<div className='p-3 rounded-3 border mt-3 small'>
							<div className='d-flex justify-content-between mb-1'>
								<span className='text-muted'>
									Phí xử lý &amp; đối soát ({wdCfg.fee_percent}%):
								</span>
								<strong className='text-danger s88-num'>
									-{formatVnd(wdFeeAmount)}
								</strong>
							</div>
							<div className='d-flex justify-content-between align-items-center'>
								<span className='fw-bold'>Số tiền thực nhận:</span>
								<strong className='text-success fs-5 s88-num'>
									{formatVnd(wdNetAmount)}
								</strong>
							</div>
						</div>
						<div className='small text-muted mt-2'>
							Mẹo: Đổi sang Ví S88 miễn phí 0% và được tặng thêm +
							{wdCfg.wallet_bonus_percent}%. Hệ thống đối soát &amp; giải ngân lệnh
							rút về ngân hàng trong 15 phút - 2 giờ làm việc.
						</div>
					</ModalBody>
					<ModalFooter>
						<Button
							type='button'
							color='light'
							className='border'
							onClick={() => setWithdrawOpen(false)}>
							Hủy
						</Button>
						<Button
							type='submit'
							color='primary'
							icon='AccountBalance'
							className='fw-bold'
							isDisable={withdrawing || activeRefs < wdCfg.min_f1}>
							{withdrawing && <Spinner isSmall inButton isGrow />}
							Gửi yêu cầu rút ({formatVnd(wdNetAmount)})
						</Button>
					</ModalFooter>
				</form>
			</Modal>
		</PageWrapper>
	);
};

export default ToolsAndAffiliatePage;
