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
	exportTableToExcel,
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

const maskBankNo = (raw: string): string => {
	const clean = String(raw || '').replace(/\s+/g, '');
	if (clean.length <= 6) return clean;
	return `${clean.slice(0, 4)} •••• ${clean.slice(-3)}`;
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
	const [showWdNote, setShowWdNote] = useState<boolean>(false);
	const [saveBankForNext, setSaveBankForNext] = useState<boolean>(true);
	const [clearingSavedBank, setClearingSavedBank] = useState<boolean>(false);
	const [withdrawing, setWithdrawing] = useState<boolean>(false);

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

	const handleClearSavedBank = async () => {
		setClearingSavedBank(true);
		try {
			await apiRequest('/api/marketing/affiliate/saved-bank', { method: 'DELETE' });
			setAffiliate((prev) =>
				prev
					? {
							...prev,
							saved_bank: {
								bank_name: '',
								bank_account_no: '',
								bank_account_name: '',
							},
					  }
					: prev,
			);
			setWdBankName('');
			setWdAccountNo('');
			setWdAccountName('');
			showNotification('Đã xóa STK đã lưu', 'Bạn có thể nhập tài khoản ngân hàng mới.', 'info');
		} catch (err: any) {
			showNotification('Không thể xóa STK đã lưu', err.message, 'danger');
		} finally {
			setClearingSavedBank(false);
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
						bank_account_name: wdAccountName.trim().toUpperCase(),
						note: wdNote.trim(),
						save_bank: saveBankForNext,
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

	const handleExportWithdrawalsExcel = () => {
		const list = affiliate?.withdrawals || [];
		if (list.length === 0) {
			showNotification('Chưa có dữ liệu', 'Chưa có giao dịch rút/quy đổi để xuất.', 'info');
			return;
		}
		const dateStr = new Date().toISOString().slice(0, 10);
		exportTableToExcel(
			`s88-rut-quy-doi-hoa-hong-${dateStr}.xlsx`,
			'Rut quy doi hoa hong',
			[
				{ header: 'Mã GD', type: 'text', width: 18 },
				{ header: 'Hình thức', type: 'text', width: 24 },
				{ header: 'Ngân hàng / STK', type: 'text', width: 28 },
				{ header: 'Trừ hoa hồng (VNĐ)', type: 'currency', width: 20, sum: true },
				{ header: 'Thực nhận (VNĐ)', type: 'currency', width: 20, sum: true },
				{ header: 'Phí / Thưởng', type: 'text', width: 18 },
				{ header: 'Trạng thái', type: 'status', width: 18 },
				{ header: 'Thời gian', type: 'text', width: 19 },
			],
			list.map((w) => [
				w.code,
				w.type === 'wallet_transfer' ? 'Quy đổi về TK chính' : 'Rút về Ngân hàng',
				w.type === 'wallet_transfer'
					? 'Tài khoản chính S88'
					: `${w.bank_name} • ${w.bank_account_no}`,
				Number(w.gross_amount || 0),
				Number(w.net_amount || 0),
				w.bonus_amount > 0
					? `+${formatVnd(w.bonus_amount)}`
					: w.fee_amount > 0
					? `Phí ${w.fee_percent}% (-${formatVnd(w.fee_amount)})`
					: '0 đ',
				w.status === 'approved'
					? w.type === 'wallet_transfer'
						? 'Đã cộng TK chính'
						: 'Đã chuyển khoản'
					: w.status === 'rejected'
					? 'Đã hoàn HH'
					: 'Đang đối soát',
				formatDateTime(w.created_at),
			]),
			'S88 SOCIAL MEDIA - LỊCH SỬ RÚT & QUY ĐỔI HOA HỒNG',
		);
		showNotification(
			'Đã xuất file Excel',
			`Đã tải xuống ${list.length} giao dịch rút & quy đổi.`,
			'success',
		);
	};

	if (loading) {
		return (
			<div className='text-center py-5'>
				<Spinner color='primary' size='3rem' />
			</div>
		);
	}

	const walletPresets = [
		{ val: wdCfg.wallet_transfer_min, lbl: formatVnd(wdCfg.wallet_transfer_min) },
		{ val: 50000, lbl: '50.000 đ' },
		{ val: 100000, lbl: '100.000 đ' },
		{ val: 200000, lbl: '200.000 đ' },
		{ val: 500000, lbl: '500.000 đ' },
		...(affBalance >= wdCfg.wallet_transfer_min ? [{ val: affBalance, lbl: 'Tối đa' }] : []),
	].filter((opt, idx, arr) => arr.findIndex((o) => o.val === opt.val) === idx);

	const bankPresets = [
		{ val: wdCfg.min_amount, lbl: formatVnd(wdCfg.min_amount) },
		{ val: 200000, lbl: '200.000 đ' },
		{ val: 500000, lbl: '500.000 đ' },
		{ val: 1000000, lbl: '1.000.000 đ' },
		...(affBalance >= wdCfg.min_amount ? [{ val: affBalance, lbl: 'Tối đa' }] : []),
	].filter((opt, idx, arr) => arr.findIndex((o) => o.val === opt.val) === idx);

	return (
		<>
			<div className='row g-4 mb-4 align-items-start'>
				{/* LEFT COLUMN (7/12): Natural-Height Action Form */}
				<div className='col-lg-7'>
					<Card className='s88-po-card w-100 border-0 mb-0'>
						<CardHeader borderSize={1}>
							<div className='d-flex align-items-center gap-3'>
								<span className='s88-ico-sq-40 is-gold'>
									<Icon icon='SwapHoriz' />
								</span>
								<div>
									<div className='fw-bold fs-6'>Quy đổi &amp; Rút hoa hồng</div>
									<div className='small text-muted'>
										{payoutMode === 'wallet'
											? `Phí 0% · Thưởng +${wdCfg.wallet_bonus_percent}% · Cộng ví ngay`
											: `Tối thiểu ${formatVnd(wdCfg.min_amount)} · Phí ${
													wdCfg.fee_percent
											  }% · Xử lý 15 phút - 2 giờ`}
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

						<CardBody className='p-4 d-flex flex-column gap-3'>
							{payoutMode === 'wallet' ? (
								<form
									onSubmit={handleTransferToWallet}
									className='d-flex flex-column gap-3'>
									<div className='d-flex flex-column gap-3'>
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
											{walletPresets.map((q) => (
												<button
													key={q.lbl}
													type='button'
													className={classNames('s88-amt-pill s88-num', {
														'is-active': transferAmount === q.val,
													})}
													onClick={() => setTransferAmount(q.val)}>
													{q.lbl}
												</button>
											))}
										</div>
									</div>

									<div className='s88-pay-sheet'>
										<div className='s88-pay-sheet-row'>
											<span className='s88-pay-sheet-lbl'>
												Số tiền quy đổi
											</span>
											<span className='fw-semibold text-body s88-num'>
												{formatVnd(safeTransferAmt)}
											</span>
										</div>
										{wdCfg.wallet_bonus_percent > 0 && (
											<div className='s88-pay-sheet-row'>
												<span className='s88-pay-sheet-lbl'>
													Thưởng cộng thêm (+{wdCfg.wallet_bonus_percent}
													%)
												</span>
												<span className='fw-bold text-success s88-num'>
													+{formatVnd(trBonusAmount)}
												</span>
											</div>
										)}
										<div className='s88-pay-sheet-row is-total'>
											<span className='fw-bold text-body'>
												Thực nhận Tài khoản chính
											</span>
											<strong className='fs-5 text-primary s88-num'>
												{formatVnd(trNetAmount)}
											</strong>
										</div>
									</div>
									</div>

									<div className='pt-1'>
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
												Quy đổi về TK chính ({formatVnd(trNetAmount)})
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
									className='d-flex flex-column gap-3'>
									<div className='d-flex flex-column gap-3'>
									{/* Compact Live Eligibility Pills */}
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
										{hasPendingWd && (
											<span className='s88-req-pill is-wait'>
												<Icon icon='Schedule' size='sm' />
												<span>Đang có lệnh chờ duyệt</span>
											</span>
										)}
									</div>

									{/* Amount + Full Value Presets */}
									<div>
										<div className='d-flex justify-content-between align-items-center mb-2'>
											<label
												htmlFor='dep-wd-amt'
												className='s88-field-lbl mb-0'>
												Số tiền rút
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
										<div className='d-flex flex-wrap gap-2 mt-2'>
											{bankPresets.map((q) => (
												<button
													key={q.lbl}
													type='button'
													className={classNames('s88-amt-pill s88-num', {
														'is-active': wdAmount === q.val,
													})}
													onClick={() => setWdAmount(q.val)}>
													{q.lbl}
												</button>
											))}
										</div>
									</div>

									{/* Subtle Inline Auto-Fill Chip If User Previously Saved Bank */}
									{hasSavedBank && savedBank && (
										<div className='s88-saved-inline-bar'>
											<div className='d-flex align-items-center gap-2 min-w-0'>
												<Icon
													icon='CheckCircle'
													size='sm'
													color='success'
												/>
												<span className='text-truncate'>
													STK đã lưu:{' '}
													<strong>{savedBank.bank_name}</strong> ·{' '}
													<span className='s88-num'>
														{maskBankNo(savedBank.bank_account_no)}
													</span>
												</span>
											</div>
											<div className='d-flex align-items-center gap-2 flex-shrink-0'>
												<button
													type='button'
													className='s88-text-toggle-btn'
													onClick={() => {
														setWdBankName(savedBank.bank_name);
														setWdAccountNo(savedBank.bank_account_no);
														setWdAccountName(
															savedBank.bank_account_name,
														);
													}}>
													Điền lại
												</button>
												<span className='text-muted opacity-50'>·</span>
												<button
													type='button'
													className='s88-text-toggle-btn text-danger'
													disabled={clearingSavedBank}
													onClick={handleClearSavedBank}>
													Xóa đã lưu
												</button>
											</div>
										</div>
									)}

									{/* Spacious 2-Row Bank Info Grid */}
									<div className='row g-3'>
										<div className='col-sm-6'>
											<label htmlFor='dep-wd-bank' className='s88-field-lbl'>
												Ngân hàng nhận
											</label>
											<Input
												id='dep-wd-bank'
												list={POPULAR_BANKS}
												className='s88-clean-input'
												placeholder='Vietcombank, MB...'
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
										<div className='col-12'>
											<label htmlFor='dep-wd-name' className='s88-field-lbl'>
												Chủ tài khoản (In hoa không dấu)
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
									</div>

									{/* Modern Inline Checkbox: Save Bank Details Only If User Opts In */}
									<div className='d-flex align-items-center justify-content-between flex-wrap gap-2'>
										<label className='s88-save-bank-check'>
											<input
												type='checkbox'
												checked={saveBankForNext}
												onChange={(e) =>
													setSaveBankForNext(e.target.checked)
												}
											/>
											<span>Lưu tài khoản này cho lần rút sau</span>
										</label>
										<button
											type='button'
											className='s88-text-toggle-btn'
											onClick={() => setShowWdNote((v) => !v)}>
											{showWdNote ? 'Ẩn ghi chú' : '+ Thêm ghi chú'}
										</button>
									</div>

									{showWdNote && (
										<Input
											id='dep-wd-note'
											className='s88-clean-input'
											placeholder='Ghi chú cho bộ phận kế toán (tùy chọn)...'
											value={wdNote}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setWdNote(e.target.value)
											}
										/>
									)}

									<div className='s88-pay-sheet'>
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
									</div>

									<div className='pt-1'>
										<button
											type='submit'
											disabled={withdrawing || !canWithdrawBank}
											className='s88-fintech-cta is-emerald w-100'>
											{withdrawing ? (
												<Spinner isSmall inButton isGrow />
											) : (
												<Icon icon='SwapHoriz' />
											)}
											<span>
												Gửi yêu cầu rút tiền ({formatVnd(wdNetAmount)})
											</span>
										</button>
										{!canWithdrawBank && (
											<div className='small text-muted text-center mt-2'>
												{!wdCfg.enabled
													? 'Cổng rút bank đang tạm bảo trì - hãy quy đổi về Tài khoản chính.'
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
				</div>

				{/* RIGHT COLUMN (5/12): Commission Card + Mode-Tailored Policy Card */}
				<div className='col-lg-5'>
					<div className='w-100 d-flex flex-column gap-3'>
					{/* Vietnamese Heritage Obsidian-Gold VIP Partner Card with Authentic Trống Đồng Đông Sơn */}
					<div className='s88-comm-card'>
						{/* Authentic Trống Đồng Ngọc Lũ Engraving (14-Ray Sun + V-Chevrons + Sawtooth + 8 5-Pointed Stars) */}
						<svg
							className='s88-comm-pattern'
							viewBox='0 0 420 250'
							fill='none'
							preserveAspectRatio='xMaxYMid slice'
							aria-hidden='true'>
							<defs>
								<radialGradient id='s88CommDrumFade' cx='82%' cy='46%' r='62%'>
									<stop offset='0%' stopColor='#ffffff' stopOpacity='0.95' />
									<stop offset='56%' stopColor='#ffffff' stopOpacity='0.65' />
									<stop offset='100%' stopColor='#000000' stopOpacity='0' />
								</radialGradient>
								<mask id='s88CommDrumMask'>
									<rect
										x='0'
										y='0'
										width='420'
										height='250'
										fill='url(#s88CommDrumFade)'
									/>
								</mask>
							</defs>

							{/* Fine Gold Silk Waves Along Bottom Edge */}
							<path
								d='M-15 206 C85 162, 185 232, 300 182 C360 156, 398 164, 442 138'
								stroke='rgba(246, 206, 120, 0.14)'
								strokeWidth='1'
							/>
							<path
								d='M-15 222 C92 178, 195 244, 310 196 C368 172, 405 178, 442 156'
								stroke='rgba(255, 255, 255, 0.08)'
								strokeWidth='0.85'
							/>

							{/* Authentic Trống Đồng Đông Sơn Medallion Centered on Right */}
							<g
								mask='url(#s88CommDrumMask)'
								stroke='#f6ce78'
								strokeLinecap='round'
								strokeLinejoin='round'>
								{/* Solar Boss */}
								<circle cx='348' cy='116' r='17' strokeWidth='1.15' opacity='0.44' />
								<circle cx='348' cy='116' r='9' strokeWidth='0.9' opacity='0.4' />
								<circle
									cx='348'
									cy='116'
									r='3.6'
									fill='#f6ce78'
									stroke='none'
									opacity='0.46'
								/>

								{/* 14-Ray Central Solar Star + Nested Inter-Ray V Chevrons */}
								{Array.from({ length: 14 }, (_, i) => {
									const step = 360 / 14;
									const a0 = ((i * step - step * 0.34) * Math.PI) / 180;
									const aT = (i * step * Math.PI) / 180;
									const a1 = ((i * step + step * 0.34) * Math.PI) / 180;
									const aM = ((i * step + step * 0.5) * Math.PI) / 180;
									const sp = (8.5 * Math.PI) / 180;
									const cx = 348;
									const cy = 116;
									const rIn = 19;
									const rOut = 52;
									const rA = 33;
									const rB = 45;
									return (
										<g key={`ray-${i}`}>
											<path
												d={`M${(cx + rIn * Math.cos(a0)).toFixed(1)} ${(
													cy +
													rIn * Math.sin(a0)
												).toFixed(1)}L${(cx + rOut * Math.cos(aT)).toFixed(
													1,
												)} ${(cy + rOut * Math.sin(aT)).toFixed(1)}L${(
													cx +
													rIn * Math.cos(a1)
												).toFixed(1)} ${(cy + rIn * Math.sin(a1)).toFixed(
													1,
												)}`}
												strokeWidth='1'
												opacity='0.38'
											/>
											<path
												d={`M${(cx + rB * Math.cos(aM - sp)).toFixed(1)} ${(
													cy +
													rB * Math.sin(aM - sp)
												).toFixed(1)}L${(cx + rA * Math.cos(aM)).toFixed(
													1,
												)} ${(cy + rA * Math.sin(aM)).toFixed(1)}L${(
													cx +
													rB * Math.cos(aM + sp)
												).toFixed(1)} ${(cy + rB * Math.sin(aM + sp)).toFixed(
													1,
												)}`}
												strokeWidth='0.75'
												opacity='0.28'
											/>
										</g>
									);
								})}

								{/* Sawtooth Band (Hoa văn răng lược) */}
								<circle cx='348' cy='116' r='56' strokeWidth='0.9' opacity='0.36' />
								{Array.from({ length: 32 }, (_, i) => {
									const step = 360 / 32;
									const al = ((i * step - step * 0.42) * Math.PI) / 180;
									const am = (i * step * Math.PI) / 180;
									const ar = ((i * step + step * 0.42) * Math.PI) / 180;
									const cx = 348;
									const cy = 116;
									return (
										<path
											key={`saw-${i}`}
											d={`M${(cx + 59 * Math.cos(al)).toFixed(1)} ${(
												cy +
												59 * Math.sin(al)
											).toFixed(1)}L${(cx + 68 * Math.cos(am)).toFixed(
												1,
											)} ${(cy + 68 * Math.sin(am)).toFixed(1)}L${(
												cx +
												59 * Math.cos(ar)
											).toFixed(1)} ${(cy + 59 * Math.sin(ar)).toFixed(1)}`}
											strokeWidth='0.72'
											opacity='0.28'
										/>
									);
								})}
								<circle cx='348' cy='116' r='72' strokeWidth='0.9' opacity='0.34' />

								{/* 8 Crisp 5-Pointed Vietnamese Stars Orbit Band */}
								{Array.from({ length: 8 }, (_, i) => {
									const deg = i * 45;
									const rad = (deg * Math.PI) / 180;
									const bx = (348 + 90 * Math.cos(rad)).toFixed(1);
									const by = (116 + 90 * Math.sin(rad)).toFixed(1);
									return (
										<path
											key={`st-${i}`}
											d='M0 -7.2 L2.1 -2.1 L7.4 -2.2 L3.1 1.2 L4.6 6.4 L0 3.3 L-4.6 6.4 L-3.1 1.2 L-7.4 -2.2 L-2.1 -2.1 Z'
											fill='#f6ce78'
											fillOpacity='0.28'
											stroke='#fde68a'
											strokeWidth='0.6'
											strokeOpacity='0.44'
											transform={`translate(${bx} ${by}) rotate(${deg + 90})`}
										/>
									);
								})}

								{/* Outer Tangent Circle-Dot Ring */}
								<circle cx='348' cy='116' r='108' strokeWidth='0.85' opacity='0.3' />
								<circle
									cx='348'
									cy='116'
									r='126'
									strokeWidth='0.8'
									strokeDasharray='3 6'
									opacity='0.24'
								/>
								{Array.from({ length: 20 }, (_, i) => {
									const ang = (i * 18 * Math.PI) / 180;
									const cx = (348 + 117 * Math.cos(ang)).toFixed(1);
									const cy = (116 + 117 * Math.sin(ang)).toFixed(1);
									return (
										<g key={`dot-${i}`} opacity='0.32'>
											<circle cx={cx} cy={cy} r='4.2' strokeWidth='0.75' />
											<circle
												cx={cx}
												cy={cy}
												r='1.2'
												fill='#fde68a'
												stroke='none'
											/>
										</g>
									);
								})}
							</g>
						</svg>

						<div className='s88-comm-card-head'>
							<div className='d-flex align-items-center gap-2'>
								<span className='s88-comm-logo-mark'>
									<img src='/assets/s88/s88-logo.png' alt='S88' />
								</span>
								<div className='lh-1'>
									<span className='s88-comm-brand d-block'>S88 PARTNER</span>
									<span className='s88-comm-brand-sub'>
										THẺ ĐỐI TÁC ĐẶC QUYỀN
									</span>
								</div>
								<span className='s88-comm-tier-pill ms-1'>
									LV.{affiliate?.current_level?.level || 1} ·{' '}
									{affiliate?.current_level?.percent || 5}%
								</span>
							</div>
							{/* Contactless Wave Icon */}
							<svg
								width='20'
								height='20'
								viewBox='0 0 24 24'
								fill='none'
								className='s88-comm-nfc'
								aria-hidden='true'>
								<path
									d='M8.5 14.5C9.7 13.3 9.7 10.7 8.5 9.5M12 16.5C14.2 14.3 14.2 9.7 12 7.5M15.5 18.5C18.8 15.2 18.8 8.8 15.5 5.5'
									stroke='currentColor'
									strokeWidth='1.75'
									strokeLinecap='round'
								/>
							</svg>
						</div>

						<div className='s88-comm-card-mid'>
							{/* Brushed-Gold ATM EMV Smart Chip */}
							<svg
								width='40'
								height='30'
								viewBox='0 0 40 30'
								fill='none'
								className='flex-shrink-0 s88-comm-chip'
								aria-hidden='true'>
								<rect
									x='0.75'
									y='0.75'
									width='38.5'
									height='28.5'
									rx='6'
									fill='url(#s88AtmChip)'
									stroke='rgba(255,249,219,0.58)'
									strokeWidth='0.95'
								/>
								<path
									d='M13.5 1V29M26.5 1V29M1 10H13.5M26.5 10H39M1 20H13.5M26.5 20H39M13.5 15H26.5'
									stroke='rgba(92,58,10,0.48)'
									strokeWidth='0.9'
								/>
								<defs>
									<linearGradient
										id='s88AtmChip'
										x1='0'
										y1='0'
										x2='40'
										y2='30'
										gradientUnits='userSpaceOnUse'>
										<stop stopColor='#fffbeb' />
										<stop offset='0.44' stopColor='#f5c451' />
										<stop offset='1' stopColor='#9a5d0c' />
									</linearGradient>
								</defs>
							</svg>

							<div className='min-w-0'>
								<span className='s88-comm-kicker'>HOA HỒNG KHẢ DỤNG</span>
								<div className='s88-comm-bal s88-num text-truncate'>
									{formatVnd(affBalance)}
								</div>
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
								<span>Phòng Đối Tác</span>
								<Icon icon='ArrowForward' size='sm' />
							</button>
						</div>
					</div>

					{/* Mode-Tailored Policy & Notes Card (Compact, Zero Hollow Gaps) */}
					<Card className='s88-po-rules-card border-0 mb-0'>
						<CardHeader borderSize={1} className='py-3 px-3 px-xl-4'>
							<div className='d-flex align-items-center justify-content-between gap-2 w-100'>
								<div className='fw-bold small'>
									{payoutMode === 'wallet'
										? 'Lưu ý quy đổi nhanh'
										: 'Điều kiện rút về Ngân hàng'}
								</div>
								<span className='badge bg-l10-success text-success fw-semibold'>
									{payoutMode === 'wallet' ? 'Cộng ví ngay' : 'Đối soát tự động'}
								</span>
							</div>
						</CardHeader>
						<CardBody className='p-3 p-xl-4 d-flex flex-column gap-3'>
							{payoutMode === 'wallet' ? (
								<>
									<div className='s88-payout-policy-list'>
										<div className='s88-payout-policy-item'>
											<span className='s88-ico-sq-38 is-emerald'>
												<Icon icon='Bolt' />
											</span>
											<div className='small lh-sm'>
												<div className='fw-bold text-body'>
													Tối thiểu &amp; Ưu đãi
												</div>
												<div className='text-muted'>
													Từ {formatVnd(wdCfg.wallet_transfer_min)} · Phí
													0% · Tặng thêm{' '}
													<strong>+{wdCfg.wallet_bonus_percent}%</strong>{' '}
													cộng trực tiếp vào số dư chính.
												</div>
											</div>
										</div>
										<div className='s88-payout-policy-item'>
											<span className='s88-ico-sq-38 is-cyan'>
												<Icon icon='ShoppingBag' />
											</span>
											<div className='small lh-sm'>
												<div className='fw-bold text-body'>
													Sử dụng linh hoạt
												</div>
												<div className='text-muted'>
													Dùng ngay cho toàn bộ Dịch vụ MXH, Kho Tài
													Nguyên &amp; Phần mềm AI trên S88.
												</div>
											</div>
										</div>
									</div>

									<div className='s88-po-tip-bar'>
										<span className='small'>
											Muốn rút tiền mặt về Ngân hàng?
										</span>
										<button
											type='button'
											className='s88-po-tip-btn'
											onClick={() => setPayoutMode('bank')}>
											Chuyển sang Rút ngân hàng →
										</button>
									</div>
								</>
							) : (
								<>
									<div className='s88-payout-policy-list'>
										<div className='s88-payout-policy-item'>
											<span className='s88-ico-sq-38 is-gold'>
												<Icon icon='AccountBalance' />
											</span>
											<div className='small lh-sm'>
												<div className='fw-bold text-body'>
													Hạn mức &amp; Phí
												</div>
												<div className='text-muted'>
													Từ {formatVnd(wdCfg.min_amount)} · Phí{' '}
													{wdCfg.fee_percent}% · Yêu cầu tối thiểu{' '}
													{wdCfg.min_f1} F1 đã nạp.
												</div>
											</div>
										</div>

										<div className='s88-payout-policy-item'>
											<span className='s88-ico-sq-38 is-crimson'>
												<Icon icon='FactCheck' />
											</span>
											<div className='small lh-sm'>
												<div className='fw-bold text-body'>
													Thông tin STK chính xác
												</div>
												<div className='text-muted'>
													Nhập đúng Ngân hàng, STK và Chủ tài khoản{' '}
													<strong>IN HOA KHÔNG DẤU</strong> để tránh hoàn
													lệnh.
												</div>
											</div>
										</div>

										<div className='s88-payout-policy-item'>
											<span className='s88-ico-sq-38 is-cyan'>
												<Icon icon='Verified' />
											</span>
											<div className='small lh-sm'>
												<div className='fw-bold text-body'>
													Đối soát &amp; Giải ngân
												</div>
												<div className='text-muted'>
													F1 chi tiêu ≥{' '}
													{wdCfg.f1_min_spend_ratio_percent || 20}% tiền
													nạp · Không trùng IP · Xử lý 15 phút - 2 giờ.
												</div>
											</div>
										</div>
									</div>

									<div className='s88-po-tip-bar'>
										<span className='small'>
											Quy đổi về TK chính miễn phí &amp; tặng thêm{' '}
											<strong>+{wdCfg.wallet_bonus_percent}%</strong>.
										</span>
										<button
											type='button'
											className='s88-po-tip-btn'
											onClick={() => setPayoutMode('wallet')}>
											Đổi sang TK chính →
										</button>
									</div>
								</>
							)}
						</CardBody>
					</Card>
					</div>
				</div>
			</div>

			{/* Withdrawal & Conversion History with Native .xlsx Excel Export */}
			<Card className='s88-po-card border-0 mb-0'>
				<CardHeader borderSize={1}>
					<div className='d-flex align-items-center gap-3'>
						<span className='s88-ico-sq-38 is-cyan'>
							<Icon icon='History' />
						</span>
						<div className='fw-bold fs-6'>
							Lịch sử rút &amp; quy đổi ({affiliate?.withdrawals?.length || 0})
						</div>
					</div>
					<Button
						size='sm'
						color='success'
						isLight
						icon='FileDownload'
						isDisable={!affiliate?.withdrawals || affiliate.withdrawals.length === 0}
						onClick={handleExportWithdrawalsExcel}>
						Xuất Excel
					</Button>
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
