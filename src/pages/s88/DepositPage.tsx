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
	exportTableToExcel,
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
	{ val: 10000, label: '10.000 đ' },
	{ val: 50000, label: '50.000 đ' },
	{ val: 100000, label: '100.000 đ' },
	{ val: 200000, label: '200.000 đ' },
	{ val: 500000, label: '500.000 đ' },
	{ val: 1000000, label: '1.000.000 đ' },
];

// Seamless Priority Banking VIP QR Card (Dragon emblem & gold frame integrated directly into the QR - no double white frame!)
const VipDragonQrCard: React.FC<{
	variant: 'vietqr' | 'usdt';
	badgeText: string;
	ownerLabel: string;
	qrUrl: string;
	qrAlt: string;
	qrSize: number;
}> = ({ variant, badgeText, ownerLabel, qrUrl, qrAlt, qrSize }) => (
	<div className={`s88-vip-qr-card is-${variant}`}>
		{/* Compact Brushed-Gold & Dragon-Filigree Header Ribbon */}
		<div className='s88-vip-qr-ribbon'>
			<svg
				className='s88-vip-qr-ribbon-bg'
				viewBox='0 0 260 36'
				fill='none'
				preserveAspectRatio='none'
				aria-hidden='true'>
				<path
					d='M6 26 C26 8, 52 30, 74 14 C88 4, 102 18, 118 14'
					stroke='rgba(253,224,71,0.28)'
					strokeWidth='1.1'
				/>
				<path
					d='M254 26 C234 8, 208 30, 186 14 C172 4, 158 18, 142 14'
					stroke='rgba(253,224,71,0.28)'
					strokeWidth='1.1'
				/>
			</svg>
			<svg width='15' height='15' viewBox='0 0 24 24' fill='none' aria-hidden='true'>
				<path
					d='M3 17L5.5 7L10 11L12 5L14 11L18.5 7L21 17H3Z'
					fill='#fde047'
					stroke='#f59e0b'
					strokeWidth='0.8'
					strokeLinejoin='round'
				/>
				<rect x='4' y='18.5' width='16' height='1.8' rx='0.9' fill='#f59e0b' />
			</svg>
			<span className='s88-vip-qr-badge'>{badgeText}</span>
		</div>

		{/* Pure QR Matrix with Integrated Golden-Dragon S88 Center Seal (Zero Outer White Clutter) */}
		<div className='s88-vip-qr-matrix'>
			<span className='s88-qr-corner is-tl' aria-hidden='true' />
			<span className='s88-qr-corner is-tr' aria-hidden='true' />
			<span className='s88-qr-corner is-bl' aria-hidden='true' />
			<span className='s88-qr-corner is-br' aria-hidden='true' />
			{qrUrl ? (
				<>
					<img
						src={qrUrl}
						alt={qrAlt}
						style={{
							width: qrSize,
							height: qrSize,
							display: 'block',
							objectFit: 'contain',
						}}
					/>
					<span className='s88-vip-qr-seal' aria-hidden='true'>
						<svg viewBox='0 0 36 36' width='26' height='26' fill='none'>
							<circle
								cx='18'
								cy='18'
								r='16'
								fill='url(#s88SealBg)'
								stroke='#f5c85b'
								strokeWidth='1.6'
							/>
							<path
								d='M10 13.5 C12 9.5, 16 8.5, 18 11 C20 8.5, 24 9.5, 26 13.5 C24.5 11.8, 21.5 12, 19.5 13.8 C21.8 14.8, 23 17, 22 19.5 C20.8 22.2, 18 24.5, 18 26.8 C18 24.5, 15.2 22.2, 14 19.5 C13 17, 14.2 14.8, 16.5 13.8 C14.5 12, 11.5 11.8, 10 13.5 Z'
								fill='url(#s88SealGold)'
							/>
							<text
								x='18'
								y='20.5'
								textAnchor='middle'
								fill='#2a0b10'
								fontSize='7.2'
								fontWeight='900'
								fontFamily='Plus Jakarta Sans, Segoe UI, sans-serif'>
								S88
							</text>
							<defs>
								<linearGradient id='s88SealBg' x1='2' y1='2' x2='34' y2='34' gradientUnits='userSpaceOnUse'>
									<stop stopColor='#7f1d1d' />
									<stop offset='1' stopColor='#1c0a10' />
								</linearGradient>
								<linearGradient id='s88SealGold' x1='10' y1='9' x2='26' y2='27' gradientUnits='userSpaceOnUse'>
									<stop stopColor='#fef9c3' />
									<stop offset='0.5' stopColor='#f59e0b' />
									<stop offset='1' stopColor='#d97706' />
								</linearGradient>
							</defs>
						</svg>
					</span>
				</>
			) : (
				<div
					className='d-flex align-items-center justify-content-center'
					style={{ width: qrSize, height: qrSize }}>
					<Spinner color='primary' />
				</div>
			)}
		</div>

		{ownerLabel && (
			<div className='s88-vip-qr-foot'>
				<span className='s88-vip-qr-owner'>{ownerLabel}</span>
			</div>
		)}
	</div>
);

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
		? `https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=4&ecc=H&data=${encodeURIComponent(
				activeUsdtWallet,
		  )}`
		: '';

	const qrUrl =
		bank && activeChannel
			? buildPaymentChannelQrUrl(activeChannel, amount, bank.transfer_code, true)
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
					'Nhập đúng nội dung chuyển khoản để hệ thống cộng ví tự động.',
					'Quá 3 phút chưa cộng ví vui lòng gửi phiếu hỗ trợ kèm biên lai.',
			  ]
	).slice(0, 3);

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
							<Icon icon='SwapHoriz' size='sm' />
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

						<div className='row g-4 mb-4 align-items-start'>
							{/* LEFT COLUMN (7/12): Natural-Height Transfer Form */}
							<div className='col-lg-7'>
								{payMethod === 'usdt' && hasAnyUsdtWallet && crypto ? (
									<Card className='border-0 shadow-sm mb-0'>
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
										<CardBody className='p-4 d-flex flex-column gap-3'>
											{/* Live Market Exchange Rate Bar */}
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
													</div>
													<div className='fw-bold fs-5 s88-num'>
														1 USDT = {formatVnd(liveUsdtRate)}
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
														<div className='d-flex align-items-center mb-1'>
															<label
																htmlFor='usdt-net'
																className='s88-field-lbl mb-0'>
																Mạng lưới
															</label>
														</div>
														<select
															id='usdt-net'
															className='form-select s88-clean-input s88-dep-select-match'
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

											<div className='pt-1'>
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
									<Card className='border-0 shadow-sm mb-0'>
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
															? ' · Auto-Bank 10 - 30 giây'
															: ''}
													</div>
												</div>
											</div>
											{renderMethodSwitcher()}
										</CardHeader>
										<CardBody className='p-4 d-flex flex-column gap-3'>
											{bank && bank.bonus_percent > 0 && (
												<div className='s88-dep-promo-strip'>
													<span className='small'>
														<strong className='text-success'>
															{bank.bonus_promo?.label ||
																`Khuyến mãi +${bank.bonus_percent}%`}
														</strong>{' '}
														· Thực nhận:{' '}
														<strong className='text-success s88-num'>
															{formatVnd(totalExpectedVnd)}
														</strong>
													</span>
													<span className='badge bg-success rounded-pill'>
														+{bank.bonus_percent}%
													</span>
												</div>
											)}

											{/* Open Clean Amount Input (Clear Full Denominations) */}
											<div>
												<div className='d-flex align-items-center justify-content-between gap-2 mb-2'>
													<label
														htmlFor='deposit-amount'
														className='s88-field-lbl mb-0'>
														Số tiền cần nạp
													</label>
													{totalExpectedVnd > safeAmount && (
														<span className='small text-muted s88-num'>
															Thực nhận:{' '}
															<strong className='text-success'>
																{formatVnd(totalExpectedVnd)}
															</strong>
														</span>
													)}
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
														{formatVnd(justSubmittedAmt)} - hệ thống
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

											<div className='pt-1'>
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
							</div>

							{/* RIGHT COLUMN (5/12): Natural-Height VIP QR Card */}
							<div className='col-lg-5'>
								{payMethod === 'usdt' && hasAnyUsdtWallet && crypto ? (
									<Card className='border-0 shadow-sm mb-0 w-100'>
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
										<CardBody className='p-3 p-xl-4 d-flex flex-column gap-3'>
											{usdtQrUrl && (
												<div className='s88-qr-stage'>
													<VipDragonQrCard
														variant='usdt'
														badgeText={`S88 VIP • USDT ${usdtNetwork}`}
														ownerLabel={`Mạng ${usdtNetwork}`}
														qrUrl={usdtQrUrl}
														qrAlt={`QR ví USDT ${usdtNetwork}`}
														qrSize={182}
													/>
													<div
														className='text-muted mt-2'
														style={{ fontSize: '0.76rem' }}>
														Quét trực tiếp bằng Binance, OKX, Remitano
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
									<Card className='border-0 shadow-sm mb-0 w-100'>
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
										<CardBody className='p-3 p-xl-4 d-flex flex-column gap-3'>
											<div className='s88-qr-stage'>
												<VipDragonQrCard
													variant='vietqr'
													badgeText={
														activeChannel?.type === 'momo'
															? 'S88 VIP • MOMO QR'
															: 'S88 VIP • VIETQR'
													}
													ownerLabel={`${
														activeChannel?.account_name ||
														bank?.bank_account_name ||
														''
													} · ${
														activeChannel?.bank_name ||
														bank?.bank_name ||
														''
													}`}
													qrUrl={qrUrl}
													qrAlt='Mã QR chuyển khoản S88 VIP'
													qrSize={188}
												/>
												<div
													className='text-muted mt-2'
													style={{ fontSize: '0.76rem' }}>
													Mở ứng dụng Ngân hàng quét mã để chuyển khoản
													chính xác
												</div>
											</div>

											<div className='s88-pay-sheet'>
												<div className='s88-pay-sheet-row'>
													<span className='s88-pay-sheet-lbl'>
														Số tiền nạp
													</span>
													<span className='fw-semibold text-body s88-num'>
														{formatVnd(safeAmount)}
													</span>
												</div>
												{bankPromoBonus > 0 && (
													<div className='s88-pay-sheet-row'>
														<span className='s88-pay-sheet-lbl'>
															Khuyến mãi (+{bank?.bonus_percent}%)
														</span>
														<span className='fw-bold text-success s88-num'>
															+{formatVnd(bankPromoBonus)}
														</span>
													</div>
												)}
												{f1WelcomeBonus > 0 && (
													<div className='s88-pay-sheet-row'>
														<span className='s88-pay-sheet-lbl'>
															Thưởng nạp đầu (+{f1Welcome?.percent}%)
														</span>
														<span className='fw-bold text-success s88-num'>
															+{formatVnd(f1WelcomeBonus)}
														</span>
													</div>
												)}
												<div className='s88-pay-sheet-row is-total'>
													<span className='fw-bold text-body'>
														Thực nhận vào ví
													</span>
													<strong className='fs-5 text-primary s88-num'>
														{formatVnd(totalExpectedVnd)}
													</strong>
												</div>
											</div>

											<div className='s88-deposit-guide-box text-start small'>
												<ul className='mb-0 ps-3 d-flex flex-column gap-1'>
													{noticeLines.slice(0, 2).map((line) => (
														<li key={line}>{line}</li>
													))}
												</ul>
											</div>
										</CardBody>
									</Card>
								)}
							</div>
						</div>

						{/* Full-Width Compact Giftcode Strip */}
						<form
							onSubmit={handleRedeemGiftcode}
							className='s88-gift-bar is-compact shadow-sm mb-4'>
							<div className='d-flex align-items-center gap-2 flex-shrink-0'>
								<span className='s88-ico-sq-38 is-crimson'>
									<Icon icon='CardGiftcard' />
								</span>
								<div className='fw-bold small text-nowrap'>Đổi Giftcode</div>
							</div>
							<Input
								id='deposit-giftcode'
								className='s88-gift-bar-input s88-clean-input'
								placeholder='Nhập mã quà tặng S88...'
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

						{/* Deposits & Balance Ledger */}
						<Card className='border-0 shadow-sm'>
							<CardHeader borderSize={1}>
								<div className='d-flex gap-2 flex-wrap'>
									<Button
										size='sm'
										color={activeTab === 'deposits' ? 'primary' : 'light'}
										isLight={activeTab !== 'deposits'}
										icon='History'
										onClick={() => setActiveTab('deposits')}>
										Lịch sử nạp ({deposits.length})
									</Button>
									<Button
										size='sm'
										color={activeTab === 'transactions' ? 'primary' : 'light'}
										isLight={activeTab !== 'transactions'}
										icon='CompareArrows'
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
										color='success'
										isLight
										icon='FileDownload'
										isDisable={
											activeTab === 'deposits'
												? filteredDeposits.length === 0
												: filteredTransactions.length === 0
										}
										onClick={() => {
											const dateStr = new Date().toISOString().slice(0, 10);
											if (activeTab === 'deposits') {
												if (filteredDeposits.length === 0) return;
												exportTableToExcel(
													`s88-lich-su-nap-${dateStr}.xlsx`,
													'Lich su nap tien',
													[
														{ header: 'Mã GD', type: 'text', width: 11 },
														{ header: 'Kênh nạp', type: 'text', width: 20 },
														{ header: 'Nội dung CK', type: 'text', width: 18 },
														{ header: 'Số tiền nạp (VNĐ)', type: 'currency', width: 19, sum: true },
														{ header: 'Thưởng (VNĐ)', type: 'currency', width: 16, sum: true },
														{ header: 'Tổng cộng ví (VNĐ)', type: 'currency', width: 20, sum: true },
														{ header: 'Trạng thái', type: 'status', width: 16 },
														{ header: 'Ghi chú', type: 'text', width: 26 },
														{ header: 'Thời gian', type: 'text', width: 19 },
													],
													filteredDeposits.map((d) => [
														`#${d.id}`,
														d.bank_name,
														d.transfer_code,
														Number(d.amount || 0),
														Number(d.bonus || 0),
														Number(d.amount || 0) + Number(d.bonus || 0),
														d.status === 'approved'
															? 'Đã cộng tiền'
															: d.status === 'rejected'
															? 'Từ chối'
															: 'Chờ duyệt',
														d.note || '',
														formatDateTime(d.created_at),
													]),
													'S88 SOCIAL MEDIA - LỊCH SỬ NẠP TIỀN',
												);
												showNotification(
													'Đã xuất file Excel',
													`Đã tải xuống ${filteredDeposits.length} giao dịch nạp tiền.`,
													'success',
												);
											} else {
												if (filteredTransactions.length === 0) return;
												exportTableToExcel(
													`s88-bien-dong-so-du-${dateStr}.xlsx`,
													'Bien dong so du',
													[
														{ header: 'Mã GD', type: 'text', width: 18 },
														{ header: 'Biến động (VNĐ)', type: 'currency', width: 18, sum: true },
														{ header: 'Số dư trước (VNĐ)', type: 'currency', width: 18 },
														{ header: 'Số dư sau (VNĐ)', type: 'currency', width: 18 },
														{ header: 'Nội dung', type: 'text', width: 38 },
														{ header: 'Thời gian', type: 'text', width: 19 },
													],
													filteredTransactions.map((t) => [
														t.ref_id || `TX-${t.id}`,
														Number(t.amount || 0),
														Number(t.balance_before || 0),
														Number(t.balance_after || 0),
														t.description,
														formatDateTime(t.created_at),
													]),
													'S88 SOCIAL MEDIA - SAO KÊ BIẾN ĐỘNG SỐ DƯ',
												);
												showNotification(
													'Đã xuất file Excel',
													`Đã tải xuống ${filteredTransactions.length} dòng biến động số dư.`,
													'success',
												);
											}
										}}>
										Xuất Excel
									</Button>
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
																	{d.note || '-'}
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
