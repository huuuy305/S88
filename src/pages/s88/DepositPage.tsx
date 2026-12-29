import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import classNames from 'classnames';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../layout/SubHeader/SubHeader';
import Page from '../../layout/Page/Page';
import Card, { CardBody, CardHeader } from '../../components/bootstrap/Card';
import Button from '../../components/bootstrap/Button';
import Icon from '../../components/icon/Icon';
import Input from '../../components/bootstrap/forms/Input';
import Spinner from '../../components/bootstrap/Spinner';
import showNotification from '../../components/extras/showNotification';
import AffiliatePayoutPanel from '../../components/s88/AffiliatePayoutPanel';
import AuthContext from '../../contexts/authContext';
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

interface ILiveUsdtQuote {
	rate_vnd: number;
	buy_vnd?: number;
	sell_vnd?: number;
	source: string;
	is_live: boolean;
	updated_at?: string | null;
}

const PRESET_AMOUNTS = [
	{ val: 10000, label: '10K' },
	{ val: 50000, label: '50K' },
	{ val: 100000, label: '100K' },
	{ val: 200000, label: '200K' },
	{ val: 500000, label: '500K' },
	{ val: 1000000, label: '1TR' },
];

const formatShortTime = (iso?: string | null): string => {
	if (!iso) return '';
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return '';
	return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
};

