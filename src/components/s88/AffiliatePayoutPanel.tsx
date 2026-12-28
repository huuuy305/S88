import React, { useCallback, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import classNames from 'classnames';
import Card, {
	CardBody,
	CardHeader,
	CardLabel,
	CardSubTitle,
	CardTitle,
} from '../bootstrap/Card';
import Icon from '../icon/Icon';
import Input from '../bootstrap/forms/Input';
import Spinner from '../bootstrap/Spinner';
import showNotification from '../extras/showNotification';
import AuthContext from '../../contexts/authContext';
import {
	apiRequest,
	formatDateTime,
	formatVnd,
	IAffiliateSummary,
	ISmmUser,
} from '../../services/api';

interface IAffiliatePayoutPanelProps {
	initialMode?: 'wallet' | 'bank';
	onBalanceUpdated?: () => Promise<void> | void;
}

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

	const wdFeeAmount = Math.round((Math.max(0, wdAmount) * wdCfg.fee_percent) / 100);
	const wdNetAmount = Math.max(0, Math.max(0, wdAmount) - wdFeeAmount);
	const trBonusAmount = Math.round(
		(Math.max(0, transferAmount) * wdCfg.wallet_bonus_percent) / 100,
	);
	const trNetAmount = Math.max(0, transferAmount) + trBonusAmount;
	const hasPendingWd = Boolean(affiliate?.has_pending_withdraw);

	const canTransferWallet =
		affBalance >= wdCfg.wallet_transfer_min &&
		transferAmount >= wdCfg.wallet_transfer_min &&
		transferAmount <= affBalance;

	const canWithdrawBank =
		Boolean(wdCfg.enabled) &&
		activeRefs >= wdCfg.min_f1 &&
		affBalance >= wdCfg.min_amount &&
		wdAmount >= wdCfg.min_amount &&
		wdAmount <= affBalance &&
		!hasPendingWd;

	const handleTransferToWallet = async (e: React.FormEvent) => {
		e.preventDefault();
		setTransferring(true);
		try {
			const res = await apiRequest<{ user: ISmmUser; message: string }>(
				'/api/marketing/affiliate/transfer-to-wallet',
				{ method: 'POST', body: { amount: transferAmount } },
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
			<div className='row g-4 mb-4'>
				{/* Left: Luxury Partner Commission Balance Overview Card */}
				<div className='col-lg-5'>
					<div className='s88-aff-payout-overview h-100 d-flex flex-column'>
						<div className='d-flex align-items-center justify-content-between gap-2 mb-2'>
							<span className='s88-aff-vault-lbl mb-0'>HOA HỒNG KHẢ DỤNG</span>
							<span className='s88-aff-chip-badge'>
								LV.{affiliate?.current_level?.level || 1} ·{' '}
								{affiliate?.current_level?.percent || 5}%
							</span>
						</div>
						<div className='s88-aff-vault-bal s88-num mb-3'>
							{formatVnd(affBalance)}
						</div>

						<div className='s88-aff-wallet-stats mb-3'>
							<div className='s88-aff-vault-stat'>
								<span className='s88-aff-vault-stat-lbl'>Số dư chính</span>
								<span className='s88-aff-vault-stat-val s88-num'>
									{formatVnd(currentUser?.balance || 0)}
								</span>
							</div>
							<div className='s88-aff-vault-stat'>
								<span className='s88-aff-vault-stat-lbl'>F1 đã nạp</span>
								<span className='s88-aff-vault-stat-val s88-num'>
									{activeRefs}/{affiliate?.referred_count || 0}
								</span>
							</div>
							<div className='s88-aff-vault-stat'>
								<span className='s88-aff-vault-stat-lbl'>Tổng đã nhận</span>
								<span className='s88-aff-vault-stat-val is-gold s88-num'>
									{formatVnd(affiliate?.total_earned || 0)}
								</span>
							</div>
						</div>

						<div className='s88-payout-rules-list mt-auto'>
							<div className='s88-payout-rule-item'>
								<Icon icon='Bolt' size='sm' color='success' />
								<span>
									Quy đổi Tài khoản chính từ{' '}
									<strong>{formatVnd(wdCfg.wallet_transfer_min)}</strong> - phí{' '}
									<strong>0%</strong>, thưởng{' '}
									<strong>+{wdCfg.wallet_bonus_percent}%</strong>
								</span>
							</div>
							<div className='s88-payout-rule-item'>
								<Icon icon='AccountBalance' size='sm' color='warning' />
								<span>
									Rút ngân hàng từ <strong>{formatVnd(wdCfg.min_amount)}</strong>{' '}
									- phí <strong>{wdCfg.fee_percent}%</strong>, yêu cầu ≥{' '}
									<strong>{wdCfg.min_f1} F1</strong> nạp
								</span>
							</div>
							<div className='s88-payout-rule-item'>
								<Icon icon='TrendingUp' size='sm' color='info' />
								<span>
									Tổng nạp F1: <strong>{formatVnd(totalF1Dep)}</strong>
								</span>
							</div>
						</div>

						<button
							type='button'
							className='s88-payout-partner-link mt-3'
							onClick={() => navigate('/tools')}>
							<Icon icon='Share' size='sm' />
							<span>Xem link giới thiệu &amp; lộ trình cấp bậc</span>
							<Icon icon='ArrowForward' size='sm' />
						</button>
					</div>
				</div>

				{/* Right: Streamlined Payout Action Form */}
				<div className='col-lg-7'>
					<div className='s88-vault-hub is-elevated h-100 d-flex flex-column'>
						<div className='s88-vault-hub-head'>
							<div className='d-flex align-items-center gap-2'>
								<div className='s88-hub-icon-chip is-gold'>
									<Icon icon='Payments' size='2x' />
								</div>
								<h6 className='fw-bold mb-0'>Quy đổi &amp; Rút hoa hồng</h6>
							</div>
							<div className='s88-pill-switch'>
								<button
									type='button'
									className={classNames('s88-pill-switch-btn', {
										'is-active': payoutMode === 'wallet',
									})}
									onClick={() => setPayoutMode('wallet')}>
									Tài khoản chính (+{wdCfg.wallet_bonus_percent}%)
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
									<span className='s88-perk-callout-ico'>
										<Icon icon='Bolt' size='sm' />
									</span>
									<span>
										Phí <strong>0%</strong> · Tặng thêm{' '}
										<strong>+{wdCfg.wallet_bonus_percent}%</strong> · Cộng vào
										Tài khoản chính trong 1 giây
									</span>
								</div>

								<div className='mb-3'>
									<div className='d-flex justify-content-between align-items-center mb-1'>
										<label htmlFor='dep-tr-amt' className='small fw-bold mb-0'>
											Số tiền quy đổi
										</label>
										{affBalance >= wdCfg.wallet_transfer_min && (
											<div className='d-flex gap-1'>
												{(() => {
													const halfVal = Math.max(
														wdCfg.wallet_transfer_min,
														Math.floor((affBalance * 0.5) / 1000) *
															1000,
													);
													const opts = [
														{
															lbl: '10K',
															val: wdCfg.wallet_transfer_min,
														},
														...(halfVal > wdCfg.wallet_transfer_min &&
														halfVal < affBalance
															? [{ lbl: '50%', val: halfVal }]
															: []),
														...(affBalance > wdCfg.wallet_transfer_min
															? [{ lbl: 'Tối đa', val: affBalance }]
															: []),
													];
													return opts.map((q) => (
														<button
															key={q.lbl}
															type='button'
															className={classNames(
																's88-vault-preset',
																{
																	'is-active':
																		transferAmount === q.val,
																},
															)}
															onClick={() =>
																setTransferAmount(q.val)
															}>
															{q.lbl}
														</button>
													));
												})()}
											</div>
										)}
									</div>
									<Input
										id='dep-tr-amt'
										type='number'
										className='s88-vault-input'
										min={wdCfg.wallet_transfer_min}
										step={1000}
										value={transferAmount}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setTransferAmount(Number(e.target.value))
										}
										required
									/>
								</div>

								<div className='s88-vault-receipt-lux mt-auto mb-3'>
									<div className='s88-vault-receipt-row'>
										<span>Số tiền quy đổi</span>
										<span className='fw-semibold text-body s88-num'>
											{formatVnd(Math.max(0, transferAmount))}
										</span>
									</div>
									<div className='s88-vault-receipt-row'>
										<span>
											Thưởng cộng thêm (+{wdCfg.wallet_bonus_percent}%)
										</span>
										<span className='fw-bold text-success s88-num'>
											+{formatVnd(trBonusAmount)}
										</span>
									</div>
									<div className='s88-vault-receipt-total'>
										<span>Thực nhận Tài khoản chính</span>
										<strong className='s88-accent-text s88-num'>
											{formatVnd(trNetAmount)}
										</strong>
									</div>
								</div>

								<button
									type='submit'
									disabled={transferring || !canTransferWallet}
									className='s88-vault-btn is-gold-lux w-100'>
									{transferring && <Spinner isSmall inButton isGrow />}
									<span>Quy đổi về Tài khoản chính</span>
									<Icon icon='ArrowForward' size='sm' />
								</button>
								{affBalance < wdCfg.wallet_transfer_min && (
									<div className='s88-vault-hint mt-2'>
										Tối thiểu {formatVnd(wdCfg.wallet_transfer_min)} để quy đổi
										số dư.
									</div>
								)}
							</form>
						) : (
							<form
								onSubmit={handleSubmitWithdraw}
								className='s88-vault-pane flex-grow-1'>
								<div className='s88-perk-callout is-neutral mb-2'>
									<span className='s88-perk-callout-ico is-neutral'>
										<Icon icon='AccountBalance' size='sm' />
									</span>
									<span>
										Từ <strong>{formatVnd(wdCfg.min_amount)}</strong> · Phí{' '}
										<strong>{wdCfg.fee_percent}%</strong> · Xử lý 15p - 2h
									</span>
								</div>
								<div className='d-flex flex-wrap gap-2 mb-3'>
									<span
										className={classNames(
											's88-req-pill',
											affBalance >= wdCfg.min_amount ? 'is-ok' : 'is-wait',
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
											{activeRefs}/{wdCfg.min_f1} F1 nạp
										</span>
									</span>
									<span
										className={classNames(
											's88-req-pill',
											!hasPendingWd ? 'is-ok' : 'is-wait',
										)}>
										<Icon
											icon={!hasPendingWd ? 'CheckCircle' : 'ErrorOutline'}
											size='sm'
										/>
										<span>
											{hasPendingWd ? 'Đang có lệnh chờ' : 'Không lệnh chờ'}
										</span>
									</span>
								</div>

								<div className='row g-2 mb-3'>
									<div className='col-sm-6'>
										<div className='d-flex justify-content-between align-items-center mb-1'>
											<label
												htmlFor='dep-wd-amt'
												className='small fw-bold mb-0'>
												Số tiền
											</label>
											{affBalance >= wdCfg.min_amount && (
												<div className='d-flex gap-1'>
													{(() => {
														const halfVal = Math.max(
															wdCfg.min_amount,
															Math.floor((affBalance * 0.5) / 10000) *
																10000,
														);
														const opts = [
															{ lbl: '100K', val: wdCfg.min_amount },
															...(halfVal > wdCfg.min_amount &&
															halfVal < affBalance
																? [{ lbl: '50%', val: halfVal }]
																: []),
															...(affBalance > wdCfg.min_amount
																? [
																		{
																			lbl: 'Tối đa',
																			val: affBalance,
																		},
																  ]
																: []),
														];
														return opts.map((q) => (
															<button
																key={q.lbl}
																type='button'
																className={classNames(
																	's88-vault-preset',
																	{
																		'is-active':
																			wdAmount === q.val,
																	},
																)}
																onClick={() => setWdAmount(q.val)}>
																{q.lbl}
															</button>
														));
													})()}
												</div>
											)}
										</div>
										<Input
											id='dep-wd-amt'
											type='number'
											className='s88-vault-input'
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
										<label
											htmlFor='dep-wd-bank'
											className='small fw-bold mb-1 d-block'>
											Ngân hàng
										</label>
										<Input
											id='dep-wd-bank'
											className='s88-vault-input'
											placeholder='MB Bank, VCB...'
											value={wdBankName}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setWdBankName(e.target.value)
											}
											required
										/>
									</div>
									<div className='col-sm-6'>
										<label
											htmlFor='dep-wd-no'
											className='small fw-bold mb-1 d-block'>
											Số tài khoản
										</label>
										<Input
											id='dep-wd-no'
											className='s88-vault-input font-monospace'
											placeholder='Số tài khoản'
											value={wdAccountNo}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setWdAccountNo(e.target.value)
											}
											required
										/>
									</div>
									<div className='col-sm-6'>
										<label
											htmlFor='dep-wd-name'
											className='small fw-bold mb-1 d-block'>
											Chủ tài khoản
										</label>
										<Input
											id='dep-wd-name'
											className='s88-vault-input text-uppercase'
											placeholder='NGUYEN VAN A'
											value={wdAccountName}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setWdAccountName(e.target.value)
											}
											required
										/>
									</div>
									<div className='col-12'>
										<Input
											id='dep-wd-note'
											className='s88-vault-input is-note'
											placeholder='Ghi chú (tùy chọn) - Hệ thống tự lưu STK cho lần sau'
											value={wdNote}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setWdNote(e.target.value)
											}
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
										<span>Phí đối soát ({wdCfg.fee_percent}%)</span>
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
									{withdrawing && <Spinner isSmall inButton isGrow />}
									<Icon icon='Payments' size='sm' />
									<span>Gửi yêu cầu rút ({formatVnd(wdNetAmount)})</span>
								</button>
								<div className='s88-vault-hint mt-2'>
									{!wdCfg.enabled
										? 'Cổng rút tạm đóng - hãy quy đổi về Tài khoản chính.'
										: hasPendingWd
										? 'Bạn đang có 1 lệnh rút chờ đối soát.'
										: activeRefs < wdCfg.min_f1
										? `Cần thêm ${wdCfg.min_f1 - activeRefs} F1 đã nạp.`
										: affBalance < wdCfg.min_amount
										? `Cần tối thiểu ${formatVnd(wdCfg.min_amount)} để rút.`
										: `F1 giao dịch thật (chi tiêu ≥ ${
												wdCfg.f1_min_spend_ratio_percent || 20
										  }% tổng nạp, không trùng IP).`}
								</div>
							</form>
						)}
					</div>
				</div>
			</div>

			{/* Withdrawal & Conversion History */}
			<Card className='border-0 shadow-sm mb-0'>
				<CardHeader borderSize={1}>
					<CardLabel icon='History' iconColor='info'>
						<CardTitle>Lịch sử rút &amp; quy đổi hoa hồng</CardTitle>
						<CardSubTitle>
							Theo dõi tiến độ đối soát lệnh rút ngân hàng và quy đổi về Tài khoản
							chính
						</CardSubTitle>
					</CardLabel>
				</CardHeader>
				<CardBody>
					<div className='table-responsive'>
						<table className='table table-modern table-hover align-middle mb-0'>
							<thead>
								<tr>
									<th>Mã GD</th>
									<th>Hình thức</th>
									<th>Trừ Hoa hồng</th>
									<th>Thực nhận</th>
									<th>Trạng thái</th>
									<th>Thời gian</th>
								</tr>
							</thead>
							<tbody>
								{!affiliate?.withdrawals || affiliate.withdrawals.length === 0 ? (
									<tr>
										<td colSpan={6} className='text-center py-4 text-muted small'>
											Chưa có giao dịch rút tiền hoặc quy đổi số dư nào.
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
														Quy đổi về Tài khoản chính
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
														+{formatVnd(w.bonus_amount)}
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
															: w.status === 'rejected'
															? 'danger'
															: 'warning'
													} text-${
														w.status === 'approved'
															? 'success'
															: w.status === 'rejected'
															? 'danger'
															: 'warning'
													}`}>
													{w.status === 'approved'
														? w.type === 'wallet_transfer'
															? 'Đã cộng TK chính'
															: 'Đã chuyển khoản'
														: w.status === 'rejected'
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
					</div>
				</CardBody>
			</Card>
		</>
	);
};

export default AffiliatePayoutPanel;
