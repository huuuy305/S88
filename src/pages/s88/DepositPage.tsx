import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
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
import AffiliatePayoutPanel from '../../components/s88/AffiliatePayoutPanel';
import AuthContext from '../../contexts/authContext';
import useDarkMode from '../../hooks/useDarkMode';
import {
	apiRequest,
	buildPaymentChannelQrUrl,
	copyTextToClipboard,
	formatDateTime,
	formatVnd,
	ICryptoConfig,
	IDeposit,
	IDepositBonusPromo,
	IF1WelcomeBonusStatus,
	IPaymentChannel,
	ISmmUser,
	ITransaction,
} from '../../services/api';

interface IBankInfo {
	bank_id: string;
	bank_name: string;
	bank_account_no: string;
	bank_account_name: string;
	channels?: IPaymentChannel[];
	transfer_code: string;
	bonus_percent: number;
	bonus_promo?: IDepositBonusPromo;
	min_amount: number;
	deposit_notice?: string;
	provider_mode: 'demo' | 'live';
	webhook_enabled?: boolean;
	webhook_provider?: string;
}

const PRESET_AMOUNTS = [10000, 20000, 50000, 100000, 200000, 500000, 1000000];

const DepositPage = () => {
	const [searchParams, setSearchParams] = useSearchParams();
	const { currentUser, setCurrentUser } = useContext(AuthContext);
	const { darkModeStatus } = useDarkMode();

	const initialTab = searchParams.get('tab') === 'withdraw' ? 'withdraw' : 'deposit';
	const initialMode: 'wallet' | 'bank' =
		searchParams.get('mode') === 'bank' ? 'bank' : 'wallet';
	const [walletTab, setWalletTab] = useState<'deposit' | 'withdraw'>(initialTab);
	const [payoutInitialMode, setPayoutInitialMode] = useState<'wallet' | 'bank'>(initialMode);

	useEffect(() => {
		const tabParam = searchParams.get('tab');
		const modeParam = searchParams.get('mode');
		if (tabParam === 'withdraw') {
			setWalletTab('withdraw');
		} else if (tabParam === 'deposit') {
			setWalletTab('deposit');
		}
		if (modeParam === 'bank' || modeParam === 'wallet') {
			setPayoutInitialMode(modeParam);
		}
	}, [searchParams]);

	const handleSwitchWalletTab = (nextTab: 'deposit' | 'withdraw') => {
		setWalletTab(nextTab);
		if (nextTab === 'withdraw') {
			setSearchParams({ tab: 'withdraw' }, { replace: true });
		} else {
			setSearchParams({}, { replace: true });
		}
	};

	const [bank, setBank] = useState<IBankInfo | null>(null);
	const [f1Welcome, setF1Welcome] = useState<IF1WelcomeBonusStatus | null>(null);
	const [selectedChannelId, setSelectedChannelId] = useState<string>('');
	const [crypto, setCrypto] = useState<ICryptoConfig | null>(null);
	const [payMethod, setPayMethod] = useState<'vietqr' | 'usdt'>('vietqr');
	const [usdtAmount, setUsdtAmount] = useState<number>(20);
	const [usdtNetwork, setUsdtNetwork] = useState<'TRC20' | 'BEP20'>('TRC20');
	const [usdtTxHash, setUsdtTxHash] = useState<string>('');
	const [deposits, setDeposits] = useState<IDeposit[]>([]);
	const [transactions, setTransactions] = useState<ITransaction[]>([]);
	const [loading, setLoading] = useState<boolean>(true);
	const [submitting, setSubmitting] = useState<boolean>(false);

	const [amount, setAmount] = useState<number>(100000);
	const [note, setNote] = useState<string>('');
	const [showManualCheck, setShowManualCheck] = useState<boolean>(false);
	const [cooldownSec, setCooldownSec] = useState<number>(() => {
		try {
			const until = Number(sessionStorage.getItem('s88_dep_cooldown_until') || 0);
			return until > Date.now() ? Math.ceil((until - Date.now()) / 1000) : 0;
		} catch (_e) {
			return 0;
		}
	});
	const [justSubmittedAmt, setJustSubmittedAmt] = useState<number>(0);
	const [giftcode, setGiftcode] = useState<string>('');
	const [redeemingGift, setRedeemingGift] = useState<boolean>(false);
	const [activeTab, setActiveTab] = useState<'deposits' | 'transactions'>('deposits');

	const loadData = useCallback(async () => {
		try {
			const [sumRes, depRes, txRes] = await Promise.all([
				apiRequest<{
					bank: IBankInfo;
					crypto?: ICryptoConfig;
					f1_welcome_bonus?: IF1WelcomeBonusStatus;
					user: ISmmUser;
				}>('/api/wallet/summary'),
				apiRequest<{ deposits: IDeposit[] }>('/api/wallet/deposits'),
				apiRequest<{ transactions: ITransaction[] }>('/api/wallet/transactions'),
			]);
			setBank(sumRes.bank);
			setCrypto(sumRes.crypto || null);
			setF1Welcome(sumRes.f1_welcome_bonus || null);
			if (sumRes.user) setCurrentUser(sumRes.user);
			setDeposits(depRes.deposits || []);
			setTransactions(txRes.transactions || []);
		} catch (err: any) {
			showNotification('Lỗi tải dữ liệu ví', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, [setCurrentUser]);

	useEffect(() => {
		loadData();
	}, [loadData]);

	const isCooldownActive = cooldownSec > 0;
	useEffect(() => {
		if (!isCooldownActive) return undefined;
		const timer = window.setInterval(() => {
			setCooldownSec((prev) => {
				if (prev <= 1) {
					try {
						sessionStorage.removeItem('s88_dep_cooldown_until');
					} catch (_e) {
						// ignore
					}
					return 0;
				}
				return prev - 1;
			});
		}, 1000);
		return () => window.clearInterval(timer);
	}, [isCooldownActive]);

	const visibleChannels: IPaymentChannel[] = useMemo(() => {
		if (!bank) return [];
		if (Array.isArray(bank.channels) && bank.channels.length > 0) {
			return bank.channels;
		}
		if (!bank.bank_account_no) return [];
		return [
			{
				id: 'ch_primary',
				type: 'bank',
				bank_id: bank.bank_id,
				bank_name: bank.bank_name,
				account_no: bank.bank_account_no,
				account_name: bank.bank_account_name,
				is_active: true,
			},
		];
	}, [bank]);

	const activeChannel: IPaymentChannel | null = useMemo(() => {
		if (visibleChannels.length === 0) return null;
		return visibleChannels.find((c) => c.id === selectedChannelId) || visibleChannels[0];
	}, [visibleChannels, selectedChannelId]);

	const hasTrc20 = Boolean((crypto?.wallet_trc20 || '').trim());
	const hasBep20 = Boolean((crypto?.wallet_bep20 || '').trim());
	const hasAnyUsdtWallet = Boolean(crypto?.enabled && (hasTrc20 || hasBep20));

	useEffect(() => {
		if (usdtNetwork === 'BEP20' && !hasBep20 && hasTrc20) {
			setUsdtNetwork('TRC20');
		} else if (usdtNetwork === 'TRC20' && !hasTrc20 && hasBep20) {
			setUsdtNetwork('BEP20');
		}
	}, [usdtNetwork, hasTrc20, hasBep20]);

	const activeUsdtWallet =
		usdtNetwork === 'BEP20'
			? (crypto?.wallet_bep20 || '').trim()
			: (crypto?.wallet_trc20 || '').trim();

	const usdtQrUrl = activeUsdtWallet
		? `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=6&data=${encodeURIComponent(
				activeUsdtWallet,
		  )}`
		: '';

	const qrUrl =
		bank && activeChannel
			? buildPaymentChannelQrUrl(activeChannel, amount, bank.transfer_code)
			: '';

	const handleCopy = async (label: string, text: string) => {
		await copyTextToClipboard(text);
		showNotification('Đã sao chép', `${label}: ${text}`, 'info');
	};

	const handleRedeemGiftcode = async (e: React.FormEvent) => {
		e.preventDefault();
		const code = giftcode.trim().toUpperCase();
		if (!code) {
			showNotification('Thiếu Giftcode', 'Vui lòng nhập mã Giftcode quà tặng.', 'warning');
			return;
		}
		setRedeemingGift(true);
		try {
			const res = await apiRequest<{ user: ISmmUser; message: string }>(
				'/api/marketing/vouchers/redeem-gift',
				{
					method: 'POST',
					body: { code },
				},
			);
			if (res.user) setCurrentUser(res.user);
			showNotification('Đổi Giftcode thành công', res.message, 'success');
			setGiftcode('');
			await loadData();
		} catch (err: any) {
			showNotification('Không thể đổi Giftcode', err.message, 'danger');
		} finally {
			setRedeemingGift(false);
		}
	};

	const handleSubmitUsdtDeposit = async (demoInstant: boolean) => {
		const minU = crypto?.min_amount || 5;
		if (!usdtAmount || usdtAmount < minU) {
			showNotification('Số USDT không hợp lệ', `Nạp tối thiểu ${minU} USDT.`, 'warning');
			return;
		}
		if (!demoInstant && usdtTxHash.trim().length < 8) {
			showNotification(
				'Thiếu mã giao dịch TxHash',
				'Vui lòng dán TxHash / TxID từ ví Binance/OKX/TrustWallet để đối soát.',
				'warning',
			);
			return;
		}
		setSubmitting(true);
		try {
			const res = await apiRequest<{ deposit: IDeposit; user: ISmmUser; message: string }>(
				'/api/wallet/deposits',
				{
					method: 'POST',
					body: {
						method: 'usdt',
						usdt_amount: usdtAmount,
						network: usdtNetwork,
						tx_hash: usdtTxHash.trim(),
						demo_instant: demoInstant,
					},
				},
			);
			if (res.user) setCurrentUser(res.user);
			showNotification('Yêu cầu nạp USDT', res.message, 'success');
			setUsdtTxHash('');
			await loadData();
		} catch (err: any) {
			showNotification('Lỗi nạp USDT', err.message, 'danger');
		} finally {
			setSubmitting(false);
		}
	};

	const handleSubmitDeposit = async (demoInstant: boolean) => {
		if (!amount || amount < (bank?.min_amount || 10000)) {
			showNotification(
				'Số tiền không hợp lệ',
				`Số tiền nạp tối thiểu là ${formatVnd(bank?.min_amount || 10000)}.`,
				'warning',
			);
			return;
		}
		if (!demoInstant && cooldownSec > 0) {
			showNotification(
				'Đang đối soát tự động',
				`Giao dịch trước của bạn đang được xử lý. Vui lòng đợi ${cooldownSec} giây trước khi gửi lại.`,
				'info',
			);
			return;
		}
		setSubmitting(true);
		try {
			const res = await apiRequest<{ deposit: IDeposit; user: ISmmUser; message: string }>(
				'/api/wallet/deposits',
				{
					method: 'POST',
					body: {
						amount,
						note: note.trim(),
						demo_instant: demoInstant,
						channel_id: activeChannel?.id || undefined,
						method: activeChannel?.type === 'momo' ? 'momo' : 'vietqr',
					},
				},
			);
			if (res.user) setCurrentUser(res.user);
			showNotification(
				demoInstant ? 'Nạp thử thành công' : 'Đã tiếp nhận giao dịch',
				res.message,
				'success',
			);
			if (!demoInstant) {
				const lockSec = 60;
				setCooldownSec(lockSec);
				setJustSubmittedAmt(amount);
				setShowManualCheck(false);
				try {
					sessionStorage.setItem(
						's88_dep_cooldown_until',
						String(Date.now() + lockSec * 1000),
					);
				} catch (_e) {
					// ignore
				}
			}
			setNote('');
			await loadData();
		} catch (err: any) {
			const retryAfter = Number(err?.retry_after || 0);
			if (retryAfter > 0) {
				setCooldownSec(retryAfter);
				try {
					sessionStorage.setItem(
						's88_dep_cooldown_until',
						String(Date.now() + retryAfter * 1000),
					);
				} catch (_e) {
					// ignore
				}
			}
			showNotification('Thông báo đối soát', err.message, 'warning');
		} finally {
			setSubmitting(false);
		}
	};

	return (
		<PageWrapper title='Nạp tiền & Ví'>
			<SubHeader>
				<SubHeaderLeft>
					<div className='s88-hub-icon-chip is-gold is-lg me-3'>
						<Icon icon='AccountBalanceWallet' size='2x' />
					</div>
					<div>
						<div className='fw-bold fs-5'>Nạp tiền &amp; Ví</div>
						<div className='small text-muted'>
							Nạp Số dư chính qua VietQR / USDT và rút hoặc quy đổi hoa hồng đối tác
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<div className='s88-hub-bar'>
						<button
							type='button'
							className={`s88-hub-tab ${walletTab === 'deposit' ? 'is-active' : ''}`}
							onClick={() => handleSwitchWalletTab('deposit')}>
							<Icon icon='QrCode2' size='sm' />
							<span>Nạp tiền</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${walletTab === 'withdraw' ? 'is-active' : ''}`}
							onClick={() => handleSwitchWalletTab('withdraw')}>
							<Icon icon='Payments' size='sm' />
							<span>Rút &amp; Quy đổi</span>
							{Number(currentUser?.affiliate_balance || 0) > 0 && (
								<span className='badge bg-warning text-dark ms-1 s88-num'>
									{formatVnd(currentUser?.affiliate_balance || 0)}
								</span>
							)}
						</button>
					</div>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				{walletTab === 'withdraw' ? (
					<AffiliatePayoutPanel
						initialMode={payoutInitialMode}
						onBalanceUpdated={loadData}
					/>
				) : loading ? (
					<div className='text-center py-5'>
						<Spinner color='primary' size='3rem' />
					</div>
				) : (
					<>
						{/* Two-Sided Affiliate First-Deposit Welcome Bonus Banner */}
						{f1Welcome?.eligible && f1Welcome.percent > 0 && (
							<div className='p-3 rounded-3 bg-l10-success border border-success border-opacity-25 mb-4 d-flex flex-wrap justify-content-between align-items-center gap-2'>
								<div className='d-flex align-items-center gap-3'>
									<span className='s88-payout-ico is-wallet flex-shrink-0'>
										<Icon icon='CardGiftcard' size='sm' />
									</span>
									<div className='small'>
										<div className='fw-bold text-success'>
											Ưu đãi lần nạp đầu từ mã giới thiệu
											{f1Welcome.referrer_username
												? ` @${f1Welcome.referrer_username}`
												: ''}
										</div>
										<div className='text-muted'>
											Nhận thêm{' '}
											<strong className='text-success'>
												+{f1Welcome.percent}%
											</strong>
											{f1Welcome.max_amount > 0
												? ` (tối đa ${formatVnd(f1Welcome.max_amount)})`
												: ''}{' '}
											tự động cộng vào Tài khoản chính khi giao dịch đầu tiên được
											duyệt!
											{payMethod === 'vietqr' && amount > 0 && (
												<>
													{' '}
													Dự kiến thưởng:{' '}
													<strong className='text-success s88-num'>
														+
														{formatVnd(
															f1Welcome.max_amount > 0
																? Math.min(
																		Math.round(
																			(amount *
																				f1Welcome.percent) /
																				100,
																		),
																		f1Welcome.max_amount,
																  )
																: Math.round(
																		(amount *
																			f1Welcome.percent) /
																			100,
																  ),
														)}
													</strong>
												</>
											)}
										</div>
									</div>
								</div>
								<span className='badge bg-success fs-6 px-3 py-2 rounded-pill'>
									+{f1Welcome.percent}% Nạp đầu
								</span>
							</div>
						)}

						{/* Payment Method Switcher: VietQR Bank vs USDT Crypto */}
						{hasAnyUsdtWallet && (
							<div className='mb-4'>
								<div className='s88-hub-bar'>
									<button
										type='button'
										className={`s88-hub-tab ${
											payMethod === 'vietqr' ? 'is-active' : ''
										}`}
										onClick={() => setPayMethod('vietqr')}>
										<Icon icon='QrCode2' size='sm' />
										<span>VietQR (VNĐ)</span>
									</button>
									<button
										type='button'
										className={`s88-hub-tab ${
											payMethod === 'usdt' ? 'is-active' : ''
										}`}
										onClick={() => setPayMethod('usdt')}>
										<Icon icon='MonetizationOn' size='sm' />
										<span>
											USDT (
											{hasTrc20 && hasBep20
												? 'TRC20 / BEP20'
												: hasTrc20
												? 'TRC20'
												: 'BEP20'}
											)
										</span>
										{crypto && crypto.bonus_percent > 0 && (
											<span className='badge bg-warning text-dark ms-1'>
												+{crypto.bonus_percent}% thưởng
											</span>
										)}
									</button>
								</div>
							</div>
						)}

						{payMethod === 'usdt' && hasAnyUsdtWallet && crypto ? (
							<div className='row g-4 mb-4'>
								<div className='col-lg-7'>
									<Card stretch className='border-0 shadow-sm mb-0'>
										<CardHeader borderSize={1}>
											<CardLabel icon='MonetizationOn' iconColor='info'>
												<CardTitle>
													Nạp USDT Crypto ({usdtNetwork})
												</CardTitle>
												<CardSubTitle>
													1 USDT = {formatVnd(crypto.rate_vnd)} • Thưởng +
													{crypto.bonus_percent}%
												</CardSubTitle>
											</CardLabel>
										</CardHeader>
										<CardBody>
											<div className='row g-3 mb-3'>
												<div className='col-sm-6'>
													<label
														htmlFor='usdt-net'
														className='form-label small fw-bold'>
														1. Mạng lưới chuyển USDT
													</label>
													<select
														id='usdt-net'
														className='form-select form-select-lg'
														value={usdtNetwork}
														onChange={(e) =>
															setUsdtNetwork(
																e.target.value as 'TRC20' | 'BEP20',
															)
														}>
														{hasTrc20 && (
															<option value='TRC20'>
																TRON (TRC20) - Remitano / Binance /
																OKX
															</option>
														)}
														{hasBep20 && (
															<option value='BEP20'>
																BNB Smart Chain (BEP20)
															</option>
														)}
													</select>
												</div>
												<div className='col-sm-6'>
													<label
														htmlFor='usdt-amt'
														className='form-label small fw-bold'>
														2. Số lượng USDT muốn nạp (Min{' '}
														{crypto.min_amount} USDT)
													</label>
													<Input
														id='usdt-amt'
														type='number'
														size='lg'
														min={crypto.min_amount}
														step={5}
														value={usdtAmount}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setUsdtAmount(Number(e.target.value))}
													/>
												</div>
											</div>

											<div className='d-flex flex-wrap gap-2 mb-4'>
												{[10, 20, 50, 100, 250, 500].map((u) => (
													<Button
														key={u}
														size='sm'
														color={usdtAmount === u ? 'info' : 'light'}
														isLight={usdtAmount !== u}
														onClick={() => setUsdtAmount(u)}>
														{u} USDT
													</Button>
												))}
											</div>

											<div
												className={classNames('p-3 rounded-3 border mb-3', {
													'bg-light': !darkModeStatus,
													'bg-dark border-secondary': darkModeStatus,
												})}>
												<div className='d-flex align-items-center justify-content-between gap-2 mb-1'>
													<span className='small text-muted'>
														Địa chỉ ví nhận USDT ({usdtNetwork}):
													</span>
													<span className='badge bg-l10-info text-info rounded-pill'>
														Mạng {usdtNetwork}
													</span>
												</div>
												<div className='d-flex align-items-center justify-content-between gap-2 flex-wrap'>
													<code className='fw-bold fs-6 text-info text-break'>
														{activeUsdtWallet}
													</code>
													<Button
														size='sm'
														color='info'
														icon='ContentCopy'
														onClick={() =>
															handleCopy(
																`Địa chỉ ví USDT ${usdtNetwork}`,
																activeUsdtWallet,
															)
														}>
														Copy địa chỉ ví
													</Button>
												</div>
											</div>

											<div className='mb-3'>
												<label
													htmlFor='usdt-txhash'
													className='form-label small fw-bold'>
													3. Mã giao dịch Blockchain (TxHash / TxID)
												</label>
												<Input
													id='usdt-txhash'
													placeholder='Dán TxHash / TxID sau khi chuyển USDT từ Remitano, Binance, OKX...'
													value={usdtTxHash}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setUsdtTxHash(e.target.value)}
												/>
											</div>

											<div className='d-flex flex-wrap gap-2'>
												<Button
													color='info'
													size='lg'
													icon='CheckCircle'
													className='flex-grow-1 fw-bold'
													isDisable={submitting}
													onClick={() => handleSubmitUsdtDeposit(false)}>
													{submitting && (
														<Spinner isSmall inButton isGrow />
													)}
													Xác nhận đã chuyển {usdtAmount} USDT
												</Button>
											</div>
										</CardBody>
									</Card>
								</div>

								<div className='col-lg-5'>
									<Card stretch className='border-0 shadow-sm mb-0'>
										<CardHeader borderSize={1}>
											<CardLabel icon='QrCodeScanner' iconColor='success'>
												<CardTitle>Quét mã QR &amp; Quy đổi VNĐ</CardTitle>
											</CardLabel>
										</CardHeader>
										<CardBody className='d-flex flex-column justify-content-between'>
											{usdtQrUrl && (
												<div className='text-center mb-3'>
													<div className='p-2 s88-qr-paper rounded-3 d-inline-block shadow-sm border'>
														<img
															src={usdtQrUrl}
															alt={`QR ví USDT ${usdtNetwork}`}
															width={185}
															height={185}
															style={{ display: 'block' }}
														/>
													</div>
													<div className='small text-muted mt-2'>
														Quét trực tiếp bằng app Remitano, Binance,
														OKX hoặc TrustWallet
													</div>
												</div>
											)}
											<div className='p-3 rounded-3 bg-l10-info mb-3'>
												<div className='d-flex justify-content-between small mb-2'>
													<span className='text-muted'>
														Quy đổi ({usdtAmount} ×{' '}
														{formatVnd(crypto.rate_vnd)}):
													</span>
													<span className='fw-semibold'>
														{formatVnd(usdtAmount * crypto.rate_vnd)}
													</span>
												</div>
												<div className='d-flex justify-content-between small text-success mb-2'>
													<span>
														Thưởng nạp Crypto (+{crypto.bonus_percent}
														%):
													</span>
													<span className='fw-bold'>
														+
														{formatVnd(
															Math.round(
																(usdtAmount *
																	crypto.rate_vnd *
																	crypto.bonus_percent) /
																	100,
															),
														)}
													</span>
												</div>
												<hr className='my-2' />
												<div className='d-flex justify-content-between align-items-center'>
													<span className='fw-bold'>
														Tổng thực nhận về ví:
													</span>
													<span className='fs-4 fw-bold text-primary'>
														{formatVnd(
															Math.round(
																usdtAmount *
																	crypto.rate_vnd *
																	(1 +
																		crypto.bonus_percent / 100),
															),
														)}
													</span>
												</div>
											</div>
											<div className='p-3 rounded-3 bg-l10-warning small'>
												<div className='fw-bold mb-1'>
													Lưu ý chuyển USDT an toàn:
												</div>
												<ul className='mb-0 ps-3'>
													<li>
														Chọn đúng mạng lưới{' '}
														<strong>{usdtNetwork}</strong> khớp với ví
														nhận.
													</li>
													<li>
														Gửi đúng đồng <strong>USDT</strong>, sau khi
														chuyển dán mã TxHash để Admin duyệt nhanh.
													</li>
												</ul>
											</div>
										</CardBody>
									</Card>
								</div>
							</div>
						) : (
							<div className='row g-4 mb-4'>
								{/* VietQR Info & Amount */}
								<div className='col-lg-7'>
									<Card stretch className='border-0 shadow-sm mb-0'>
										<CardHeader borderSize={1}>
											<CardLabel icon='AccountBalance' iconColor='success'>
												<CardTitle>Chuyển khoản VietQR</CardTitle>
												<CardSubTitle>
													Hỗ trợ nạp từ{' '}
													{formatVnd(bank?.min_amount || 10000)}
													{bank && bank.bonus_percent > 0
														? ` • Thưởng nạp +${bank.bonus_percent}%`
														: ''}
												</CardSubTitle>
											</CardLabel>
											{bank?.webhook_enabled && (
												<span className='badge bg-l10-success text-success px-3 py-2'>
													<Icon icon='Bolt' size='sm' className='me-1' />
													Auto-Bank Tự động (
													{(
														bank.webhook_provider || 'SePay'
													).toUpperCase()}
													)
												</span>
											)}
										</CardHeader>
										<CardBody>
											{bank && bank.bonus_percent > 0 && (
												<div className='p-3 rounded-3 bg-l10-success border border-success border-opacity-25 mb-3 d-flex flex-wrap justify-content-between align-items-center gap-2'>
													<div className='small'>
														<div className='fw-bold text-success d-flex align-items-center gap-1'>
															<Icon icon='LocalOffer' size='sm' />
															{bank.bonus_promo?.label ||
																`Khuyến mãi nạp tiền +${bank.bonus_percent}%`}
														</div>
														<div className='text-muted'>
															Nạp <strong>{formatVnd(amount)}</strong>{' '}
															→ Thực nhận{' '}
															<strong className='text-success'>
																{formatVnd(
																	amount +
																		Math.round(
																			(amount *
																				bank.bonus_percent) /
																				100,
																		),
																)}
															</strong>
															{bank.bonus_promo?.end_at
																? ` • Hết hạn lúc ${formatDateTime(
																		bank.bonus_promo.end_at,
																  )}`
																: ''}
														</div>
													</div>
													<span className='badge bg-success fs-6 px-3 py-2'>
														+{bank.bonus_percent}%
													</span>
												</div>
											)}
											<div className='mb-4'>
												<label
													htmlFor='deposit-amount'
													className='form-label fw-bold'>
													1. Chọn hoặc nhập số tiền muốn nạp (VNĐ)
												</label>
												<Input
													id='deposit-amount'
													type='number'
													size='lg'
													min={bank?.min_amount || 10000}
													step={10000}
													value={amount}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setAmount(Number(e.target.value))}
												/>
												<div className='d-flex flex-wrap gap-2 mt-2'>
													{PRESET_AMOUNTS.map((val) => (
														<Button
															key={val}
															size='sm'
															color={
																amount === val ? 'success' : 'light'
															}
															isLight={amount !== val}
															onClick={() => setAmount(val)}>
															{formatVnd(val)}
														</Button>
													))}
												</div>
											</div>

											{visibleChannels.length > 1 && (
												<div className='mb-4'>
													<div className='form-label fw-bold small mb-2 d-flex align-items-center gap-1'>
														<Icon
															icon='SwapHoriz'
															size='sm'
															color='primary'
														/>
														Chọn kênh nhận tiền:
													</div>
													<div className='d-flex flex-wrap gap-2'>
														{visibleChannels.map((ch) => {
															const isSelected =
																activeChannel?.id === ch.id;
															const isMomo = ch.type === 'momo';
															return (
																<Button
																	key={ch.id}
																	color={
																		isSelected
																			? isMomo
																				? 'danger'
																				: 'primary'
																			: 'light'
																	}
																	isLight={!isSelected}
																	icon={
																		isMomo
																			? 'PhoneIphone'
																			: 'AccountBalance'
																	}
																	className='fw-semibold'
																	onClick={() =>
																		setSelectedChannelId(ch.id)
																	}>
																	{ch.bank_name}
																	{ch.note ? (
																		<span className='badge bg-white text-dark ms-2 small'>
																			{ch.note}
																		</span>
																	) : null}
																</Button>
															);
														})}
													</div>
												</div>
											)}

											<div
												className={classNames('p-3 rounded-3 mb-4 border', {
													'bg-light': !darkModeStatus,
													'bg-dark border-secondary': darkModeStatus,
												})}>
												<div className='d-flex justify-content-between align-items-center flex-wrap gap-2 py-2 border-bottom'>
													<span className='text-muted small'>
														{activeChannel?.type === 'momo'
															? 'Ví điện tử:'
															: 'Ngân hàng:'}
													</span>
													<span className='fw-bold'>
														{activeChannel?.bank_name ||
															bank?.bank_name}
													</span>
												</div>
												<div className='d-flex justify-content-between align-items-center flex-wrap gap-2 py-2 border-bottom'>
													<span className='text-muted small'>
														{activeChannel?.type === 'momo'
															? 'Số điện thoại MoMo:'
															: 'Số tài khoản:'}
													</span>
													<div className='d-flex align-items-center gap-2'>
														<span
															className={`fw-bold fs-5 ${
																activeChannel?.type === 'momo'
																	? 'text-danger'
																	: 'text-primary'
															}`}>
															{activeChannel?.account_no ||
																bank?.bank_account_no}
														</span>
														<Button
															size='sm'
															color={
																activeChannel?.type === 'momo'
																	? 'danger'
																	: 'primary'
															}
															isLight
															icon='ContentCopy'
															onClick={() =>
																handleCopy(
																	activeChannel?.type === 'momo'
																		? 'Số điện thoại MoMo'
																		: 'Số tài khoản',
																	activeChannel?.account_no ||
																		bank?.bank_account_no ||
																		'',
																)
															}>
															Copy
														</Button>
													</div>
												</div>
												<div className='d-flex justify-content-between align-items-center flex-wrap gap-2 py-2 border-bottom'>
													<span className='text-muted small'>
														{activeChannel?.type === 'momo'
															? 'Chủ ví MoMo:'
															: 'Chủ tài khoản:'}
													</span>
													<span className='fw-bold'>
														{activeChannel?.account_name ||
															bank?.bank_account_name}
													</span>
												</div>
												<div className='d-flex justify-content-between align-items-center flex-wrap gap-2 pt-2'>
													<span className='text-muted small'>
														{activeChannel?.type === 'momo'
															? 'Lời nhắn chuyển tiền (Bắt buộc):'
															: 'Nội dung chuyển khoản (Bắt buộc):'}
													</span>
													<div className='d-flex align-items-center gap-2'>
														<span className='badge bg-danger fs-6 px-3 py-2'>
															{bank?.transfer_code}
														</span>
														<Button
															size='sm'
															color='danger'
															isLight
															icon='ContentCopy'
															onClick={() =>
																handleCopy(
																	'Nội dung chuyển khoản',
																	bank?.transfer_code || '',
																)
															}>
															Copy
														</Button>
													</div>
												</div>
											</div>

											<div className='s88-autobank-box'>
												<div className='d-flex align-items-start gap-2'>
													<span className='s88-autobank-ico flex-shrink-0'>
														<Icon
															icon='Bolt'
															size='sm'
															color='success'
														/>
													</span>
													<div className='small flex-grow-1'>
														<div className='fw-bold text-body mb-1'>
															Hệ thống tự động đối soát &amp; cộng số
															dư (10 - 30 giây)
														</div>
														<div className='text-muted'>
															Quét mã VietQR hoặc chuyển khoản đúng
															nội dung{' '}
															<strong className='text-danger'>
																{bank?.transfer_code}
															</strong>
															, sau đó bấm{' '}
															<strong className='text-body'>
																Xác nhận đã chuyển khoản
															</strong>{' '}
															bên dưới để kích hoạt đối soát nhanh
															nhất.
														</div>
													</div>
												</div>

												{justSubmittedAmt > 0 && cooldownSec > 0 && (
													<div className='mt-3 px-3 py-2 rounded-3 bg-l10-success text-success small fw-semibold d-flex align-items-center gap-2'>
														<Icon icon='Verified' size='sm' />
														<span>
															Đã tiếp nhận giao dịch{' '}
															{formatVnd(justSubmittedAmt)} - hệ thống
															đang tự động đối soát và cộng ví cho
															bạn.
														</span>
													</div>
												)}

												{showManualCheck && (
													<div className='mt-3 pt-2 border-top'>
														<label
															htmlFor='deposit-note'
															className='form-label small fw-semibold mb-1'>
															Mã giao dịch / Ghi chú bổ sung (tùy
															chọn)
														</label>
														<Input
															id='deposit-note'
															placeholder='VD: Chuyển lúc 15:30 từ Vietcombank...'
															value={note}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) => setNote(e.target.value)}
														/>
													</div>
												)}

												<div className='d-flex flex-wrap align-items-center gap-2 mt-3 pt-2 border-top'>
													<Button
														color='success'
														icon={
															cooldownSec > 0
																? 'Schedule'
																: 'CheckCircle'
														}
														className='flex-grow-1 fw-bold py-2'
														isDisable={submitting || cooldownSec > 0}
														onClick={() => handleSubmitDeposit(false)}>
														{submitting && (
															<Spinner isSmall inButton isGrow />
														)}
														{cooldownSec > 0
															? `Đang đối soát tự động... (${cooldownSec}s)`
															: `Xác nhận đã chuyển khoản (${formatVnd(
																	amount,
															  )})`}
													</Button>

													<Button
														color='light'
														isLight={!darkModeStatus}
														className='border fw-semibold py-2'
														onClick={() =>
															setShowManualCheck((v) => !v)
														}>
														{showManualCheck
															? 'Ẩn ghi chú'
															: '+ Ghi chú'}
													</Button>
												</div>
											</div>
										</CardBody>
									</Card>
								</div>

								{/* Live VietQR Image */}
								<div className='col-lg-5'>
									<Card stretch className='border-0 shadow-sm mb-0'>
										<CardHeader borderSize={1}>
											<CardLabel
												icon='QrCodeScanner'
												iconColor={
													activeChannel?.type === 'momo'
														? 'danger'
														: 'primary'
												}>
												<CardTitle>
													{activeChannel?.type === 'momo'
														? 'Quét mã QR Ví MoMo'
														: `Quét mã VietQR (${
																activeChannel?.bank_name ||
																'Ngân hàng'
														  })`}
												</CardTitle>
											</CardLabel>
										</CardHeader>
										<CardBody className='d-flex flex-column justify-content-between'>
											<div className='text-center'>
												<div className='p-3 s88-qr-paper rounded-4 d-inline-block shadow-sm border mb-3'>
													{qrUrl ? (
														<img
															src={qrUrl}
															alt='Mã QR chuyển khoản S88'
															style={{
																maxWidth: 248,
																width: '100%',
																height: 'auto',
																display: 'block',
															}}
														/>
													) : (
														<Spinner color='primary' />
													)}
												</div>

												{/* Ordered 3-Step Transfer Guide */}
												<div className='s88-qr-steps text-start mb-3'>
													<div className='s88-qr-step'>
														<span className='s88-qr-step-num'>1</span>
														<span>
															{activeChannel?.type === 'momo'
																? 'Mở ứng dụng MoMo và chọn '
																: 'Mở ứng dụng Ngân hàng và chọn '}
															<strong>Quét mã QR</strong>.
														</span>
													</div>
													<div className='s88-qr-step'>
														<span className='s88-qr-step-num'>2</span>
														<span>
															Kiểm tra đúng nội dung{' '}
															<strong className='text-danger'>
																{bank?.transfer_code}
															</strong>{' '}
															và số tiền{' '}
															<strong className='text-primary'>
																{formatVnd(amount)}
															</strong>{' '}
															rồi chuyển khoản.
														</span>
													</div>
													<div className='s88-qr-step'>
														<span className='s88-qr-step-num'>3</span>
														<span>
															Bấm{' '}
															<strong>
																Xác nhận đã chuyển khoản
															</strong>{' '}
															bên trái để hệ thống đối soát &amp; cộng
															số dư.
														</span>
													</div>
												</div>
											</div>

											<div className='s88-deposit-guide-box text-start small'>
												<div className='d-flex align-items-center gap-2 fw-bold mb-2'>
													<Icon icon='Info' size='sm' color='warning' />
													<span>Lưu ý nạp tiền</span>
												</div>
												<ul className='mb-0 ps-3 d-flex flex-column gap-1'>
													{(bank?.deposit_notice
														? bank.deposit_notice
																.split('\n')
																.map((l) => l.trim())
																.filter(Boolean)
														: [
																'Nhập chính xác nội dung chuyển khoản để hệ thống đối soát nhanh nhất.',
																'Hỗ trợ nạp từ 10.000 đ qua VietQR tất cả ngân hàng nội địa.',
																'Nếu quá 3 phút chưa thấy cộng tiền, vui lòng gửi phiếu hỗ trợ kèm biên lai.',
														  ]
													).map((line) => (
														<li key={line}>{line}</li>
													))}
												</ul>
											</div>
										</CardBody>
									</Card>
								</div>
							</div>
						)}

						{/* Giftcode Redemption Card */}
						<Card className='border-0 shadow-sm mb-4'>
							<CardBody className='p-4'>
								<form
									onSubmit={handleRedeemGiftcode}
									className='row g-3 align-items-end'>
									<div className='col-lg-5'>
										<div className='d-flex align-items-center gap-2 mb-1'>
											<Icon icon='CardGiftcard' color='primary' size='lg' />
											<span className='fw-bold fs-6'>
												Nhập Giftcode / Mã quà tặng cộng tiền ví
											</span>
										</div>
										<div className='small text-muted'>
											Nhận Giftcode sự kiện từ Fanpage / Telegram S88 để cộng
											tiền miễn phí ngay lập tức (Mỗi tài khoản 1 lần/mã).
										</div>
									</div>
									<div className='col-lg-4 col-md-7'>
										<label
											htmlFor='deposit-giftcode'
											className='form-label small fw-semibold mb-1'>
											Mã Giftcode (Thử ngay: <code>S88GIFT20K</code>)
										</label>
										<Input
											id='deposit-giftcode'
											placeholder='VD: S88GIFT20K'
											value={giftcode}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setGiftcode(e.target.value.toUpperCase())
											}
										/>
									</div>
									<div className='col-lg-3 col-md-5'>
										<Button
											type='submit'
											color='primary'
											icon='Redeem'
											className='w-100 fw-bold'
											isDisable={redeemingGift}>
											{redeemingGift && <Spinner isSmall inButton isGrow />}
											Nhận tiền Giftcode
										</Button>
									</div>
								</form>
							</CardBody>
						</Card>

						{/* Deposits & Balance Ledger Tabs */}
						<Card className='border-0 shadow-sm'>
							<CardHeader borderSize={1}>
								<div className='d-flex gap-2'>
									<Button
										color={activeTab === 'deposits' ? 'primary' : 'light'}
										isLight={activeTab !== 'deposits'}
										icon='Payments'
										onClick={() => setActiveTab('deposits')}>
										Lịch sử nạp tiền ({deposits.length})
									</Button>
									<Button
										color={activeTab === 'transactions' ? 'primary' : 'light'}
										isLight={activeTab !== 'transactions'}
										icon='ReceiptLong'
										onClick={() => setActiveTab('transactions')}>
										Biến động số dư ({transactions.length})
									</Button>
								</div>
								<Button size='sm' color='light' icon='Refresh' onClick={loadData}>
									Làm mới
								</Button>
							</CardHeader>
							<CardBody>
								{activeTab === 'deposits' ? (
									<div className='table-responsive'>
										<table className='table table-modern table-hover align-middle mb-0'>
											<thead>
												<tr>
													<th>#ID</th>
													<th>Ngân hàng</th>
													<th>Nội dung CK</th>
													<th>Số tiền</th>
													<th>Trạng thái</th>
													<th>Ghi chú</th>
													<th>Thời gian</th>
												</tr>
											</thead>
											<tbody>
												{deposits.length === 0 ? (
													<tr>
														<td
															colSpan={7}
															className='text-center py-4 text-muted'>
															Chưa có giao dịch nạp tiền nào.
														</td>
													</tr>
												) : (
													deposits.map((d) => (
														<tr key={d.id}>
															<td className='fw-bold'>#{d.id}</td>
															<td>{d.bank_name}</td>
															<td>
																<code>{d.transfer_code}</code>
															</td>
															<td className='fw-bold text-success'>
																+{formatVnd(d.amount)}
																{d.bonus > 0 && (
																	<div className='small text-info'>
																		+{formatVnd(d.bonus)} thưởng
																	</div>
																)}
															</td>
															<td>
																{d.status === 'approved' && (
																	<span className='badge bg-l10-success text-success px-3 py-2'>
																		Đã cộng tiền
																	</span>
																)}
																{d.status === 'pending' && (
																	<span className='badge bg-l10-warning text-warning px-3 py-2'>
																		Chờ duyệt
																	</span>
																)}
																{d.status === 'rejected' && (
																	<span className='badge bg-l10-danger text-danger px-3 py-2'>
																		Từ chối
																	</span>
																)}
															</td>
															<td className='small text-muted'>
																{d.note || '-'}
															</td>
															<td className='small text-muted'>
																{formatDateTime(d.created_at)}
															</td>
														</tr>
													))
												)}
											</tbody>
										</table>
									</div>
								) : (
									<div className='table-responsive'>
										<table className='table table-modern table-hover align-middle mb-0'>
											<thead>
												<tr>
													<th>Mã GD</th>
													<th>Biến động</th>
													<th>Số dư trước</th>
													<th>Số dư sau</th>
													<th>Nội dung</th>
													<th>Thời gian</th>
												</tr>
											</thead>
											<tbody>
												{transactions.length === 0 ? (
													<tr>
														<td
															colSpan={6}
															className='text-center py-4 text-muted'>
															Chưa có biến động số dư.
														</td>
													</tr>
												) : (
													transactions.map((t) => (
														<tr key={t.id}>
															<td className='fw-semibold small'>
																<code>
																	{t.ref_id || `TX-${t.id}`}
																</code>
															</td>
															<td
																className={classNames('fw-bold', {
																	'text-success': t.amount > 0,
																	'text-danger': t.amount < 0,
																})}>
																{t.amount > 0 ? '+' : ''}
																{formatVnd(t.amount)}
															</td>
															<td className='small text-muted'>
																{formatVnd(t.balance_before)}
															</td>
															<td className='fw-semibold'>
																{formatVnd(t.balance_after)}
															</td>
															<td className='small'>
																{t.description}
															</td>
															<td className='small text-muted'>
																{formatDateTime(t.created_at)}
															</td>
														</tr>
													))
												)}
											</tbody>
										</table>
									</div>
								)}
							</CardBody>
						</Card>
					</>
				)}
			</Page>
		</PageWrapper>
	);
};

export default DepositPage;
