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
		if (idx >= 0) {
			bits += idx.toString(2).padStart(5, '0');
		}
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
	// Support pasting full "UID|PASS|2FA_SECRET|MAIL" format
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

	// Facebook numeric profile.php?id=...
	const fbProfileId = line.match(/[?&](?:id|story_fbid|fbid|v)=(\d{6,})/i);
	if (fbProfileId) return { platform: 'Facebook ID', value: fbProfileId[1] };

	// TikTok @handle or video ID
	const tiktokHandle = line.match(/tiktok\.com\/@([a-zA-Z0-9._]+)/i);
	if (tiktokHandle) return { platform: 'TikTok', value: `@${tiktokHandle[1]}` };

	// Instagram handle
	const igHandle = line.match(/instagram\.com\/(?!p\/|reel\/|stories\/)([a-zA-Z0-9._]+)/i);
	if (igHandle) return { platform: 'Instagram', value: `@${igHandle[1]}` };

	// YouTube @handle or channel ID
	const ytHandle = line.match(/youtube\.com\/(@[a-zA-Z0-9._-]+|channel\/[a-zA-Z0-9_-]+)/i);
	if (ytHandle) return { platform: 'YouTube', value: ytHandle[1] };

	// Telegram handle
	const tgHandle = line.match(/(?:t\.me|telegram\.me)\/([a-zA-Z0-9_]+)/i);
	if (tgHandle) return { platform: 'Telegram', value: `@${tgHandle[1]}` };

	// Facebook username/page slug
	const fbSlug = line.match(
		/(?:facebook\.com|fb\.com)\/(?!watch|groups|share|photo|reel)([a-zA-Z0-9.]+)/i,
	);
	if (fbSlug) return { platform: 'Facebook', value: fbSlug[1] };

	// Shopee shop
	const shopeeSlug = line.match(/shopee\.vn\/([a-zA-Z0-9._-]+)/i);
	if (shopeeSlug) return { platform: 'Shopee', value: shopeeSlug[1] };

	// Fallback: any long numeric ID inside link
	const numericMatch = line.match(/(\d{9,})/);
	if (numericMatch) return { platform: 'Numeric ID', value: numericMatch[1] };

	return { platform: 'Raw', value: line };
}

interface ITotpResult {
	label: string;
	secret: string;
	code: string;
}

