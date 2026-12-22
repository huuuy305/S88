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
	formatDateTime,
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

type TApiLang = 'curl' | 'node' | 'python' | 'php';
type TApiAction = 'add' | 'buy_resource' | 'services' | 'balance';

const ToolsAndAffiliatePage = () => {
	const { currentUser, setCurrentUser, refreshUser } = useContext(AuthContext);
	const { darkModeStatus } = useDarkMode();

	const [activeTab, setActiveTab] = useState<'affiliate' | 'childpanel' | 'api'>('affiliate');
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
												Mời bạn bè lên cấp - Nhận tới{' '}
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

				{/* ==================== TAB 2: WHITE-LABEL CHILD PANEL (INVESTOR FRIENDLY) ==================== */}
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
									desc: 'Kế thừa ngay toàn bộ dịch vụ MXH & Kho Tài Nguyên sẵn có tự động.',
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
										Phí hạ tầng cố định chỉ {formatVnd(cpPrice)}/tháng - toàn bộ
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
										Tích hợp đặt đơn MXH &amp; mua Kho Tài Nguyên tự động tốc độ cao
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
