import React, { useCallback, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import classNames from 'classnames';
import Card, { CardBody, CardHeader } from '../bootstrap/Card';
import Button from '../bootstrap/Button';
import Icon from '../icon/Icon';
import Input from '../bootstrap/forms/Input';
import Spinner from '../bootstrap/Spinner';
import showNotification from '../extras/showNotification';
import AuthContext from '../../contexts/authContext';
import {
	apiRequest,
	copyTextToClipboard,
	formatDateTime,
	formatVnd,
	IAffiliateSummary,
	ISmmUser,
} from '../../services/api';

interface IAffiliatePayoutPanelProps {
	initialMode?: 'wallet' | 'bank';
	onBalanceUpdated?: () => Promise<void> | void;
}

const POPULAR_BANKS = [
	'Vietcombank',
	'MB Bank',
	'Techcombank',
	'ACB',
	'BIDV',
	'VietinBank',
	'VPBank',
	'TPBank',
	'Sacombank',
	'Agribank',
];

const formatBankCardNo = (raw: string): string => {
	const clean = String(raw || '').replace(/\s+/g, '');
	return clean.replace(/(.{4})/g, '$1 ').trim();
};

const AffiliatePayoutPanel: React.FC<IAffiliatePayoutPanelProps> = ({
	initialMode = 'wallet',
	onBalanceUpdated,
}) => {
	const navigate = useNavigate();
	const { currentUser, setCurrentUser } = useContext(AuthContext);

	const [payoutMode, setPayoutMode] = useState<'wallet' | 'bank'>(initialMode);
	const [affiliate, setAffiliate] = useState<IAffiliateSummary | null>(null);
	const [loading, setLoading] = useState<boolean>(true);

	const [transferAmount, setTransferAmount] = useState<number>(10000);
	const [transferring, setTransferring] = useState<boolean>(false);

	const [wdAmount, setWdAmount] = useState<number>(100000);
	const [wdBankName, setWdBankName] = useState<string>('');
	const [wdAccountNo, setWdAccountNo] = useState<string>('');
	const [wdAccountName, setWdAccountName] = useState<string>('');
	const [wdNote, setWdNote] = useState<string>('');
	const [withdrawing, setWithdrawing] = useState<boolean>(false);

	// Dedicated Saved Bank Editor state
	const [editingBank, setEditingBank] = useState<boolean>(false);
	const [bankDraftName, setBankDraftName] = useState<string>('');
	const [bankDraftNo, setBankDraftNo] = useState<string>('');
	const [bankDraftOwner, setBankDraftOwner] = useState<string>('');
	const [savingBank, setSavingBank] = useState<boolean>(false);

	useEffect(() => {
		setPayoutMode(initialMode);
	}, [initialMode]);

	const loadAffiliate = useCallback(async () => {
		setLoading(true);
		try {
			const res = await apiRequest<{ affiliate: IAffiliateSummary }>(
				'/api/marketing/affiliate',
			);
			setAffiliate(res.affiliate);
			const sb = res.affiliate?.saved_bank;
			const hasSaved = Boolean(sb?.bank_name && sb?.bank_account_no && sb?.bank_account_name);
			if (hasSaved && sb) {
				setWdBankName(sb.bank_name);
				setWdAccountNo(sb.bank_account_no);
				setWdAccountName(sb.bank_account_name);
				setBankDraftName(sb.bank_name);
				setBankDraftNo(sb.bank_account_no);
				setBankDraftOwner(sb.bank_account_name);
				setEditingBank(false);
			} else {
				setEditingBank(true);
			}
			const loadedAffBal = Number(res.affiliate?.affiliate_balance || 0);
			const minTr = Number(res.affiliate?.withdraw_config?.wallet_transfer_min || 10000);
			const minWd = Number(res.affiliate?.withdraw_config?.min_amount || 100000);
			setTransferAmount(loadedAffBal >= minTr ? loadedAffBal : minTr);
			setWdAmount(loadedAffBal >= minWd ? loadedAffBal : minWd);
		} catch (err: any) {
			showNotification('Lỗi tải dữ liệu hoa hồng', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadAffiliate();
	}, [loadAffiliate]);

	const affBalance = Number(affiliate?.affiliate_balance ?? currentUser?.affiliate_balance ?? 0);
	const activeRefs = Number(affiliate?.active_referred_count || 0);
	const totalF1Dep = Number(affiliate?.total_f1_deposited || 0);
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

	const savedBank = affiliate?.saved_bank;
	const hasSavedBank = Boolean(
		savedBank?.bank_name && savedBank?.bank_account_no && savedBank?.bank_account_name,
	);

	const safeTransferAmt = Math.max(0, Number(transferAmount || 0));
	const safeWdAmt = Math.max(0, Number(wdAmount || 0));
	const wdFeeAmount = Math.round((safeWdAmt * wdCfg.fee_percent) / 100);
	const wdNetAmount = Math.max(0, safeWdAmt - wdFeeAmount);
	const trBonusAmount = Math.round((safeTransferAmt * wdCfg.wallet_bonus_percent) / 100);
	const trNetAmount = safeTransferAmt + trBonusAmount;
	const hasPendingWd = Boolean(affiliate?.has_pending_withdraw);

	const canTransferWallet =
		affBalance >= wdCfg.wallet_transfer_min &&
		safeTransferAmt >= wdCfg.wallet_transfer_min &&
		safeTransferAmt <= affBalance;

	const canWithdrawBank =
		Boolean(wdCfg.enabled) &&
		activeRefs >= wdCfg.min_f1 &&
		affBalance >= wdCfg.min_amount &&
		safeWdAmt >= wdCfg.min_amount &&
		safeWdAmt <= affBalance &&
		!hasPendingWd;

	const handleSaveBankInfo = async (e: React.FormEvent) => {
		e.preventDefault();
		setSavingBank(true);
		try {
			const res = await apiRequest<{
				saved_bank: {
					bank_name: string;
					bank_account_no: string;
					bank_account_name: string;
				};
				message: string;
			}>('/api/marketing/affiliate/saved-bank', {
				method: 'PUT',
				body: {
					bank_name: bankDraftName.trim(),
					bank_account_no: bankDraftNo.trim(),
					bank_account_name: bankDraftOwner.trim().toUpperCase(),
				},
			});
			setAffiliate((prev) => (prev ? { ...prev, saved_bank: res.saved_bank } : prev));
			setWdBankName(res.saved_bank.bank_name);
			setWdAccountNo(res.saved_bank.bank_account_no);
			setWdAccountName(res.saved_bank.bank_account_name);
			setEditingBank(false);
			showNotification('Đã lưu tài khoản ngân hàng', res.message, 'success');
		} catch (err: any) {
			showNotification('Không thể lưu STK', err.message, 'danger');
		} finally {
			setSavingBank(false);
		}
	};

	const handleTransferToWallet = async (e: React.FormEvent) => {
		e.preventDefault();
		setTransferring(true);
		try {
			const res = await apiRequest<{ user: ISmmUser; message: string }>(
				'/api/marketing/affiliate/transfer-to-wallet',
				{ method: 'POST', body: { amount: safeTransferAmt } },
			);
			if (res.user) setCurrentUser(res.user);
			showNotification('Quy đổi thành công', res.message, 'success');
			await Promise.all([loadAffiliate(), onBalanceUpdated ? onBalanceUpdated() : undefined]);
		} catch (err: any) {
			showNotification('Không thể quy đổi số dư', err.message, 'danger');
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
						amount: safeWdAmt,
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
			await Promise.all([loadAffiliate(), onBalanceUpdated ? onBalanceUpdated() : undefined]);
		} catch (err: any) {
			showNotification('Không thể gửi yêu cầu rút', err.message, 'danger');
		} finally {
			setWithdrawing(false);
		}
	};

	if (loading) {
		return (
			<div className='text-center py-5'>
				<Spinner color='primary' size='3rem' />
			</div>
		);
	}

	return (
		<>
			<div className='row g-4 mb-4 align-items-stretch'>
				{/* LEFT COLUMN (7/12): Clean Action Card + Crisp 3-Col Policy Bar */}
				<div className='col-lg-7 d-flex flex-column gap-3'>
					<Card className='border-0 shadow-sm mb-0 flex-grow-1'>
						<CardHeader borderSize={1}>
							<div className='d-flex align-items-center gap-3'>
								<span className='s88-ico-sq-40 is-gold'>
									<Icon icon='Payments' />
								</span>
								<div>
									<div className='fw-bold fs-6'>Quy đổi &amp; Rút hoa hồng</div>
									<div className='small text-muted'>
										{payoutMode === 'wallet'
											? `Miễn phí 0% · Thưởng +${wdCfg.wallet_bonus_percent}% · Cộng ví tức thì`
											: `Tối thiểu ${formatVnd(wdCfg.min_amount)} · Phí ${
													wdCfg.fee_percent
											  }% · Xử lý 15p–2h`}
									</div>
								</div>
							</div>
							<div className='s88-pill-switch'>
								<button
									type='button'
									className={classNames('s88-pill-switch-btn', {
										'is-active': payoutMode === 'wallet',
									})}
									onClick={() => setPayoutMode('wallet')}>
									TK chính (+{wdCfg.wallet_bonus_percent}%)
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
						</CardHeader>

						<CardBody className='p-4 d-flex flex-column'>
							{payoutMode === 'wallet' ? (
								<form
									onSubmit={handleTransferToWallet}
									className='d-flex flex-column flex-grow-1 gap-4'>
									<div className='s88-dep-promo-strip'>
										<div className='d-flex align-items-center gap-2'>
											<Icon icon='Bolt' size='md' color='success' />
											<span className='small'>
												Tặng thêm{' '}
												<strong className='text-success'>
													+{wdCfg.wallet_bonus_percent}%
												</strong>{' '}
												khi quy đổi về Tài khoản chính · Không giới hạn số
												lần
											</span>
										</div>
										<span className='badge bg-success rounded-pill text-nowrap'>
											Khuyên dùng
										</span>
									</div>

									{/* Open Clean Amount Input */}
									<div>
										<div className='d-flex justify-content-between align-items-center gap-2 mb-2'>
											<label
												htmlFor='dep-tr-amt'
												className='s88-field-lbl mb-0'>
												Số tiền quy đổi
											</label>
											<span className='small text-muted s88-num'>
												Khả dụng:{' '}
												<strong className='text-body'>
													{formatVnd(affBalance)}
												</strong>
											</span>
										</div>
										<div className='s88-dep-amt-input-wrap'>
											<Input
												id='dep-tr-amt'
												type='number'
												className='fw-bold s88-num s88-dep-amt-input'
												min={wdCfg.wallet_transfer_min}
												step={1000}
												value={transferAmount}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setTransferAmount(Number(e.target.value))}
												required
											/>
											<span className='s88-dep-amt-unit'>VNĐ</span>
										</div>
										<div className='d-flex flex-wrap gap-2 mt-2'>
											{(() => {
												const baseMin = wdCfg.wallet_transfer_min;
												const halfVal = Math.max(
													baseMin,
													Math.floor((affBalance * 0.5) / 1000) * 1000,
												);
												const opts = [
													{ lbl: '10K', val: baseMin },
													{ lbl: '50K', val: 50000 },
													{ lbl: '100K', val: 100000 },
													...(affBalance > baseMin &&
													halfVal > baseMin &&
													halfVal < affBalance
														? [{ lbl: '50% số dư', val: halfVal }]
														: []),
													...(affBalance >= baseMin
														? [{ lbl: 'Tối đa', val: affBalance }]
														: []),
												];
												return opts.map((q) => (
													<button
														key={q.lbl}
														type='button'
														className={classNames(
															's88-amt-pill s88-num',
															{
																'is-active':
																	transferAmount === q.val,
															},
														)}
														onClick={() => setTransferAmount(q.val)}>
														{q.lbl}
													</button>
												));
											})()}
										</div>
									</div>

									{/* Unified Flat Receipt Sheet */}
									<div className='s88-pay-sheet'>
										<div className='s88-pay-sheet-row'>
											<span className='s88-pay-sheet-lbl'>
												Số tiền quy đổi
											</span>
											<span className='fw-semibold text-body s88-num'>
												{formatVnd(safeTransferAmt)}
											</span>
										</div>
										<div className='s88-pay-sheet-row'>
											<span className='s88-pay-sheet-lbl'>
												Thưởng ưu đãi (+{wdCfg.wallet_bonus_percent}%)
											</span>
											<span className='fw-bold text-success s88-num'>
												+{formatVnd(trBonusAmount)}
											</span>
										</div>
										<div className='s88-pay-sheet-row is-total'>
											<span className='fw-bold text-body'>
												Thực nhận Tài khoản chính
											</span>
											<strong className='fs-5 text-primary s88-num'>
												{formatVnd(trNetAmount)}
											</strong>
										</div>
									</div>

									<div className='mt-auto'>
										<button
											type='submit'
											disabled={transferring || !canTransferWallet}
											className='s88-fintech-cta is-primary w-100'>
											{transferring ? (
												<Spinner isSmall inButton isGrow />
											) : (
												<Icon icon='Bolt' />
											)}
											<span>
												Quy đổi về Tài khoản chính ({formatVnd(trNetAmount)}
												)
											</span>
										</button>
										{affBalance < wdCfg.wallet_transfer_min && (
											<div className='small text-muted text-center mt-2'>
												Cần tối thiểu{' '}
												<strong>
													{formatVnd(wdCfg.wallet_transfer_min)}
												</strong>{' '}
												hoa hồng khả dụng để quy đổi.
											</div>
										)}
									</div>
								</form>
							) : (
								<form
									onSubmit={handleSubmitWithdraw}
									className='d-flex flex-column flex-grow-1 gap-3'>
									{/* Clean Condition Status Bar */}
									<div className='d-flex flex-wrap align-items-center gap-2'>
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
											<span>Số dư ≥ {formatVnd(wdCfg.min_amount)}</span>
										</span>
										<span
											className={classNames(
												's88-req-pill',
												activeRefs >= wdCfg.min_f1 ? 'is-ok' : 'is-wait',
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
												{activeRefs}/{wdCfg.min_f1} F1 đã nạp
											</span>
										</span>
										<span
											className={classNames(
												's88-req-pill',
												!hasPendingWd ? 'is-ok' : 'is-wait',
											)}>
											<Icon
												icon={
													!hasPendingWd ? 'CheckCircle' : 'ErrorOutline'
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

									{/* Open Clean Withdraw Inputs */}
									<div className='row g-3'>
										<div className='col-sm-6'>
											<div className='d-flex justify-content-between align-items-center mb-1'>
												<label
													htmlFor='dep-wd-amt'
													className='s88-field-lbl mb-0'>
													Số tiền rút
												</label>
												{affBalance >= wdCfg.min_amount && (
													<button
														type='button'
														className='s88-text-toggle-btn'
														onClick={() => setWdAmount(affBalance)}>
														Rút tối đa
													</button>
												)}
											</div>
											<div className='s88-dep-amt-input-wrap'>
												<Input
													id='dep-wd-amt'
													type='number'
													className='fw-bold s88-num s88-dep-amt-input'
													min={wdCfg.min_amount}
													step={10000}
													value={wdAmount}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setWdAmount(Number(e.target.value))}
													required
												/>
												<span className='s88-dep-amt-unit'>VNĐ</span>
											</div>
										</div>
										<div className='col-sm-6'>
											<label htmlFor='dep-wd-bank' className='s88-field-lbl'>
												Ngân hàng nhận
											</label>
											<Input
												id='dep-wd-bank'
												list={POPULAR_BANKS}
												className='s88-clean-input'
												placeholder='Vietcombank, MB Bank...'
												value={wdBankName}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setWdBankName(e.target.value)}
												required
											/>
										</div>
										<div className='col-sm-6'>
											<label htmlFor='dep-wd-no' className='s88-field-lbl'>
												Số tài khoản
											</label>
											<Input
												id='dep-wd-no'
												className='font-monospace s88-clean-input'
												placeholder='Nhập chính xác STK'
												value={wdAccountNo}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setWdAccountNo(e.target.value)}
												required
											/>
										</div>
										<div className='col-sm-6'>
											<label htmlFor='dep-wd-name' className='s88-field-lbl'>
												Chủ tài khoản
											</label>
											<Input
												id='dep-wd-name'
												className='text-uppercase s88-clean-input'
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
												id='dep-wd-note'
												className='s88-clean-input'
												placeholder='Ghi chú (tùy chọn — tự động cập nhật STK đã lưu)'
												value={wdNote}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setWdNote(e.target.value)}
											/>
										</div>
									</div>

									<div className='s88-pay-sheet'>
										<div className='s88-pay-sheet-row'>
											<span className='s88-pay-sheet-lbl'>Số tiền rút</span>
											<span className='fw-semibold text-body s88-num'>
												{formatVnd(safeWdAmt)}
											</span>
										</div>
										<div className='s88-pay-sheet-row'>
											<span className='s88-pay-sheet-lbl'>
												Phí đối soát ({wdCfg.fee_percent}%)
											</span>
											<span className='fw-bold text-danger s88-num'>
												-{formatVnd(wdFeeAmount)}
											</span>
										</div>
										<div className='s88-pay-sheet-row is-total'>
											<span className='fw-bold text-body'>
												Thực nhận về ngân hàng
											</span>
											<strong className='fs-5 text-success s88-num'>
												{formatVnd(wdNetAmount)}
											</strong>
										</div>
									</div>

									<div className='mt-auto'>
										<button
											type='submit'
											disabled={withdrawing || !canWithdrawBank}
											className='s88-fintech-cta is-emerald w-100'>
											{withdrawing ? (
												<Spinner isSmall inButton isGrow />
											) : (
												<Icon icon='Payments' />
											)}
											<span>
												Gửi yêu cầu rút tiền ({formatVnd(wdNetAmount)})
											</span>
										</button>
										{!canWithdrawBank && (
											<div className='small text-muted text-center mt-2'>
												{!wdCfg.enabled
													? 'Cổng rút bank đang tạm bảo trì — hãy quy đổi về Tài khoản chính.'
													: hasPendingWd
													? 'Bạn đang có 1 lệnh rút chờ duyệt.'
													: activeRefs < wdCfg.min_f1
													? `Cần thêm ${
															wdCfg.min_f1 - activeRefs
													  } F1 đã nạp để mở khóa rút ngân hàng.`
													: `Cần tối thiểu ${formatVnd(
															wdCfg.min_amount,
													  )} hoa hồng khả dụng để rút.`}
											</div>
										)}
									</div>
								</form>
							)}
						</CardBody>
					</Card>

					{/* Crisp 3-Point Policy Strip with Proportional 20px Icons */}
					<Card className='border-0 shadow-sm mb-0'>
						<CardBody className='p-3'>
							<div className='row g-3'>
								<div className='col-md-4'>
									<div className='d-flex align-items-start gap-2'>
										<span className='s88-ico-sq-38 is-emerald'>
											<Icon icon='Bolt' />
										</span>
										<div className='small lh-sm'>
											<div className='fw-bold text-body mb-1'>
												Quy đổi tức thì
											</div>
											<div className='text-muted'>
												Từ {formatVnd(wdCfg.wallet_transfer_min)} · Phí 0% ·
												+{wdCfg.wallet_bonus_percent}%
											</div>
										</div>
									</div>
								</div>
								<div className='col-md-4'>
									<div className='d-flex align-items-start gap-2'>
										<span className='s88-ico-sq-38 is-gold'>
											<Icon icon='AccountBalance' />
										</span>
										<div className='small lh-sm'>
											<div className='fw-bold text-body mb-1'>
												Rút Ngân hàng
											</div>
											<div className='text-muted'>
												Từ {formatVnd(wdCfg.min_amount)} · Phí{' '}
												{wdCfg.fee_percent}% · ≥ {wdCfg.min_f1} F1
											</div>
										</div>
									</div>
								</div>
								<div className='col-md-4'>
									<div className='d-flex align-items-start gap-2'>
										<span className='s88-ico-sq-38 is-cyan'>
											<Icon icon='Verified' />
										</span>
										<div className='small lh-sm'>
											<div className='fw-bold text-body mb-1'>
												Đối soát minh bạch
											</div>
											<div className='text-muted'>
												F1 tiêu ≥ {wdCfg.f1_min_spend_ratio_percent || 20}%
												nạp · Không trùng IP
											</div>
										</div>
									</div>
								</div>
							</div>
						</CardBody>
					</Card>
				</div>

				{/* RIGHT COLUMN (5/12): Refined Commission Balance Card + Saved Bank Manager */}
				<div className='col-lg-5 d-flex flex-column gap-3'>
					{/* Executive Commission Balance Card */}
					<div className='s88-comm-card'>
						<div className='s88-comm-card-top'>
							<div>
								<span className='s88-comm-kicker'>HOA HỒNG KHẢ DỤNG</span>
								<div className='s88-comm-bal s88-num'>{formatVnd(affBalance)}</div>
							</div>
							<div className='d-flex flex-column align-items-end gap-2'>
								<span className='s88-comm-tier-pill'>
									LV.{affiliate?.current_level?.level || 1} ·{' '}
									{affiliate?.current_level?.percent || 5}%
								</span>
								<svg
									width='30'
									height='22'
									viewBox='0 0 28 21'
									fill='none'
									aria-hidden='true'>
									<rect
										x='0.75'
										y='0.75'
										width='26.5'
										height='19.5'
										rx='4'
										fill='url(#s88CommChip)'
										stroke='rgba(255,255,255,0.35)'
										strokeWidth='0.8'
									/>
									<path
										d='M9 1V20M19 1V20M1 10.5H27'
										stroke='rgba(92,58,10,0.45)'
										strokeWidth='0.85'
									/>
									<defs>
										<linearGradient
											id='s88CommChip'
											x1='0'
											y1='0'
											x2='28'
											y2='21'
											gradientUnits='userSpaceOnUse'>
											<stop stopColor='#fef08a' />
											<stop offset='0.5' stopColor='#f59e0b' />
											<stop offset='1' stopColor='#b45309' />
										</linearGradient>
									</defs>
								</svg>
							</div>
						</div>

						<div className='s88-comm-metrics'>
							<div className='s88-comm-metric'>
								<span>Số dư chính</span>
								<strong className='s88-num'>
									{formatVnd(currentUser?.balance || 0)}
								</strong>
							</div>
							<div className='s88-comm-metric'>
								<span>F1 hoạt động</span>
								<strong className='s88-num'>
									{activeRefs}/{affiliate?.referred_count || 0}
								</strong>
							</div>
							<div className='s88-comm-metric'>
								<span>Tổng hoa hồng</span>
								<strong className='is-gold s88-num'>
									{formatVnd(affiliate?.total_earned || 0)}
								</strong>
							</div>
						</div>

						<div className='s88-comm-foot'>
							<span className='s88-num'>
								Tổng nạp F1: <strong>{formatVnd(totalF1Dep)}</strong>
							</span>
							<button
								type='button'
								className='s88-comm-link'
								onClick={() => navigate('/tools')}>
								<span>Trang Đối tác</span>
								<Icon icon='ArrowForward' size='sm' />
							</button>
						</div>
					</div>

					{/* Dedicated Saved Bank Account Card */}
					<Card className='border-0 shadow-sm mb-0 flex-grow-1'>
						<CardHeader borderSize={1}>
							<div className='d-flex align-items-center gap-3'>
								<span className='s88-ico-sq-38 is-crimson'>
									<Icon icon='CreditCard' />
								</span>
								<div>
									<div className='fw-bold small'>Tài khoản nhận tiền đã lưu</div>
									<div className='text-muted' style={{ fontSize: '0.75rem' }}>
										Tự động điền sẵn khi tạo lệnh rút
									</div>
								</div>
							</div>
							{hasSavedBank && !editingBank && (
								<Button
									size='sm'
									color='light'
									icon='Edit'
									className='border fw-semibold'
									onClick={() => {
										setBankDraftName(savedBank?.bank_name || '');
										setBankDraftNo(savedBank?.bank_account_no || '');
										setBankDraftOwner(savedBank?.bank_account_name || '');
										setEditingBank(true);
									}}>
									Sửa
								</Button>
							)}
						</CardHeader>
						<CardBody className='p-3 d-flex flex-column justify-content-between'>
							{hasSavedBank && !editingBank && savedBank ? (
								<div className='d-flex flex-column gap-3 flex-grow-1'>
									{/* Sleek Saved Bank Card Visual */}
									<div className='s88-saved-bank-visual'>
										<div className='d-flex align-items-center justify-content-between gap-2 mb-3'>
											<span className='s88-saved-bank-name'>
												{savedBank.bank_name}
											</span>
											<span className='s88-saved-bank-ok'>
												<Icon icon='CheckCircle' size='sm' />
												<span>Mặc định</span>
											</span>
										</div>
										<div className='d-flex align-items-center justify-content-between gap-2 mb-2'>
											<div className='s88-saved-bank-no s88-num'>
												{formatBankCardNo(savedBank.bank_account_no)}
											</div>
											<button
												type='button'
												className='s88-copy-chip'
												onClick={async () => {
													await copyTextToClipboard(
														savedBank.bank_account_no,
													);
													showNotification(
														'Đã sao chép STK',
														savedBank.bank_account_no,
														'info',
													);
												}}>
												<Icon icon='ContentCopy' size='sm' />
												<span>Copy</span>
											</button>
										</div>
										<div className='s88-saved-bank-owner'>
											{savedBank.bank_account_name}
										</div>
									</div>

									<div className='d-flex align-items-center justify-content-between gap-2 mt-auto pt-2 border-top'>
										<span className='small text-muted'>
											Sẵn sàng rút nhanh về STK này
										</span>
										<Button
											size='sm'
											color='primary'
											isLight
											icon='Payments'
											onClick={() => {
												setWdBankName(savedBank.bank_name);
												setWdAccountNo(savedBank.bank_account_no);
												setWdAccountName(savedBank.bank_account_name);
												setPayoutMode('bank');
											}}>
											Dùng để rút ngay
										</Button>
									</div>
								</div>
							) : (
								<form
									onSubmit={handleSaveBankInfo}
									className='d-flex flex-column gap-2 flex-grow-1'>
									<div>
										<label htmlFor='sb-bank' className='s88-field-lbl'>
											Ngân hàng
										</label>
										<Input
											id='sb-bank'
											list={POPULAR_BANKS}
											className='s88-clean-input'
											placeholder='Chọn hoặc gõ: Vietcombank, MB Bank...'
											value={bankDraftName}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setBankDraftName(e.target.value)
											}
											required
										/>
									</div>
									<div>
										<label htmlFor='sb-no' className='s88-field-lbl'>
											Số tài khoản
										</label>
										<Input
											id='sb-no'
											className='font-monospace s88-clean-input'
											placeholder='VD: 1013398629'
											value={bankDraftNo}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setBankDraftNo(e.target.value)
											}
											required
										/>
									</div>
									<div>
										<label htmlFor='sb-owner' className='s88-field-lbl'>
											Chủ tài khoản (không dấu)
										</label>
										<Input
											id='sb-owner'
											className='text-uppercase s88-clean-input'
											placeholder='VD: NGUYEN VAN A'
											value={bankDraftOwner}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setBankDraftOwner(e.target.value)
											}
											required
										/>
									</div>
									<div className='d-flex gap-2 mt-auto pt-2'>
										<Button
											type='submit'
											color='primary'
											icon='Save'
											className='flex-grow-1 fw-bold'
											isDisable={savingBank}>
											{savingBank && <Spinner isSmall inButton isGrow />}
											Lưu thông tin STK
										</Button>
										{hasSavedBank && (
											<Button
												color='light'
												className='border'
												onClick={() => setEditingBank(false)}>
												Hủy
											</Button>
										)}
									</div>
								</form>
							)}
						</CardBody>
					</Card>
				</div>
			</div>

			{/* Withdrawal & Conversion History */}
			<Card className='border-0 shadow-sm mb-0'>
				<CardHeader borderSize={1}>
					<div className='d-flex align-items-center gap-3'>
						<span className='s88-ico-sq-38 is-cyan'>
							<Icon icon='History' />
						</span>
						<div className='fw-bold fs-6'>
							Lịch sử rút &amp; quy đổi ({affiliate?.withdrawals?.length || 0})
						</div>
					</div>
				</CardHeader>
				<CardBody>
					<div className='table-responsive s88-orders-table-wrap'>
						<table className='table table-modern table-hover align-middle mb-0 s88-ord-table'>
							<colgroup>
								<col style={{ width: 132 }} />
								<col />
								<col style={{ width: 132 }} />
								<col style={{ width: 165 }} />
								<col style={{ width: 142 }} />
								<col style={{ width: 102 }} />
							</colgroup>
							<thead>
								<tr>
									<th>Mã GD</th>
									<th>Hình thức</th>
									<th>Trừ hoa hồng</th>
									<th>Thực nhận</th>
									<th>Trạng thái</th>
									<th>Thời gian</th>
								</tr>
							</thead>
							<tbody>
								{!affiliate?.withdrawals || affiliate.withdrawals.length === 0 ? (
									<tr>
										<td colSpan={6} className='text-center py-4 text-muted small'>
											Chưa có giao dịch rút tiền hoặc quy đổi nào.
										</td>
									</tr>
								) : (
									affiliate.withdrawals.map((w) => {
										const dtParts = formatDateTime(w.created_at).split(' ');
										return (
											<tr key={w.id} className='s88-order-row'>
												<td className='text-nowrap'>
													<code
														className='small fw-bold d-block text-truncate'
														title={w.code}>
														{w.code}
													</code>
												</td>
												<td className='s88-ord-service-cell small'>
													{w.type === 'wallet_transfer' ? (
														<span className='fw-semibold text-primary'>
															Quy đổi về Tài khoản chính
														</span>
													) : (
														<>
															<div
																className='fw-semibold text-truncate'
																title={`Rút về ${w.bank_name}`}>
																Rút về {w.bank_name}
															</div>
															<div className='text-muted font-monospace text-truncate'>
																{w.bank_account_no}
															</div>
														</>
													)}
												</td>
												<td className='small fw-semibold s88-num text-nowrap'>
													-{formatVnd(w.gross_amount)}
												</td>
												<td className='text-nowrap'>
													<div className='fw-bold text-success s88-num s88-ord-amt'>
														+{formatVnd(w.net_amount)}
													</div>
													{w.bonus_amount > 0 && (
														<div
															className='text-success s88-num'
															style={{ fontSize: '0.72rem' }}>
															+{formatVnd(w.bonus_amount)} thưởng
														</div>
													)}
													{w.fee_amount > 0 && (
														<div
															className='text-muted s88-num'
															style={{ fontSize: '0.72rem' }}>
															Phí {w.fee_percent}%
														</div>
													)}
												</td>
												<td className='text-nowrap'>
													<span
														className={`s88-ord-status-pill is-${
															w.status === 'approved'
																? 'success'
																: w.status === 'rejected'
																? 'danger'
																: 'warning'
														}`}>
														<span className='s88-ord-status-dot' />
														<span>
															{w.status === 'approved'
																? w.type === 'wallet_transfer'
																	? 'Đã cộng TK chính'
																	: 'Đã chuyển khoản'
																: w.status === 'rejected'
																? 'Đã hoàn HH'
																: 'Đang đối soát'}
														</span>
													</span>
												</td>
												<td className='text-nowrap'>
													<div
														className='fw-medium text-body s88-num'
														style={{ fontSize: '0.79rem' }}>
														{dtParts[0] || ''}
													</div>
													<div
														className='text-muted s88-num'
														style={{ fontSize: '0.72rem' }}>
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
				</CardBody>
			</Card>
		</>
	);
};

export default AffiliatePayoutPanel;