const ToolsAndAffiliatePage = () => {
	const { currentUser, setCurrentUser } = useContext(AuthContext);
	const { darkModeStatus } = useDarkMode();

	const [activeTab, setActiveTab] = useState<'affiliate' | 'tools' | 'childpanel' | 'api'>(
		'affiliate',
	);
	const [affiliate, setAffiliate] = useState<IAffiliateSummary | null>(null);
	const [loadingAff, setLoadingAff] = useState<boolean>(true);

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

	// Tool 1: 2FA Authenticator
	const [totpInput, setTotpInput] = useState<string>('JBSWY3DPEHPK3PXP');
	const [totpResults, setTotpResults] = useState<ITotpResult[]>([]);
	const [secondsLeft, setSecondsLeft] = useState<number>(
		() => 30 - (Math.floor(Date.now() / 1000) % 30),
	);

	// Tool 2: Resource Format Splitter (UID|PASS|2FA|MAIL)
	const [splitRaw, setSplitRaw] = useState<string>(
		'100088991122334|PassDemo@123|JBSWY3DPEHPK3PXP|mail1@gmail.com\n100088991122335|PassDemo@456|KRSXG5CTMVRXEZLU|mail2@gmail.com',
	);
	const [splitDelim, setSplitDelim] = useState<string>('|');
	const [splitCols, setSplitCols] = useState<string>('1,2');
	const [splitJoinDelim, setSplitJoinDelim] = useState<string>('|');
	const [splitDedupe, setSplitDedupe] = useState<boolean>(true);

	// Tool 3: Link -> UID / Handle Extractor
	const [linkRaw, setLinkRaw] = useState<string>(
		'https://www.facebook.com/profile.php?id=100088123456789\nhttps://www.tiktok.com/@s88socialmedia/video/7399123456789\nhttps://t.me/s88support',
	);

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
			showNotification('Lỗi tải dữ liệu hoa hồng', err.message, 'danger');
		} finally {
			setLoadingAff(false);
		}
	}, []);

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

	useEffect(() => {
		loadAffiliate();
	}, [loadAffiliate]);

	// Refresh 2FA TOTP codes every second
	useEffect(() => {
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
	}, [totpInput]);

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

	const referralLink = affiliate
		? `${window.location.origin}/register?ref=${encodeURIComponent(affiliate.referral_code)}`
		: '';

	const handleCopy = async (label: string, text: string) => {
		if (!text) return;
		await copyTextToClipboard(text);
		showNotification('Đã sao chép', label, 'info');
	};

	return (
		<PageWrapper title='Tiện ích MMO & Hoa hồng giới thiệu'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='CardGiftcard' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Tiện ích MMO & Hoa hồng giới thiệu</div>
						<div className='small text-muted'>
							Nhận hoa hồng thụ động khi mời bạn bè nạp tiền & dùng bộ công cụ 2FA /
							Lọc định dạng miễn phí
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
							<span>Hoa hồng Affiliate</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'tools' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('tools')}>
							<Icon icon='Build' size='sm' />
							<span>Công cụ MMO (2FA)</span>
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
							<span>API Kho &amp; SMM</span>
						</button>
					</div>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				{activeTab === 'affiliate' &&
					(loadingAff ? (
						<div className='text-center py-5'>
							<Spinner color='primary' size='3rem' />
						</div>
					) : (
						<>
							{/* Referral Banner & Copy Box */}
							<Card className='border-0 shadow-sm mb-4'>
								<CardBody className='p-4'>
									<div className='row g-4 align-items-center'>
										<div className='col-lg-7'>
											<span className='badge bg-l10-success text-success px-3 py-2 mb-2'>
												<Icon icon='Bolt' size='sm' className='me-1' />
												Tự động cộng thẳng vào ví ngay khi bạn bè nạp tiền
											</span>
											<h3 className='fw-bold mb-2'>
												Giới thiệu bạn bè — Nhận ngay{' '}
												<span className='text-primary'>
													{affiliate?.commission_percent || 5}% hoa hồng
												</span>{' '}
												trọn đời!
											</h3>
											<p className='text-muted mb-3'>
												Chia sẻ link bên dưới lên Facebook, TikTok, nhóm MMO
												hoặc gửi trực tiếp cho khách hàng. Mỗi khi người
												đăng ký qua link của bạn nạp tiền thành công (VietQR
												hoặc Webhook), hệ thống tự động cộng hoa hồng vào ví
												chính để bạn dùng mua dịch vụ ngay.
											</p>
											{affiliate && !affiliate.enabled && (
												<div className='alert alert-warning small py-2 mb-3'>
													Chương trình hoa hồng giới thiệu hiện đang tạm
													tắt bởi quản trị viên.
												</div>
											)}
											<label
												htmlFor='aff-ref-link'
												className='form-label small fw-bold'>
												Đường dẫn giới thiệu riêng của bạn:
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
													className='fw-bold'
													onClick={() =>
														handleCopy(
															'Đã sao chép link giới thiệu!',
															referralLink,
														)
													}>
													Sao chép Link
												</Button>
											</div>
										</div>
										<div className='col-lg-5'>
											<div className='row g-3'>
												<div className='col-6'>
													<div
														className={classNames(
															'p-3 rounded-3 border h-100',
															{
																'bg-l10-primary border-primary':
																	!darkModeStatus,
																'bg-lo10-primary border-primary':
																	darkModeStatus,
															},
														)}>
														<div className='small text-muted mb-1'>
															Mức hoa hồng
														</div>
														<div className='fs-3 fw-bold text-primary'>
															{affiliate?.commission_percent || 5}%
														</div>
														<div className='small text-muted'>
															Trên mỗi lần nạp
														</div>
													</div>
												</div>
												<div className='col-6'>
													<div
														className={classNames(
															'p-3 rounded-3 border h-100',
															{
																'bg-l10-info border-info':
																	!darkModeStatus,
																'bg-lo10-info border-info':
																	darkModeStatus,
															},
														)}>
														<div className='small text-muted mb-1'>
															Bạn bè đã mời
														</div>
														<div className='fs-3 fw-bold text-info'>
															{affiliate?.referred_count || 0}
														</div>
														<div className='small text-muted'>
															Thành viên đăng ký
														</div>
													</div>
												</div>
												<div className='col-12'>
													<div
														className={classNames(
															'p-3 rounded-3 border',
															{
																'bg-l10-success border-success':
																	!darkModeStatus,
																'bg-lo10-success border-success':
																	darkModeStatus,
															},
														)}>
														<div className='small text-muted mb-1'>
															Tổng hoa hồng đã nhận về ví
														</div>
														<div className='fs-2 fw-bold text-success'>
															+
															{formatVnd(
																affiliate?.total_earned || 0,
															)}
														</div>
													</div>
												</div>
											</div>
										</div>
									</div>
								</CardBody>
							</Card>

							{/* Tables: Referred Friends & Commission Ledger */}
							<div className='row g-4'>
								<div className='col-lg-6'>
									<Card stretch className='border-0 shadow-sm mb-0'>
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
															<th>Tổng đã nạp</th>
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
																	Chưa có bạn bè nào đăng ký qua
																	link giới thiệu của bạn.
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
									<Card stretch className='border-0 shadow-sm mb-0'>
										<CardHeader borderSize={1}>
											<CardLabel icon='Payments' iconColor='success'>
												<CardTitle>
													Lịch sử nhận hoa hồng (
													{affiliate?.commissions.length || 0})
												</CardTitle>
											</CardLabel>
										</CardHeader>
										<CardBody>
											<div className='table-responsive'>
												<table className='table table-modern table-hover align-middle mb-0'>
													<thead>
														<tr>
															<th>Thành viên nạp</th>
															<th>Giá trị nạp</th>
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
																	Chưa phát sinh giao dịch hoa
																	hồng.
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

				{activeTab === 'tools' && (
					/* ==================== TAB 2: CLIENT-SIDE MMO UTILITIES ==================== */
					<div className='row g-4'>
						{/* Tool 1: Real RFC-6238 2FA Authenticator */}
						<div className='col-12'>
							<Card className='border-0 shadow-sm mb-0'>
								<CardHeader borderSize={1}>
									<CardLabel icon='Security' iconColor='primary'>
										<CardTitle>
											1. Lấy mã 2FA Authenticator (TOTP 6 số)
										</CardTitle>
										<CardSubTitle>
											Xử lý 100% trực tiếp trên trình duyệt (Web Crypto) —
											không gửi mã bí mật lên máy chủ. Hỗ trợ dán nguyên dòng{' '}
											<code>UID|PASS|2FA|MAIL</code>!
										</CardSubTitle>
									</CardLabel>
									<div className='d-flex align-items-center gap-2'>
										<span className='badge bg-l10-primary text-primary px-3 py-2'>
											Đổi mã sau: <strong>{secondsLeft}s</strong>
										</span>
									</div>
								</CardHeader>
								<CardBody>
									<div className='row g-4'>
										<div className='col-lg-5'>
											<label
												htmlFor='mmo-2fa-input'
												className='form-label small fw-bold'>
												Nhập mã Secret 2FA (hoặc nhiều dòng tài khoản mua từ
												kho)
											</label>
											<textarea
												id='mmo-2fa-input'
												className='form-control font-monospace small'
												rows={5}
												placeholder={
													'JBSWY3DPEHPK3PXP\nhoặc dán cả dòng:\n100088123|Pass123|JBSWY3DPEHPK3PXP|mail@gmail.com'
												}
												value={totpInput}
												onChange={(e) => setTotpInput(e.target.value)}
											/>
											<div className='progress mt-2' style={{ height: 6 }}>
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
											<div className='small fw-bold mb-2'>
												Mã 6 số đăng nhập hiện tại ({totpResults.length}):
											</div>
											{totpResults.length === 0 ? (
												<div className='p-4 rounded-3 border text-center text-muted small'>
													Vui lòng nhập chuỗi 2FA Base32 hợp lệ (tối thiểu
													8 ký tự A–Z, 2–7).
												</div>
											) : (
												<div className='d-flex flex-column gap-2'>
													{totpResults.map((item, idx) => (
														<div
															key={`${item.secret}-${idx}`}
															className={classNames(
																'p-3 rounded-3 border d-flex align-items-center justify-content-between flex-wrap gap-2',
																{
																	'bg-light': !darkModeStatus,
																	'bg-dark border-secondary':
																		darkModeStatus,
																},
															)}>
															<div>
																<div className='small fw-semibold'>
																	{item.label}
																</div>
																<div className='small text-muted font-monospace'>
																	{item.secret.slice(0, 16)}
																	{item.secret.length > 16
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
																			`Đã sao chép mã 2FA: ${item.code}`,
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
						</div>

						{/* Tool 2: Resource Splitter UID|PASS|2FA|MAIL */}
						<div className='col-lg-7'>
							<Card stretch className='border-0 shadow-sm mb-0'>
								<CardHeader borderSize={1}>
									<CardLabel icon='Tune' iconColor='info'>
										<CardTitle>
											2. Tách & Lọc định dạng Tài nguyên (UID|PASS|2FA|MAIL)
										</CardTitle>
										<CardSubTitle>
											Rút nhanh cột cần dùng và lọc bỏ dòng trùng lặp trong 1
											giây
										</CardSubTitle>
									</CardLabel>
								</CardHeader>
								<CardBody>
									<div className='mb-3'>
										<label
											htmlFor='mmo-split-raw'
											className='form-label small fw-bold'>
											Dữ liệu gốc (mỗi tài khoản 1 dòng)
										</label>
										<textarea
											id='mmo-split-raw'
											className='form-control font-monospace small'
											rows={5}
											value={splitRaw}
											onChange={(e) => setSplitRaw(e.target.value)}
										/>
									</div>

									<div className='row g-2 mb-3'>
										<div className='col-sm-3'>
											<label
												htmlFor='mmo-split-delim'
												className='form-label small fw-semibold mb-1'>
												Dấu phân tách gốc
											</label>
											<select
												id='mmo-split-delim'
												className='form-select form-select-sm'
												value={splitDelim}
												onChange={(e) => setSplitDelim(e.target.value)}>
												<option value='|'>Dấu gạch đứng ( | )</option>
												<option value=':'>Dấu hai chấm ( : )</option>
												<option value=';'>Dấu chấm phẩy ( ; )</option>
												<option value='\t'>Phím Tab</option>
											</select>
										</div>
										<div className='col-sm-4'>
											<label
												htmlFor='mmo-split-cols'
												className='form-label small fw-semibold mb-1'>
												Chọn cột lấy (VD: 1,2)
											</label>
											<Input
												id='mmo-split-cols'
												size='sm'
												value={splitCols}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setSplitCols(e.target.value)}
											/>
										</div>
										<div className='col-sm-3'>
											<label
												htmlFor='mmo-split-join'
												className='form-label small fw-semibold mb-1'>
												Dấu ghép kết quả
											</label>
											<select
												id='mmo-split-join'
												className='form-select form-select-sm'
												value={splitJoinDelim}
												onChange={(e) => setSplitJoinDelim(e.target.value)}>
												<option value='|'>|</option>
												<option value=':'>:</option>
												<option value=' '>Khoảng trắng</option>
												<option value='\t'>Tab</option>
											</select>
										</div>
										<div className='col-sm-2 d-flex align-items-end'>
											<div className='form-check mb-1'>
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
													className='form-check-label small'>
													Lọc trùng
												</label>
											</div>
										</div>
									</div>

									<div className='d-flex flex-wrap gap-1 mb-3'>
										{[
											{ label: 'Chỉ UID (1)', cols: '1' },
											{ label: 'UID|PASS (1,2)', cols: '1,2' },
											{ label: 'UID|PASS|2FA (1,2,3)', cols: '1,2,3' },
											{ label: 'Chỉ 2FA (3)', cols: '3' },
											{ label: 'Chỉ Email (4)', cols: '4' },
										].map((preset) => (
											<Button
												key={preset.cols}
												size='sm'
												color={splitCols === preset.cols ? 'info' : 'light'}
												isLight={splitCols !== preset.cols}
												onClick={() => setSplitCols(preset.cols)}>
												{preset.label}
											</Button>
										))}
									</div>

									<div className='d-flex justify-content-between align-items-center mb-1'>
										<label
											htmlFor='mmo-split-out'
											className='form-label small fw-bold mb-0'>
											Kết quả sau lọc ({splitOutput.length} dòng)
										</label>
										<div className='d-flex gap-2'>
											<Button
												size='sm'
												color='primary'
												isLight
												icon='ContentCopy'
												onClick={() =>
													handleCopy(
														`Đã sao chép ${splitOutput.length} dòng kết quả!`,
														splitOutput.join('\n'),
													)
												}>
												Sao chép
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
										rows={5}
										readOnly
										value={splitOutput.join('\n')}
									/>
								</CardBody>
							</Card>
						</div>

						{/* Tool 3: Link -> UID / Handle Extractor */}
						<div className='col-lg-5'>
							<Card stretch className='border-0 shadow-sm mb-0'>
								<CardHeader borderSize={1}>
									<CardLabel icon='Link' iconColor='success'>
										<CardTitle>
											3. Tách nhanh UID / Handle từ Link MXH
										</CardTitle>
										<CardSubTitle>
											Hỗ trợ Facebook, TikTok, Instagram, YouTube, Telegram,
											Shopee
										</CardSubTitle>
									</CardLabel>
								</CardHeader>
								<CardBody>
									<div className='mb-3'>
										<label
											htmlFor='mmo-link-raw'
											className='form-label small fw-bold'>
											Dán danh sách Link (mỗi link 1 dòng)
										</label>
										<textarea
											id='mmo-link-raw'
											className='form-control font-monospace small'
											rows={5}
											value={linkRaw}
											onChange={(e) => setLinkRaw(e.target.value)}
										/>
									</div>

									<div className='d-flex justify-content-between align-items-center mb-2'>
										<span className='small fw-bold'>
											UID / Handle đã trích xuất ({extractedLinks.length})
										</span>
										<Button
											size='sm'
											color='success'
											isLight
											icon='ContentCopy'
											onClick={() =>
												handleCopy(
													`Đã sao chép ${extractedLinks.length} UID / Handle!`,
													extractedLinks.map((x) => x.value).join('\n'),
												)
											}>
											Copy tất cả
										</Button>
									</div>

									<div
										className='border rounded-3 p-2'
										style={{ maxHeight: 260, overflowY: 'auto' }}>
										{extractedLinks.length === 0 ? (
											<div className='text-center text-muted small py-3'>
												Dán link vào ô trên để trích xuất ngay.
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
																`Đã sao chép: ${item.value}`,
																item.value,
															)
														}
													/>
												</div>
											))
										)}
									</div>
								</CardBody>
							</Card>
						</div>
					</div>
				)}

				{activeTab === 'childpanel' && (
					/* ==================== TAB 3: WHITE-LABEL CHILD PANEL RESELLER ==================== */
					<div className='row g-4'>
						<div className='col-lg-5'>
							<Card className='border-0 shadow-sm mb-0'>
								<CardHeader borderSize={1}>
									<CardLabel icon='Public' iconColor='warning'>
										<CardTitle>Thuê Web Con mang thương hiệu riêng</CardTitle>
										<CardSubTitle>
											Sở hữu website bán dịch vụ MXH &amp; Tài nguyên riêng —
											tự đặt giá bán &amp; đồng bộ API tự động từ S88
										</CardSubTitle>
									</CardLabel>
								</CardHeader>
								<CardBody>
									<div className='p-3 rounded-3 bg-l10-warning mb-3 small'>
										<div className='fw-bold text-warning mb-1'>
											Phí duy trì hệ thống: {formatVnd(cpPrice)} / tháng
										</div>
										<div>
											Trỏ Nameservers tên miền của bạn về máy chủ S88 Cloud:
										</div>
										<div className='mt-1 d-flex flex-column gap-1'>
											{cpNameservers.map((ns) => (
												<code key={ns} className='fw-bold text-dark'>
													{ns}
												</code>
											))}
										</div>
									</div>
									<form onSubmit={handleSubmitChildPanel} className='row g-3'>
										<div className='col-12'>
											<label
												htmlFor='cp-domain'
												className='form-label small fw-bold'>
												Tên miền của bạn (VD: shopsubcuaban.vn)
											</label>
											<Input
												id='cp-domain'
												placeholder='VD: subgiare247.vn'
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
												className='form-label small fw-bold'>
												Tên thương hiệu hiển thị trên Web Con
											</label>
											<Input
												id='cp-brand'
												placeholder='VD: SubGiaRe 247 Agency'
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
												className='form-label small fw-bold'>
												Tài khoản Admin Web Con
											</label>
											<Input
												id='cp-admin'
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
												className='form-label small fw-bold'>
												Tiền tệ mặc định
											</label>
											<select
												id='cp-cur'
												className='form-select'
												value={cpCurrency}
												onChange={(e) =>
													setCpCurrency(e.target.value as 'VND' | 'USD')
												}>
												<option value='VND'>VND (Việt Nam Đồng)</option>
												<option value='USD'>USD (Quốc tế)</option>
											</select>
										</div>
										<div className='col-12'>
											<Button
												type='submit'
												color='warning'
												icon='Public'
												className='w-100 fw-bold py-2'
												isDisable={submittingCp}>
												{submittingCp && (
													<Spinner isSmall inButton isGrow />
												)}
												Đăng ký khởi tạo Web Con ({formatVnd(cpPrice)}
												/tháng)
											</Button>
										</div>
									</form>
								</CardBody>
							</Card>
						</div>

						<div className='col-lg-7'>
							<Card stretch className='border-0 shadow-sm mb-0'>
								<CardHeader borderSize={1}>
									<CardLabel icon='ListAlt' iconColor='primary'>
										<CardTitle>
											Danh sách Web Con của bạn ({childPanels.length})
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
													<th>Hạn sử dụng</th>
												</tr>
											</thead>
											<tbody>
												{childPanels.length === 0 ? (
													<tr>
														<td
															colSpan={4}
															className='text-center py-4 text-muted small'>
															Bạn chưa đăng ký Web Con nào. Sở hữu
															ngay website riêng chỉ với{' '}
															{formatVnd(cpPrice)}/tháng!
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
																	{p.brand_name} ({p.currency})
																</div>
																{p.admin_note && (
																	<div className='small text-info'>
																		Ghi chú: {p.admin_note}
																	</div>
																)}
															</td>
															<td className='small'>
																<code>{p.admin_username}</code>
															</td>
															<td>
																{p.status === 'active' && (
																	<span className='badge bg-l10-success text-success'>
																		Đang hoạt động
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
																		Từ chối (Đã hoàn phí)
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
				)}

				{activeTab === 'api' && (
					/* ==================== TAB 4: RESOURCE STORE & SMM API V2 DOCS ==================== */
					<div className='row g-4'>
						<div className='col-12'>
							<Card className='border-0 shadow-sm mb-0'>
								<CardHeader borderSize={1}>
									<CardLabel icon='Code' iconColor='success'>
										<CardTitle>
											API V2 Tự Động — Mua Tài Nguyên Số &amp; Đặt Đơn SMM
										</CardTitle>
										<CardSubTitle>
											Tích hợp thẳng vào phần mềm nuôi nick, tool auto, hoặc
											Web Con — Endpoint duy nhất:{' '}
											<code>{window.location.origin}/api/v2</code>
										</CardSubTitle>
									</CardLabel>
								</CardHeader>
								<CardBody>
									<div className='p-3 rounded-3 border bg-l10-success mb-4 d-flex flex-wrap justify-content-between align-items-center gap-2'>
										<div>
											<div className='small text-muted'>
												API Key cá nhân của bạn (bảo mật, không chia sẻ công
												khai):
											</div>
											<code className='fw-bold fs-6 text-success'>
												{currentUser?.api_key || 'Chưa có API Key'}
											</code>
										</div>
										<Button
											size='sm'
											color='success'
											icon='ContentCopy'
											onClick={() =>
												handleCopy(
													'Đã sao chép API Key!',
													currentUser?.api_key || '',
												)
											}>
											Sao chép API Key
										</Button>
									</div>

									<div className='row g-3'>
										{[
											{
												title: '1. Lấy danh sách sản phẩm Kho Tài Nguyên & tồn kho thật',
												cmd: `curl -X POST "${
													window.location.origin
												}/api/v2" -H "Content-Type: application/json" -d '{"key":"${
													currentUser?.api_key || 'YOUR_API_KEY'
												}","action":"resource_products"}'`,
											},
											{
												title: '2. Mua Tài Nguyên tự động (trả thẳng mảng tài khoản UID|PASS|2FA)',
												cmd: `curl -X POST "${
													window.location.origin
												}/api/v2" -H "Content-Type: application/json" -d '{"key":"${
													currentUser?.api_key || 'YOUR_API_KEY'
												}","action":"buy_resource","product_id":1,"quantity":2}'`,
											},
											{
												title: '3. Đặt đơn SMM tự động chuẩn Baostar / Perfect Panel V2',
												cmd: `curl -X POST "${
													window.location.origin
												}/api/v2" -H "Content-Type: application/json" -d '{"key":"${
													currentUser?.api_key || 'YOUR_API_KEY'
												}","action":"add","service":101,"link":"https://facebook.com/...","quantity":1000}'`,
											},
											{
												title: '4. Kiểm tra số dư ví (balance) hoặc trạng thái đơn (status)',
												cmd: `curl -X POST "${
													window.location.origin
												}/api/v2" -H "Content-Type: application/json" -d '{"key":"${
													currentUser?.api_key || 'YOUR_API_KEY'
												}","action":"balance"}'`,
											},
										].map((ex) => (
											<div className='col-lg-6' key={ex.title}>
												<div className='p-3 rounded-3 border h-100'>
													<div className='d-flex justify-content-between align-items-center mb-2 gap-2'>
														<span className='fw-bold small'>
															{ex.title}
														</span>
														<Button
															size='sm'
															color='light'
															icon='ContentCopy'
															onClick={() =>
																handleCopy(
																	'Đã sao chép lệnh API!',
																	ex.cmd,
																)
															}>
															Copy
														</Button>
													</div>
													<pre
														className='p-2 rounded-2 bg-dark text-light small mb-0'
														style={{
															whiteSpace: 'pre-wrap',
															wordBreak: 'break-all',
														}}>
														{ex.cmd}
													</pre>
												</div>
											</div>
										))}
									</div>
								</CardBody>
							</Card>
						</div>
					</div>
				)}
			</Page>
		</PageWrapper>
	);
};

export default ToolsAndAffiliatePage;
