import React, { useCallback, useContext, useEffect, useState } from 'react';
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
	buildVietQrUrl,
	copyTextToClipboard,
	formatDateTime,
	formatVnd,
	IDeposit,
	ISmmUser,
	ITransaction,
} from '../../services/api';

interface IBankInfo {
	bank_id: string;
	bank_name: string;
	bank_account_no: string;
	bank_account_name: string;
	transfer_code: string;
	bonus_percent: number;
	min_amount: number;
	deposit_notice?: string;
	provider_mode: 'demo' | 'live';
	webhook_enabled?: boolean;
	webhook_provider?: string;
}

const PRESET_AMOUNTS = [50000, 100000, 200000, 500000, 1000000, 2000000];

const DepositPage = () => {
	const { currentUser, setCurrentUser } = useContext(AuthContext);
	const { darkModeStatus } = useDarkMode();

	const [bank, setBank] = useState<IBankInfo | null>(null);
	const [deposits, setDeposits] = useState<IDeposit[]>([]);
	const [transactions, setTransactions] = useState<ITransaction[]>([]);
	const [loading, setLoading] = useState<boolean>(true);
	const [submitting, setSubmitting] = useState<boolean>(false);

	const [amount, setAmount] = useState<number>(100000);
	const [note, setNote] = useState<string>('');
	const [giftcode, setGiftcode] = useState<string>('');
	const [redeemingGift, setRedeemingGift] = useState<boolean>(false);
	const [activeTab, setActiveTab] = useState<'deposits' | 'transactions'>('deposits');

	const loadData = useCallback(async () => {
		try {
			const [sumRes, depRes, txRes] = await Promise.all([
				apiRequest<{ bank: IBankInfo; user: ISmmUser }>('/api/wallet/summary'),
				apiRequest<{ deposits: IDeposit[] }>('/api/wallet/deposits'),
				apiRequest<{ transactions: ITransaction[] }>('/api/wallet/transactions'),
			]);
			setBank(sumRes.bank);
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

	const qrUrl = bank
		? buildVietQrUrl(
				bank.bank_id,
				bank.bank_account_no,
				bank.bank_account_name,
				amount,
				bank.transfer_code,
		  )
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

	const handleSubmitDeposit = async (demoInstant: boolean) => {
		if (!amount || amount < (bank?.min_amount || 20000)) {
			showNotification(
				'Số tiền không hợp lệ',
				`Số tiền nạp tối thiểu là ${formatVnd(bank?.min_amount || 20000)}.`,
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
					body: { amount, note: note.trim(), demo_instant: demoInstant },
				},
			);
			if (res.user) setCurrentUser(res.user);
			showNotification('Yêu cầu nạp tiền', res.message, 'success');
			setNote('');
			await loadData();
		} catch (err: any) {
			showNotification('Lỗi tạo yêu cầu nạp', err.message, 'danger');
		} finally {
			setSubmitting(false);
		}
	};

	return (
		<PageWrapper title='Nạp tiền VietQR'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='QrCode2' size='2x' color='success' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Nạp tiền Ngân hàng qua VietQR</div>
						<div className='small text-muted'>
							Quét mã QR bằng ứng dụng ngân hàng bất kỳ — tự động điền sẵn số tiền &
							nội dung nạp
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<div className='px-3 py-2 rounded-pill bg-l10-primary text-primary fw-bold'>
						Số dư hiện tại: {formatVnd(currentUser?.balance)}
					</div>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				{loading ? (
					<div className='text-center py-5'>
						<Spinner color='primary' size='3rem' />
					</div>
				) : (
					<>
						<div className='row g-4 mb-4'>
							{/* VietQR Info & Amount */}
							<div className='col-lg-7'>
								<Card stretch className='border-0 shadow-sm mb-0'>
									<CardHeader borderSize={1}>
										<CardLabel icon='AccountBalance' iconColor='success'>
											<CardTitle>
												Thông tin chuyển khoản Ngân hàng (VietQR)
											</CardTitle>
											<CardSubTitle>
												Nạp tối thiểu {formatVnd(bank?.min_amount || 20000)}
												{bank && bank.bonus_percent > 0
													? ` • Đang khuyến mãi +${bank.bonus_percent}% giá trị nạp!`
													: ''}
											</CardSubTitle>
										</CardLabel>
										{bank?.webhook_enabled && (
											<span className='badge bg-l10-success text-success px-3 py-2'>
												<Icon icon='Bolt' size='sm' className='me-1' />
												Auto-Bank 24/7 (
												{(bank.webhook_provider || 'SePay').toUpperCase()})
											</span>
										)}
									</CardHeader>
									<CardBody>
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
												min={bank?.min_amount || 20000}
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
														color={amount === val ? 'success' : 'light'}
														isLight={amount !== val}
														onClick={() => setAmount(val)}>
														{formatVnd(val)}
													</Button>
												))}
											</div>
										</div>

										<div
											className={classNames('p-3 rounded-3 mb-4 border', {
												'bg-light': !darkModeStatus,
												'bg-dark border-secondary': darkModeStatus,
											})}>
											<div className='d-flex justify-content-between align-items-center flex-wrap gap-2 py-2 border-bottom'>
												<span className='text-muted small'>Ngân hàng:</span>
												<span className='fw-bold'>{bank?.bank_name}</span>
											</div>
											<div className='d-flex justify-content-between align-items-center flex-wrap gap-2 py-2 border-bottom'>
												<span className='text-muted small'>
													Số tài khoản:
												</span>
												<div className='d-flex align-items-center gap-2'>
													<span className='fw-bold fs-5 text-primary'>
														{bank?.bank_account_no}
													</span>
													<Button
														size='sm'
														color='primary'
														isLight
														icon='ContentCopy'
														onClick={() =>
															handleCopy(
																'Số tài khoản',
																bank?.bank_account_no || '',
															)
														}>
														Copy
													</Button>
												</div>
											</div>
											<div className='d-flex justify-content-between align-items-center flex-wrap gap-2 py-2 border-bottom'>
												<span className='text-muted small'>
													Chủ tài khoản:
												</span>
												<span className='fw-bold'>
													{bank?.bank_account_name}
												</span>
											</div>
											<div className='d-flex justify-content-between align-items-center flex-wrap gap-2 pt-2'>
												<span className='text-muted small'>
													Nội dung chuyển khoản (Bắt buộc):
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

										<div className='mb-3'>
											<label
												htmlFor='deposit-note'
												className='form-label small fw-semibold'>
												Ghi chú / Mã giao dịch ngân hàng (tùy chọn)
											</label>
											<Input
												id='deposit-note'
												placeholder='Ví dụ: Đã chuyển lúc 15:30 từ Vietcombank...'
												value={note}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setNote(e.target.value)}
											/>
										</div>

										<div className='d-flex flex-wrap gap-2'>
											<Button
												color='success'
												size='lg'
												icon='CheckCircle'
												className='flex-grow-1 fw-bold'
												isDisable={submitting}
												onClick={() => handleSubmitDeposit(false)}>
												{submitting && <Spinner isSmall inButton isGrow />}
												Tôi đã chuyển khoản ({formatVnd(amount)})
											</Button>
											{bank?.provider_mode === 'demo' && (
												<Button
													color='primary'
													isLight
													size='lg'
													icon='Bolt'
													isDisable={submitting}
													onClick={() => handleSubmitDeposit(true)}>
													Nạp thử tức thì (Demo)
												</Button>
											)}
										</div>
									</CardBody>
								</Card>
							</div>

							{/* Live VietQR Image */}
							<div className='col-lg-5'>
								<Card stretch className='border-0 shadow-sm mb-0'>
									<CardHeader borderSize={1}>
										<CardLabel icon='QrCodeScanner' iconColor='primary'>
											<CardTitle>Quét mã VietQR tự động</CardTitle>
										</CardLabel>
									</CardHeader>
									<CardBody className='text-center d-flex flex-column justify-content-between'>
										<div>
											<div className='p-3 bg-white rounded-3 d-inline-block shadow-sm border mb-3'>
												{qrUrl ? (
													<img
														src={qrUrl}
														alt='Mã QR chuyển khoản VietQR S88'
														style={{
															maxWidth: 260,
															width: '100%',
															height: 'auto',
														}}
													/>
												) : (
													<Spinner color='primary' />
												)}
											</div>
											<div className='small text-muted mb-3'>
												Mở App Ngân hàng → Chọn <strong>Quét QR</strong> →
												Kiểm tra đúng nội dung{' '}
												<strong className='text-danger'>
													{bank?.transfer_code}
												</strong>{' '}
												và số tiền{' '}
												<strong className='text-primary'>
													{formatVnd(amount)}
												</strong>
												.
											</div>
										</div>
										<div className='p-3 rounded-3 bg-l10-warning text-start small'>
											<div className='fw-bold mb-1'>Lưu ý nạp tiền:</div>
											<ul className='mb-0 ps-3'>
												{(bank?.deposit_notice
													? bank.deposit_notice
															.split('\n')
															.map((l) => l.trim())
															.filter(Boolean)
													: [
															'Nhập chính xác nội dung chuyển khoản để được cộng tiền nhanh nhất.',
															'Sau khi chuyển khoản, bấm nút xác nhận để Admin duyệt tức thì.',
															'Nếu quá 10 phút chưa thấy cộng tiền, gửi phiếu hỗ trợ kèm ảnh biên lai.',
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
																{d.note || '—'}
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