const DepositPage = () => {
	const [searchParams, setSearchParams] = useSearchParams();
	const { currentUser, setCurrentUser } = useContext(AuthContext);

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
	const [refreshingRate, setRefreshingRate] = useState<boolean>(false);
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
	const [depStatusFilter, setDepStatusFilter] = useState<string>('all');
	const [txDirFilter, setTxDirFilter] = useState<'all' | 'in' | 'out'>('all');
	const [historySearch, setHistorySearch] = useState<string>('');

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

	const handleRefreshUsdtRate = async () => {
		setRefreshingRate(true);
		try {
			const res = await apiRequest<{ quote: ILiveUsdtQuote }>(
				'/api/wallet/usdt-rate?refresh=1',
			);
			if (res.quote) {
				setCrypto((prev) =>
					prev
						? {
								...prev,
								rate_vnd: res.quote.rate_vnd,
								rate_buy_vnd: res.quote.buy_vnd,
								rate_sell_vnd: res.quote.sell_vnd,
								rate_source: res.quote.source,
								rate_is_live: res.quote.is_live,
								rate_updated_at: res.quote.updated_at,
						  }
						: prev,
				);
				showNotification(
					'Đã cập nhật tỉ giá USDT',
					`1 USDT = ${formatVnd(res.quote.rate_vnd)} (${res.quote.source})`,
					'info',
				);
			}
		} catch (err: any) {
			showNotification('Không thể cập nhật tỉ giá', err.message, 'warning');
		} finally {
			setRefreshingRate(false);
		}
	};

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

	const safeAmount = Math.max(0, Number(amount || 0));
	const bankPromoBonus =
		bank && bank.bonus_percent > 0 ? Math.round((safeAmount * bank.bonus_percent) / 100) : 0;
	const f1WelcomeBonus =
		f1Welcome?.eligible && f1Welcome.percent > 0
			? f1Welcome.max_amount > 0
				? Math.min(Math.round((safeAmount * f1Welcome.percent) / 100), f1Welcome.max_amount)
				: Math.round((safeAmount * f1Welcome.percent) / 100)
			: 0;
	const totalExpectedVnd = safeAmount + bankPromoBonus + f1WelcomeBonus;

	const safeUsdt = Math.max(0, Number(usdtAmount || 0));
	const liveUsdtRate = Number(crypto?.rate_vnd || 25500);
	const usdtBaseVnd = Math.round(safeUsdt * liveUsdtRate);
	const usdtBonusPct = Number(crypto?.bonus_percent || 0);
	const usdtBonusVnd = Math.round((usdtBaseVnd * usdtBonusPct) / 100);
	const usdtTotalVnd = usdtBaseVnd + usdtBonusVnd;

	const filteredDeposits = useMemo(() => {
		const q = historySearch.trim().toLowerCase();
		return deposits.filter((d) => {
			if (depStatusFilter !== 'all' && d.status !== depStatusFilter) return false;
			if (q) {
				const hay = `${d.id} ${d.bank_name} ${d.transfer_code} ${d.note || ''}`.toLowerCase();
				if (!hay.includes(q)) return false;
			}
			return true;
		});
	}, [deposits, depStatusFilter, historySearch]);

	const filteredTransactions = useMemo(() => {
		const q = historySearch.trim().toLowerCase();
		return transactions.filter((t) => {
			if (txDirFilter === 'in' && t.amount <= 0) return false;
			if (txDirFilter === 'out' && t.amount >= 0) return false;
			if (q) {
				const hay = `${t.ref_id || `TX-${t.id}`} ${t.description || ''}`.toLowerCase();
				if (!hay.includes(q)) return false;
			}
			return true;
		});
	}, [transactions, txDirFilter, historySearch]);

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
				'Vui lòng dán TxHash / TxID từ ví Remitano, Binance, OKX để đối soát.',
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

	const renderMethodSwitcher = () => {
		if (!hasAnyUsdtWallet) return null;
		return (
			<div className='s88-pill-switch'>
				<button
					type='button'
					className={classNames('s88-pill-switch-btn', {
						'is-active': payMethod === 'vietqr',
					})}
					onClick={() => setPayMethod('vietqr')}>
					VietQR (VNĐ)
				</button>
				<button
					type='button'
					className={classNames('s88-pill-switch-btn', {
						'is-active': payMethod === 'usdt',
					})}
					onClick={() => setPayMethod('usdt')}>
					USDT
					{usdtBonusPct > 0 ? ` (+${usdtBonusPct}%)` : ''}
				</button>
			</div>
		);
	};

	const noticeLines = (
		bank?.deposit_notice
			? bank.deposit_notice
					.split('\n')
					.map((l) => l.trim())
					.filter(Boolean)
			: [
					'Nhập đúng nội dung chuyển khoản để hệ thống tự động cộng tiền.',
					`Hỗ trợ nạp từ ${formatVnd(bank?.min_amount || 10000)} qua mọi ngân hàng nội địa.`,
					'Quá 3 phút chưa cộng ví vui lòng gửi phiếu hỗ trợ kèm biên lai.',
			  ]
	).slice(0, 4);

	return (
		<PageWrapper title='Nạp & Rút tiền'>
			<SubHeader>
				<SubHeaderLeft>
					<div className='s88-ico-sq-40 is-gold me-3'>
						<Icon icon='AccountBalanceWallet' />
					</div>
					<div>
						<div className='fw-bold fs-5'>Nạp &amp; Rút tiền</div>
						<div className='small text-muted'>
							VietQR / USDT tự động · Rút &amp; quy đổi hoa hồng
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
						{/* Compact Active F1 First-Deposit Promo Strip */}
						{f1Welcome?.eligible && f1Welcome.percent > 0 && (
							<div className='s88-dep-promo-strip mb-3'>
								<div className='d-flex align-items-center gap-2 min-w-0'>
									<Icon icon='CardGiftcard' size='md' color='success' />
									<span className='small text-truncate'>
										<strong className='text-success'>
											Ưu đãi +{f1Welcome.percent}% lần nạp đầu
										</strong>
										{f1Welcome.referrer_username
											? ` (mã @${f1Welcome.referrer_username})`
											: ''}
										{f1Welcome.max_amount > 0
											? ` · Tối đa ${formatVnd(f1Welcome.max_amount)}`
											: ''}
									</span>
								</div>
								{payMethod === 'vietqr' && f1WelcomeBonus > 0 && (
									<span className='badge bg-success rounded-pill s88-num text-nowrap'>
										+{formatVnd(f1WelcomeBonus)}
									</span>
								)}
							</div>
						)}

						<div className='row g-4 mb-4 align-items-stretch'>
							{/* LEFT COLUMN (7/12): Clean Transfer Form + Compact Giftcode Card Below */}
							<div className='col-lg-7 d-flex flex-column gap-3'>
								{payMethod === 'usdt' && hasAnyUsdtWallet && crypto ? (
									<Card className='border-0 shadow-sm mb-0 flex-grow-1'>
										<CardHeader borderSize={1}>
											<div className='d-flex align-items-center gap-3'>
												<span className='s88-ico-sq-40 is-cyan'>
													<Icon icon='MonetizationOn' />
												</span>
												<div>
													<div className='fw-bold fs-6'>
														Nạp USDT ({usdtNetwork})
													</div>
													<div className='small text-muted'>
														Tối thiểu {crypto.min_amount} USDT
														{usdtBonusPct > 0
															? ` · Hỗ trợ +${usdtBonusPct}%`
															: ''}
													</div>
												</div>
											</div>
											{renderMethodSwitcher()}
										</CardHeader>
										<CardBody className='p-4 d-flex flex-column gap-4'>
											{/* Live Market Exchange Rate Bar (Binance P2P / CoinGecko) */}
											<div className='s88-rate-ticker'>
												<div className='min-w-0'>
													<div className='d-flex align-items-center gap-2 flex-wrap mb-1'>
														<span className='s88-rate-live-pill'>
															<span className='s88-bank-live-dot' />
															<span>
																{crypto.rate_is_live
																	? `Tỉ giá trực tiếp · ${
																			crypto.rate_source ||
																			'Binance P2P'
																	  }`
																	: crypto.rate_source ||
																	  'Tỉ giá S88'}
															</span>
														</span>
														{crypto.rate_updated_at && (
															<span className='small text-muted s88-num'>
																Cập nhật{' '}
																{formatShortTime(
																	crypto.rate_updated_at,
																)}
															</span>
														)}
													</div>
													<div className='d-flex align-items-baseline gap-2 flex-wrap'>
														<span className='fw-bold fs-5 s88-num'>
															1 USDT = {formatVnd(liveUsdtRate)}
														</span>
														{crypto.rate_buy_vnd &&
															crypto.rate_sell_vnd &&
															crypto.rate_buy_vnd !==
																crypto.rate_sell_vnd && (
																<span
																	className='text-muted s88-num'
																	style={{ fontSize: '0.76rem' }}>
																	(Mua{' '}
																	{formatVnd(crypto.rate_buy_vnd)}{' '}
																	· Bán{' '}
																	{formatVnd(
																		crypto.rate_sell_vnd,
																	)}
																	)
																</span>
															)}
													</div>
												</div>
												<button
													type='button'
													className='s88-rate-refresh-btn'
													disabled={refreshingRate}
													onClick={handleRefreshUsdtRate}>
													{refreshingRate ? (
														<Spinner isSmall />
													) : (
														<Icon icon='Sync' size='sm' />
													)}
													<span>Cập nhật giá</span>
												</button>
											</div>

											{/* Clean Open Amount + Network Inputs */}
											<div>
												<div className='row g-3 mb-2'>
													<div className='col-sm-5'>
														<label
															htmlFor='usdt-net'
															className='s88-field-lbl'>
															Mạng lưới
														</label>
														<select
															id='usdt-net'
															className='form-select s88-clean-input'
															value={usdtNetwork}
															onChange={(e) =>
																setUsdtNetwork(
																	e.target.value as
																		| 'TRC20'
																		| 'BEP20',
																)
															}>
															{hasTrc20 && (
																<option value='TRC20'>
																	TRON (TRC20)
																</option>
															)}
															{hasBep20 && (
																<option value='BEP20'>
																	BNB Smart Chain (BEP20)
																</option>
															)}
														</select>
													</div>
													<div className='col-sm-7'>
														<div className='d-flex justify-content-between align-items-center mb-1'>
															<label
																htmlFor='usdt-amt'
																className='s88-field-lbl mb-0'>
																Số lượng USDT
															</label>
															<span className='small text-muted s88-num'>
																≈{' '}
																<strong className='text-success'>
																	{formatVnd(usdtTotalVnd)}
																</strong>
															</span>
														</div>
														<div className='s88-dep-amt-input-wrap'>
															<Input
																id='usdt-amt'
																type='number'
																className='fw-bold s88-num s88-dep-amt-input'
																min={crypto.min_amount}
																step={5}
																value={usdtAmount}
																onChange={(
																	e: React.ChangeEvent<HTMLInputElement>,
																) =>
																	setUsdtAmount(
																		Number(e.target.value),
																	)
																}
															/>
															<span className='s88-dep-amt-unit'>
																USDT
															</span>
														</div>
													</div>
												</div>
												<div className='d-flex flex-wrap gap-2 mt-2'>
													{[10, 20, 50, 100, 250, 500].map((u) => (
														<button
															key={u}
															type='button'
															className={classNames(
																's88-amt-pill s88-num',
																{
																	'is-active': usdtAmount === u,
																},
															)}
															onClick={() => setUsdtAmount(u)}>
															{u} USDT
														</button>
													))}
												</div>
											</div>

											{/* Clean Flat Wallet Sheet */}
											<div className='s88-pay-sheet'>
												<div className='s88-pay-sheet-row'>
													<span className='s88-pay-sheet-lbl'>
														Ví nhận ({usdtNetwork})
													</span>
													<div className='d-flex align-items-center gap-2 min-w-0'>
														<code className='fw-bold text-body text-truncate'>
															{activeUsdtWallet}
														</code>
														<button
															type='button'
															className='s88-copy-chip'
															onClick={() =>
																handleCopy(
																	`Ví USDT ${usdtNetwork}`,
																	activeUsdtWallet,
																)
															}>
															<Icon icon='ContentCopy' size='sm' />
															<span>Copy</span>
														</button>
													</div>
												</div>
											</div>

											<div>
												<label
													htmlFor='usdt-txhash'
													className='s88-field-lbl'>
													Mã giao dịch Blockchain (TxHash / TxID)
												</label>
												<Input
													id='usdt-txhash'
													className='s88-clean-input'
													placeholder='Dán TxHash sau khi chuyển từ Remitano, Binance, OKX...'
													value={usdtTxHash}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setUsdtTxHash(e.target.value)}
												/>
											</div>

											<div className='mt-auto'>
												<button
													type='button'
													disabled={submitting}
													className='s88-fintech-cta is-cyan w-100'
													onClick={() => handleSubmitUsdtDeposit(false)}>
													{submitting ? (
														<Spinner isSmall inButton isGrow />
													) : (
														<Icon icon='CheckCircle' />
													)}
													<span>
														Xác nhận đã chuyển {safeUsdt} USDT (
														{formatVnd(usdtTotalVnd)})
													</span>
												</button>
											</div>
										</CardBody>
									</Card>
								) : (
									<Card className='border-0 shadow-sm mb-0 flex-grow-1'>
										<CardHeader borderSize={1}>
											<div className='d-flex align-items-center gap-3'>
												<span className='s88-ico-sq-40 is-emerald'>
													<Icon icon='AccountBalance' />
												</span>
												<div>
													<div className='fw-bold fs-6'>
														Chuyển khoản VietQR
													</div>
													<div className='small text-muted'>
														Tối thiểu{' '}
														{formatVnd(bank?.min_amount || 10000)}
														{bank?.webhook_enabled
															? ' · Auto-Bank 10–30 giây'
															: ''}
													</div>
												</div>
											</div>
											{renderMethodSwitcher()}
										</CardHeader>
										<CardBody className='p-4 d-flex flex-column gap-4'>
											{bank && bank.bonus_percent > 0 && (
												<div className='s88-dep-promo-strip'>
													<span className='small'>
														<strong className='text-success'>
															{bank.bonus_promo?.label ||
																`Khuyến mãi +${bank.bonus_percent}%`}
														</strong>{' '}
														· Tổng cộng ví:{' '}
														<strong className='text-success s88-num'>
															{formatVnd(totalExpectedVnd)}
														</strong>
													</span>
													<span className='badge bg-success rounded-pill'>
														+{bank.bonus_percent}%
													</span>
												</div>
											)}

											{/* Open Clean Amount Input (NO Box-in-Box) */}
											<div>
												<div className='d-flex align-items-center justify-content-between gap-2 mb-2'>
													<label
														htmlFor='deposit-amount'
														className='s88-field-lbl mb-0'>
														Số tiền cần nạp
													</label>
													<span className='small text-muted s88-num'>
														Thực nhận:{' '}
														<strong className='text-success'>
															{formatVnd(totalExpectedVnd)}
														</strong>
													</span>
												</div>
												<div className='s88-dep-amt-input-wrap'>
													<Input
														id='deposit-amount'
														type='number'
														className='fw-bold s88-num s88-dep-amt-input'
														min={bank?.min_amount || 10000}
														step={10000}
														value={amount}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setAmount(Number(e.target.value))}
													/>
													<span className='s88-dep-amt-unit'>VNĐ</span>
												</div>
												<div className='d-flex flex-wrap gap-2 mt-2'>
													{PRESET_AMOUNTS.map((p) => (
														<button
															key={p.val}
															type='button'
															className={classNames(
																's88-amt-pill s88-num',
																{
																	'is-active': amount === p.val,
																},
															)}
															onClick={() => setAmount(p.val)}>
															{p.label}
														</button>
													))}
												</div>
											</div>

											{visibleChannels.length > 1 && (
												<div className='d-flex flex-wrap gap-2'>
													{visibleChannels.map((ch) => {
														const isSelected =
															activeChannel?.id === ch.id;
														const isMomo = ch.type === 'momo';
														return (
															<button
																key={ch.id}
																type='button'
																className={classNames(
																	's88-amt-pill',
																	{ 'is-active': isSelected },
																)}
																onClick={() =>
																	setSelectedChannelId(ch.id)
																}>
																<Icon
																	icon={
																		isMomo
																			? 'PhoneIphone'
																			: 'AccountBalance'
																	}
																	size='sm'
																/>
																<span>{ch.bank_name}</span>
															</button>
														);
													})}
												</div>
											)}

											{/* Clean Single Tinted Bank Sheet (Calm Typography, Zero Visual Noise) */}
											<div className='s88-pay-sheet'>
												<div className='s88-pay-sheet-row'>
													<span className='s88-pay-sheet-lbl'>
														{activeChannel?.type === 'momo'
															? 'Ví điện tử'
															: 'Ngân hàng'}
													</span>
													<div className='d-flex align-items-center gap-2'>
														<span className='fw-bold text-body'>
															{activeChannel?.bank_name ||
																bank?.bank_name}
														</span>
														<span className='s88-rate-live-pill'>
															<span className='s88-bank-live-dot' />
															<span>Tự động</span>
														</span>
													</div>
												</div>

												<div className='s88-pay-sheet-row'>
													<span className='s88-pay-sheet-lbl'>
														{activeChannel?.type === 'momo'
															? 'SĐT MoMo'
															: 'Số tài khoản'}
													</span>
													<div className='d-flex align-items-center gap-2'>
														<span className='fw-bold fs-6 text-body s88-num'>
															{activeChannel?.account_no ||
																bank?.bank_account_no}
														</span>
														<button
															type='button'
															className='s88-copy-chip'
															onClick={() =>
																handleCopy(
																	activeChannel?.type === 'momo'
																		? 'SĐT MoMo'
																		: 'Số tài khoản',
																	activeChannel?.account_no ||
																		bank?.bank_account_no ||
																		'',
																)
															}>
															<Icon icon='ContentCopy' size='sm' />
															<span>Copy</span>
														</button>
													</div>
												</div>

												<div className='s88-pay-sheet-row'>
													<span className='s88-pay-sheet-lbl'>
														Chủ tài khoản
													</span>
													<span className='fw-bold text-body text-uppercase'>
														{activeChannel?.account_name ||
															bank?.bank_account_name}
													</span>
												</div>

												<div className='s88-pay-sheet-row'>
													<span className='s88-pay-sheet-lbl'>
														Nội dung CK (bắt buộc)
													</span>
													<div className='d-flex align-items-center gap-2'>
														<span className='s88-memo-code s88-num'>
															{bank?.transfer_code}
														</span>
														<button
															type='button'
															className='s88-copy-chip'
															onClick={() =>
																handleCopy(
																	'Nội dung chuyển khoản',
																	bank?.transfer_code || '',
																)
															}>
															<Icon icon='ContentCopy' size='sm' />
															<span>Copy</span>
														</button>
													</div>
												</div>
											</div>

											{justSubmittedAmt > 0 && cooldownSec > 0 && (
												<div className='px-3 py-2 rounded-3 bg-l10-success text-success small fw-semibold d-flex align-items-center gap-2'>
													<Icon icon='Verified' size='md' />
													<span>
														Đã tiếp nhận{' '}
														{formatVnd(justSubmittedAmt)} — hệ thống
														đang tự động đối soát.
													</span>
												</div>
											)}

											{showManualCheck && (
												<Input
													id='deposit-note'
													className='s88-clean-input'
													placeholder='Nhập mã giao dịch hoặc ghi chú bổ sung (tùy chọn)...'
													value={note}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setNote(e.target.value)}
												/>
											)}

											<div className='mt-auto'>
												<button
													type='button'
													disabled={submitting || cooldownSec > 0}
													className='s88-fintech-cta is-primary w-100'
													onClick={() => handleSubmitDeposit(false)}>
													{submitting ? (
														<Spinner isSmall inButton isGrow />
													) : (
														<Icon
															icon={
																cooldownSec > 0
																	? 'Schedule'
																	: 'CheckCircle'
															}
														/>
													)}
													<span>
														{cooldownSec > 0
															? `Đang đối soát tự động (${cooldownSec}s)...`
															: `Xác nhận đã chuyển ${formatVnd(
																	safeAmount,
															  )}`}
													</span>
												</button>
												<div className='text-center mt-2'>
													<button
														type='button'
														className='s88-text-toggle-btn'
														onClick={() =>
															setShowManualCheck((v) => !v)
														}>
														{showManualCheck
															? 'Ẩn ô ghi chú giao dịch'
															: '+ Thêm mã giao dịch / ghi chú (nếu cần)'}
													</button>
												</div>
											</div>
										</CardBody>
									</Card>
								)}

								{/* Clean Standalone Slim Giftcode Card Aligned Beneath Left Card */}
								<form
									onSubmit={handleRedeemGiftcode}
									className='s88-gift-bar shadow-sm'>
									<div className='d-flex align-items-center gap-2 flex-shrink-0'>
										<span className='s88-ico-sq-38 is-crimson'>
											<Icon icon='CardGiftcard' />
										</span>
										<div className='lh-sm'>
											<div className='fw-bold small'>Đổi Giftcode</div>
											<div
												className='text-muted d-none d-sm-block'
												style={{ fontSize: '0.73rem' }}>
												Cộng thẳng vào ví S88
											</div>
										</div>
									</div>
									<Input
										id='deposit-giftcode'
										className='s88-gift-bar-input s88-clean-input'
										placeholder='Nhập mã quà tặng...'
										value={giftcode}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setGiftcode(e.target.value.toUpperCase())
										}
									/>
									<Button
										type='submit'
										color='primary'
										icon='Redeem'
										className='fw-bold px-3 text-nowrap'
										isDisable={redeemingGift}>
										{redeemingGift && <Spinner isSmall inButton isGrow />}
										Áp dụng
									</Button>
								</form>
							</div>

							{/* RIGHT COLUMN (5/12): Clean QR Card + Concise Notice (Matches Left Height Naturally) */}
							<div className='col-lg-5'>
								{payMethod === 'usdt' && hasAnyUsdtWallet && crypto ? (
									<Card stretch className='border-0 shadow-sm mb-0'>
										<CardHeader borderSize={1}>
											<div className='d-flex align-items-center gap-3'>
												<span className='s88-ico-sq-40 is-emerald'>
													<Icon icon='QrCodeScanner' />
												</span>
												<div>
													<div className='fw-bold fs-6'>
														Quét mã ví USDT
													</div>
													<div className='small text-muted'>
														Mạng {usdtNetwork}
													</div>
												</div>
											</div>
											<span className='badge bg-l10-info text-info s88-num fs-6 px-3 py-2'>
												{safeUsdt} USDT
											</span>
										</CardHeader>
										<CardBody className='p-4 d-flex flex-column justify-content-between gap-3'>
											{usdtQrUrl && (
												<div className='s88-qr-stage'>
													<div className='s88-qr-clean-box'>
														<img
															src={usdtQrUrl}
															alt={`QR ví USDT ${usdtNetwork}`}
															width={205}
															height={205}
															style={{ display: 'block' }}
														/>
													</div>
													<div
														className='text-muted mt-3'
														style={{ fontSize: '0.78rem' }}>
														Quét trực tiếp bằng Remitano, Binance, OKX
														hoặc TrustWallet
													</div>
												</div>
											)}

											<div className='s88-pay-sheet'>
												<div className='s88-pay-sheet-row'>
													<span className='s88-pay-sheet-lbl'>
														Quy đổi ({safeUsdt} ×{' '}
														{formatVnd(liveUsdtRate)})
													</span>
													<span className='fw-semibold text-body s88-num'>
														{formatVnd(usdtBaseVnd)}
													</span>
												</div>
												{usdtBonusPct > 0 && (
													<div className='s88-pay-sheet-row'>
														<span className='s88-pay-sheet-lbl'>
															Hỗ trợ nạp USDT (+{usdtBonusPct}%)
														</span>
														<span className='fw-bold text-success s88-num'>
															+{formatVnd(usdtBonusVnd)}
														</span>
													</div>
												)}
												<div className='s88-pay-sheet-row is-total'>
													<span className='fw-bold text-body'>
														Tổng thực nhận
													</span>
													<strong className='fs-5 text-primary s88-num'>
														{formatVnd(usdtTotalVnd)}
													</strong>
												</div>
											</div>

											<div className='s88-deposit-guide-box text-start small'>
												Chọn đúng mạng <strong>{usdtNetwork}</strong> &amp;
												đồng <strong>USDT</strong>, sau khi chuyển dán mã
												TxHash bên trái để duyệt nhanh.
											</div>
										</CardBody>
									</Card>
								) : (
									<Card stretch className='border-0 shadow-sm mb-0'>
										<CardHeader borderSize={1}>
											<div className='d-flex align-items-center gap-3'>
												<span className='s88-ico-sq-40 is-crimson'>
													<Icon icon='QrCodeScanner' />
												</span>
												<div>
													<div className='fw-bold fs-6'>
														{activeChannel?.type === 'momo'
															? 'Mã QR Ví MoMo'
															: 'Quét mã VietQR'}
													</div>
													<div className='small text-muted'>
														Tự điền số tiền &amp; nội dung
													</div>
												</div>
											</div>
											<span className='badge bg-l10-primary text-primary s88-num fs-6 px-3 py-2'>
												{formatVnd(safeAmount)}
											</span>
										</CardHeader>
										<CardBody className='p-4 d-flex flex-column justify-content-between gap-3'>
											<div className='s88-qr-stage'>
												<div className='s88-qr-clean-box'>
													{qrUrl ? (
														<img
															src={qrUrl}
															alt='Mã QR chuyển khoản S88'
															style={{
																maxWidth: 230,
																width: '100%',
																height: 'auto',
																display: 'block',
															}}
														/>
													) : (
														<Spinner color='primary' />
													)}
												</div>

												<button
													type='button'
													className='s88-qr-meta-chip mt-3'
													title='Bấm để sao chép nội dung'
													onClick={() =>
														handleCopy(
															'Nội dung chuyển khoản',
															bank?.transfer_code || '',
														)
													}>
													<span className='text-muted'>Nội dung:</span>
													<strong className='text-danger s88-num'>
														{bank?.transfer_code}
													</strong>
													<Icon icon='ContentCopy' size='sm' />
												</button>
												<div
													className='text-muted mt-2'
													style={{ fontSize: '0.77rem' }}>
													Mở ứng dụng Ngân hàng quét mã để chuyển khoản
													chính xác
												</div>
											</div>

											<div className='s88-deposit-guide-box text-start small'>
												<div className='d-flex align-items-center gap-2 fw-bold mb-2'>
													<Icon icon='Info' size='md' color='warning' />
													<span>Lưu ý nạp tiền</span>
												</div>
												<ul className='mb-0 ps-3 d-flex flex-column gap-1'>
													{noticeLines.map((line) => (
														<li key={line}>{line}</li>
													))}
												</ul>
											</div>
										</CardBody>
									</Card>
								)}
							</div>
						</div>

						{/* Deposits & Balance Ledger */}
						<Card className='border-0 shadow-sm'>
							<CardHeader borderSize={1}>
								<div className='d-flex gap-2 flex-wrap'>
									<Button
										size='sm'
										color={activeTab === 'deposits' ? 'primary' : 'light'}
										isLight={activeTab !== 'deposits'}
										icon='Payments'
										onClick={() => setActiveTab('deposits')}>
										Lịch sử nạp ({deposits.length})
									</Button>
									<Button
										size='sm'
										color={activeTab === 'transactions' ? 'primary' : 'light'}
										isLight={activeTab !== 'transactions'}
										icon='ReceiptLong'
										onClick={() => setActiveTab('transactions')}>
										Biến động số dư ({transactions.length})
									</Button>
								</div>
								<div className='d-flex align-items-center gap-2 flex-wrap'>
									<Input
										size='sm'
										style={{ width: 190 }}
										placeholder='Tìm mã GD, nội dung...'
										value={historySearch}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setHistorySearch(e.target.value)
										}
									/>
									{activeTab === 'deposits' ? (
										<select
											aria-label='Lọc trạng thái nạp'
											className='form-select form-select-sm'
											style={{ width: 145 }}
											value={depStatusFilter}
											onChange={(e) => setDepStatusFilter(e.target.value)}>
											<option value='all'>Tất cả trạng thái</option>
											<option value='approved'>Đã cộng tiền</option>
											<option value='pending'>Chờ duyệt</option>
											<option value='rejected'>Từ chối</option>
										</select>
									) : (
										<select
											aria-label='Lọc chiều giao dịch'
											className='form-select form-select-sm'
											style={{ width: 145 }}
											value={txDirFilter}
											onChange={(e) =>
												setTxDirFilter(
													e.target.value as 'all' | 'in' | 'out',
												)
											}>
											<option value='all'>Tất cả biến động</option>
											<option value='in'>Cộng tiền (+)</option>
											<option value='out'>Trừ tiền (-)</option>
										</select>
									)}
									<Button
										size='sm'
										color='light'
										icon='Refresh'
										onClick={loadData}>
										Làm mới
									</Button>
								</div>
							</CardHeader>
							<CardBody>
								{activeTab === 'deposits' ? (
									<div className='table-responsive s88-orders-table-wrap'>
										<table className='table table-modern table-hover align-middle mb-0 s88-ord-table'>
											<colgroup>
												<col style={{ width: 76 }} />
												<col style={{ width: 150 }} />
												<col style={{ width: 130 }} />
												<col style={{ width: 145 }} />
												<col style={{ width: 132 }} />
												<col />
												<col style={{ width: 102 }} />
											</colgroup>
											<thead>
												<tr>
													<th>#ID</th>
													<th>Kênh nạp</th>
													<th>Nội dung CK</th>
													<th>Số tiền</th>
													<th>Trạng thái</th>
													<th>Ghi chú</th>
													<th>Thời gian</th>
												</tr>
											</thead>
											<tbody>
												{filteredDeposits.length === 0 ? (
													<tr>
														<td
															colSpan={7}
															className='text-center py-4 text-muted small'>
															Chưa có giao dịch nạp tiền nào.
														</td>
													</tr>
												) : (
													filteredDeposits.map((d) => {
														const dtParts = formatDateTime(
															d.created_at,
														).split(' ');
														return (
															<tr key={d.id} className='s88-order-row'>
																<td className='text-nowrap'>
																	<span className='s88-order-id-pill s88-num'>
																		#{d.id}
																	</span>
																</td>
																<td
																	className='text-truncate small fw-semibold'
																	title={d.bank_name}>
																	{d.bank_name}
																</td>
																<td className='text-nowrap'>
																	<code className='fw-semibold'>
																		{d.transfer_code}
																	</code>
																</td>
																<td className='text-nowrap'>
																	<div className='fw-bold text-success s88-num s88-ord-amt'>
																		+{formatVnd(d.amount)}
																	</div>
																	{d.bonus > 0 && (
																		<div
																			className='text-info s88-num'
																			style={{
																				fontSize: '0.72rem',
																			}}>
																			+{formatVnd(d.bonus)}{' '}
																			thưởng
																		</div>
																	)}
																</td>
																<td className='text-nowrap'>
																	<span
																		className={`s88-ord-status-pill is-${
																			d.status === 'approved'
																				? 'success'
																				: d.status ===
																				  'rejected'
																				? 'danger'
																				: 'warning'
																		}`}>
																		<span className='s88-ord-status-dot' />
																		<span>
																			{d.status === 'approved'
																				? 'Đã cộng tiền'
																				: d.status ===
																				  'rejected'
																				? 'Từ chối'
																				: 'Chờ duyệt'}
																		</span>
																	</span>
																</td>
																<td
																	className='small text-muted text-truncate'
																	title={d.note || ''}>
																	{d.note || '—'}
																</td>
																<td className='text-nowrap'>
																	<div
																		className='fw-medium text-body s88-num'
																		style={{
																			fontSize: '0.79rem',
																		}}>
																		{dtParts[0] || ''}
																	</div>
																	<div
																		className='text-muted s88-num'
																		style={{
																			fontSize: '0.72rem',
																		}}>
																		{dtParts.slice(1).join(' ')}
																	</div>
																</td>
															</tr>
														);
													})
												)}
											</tbody>
										</table>
									</div>
								) : (
									<div className='table-responsive s88-orders-table-wrap'>
										<table className='table table-modern table-hover align-middle mb-0 s88-ord-table'>
											<colgroup>
												<col style={{ width: 138 }} />
												<col style={{ width: 138 }} />
												<col style={{ width: 126 }} />
												<col style={{ width: 126 }} />
												<col />
												<col style={{ width: 102 }} />
											</colgroup>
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
												{filteredTransactions.length === 0 ? (
													<tr>
														<td
															colSpan={6}
															className='text-center py-4 text-muted small'>
															Chưa có biến động số dư.
														</td>
													</tr>
												) : (
													filteredTransactions.map((t) => {
														const dtParts = formatDateTime(
															t.created_at,
														).split(' ');
														return (
															<tr key={t.id} className='s88-order-row'>
																<td className='text-nowrap'>
																	<code
																		className='fw-semibold small d-block text-truncate'
																		title={
																			t.ref_id ||
																			`TX-${t.id}`
																		}>
																		{t.ref_id || `TX-${t.id}`}
																	</code>
																</td>
																<td
																	className={classNames(
																		'fw-bold s88-num s88-ord-amt text-nowrap',
																		{
																			'text-success':
																				t.amount > 0,
																			'text-danger':
																				t.amount < 0,
																		},
																	)}>
																	{t.amount > 0 ? '+' : ''}
																	{formatVnd(t.amount)}
																</td>
																<td className='small text-muted s88-num text-nowrap'>
																	{formatVnd(t.balance_before)}
																</td>
																<td className='fw-semibold small s88-num text-nowrap'>
																	{formatVnd(t.balance_after)}
																</td>
																<td
																	className='small text-truncate'
																	title={t.description}>
																	{t.description}
																</td>
																<td className='text-nowrap'>
																	<div
																		className='fw-medium text-body s88-num'
																		style={{
																			fontSize: '0.79rem',
																		}}>
																		{dtParts[0] || ''}
																	</div>
																	<div
																		className='text-muted s88-num'
																		style={{
																			fontSize: '0.72rem',
																		}}>
																		{dtParts.slice(1).join(' ')}
																	</div>
																</td>
															</tr>
														);
													})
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
