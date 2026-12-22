import React, { useCallback, useContext, useEffect, useState } from 'react';
import Modal, { ModalBody, ModalFooter, ModalHeader, ModalTitle } from '../bootstrap/Modal';
import Button from '../bootstrap/Button';
import Icon from '../icon/Icon';
import Input from '../bootstrap/forms/Input';
import Spinner from '../bootstrap/Spinner';
import showNotification from '../extras/showNotification';
import AuthContext from '../../contexts/authContext';
import UserAvatar from './UserAvatar';
import {
	apiRequest,
	copyTextToClipboard,
	formatDateTime,
	formatNumber,
	formatVnd,
	getOrderStatusMeta,
	IDeposit,
	ISmmUser,
	ITransaction,
	IVoucher,
} from '../../services/api';

interface IUser360ProfileResponse {
	user: ISmmUser;
	referrer: { id: number; username: string; full_name: string } | null;
	stats: {
		order_count: number;
		active_orders: number;
		deposit_count: number;
		ticket_count: number;
		resource_order_count: number;
	};
	orders: {
		id: number;
		service_name: string;
		platform: string;
		link: string;
		quantity: number;
		charge: number;
		provider_cost: number;
		status: string;
		remains: number;
		provider_name: string;
		created_at: string;
	}[];
	deposits: IDeposit[];
	transactions: ITransaction[];
	tickets: {
		id: number;
		subject: string;
		category: string;
		order_id: number | null;
		status: string;
		created_at: string;
	}[];
	exclusive_vouchers: IVoucher[];
}

interface IAdminUser360ModalProps {
	userId: number | null;
	initialTab?: 'actions' | 'orders' | 'deposits' | 'ledger' | 'tickets';
	onClose: () => void;
	onMutated: () => void;
}

const REASON_PRESETS = [
	'Đền bù đơn hàng gặp sự cố',
	'Hoàn tiền chênh lệch lỗi dịch vụ',
	'Thưởng tri ân khách hàng thân thiết',
	'Điều chỉnh số dư theo đối soát',
];

export const AdminUser360Modal: React.FC<IAdminUser360ModalProps> = ({
	userId,
	initialTab = 'actions',
	onClose,
	onMutated,
}) => {
	const { isAdmin } = useContext(AuthContext);
	const [tab, setTab] = useState<'actions' | 'orders' | 'deposits' | 'ledger' | 'tickets'>(
		initialTab,
	);
	const [loading, setLoading] = useState<boolean>(false);
	const [profile, setProfile] = useState<IUser360ProfileResponse | null>(null);

	// Admin identity & 2FA recovery editor
	const [editFullName, setEditFullName] = useState<string>('');
	const [editEmail, setEditEmail] = useState<string>('');
	const [editPhone, setEditPhone] = useState<string>('');
	const [savingIdentity, setSavingIdentity] = useState<boolean>(false);
	const [disabling2fa, setDisabling2fa] = useState<boolean>(false);

	// Manual Balance Compensation form
	const [adjAmount, setAdjAmount] = useState<number>(20000);
	const [adjReason, setAdjReason] = useState<string>('Đền bù đơn hàng gặp sự cố');
	const [savingAdj, setSavingAdj] = useState<boolean>(false);

	// 1-Click Exclusive Giftcode / Voucher form
	const [giftType, setGiftType] = useState<'wallet_gift' | 'order_percent' | 'order_fixed'>(
		'wallet_gift',
	);
	const [giftValue, setGiftValue] = useState<number>(20000);
	const [giftCode, setGiftCode] = useState<string>('');
	const [giftExpiresDays, setGiftExpiresDays] = useState<number>(14);
	const [giftNote, setGiftNote] = useState<string>('Quà đền bù / tri ân độc quyền từ S88');
	const [giftSendEmail, setGiftSendEmail] = useState<boolean>(true);
	const [savingGift, setSavingGift] = useState<boolean>(false);
	const [lastGrantedCode, setLastGrantedCode] = useState<string>('');

	const loadProfile = useCallback(async (id: number) => {
		setLoading(true);
		try {
			const res = await apiRequest<IUser360ProfileResponse>(`/api/admin/users/${id}/profile`);
			setProfile(res);
			setEditFullName(res.user.full_name || '');
			setEditEmail(res.user.email || '');
			setEditPhone(res.user.phone || '');
		} catch (err: any) {
			showNotification('Lỗi tải hồ sơ thành viên', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		if (userId) {
			setTab(initialTab);
			setLastGrantedCode('');
			loadProfile(userId);
		} else {
			setProfile(null);
		}
	}, [userId, initialTab, loadProfile]);

	const handleBalanceAdjust = async (sign: 1 | -1) => {
		if (!userId || !adjAmount || adjAmount <= 0) return;
		setSavingAdj(true);
		try {
			const res = await apiRequest<{ message: string }>(
				`/api/admin/users/${userId}/adjust-balance`,
				{
					method: 'POST',
					body: {
						amount: Math.abs(adjAmount) * sign,
						reason: adjReason.trim() || 'Admin điều chỉnh số dư',
					},
				},
			);
			showNotification('Cập nhật số dư thành công', res.message, 'success');
			await loadProfile(userId);
			onMutated();
		} catch (err: any) {
			showNotification('Lỗi điều chỉnh số dư', err.message, 'danger');
		} finally {
			setSavingAdj(false);
		}
	};

	const handleGrantVoucher = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!userId) return;
		setSavingGift(true);
		try {
			const res = await apiRequest<{ voucher: IVoucher; message: string }>(
				`/api/admin/users/${userId}/grant-voucher`,
				{
					method: 'POST',
					body: {
						type: giftType,
						value: giftValue,
						code: giftCode.trim() || undefined,
						expires_days: giftExpiresDays,
						note: giftNote.trim(),
						send_email: giftSendEmail,
					},
				},
			);
			setLastGrantedCode(res.voucher.code);
			setGiftCode('');
			showNotification('Đã tạo mã độc quyền cho khách', res.message, 'success');
			await loadProfile(userId);
			onMutated();
		} catch (err: any) {
			showNotification('Lỗi tạo mã tặng riêng', err.message, 'danger');
		} finally {
			setSavingGift(false);
		}
	};

	const handleSaveIdentity = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!userId) return;
		setSavingIdentity(true);
		try {
			await apiRequest<{ user: ISmmUser }>(`/api/admin/users/${userId}`, {
				method: 'PATCH',
				body: {
					full_name: editFullName.trim(),
					email: editEmail.trim(),
					phone: editPhone.trim(),
				},
			});
			showNotification(
				'Đã cập nhật thông tin định danh',
				'Email, SĐT & họ tên thành viên đã được lưu lên hệ thống.',
				'success',
			);
			await loadProfile(userId);
			onMutated();
		} catch (err: any) {
			showNotification('Lỗi cập nhật thông tin', err.message, 'danger');
		} finally {
			setSavingIdentity(false);
		}
	};

	const handleAdminDisable2fa = async () => {
		if (!userId) return;
		setDisabling2fa(true);
		try {
			await apiRequest<{ user: ISmmUser }>(`/api/admin/users/${userId}`, {
				method: 'PATCH',
				body: { disable_2fa: true },
			});
			showNotification(
				'Đã tắt 2FA khẩn cấp',
				'Khách hàng hiện có thể đăng nhập lại bằng mật khẩu và thiết lập 2FA mới.',
				'warning',
			);
			await loadProfile(userId);
			onMutated();
		} catch (err: any) {
			showNotification('Lỗi tắt 2FA', err.message, 'danger');
		} finally {
			setDisabling2fa(false);
		}
	};

	const u = profile?.user;

	return (
		<Modal
			isOpen={Boolean(userId)}
			setIsOpen={(open) => {
				if (!open) onClose();
			}}
			size='xl'
			isCentered
			titleId='admin-user-360-modal'>
			<ModalHeader
				setIsOpen={(open) => {
					if (!open) onClose();
				}}>
				<ModalTitle id='admin-user-360-modal'>
					{u ? (
						<span className='d-flex align-items-center gap-2 flex-wrap'>
							<UserAvatar user={u} size={34} />
							<span>Hồ sơ 360° - @{u.username}</span>
							<span className={`badge bg-l10-${u.tier_color || 'primary'} text-dark`}>
								{u.tier_label}
							</span>
							{!u.is_active && <span className='badge bg-danger'>Đã khóa</span>}
							{u.totp_enabled && (
								<span className='badge bg-l10-success text-success'>2FA BẬT</span>
							)}
						</span>
					) : (
						'Hồ sơ chi tiết thành viên'
					)}
				</ModalTitle>
			</ModalHeader>
			<ModalBody>
				{loading && !profile ? (
					<div className='text-center py-5'>
						<Spinner color='primary' />
					</div>
				) : u && profile ? (
					<>
						{/* Full User Info & Telemetry Summary Strip */}
						<div className='p-3 rounded-3 bg-light border mb-3'>
							<div className='row g-2 small'>
								<div className='col-md-4'>
									<div>
										<span className='text-muted'>Họ tên:</span>{' '}
										<strong>{u.full_name}</strong> (#{u.id})
									</div>
									<div>
										<span className='text-muted'>Email:</span>{' '}
										<strong>{u.email || '-'}</strong>
									</div>
									<div>
										<span className='text-muted'>SĐT:</span>{' '}
										<strong>{u.phone || 'Chưa cập nhật'}</strong>
									</div>
								</div>
								<div className='col-md-4'>
									<div>
										<span className='text-muted'>Ngày đăng ký:</span>{' '}
										<strong>{formatDateTime(u.created_at)}</strong>
									</div>
									<div>
										<span className='text-muted'>Đăng nhập cuối:</span>{' '}
										<strong>
											{u.last_login_at
												? formatDateTime(u.last_login_at)
												: 'Chưa ghi nhận'}
										</strong>
										{u.last_login_ip ? (
											<span className='text-muted ms-1'>
												({u.last_login_ip})
											</span>
										) : null}
									</div>
									<div>
										<span className='text-muted'>Người giới thiệu:</span>{' '}
										<strong>
											{profile.referrer
												? `@${profile.referrer.username}`
												: 'Trực tiếp'}
										</strong>
									</div>
								</div>
								<div className='col-md-4'>
									<div className='d-flex justify-content-between'>
										<span className='text-muted'>Số dư ví:</span>
										<strong className='text-primary fs-6'>
											{formatVnd(u.balance)}
										</strong>
									</div>
									<div className='d-flex justify-content-between'>
										<span className='text-muted'>Tổng đã nạp:</span>
										<strong className='text-success'>
											{formatVnd(u.total_deposited)} (
											{profile.stats.deposit_count} lần)
										</strong>
									</div>
									<div className='d-flex justify-content-between'>
										<span className='text-muted'>Tổng chi tiêu:</span>
										<strong>
											{formatVnd(u.total_spent)} ({profile.stats.order_count}{' '}
											đơn)
										</strong>
									</div>
								</div>
							</div>
						</div>

						{/* Sub-tabs */}
						<div className='d-flex flex-wrap gap-2 mb-3'>
							<Button
								size='sm'
								color={tab === 'actions' ? 'primary' : 'light'}
								isLight={tab !== 'actions'}
								icon='CardGiftcard'
								onClick={() => setTab('actions')}>
								Cộng tiền &amp; Tặng Mã riêng
							</Button>
							<Button
								size='sm'
								color={tab === 'orders' ? 'primary' : 'light'}
								isLight={tab !== 'orders'}
								icon='ShoppingCart'
								onClick={() => setTab('orders')}>
								Đơn hàng ({profile.stats.order_count})
							</Button>
							<Button
								size='sm'
								color={tab === 'deposits' ? 'primary' : 'light'}
								isLight={tab !== 'deposits'}
								icon='QrCode2'
								onClick={() => setTab('deposits')}>
								Nạp tiền ({profile.deposits.length})
							</Button>
							<Button
								size='sm'
								color={tab === 'ledger' ? 'primary' : 'light'}
								isLight={tab !== 'ledger'}
								icon='ReceiptLong'
								onClick={() => setTab('ledger')}>
								Sổ cái ví ({profile.transactions.length})
							</Button>
							<Button
								size='sm'
								color={tab === 'tickets' ? 'primary' : 'light'}
								isLight={tab !== 'tickets'}
								icon='SupportAgent'
								onClick={() => setTab('tickets')}>
								Hỗ trợ ({profile.stats.ticket_count})
							</Button>
						</div>

						{/* TAB 1: Manual Compensation Balance + 1-Click Exclusive Voucher */}
						{tab === 'actions' && (
							<div className='row g-3'>
								{isAdmin && (
									<div className='col-12'>
										<form
											onSubmit={handleSaveIdentity}
											className='p-3 rounded-3 border bg-light'>
											<div className='d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2'>
												<div className='fw-bold small d-flex align-items-center gap-1'>
													<Icon
														icon='ManageAccounts'
														size='sm'
														color='primary'
													/>
													Sửa thông tin định danh (Email / SĐT / Họ tên) -
													Chỉ Admin
												</div>
												{u.totp_enabled && (
													<Button
														type='button'
														size='sm'
														color='danger'
														isLight
														icon='NoEncryption'
														isDisable={disabling2fa}
														onClick={handleAdminDisable2fa}>
														{disabling2fa && (
															<Spinner isSmall inButton isGrow />
														)}
														Tắt 2FA khẩn cấp
													</Button>
												)}
											</div>
											<div className='row g-2 align-items-end'>
												<div className='col-md-4'>
													<label
														htmlFor='u360-edit-name'
														className='form-label small fw-semibold mb-1'>
														Họ và tên
													</label>
													<Input
														id='u360-edit-name'
														size='sm'
														value={editFullName}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setEditFullName(e.target.value)}
														required
													/>
												</div>
												<div className='col-md-4'>
													<label
														htmlFor='u360-edit-email'
														className='form-label small fw-semibold mb-1'>
														Email khôi phục (Khách bị khóa)
													</label>
													<Input
														id='u360-edit-email'
														size='sm'
														type='email'
														value={editEmail}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setEditEmail(e.target.value)}
														required
													/>
												</div>
												<div className='col-md-2'>
													<label
														htmlFor='u360-edit-phone'
														className='form-label small fw-semibold mb-1'>
														SĐT / Zalo
													</label>
													<Input
														id='u360-edit-phone'
														size='sm'
														value={editPhone}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setEditPhone(e.target.value)}
													/>
												</div>
												<div className='col-md-2'>
													<Button
														type='submit'
														size='sm'
														color='dark'
														icon='Save'
														className='w-100 fw-semibold'
														isDisable={savingIdentity}>
														{savingIdentity && (
															<Spinner isSmall inButton isGrow />
														)}
														Lưu thông tin
													</Button>
												</div>
											</div>
										</form>
									</div>
								)}

								<div className='col-lg-6'>
									<div className='p-3 rounded-3 border h-100'>
										<div className='fw-bold mb-2 d-flex align-items-center gap-1 text-success'>
											<Icon icon='AccountBalanceWallet' size='sm' />
											Cộng / Trừ tiền trực tiếp cho @{u.username}
										</div>
										<div className='mb-2'>
											<label
												htmlFor='u360-adj-amt'
												className='form-label small fw-bold mb-1'>
												Số tiền (VNĐ)
											</label>
											<Input
												id='u360-adj-amt'
												type='number'
												step={5000}
												min={1000}
												value={adjAmount}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setAdjAmount(Number(e.target.value))}
											/>
											<div className='d-flex flex-wrap gap-1 mt-2'>
												{[10000, 20000, 50000, 100000, 500000].map(
													(val) => (
														<Button
															key={val}
															size='sm'
															color={
																adjAmount === val
																	? 'success'
																	: 'light'
															}
															isLight={adjAmount !== val}
															onClick={() => setAdjAmount(val)}>
															{formatVnd(val)}
														</Button>
													),
												)}
											</div>
										</div>
										<div className='mb-2'>
											<label
												htmlFor='u360-adj-reason'
												className='form-label small fw-bold mb-1'>
												Lý do (lưu vĩnh viễn vào Sổ cái &amp; Nhật ký)
											</label>
											<Input
												id='u360-adj-reason'
												value={adjReason}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setAdjReason(e.target.value)}
											/>
											<div className='d-flex flex-wrap gap-1 mt-1'>
												{REASON_PRESETS.map((r) => (
													<button
														key={r}
														type='button'
														className='btn btn-sm btn-link text-decoration-none p-0 me-2 small'
														onClick={() => setAdjReason(r)}>
														+ {r}
													</button>
												))}
											</div>
										</div>
										<div className='d-flex gap-2 mt-3'>
											<Button
												color='success'
												icon='AddCircle'
												className='flex-grow-1 fw-bold'
												isDisable={savingAdj}
												onClick={() => handleBalanceAdjust(1)}>
												{savingAdj && <Spinner isSmall inButton isGrow />}
												Cộng +{formatVnd(adjAmount)}
											</Button>
											<Button
												color='danger'
												isLight
												icon='RemoveCircle'
												isDisable={savingAdj}
												onClick={() => handleBalanceAdjust(-1)}>
												Trừ tiền
											</Button>
										</div>
									</div>
								</div>

								<div className='col-lg-6'>
									<form
										onSubmit={handleGrantVoucher}
										className='p-3 rounded-3 border h-100 bg-l10-primary'>
										<div className='fw-bold mb-2 d-flex align-items-center gap-1 text-primary'>
											<Icon icon='CardGiftcard' size='sm' />
											Tạo &amp; Tặng Mã ĐỘC QUYỀN (khóa riêng @{u.username})
										</div>
										<div className='row g-2'>
											<div className='col-sm-6'>
												<label
													htmlFor='u360-gtype'
													className='form-label small fw-bold mb-1'>
													Loại mã quà tặng
												</label>
												<select
													id='u360-gtype'
													className='form-select form-select-sm'
													value={giftType}
													onChange={(e) => {
														const t = e.target.value as
															| 'wallet_gift'
															| 'order_percent'
															| 'order_fixed';
														setGiftType(t);
														setGiftValue(
															t === 'order_percent' ? 15 : 20000,
														);
													}}>
													<option value='wallet_gift'>
														Giftcode cộng thẳng Ví (VNĐ)
													</option>
													<option value='order_percent'>
														Voucher giảm % đơn hàng
													</option>
													<option value='order_fixed'>
														Voucher giảm tiền đơn (VNĐ)
													</option>
												</select>
											</div>
											<div className='col-sm-6'>
												<label
													htmlFor='u360-gval'
													className='form-label small fw-bold mb-1'>
													{giftType === 'order_percent'
														? '% Giảm (1–90%)'
														: 'Số tiền tặng (VNĐ)'}
												</label>
												<Input
													id='u360-gval'
													size='sm'
													type='number'
													min={1}
													value={giftValue}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setGiftValue(Number(e.target.value))}
												/>
											</div>
											<div className='col-sm-7'>
												<label
													htmlFor='u360-gcode'
													className='form-label small fw-bold mb-1'>
													Mã riêng (để trống = tự sinh ngẫu nhiên)
												</label>
												<Input
													id='u360-gcode'
													size='sm'
													placeholder='VD: S88-DENBU-01'
													value={giftCode}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setGiftCode(e.target.value.toUpperCase())}
												/>
											</div>
											<div className='col-sm-5'>
												<label
													htmlFor='u360-gexp'
													className='form-label small fw-bold mb-1'>
													Hạn dùng (ngày)
												</label>
												<Input
													id='u360-gexp'
													size='sm'
													type='number'
													min={1}
													max={365}
													value={giftExpiresDays}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setGiftExpiresDays(Number(e.target.value))}
												/>
											</div>
											<div className='col-12'>
												<label
													htmlFor='u360-gnote'
													className='form-label small fw-bold mb-1'>
													Lời nhắn / Lý do tặng
												</label>
												<Input
													id='u360-gnote'
													size='sm'
													value={giftNote}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) => setGiftNote(e.target.value)}
												/>
											</div>
											<div className='col-12'>
												<div className='form-check'>
													<input
														id='u360-gemail'
														type='checkbox'
														className='form-check-input'
														checked={giftSendEmail}
														onChange={(e) =>
															setGiftSendEmail(e.target.checked)
														}
													/>
													<label
														htmlFor='u360-gemail'
														className='form-check-label small'>
														Gửi thẳng mã quà tặng về Email{' '}
														<strong>{u.email || '(chưa có)'}</strong>
													</label>
												</div>
											</div>
										</div>
										<div className='mt-3 d-flex align-items-center gap-2 flex-wrap'>
											<Button
												type='submit'
												color='primary'
												icon='AutoAwesome'
												className='fw-bold'
												isDisable={savingGift}>
												{savingGift && <Spinner isSmall inButton isGrow />}
												Tạo &amp; Tặng Mã Độc Quyền
											</Button>
											{lastGrantedCode && (
												<Button
													size='sm'
													color='success'
													isLight
													icon='ContentCopy'
													onClick={async () => {
														await copyTextToClipboard(lastGrantedCode);
														showNotification(
															'Đã copy mã tặng',
															lastGrantedCode,
															'info',
														);
													}}>
													Copy {lastGrantedCode}
												</Button>
											)}
										</div>
									</form>
								</div>

								{profile.exclusive_vouchers.length > 0 && (
									<div className='col-12'>
										<div className='small fw-bold mb-1'>
											Mã độc quyền đã tặng riêng cho @{u.username}:
										</div>
										<div className='d-flex flex-wrap gap-2'>
											{profile.exclusive_vouchers.map((v) => (
												<div
													key={v.id}
													className='px-2 py-1 rounded border bg-white small d-flex align-items-center gap-2'>
													<code className='fw-bold text-primary'>
														{v.code}
													</code>
													<span>
														{v.type === 'order_percent'
															? `-${v.value}%`
															: v.type === 'wallet_gift'
															? `+${formatVnd(v.value)}`
															: `-${formatVnd(v.value)}`}
													</span>
													<span
														className={`badge ${
															v.used_count >= v.max_uses
																? 'bg-secondary'
																: 'bg-l10-success text-success'
														}`}>
														{v.used_count >= v.max_uses
															? 'Đã dùng'
															: 'Chưa dùng'}
													</span>
													<button
														type='button'
														className='btn btn-sm btn-link p-0'
														onClick={async () => {
															await copyTextToClipboard(v.code);
															showNotification(
																'Đã copy',
																v.code,
																'info',
															);
														}}>
														Copy
													</button>
												</div>
											))}
										</div>
									</div>
								)}
							</div>
						)}

						{/* TAB 2: Orders */}
						{tab === 'orders' && (
							<div
								className='table-responsive'
								style={{ maxHeight: 380, overflowY: 'auto' }}>
								<table className='table table-modern table-sm align-middle mb-0'>
									<thead>
										<tr>
											<th>Mã đơn</th>
											<th>Dịch vụ &amp; Link</th>
											<th>SL / Còn</th>
											<th>Thanh toán</th>
											<th>Trạng thái</th>
											<th>Thời gian</th>
										</tr>
									</thead>
									<tbody>
										{profile.orders.length === 0 ? (
											<tr>
												<td
													colSpan={6}
													className='text-center py-4 text-muted small'>
													Khách chưa đặt đơn nào.
												</td>
											</tr>
										) : (
											profile.orders.map((o) => {
												const meta = getOrderStatusMeta(o.status);
												return (
													<tr key={o.id}>
														<td className='fw-bold'>#{o.id}</td>
														<td className='small'>
															<div className='fw-semibold'>
																{o.service_name}
															</div>
															<div
																className='text-muted text-truncate'
																style={{ maxWidth: 260 }}>
																{o.link}
															</div>
														</td>
														<td className='small'>
															{formatNumber(o.quantity)} /{' '}
															{formatNumber(o.remains)}
														</td>
														<td className='small fw-bold text-primary'>
															{formatVnd(o.charge)}
														</td>
														<td>
															<span
																className={`badge bg-l10-${meta.color} text-${meta.color}`}>
																{meta.label}
															</span>
														</td>
														<td className='small text-muted'>
															{formatDateTime(o.created_at)}
														</td>
													</tr>
												);
											})
										)}
									</tbody>
								</table>
							</div>
						)}

						{/* TAB 3: Deposits */}
						{tab === 'deposits' && (
							<div
								className='table-responsive'
								style={{ maxHeight: 380, overflowY: 'auto' }}>
								<table className='table table-modern table-sm align-middle mb-0'>
									<thead>
										<tr>
											<th>#</th>
											<th>Số tiền</th>
											<th>Kênh / Nội dung</th>
											<th>Trạng thái</th>
											<th>Thời gian</th>
										</tr>
									</thead>
									<tbody>
										{profile.deposits.length === 0 ? (
											<tr>
												<td
													colSpan={5}
													className='text-center py-4 text-muted small'>
													Chưa có phiếu nạp tiền nào.
												</td>
											</tr>
										) : (
											profile.deposits.map((d) => (
												<tr key={d.id}>
													<td>#{d.id}</td>
													<td className='fw-bold text-success'>
														{formatVnd(d.amount)}
														{d.bonus > 0 ? (
															<span className='small text-warning ms-1'>
																(+{formatVnd(d.bonus)})
															</span>
														) : null}
													</td>
													<td className='small'>
														<div>{d.bank_name}</div>
														<code>{d.transfer_code}</code>
													</td>
													<td>
														<span
															className={`badge ${
																d.status === 'approved'
																	? 'bg-l10-success text-success'
																	: d.status === 'rejected'
																	? 'bg-l10-danger text-danger'
																	: 'bg-l10-warning text-warning'
															}`}>
															{d.status}
														</span>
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
						)}

						{/* TAB 4: Transactions Ledger */}
						{tab === 'ledger' && (
							<div
								className='table-responsive'
								style={{ maxHeight: 380, overflowY: 'auto' }}>
								<table className='table table-modern table-sm align-middle mb-0'>
									<thead>
										<tr>
											<th>Mã GD</th>
											<th>Biến động</th>
											<th>Số dư trước → sau</th>
											<th>Mô tả</th>
											<th>Thời gian</th>
										</tr>
									</thead>
									<tbody>
										{profile.transactions.length === 0 ? (
											<tr>
												<td
													colSpan={5}
													className='text-center py-4 text-muted small'>
													Chưa có biến động số dư.
												</td>
											</tr>
										) : (
											profile.transactions.map((tx) => (
												<tr key={tx.id}>
													<td className='small'>
														<code>{tx.ref_id || `TX-${tx.id}`}</code>
													</td>
													<td
														className={`fw-bold ${
															tx.amount > 0
																? 'text-success'
																: 'text-danger'
														}`}>
														{tx.amount > 0 ? '+' : ''}
														{formatVnd(tx.amount)}
													</td>
													<td className='small'>
														{formatVnd(tx.balance_before)} →{' '}
														<strong>
															{formatVnd(tx.balance_after)}
														</strong>
													</td>
													<td className='small'>{tx.description}</td>
													<td className='small text-muted'>
														{formatDateTime(tx.created_at)}
													</td>
												</tr>
											))
										)}
									</tbody>
								</table>
							</div>
						)}

						{/* TAB 5: Support Tickets */}
						{tab === 'tickets' && (
							<div
								className='table-responsive'
								style={{ maxHeight: 380, overflowY: 'auto' }}>
								<table className='table table-modern table-sm align-middle mb-0'>
									<thead>
										<tr>
											<th>#</th>
											<th>Chủ đề</th>
											<th>Đơn liên quan</th>
											<th>Trạng thái</th>
											<th>Thời gian</th>
										</tr>
									</thead>
									<tbody>
										{profile.tickets.length === 0 ? (
											<tr>
												<td
													colSpan={5}
													className='text-center py-4 text-muted small'>
													Khách chưa gửi phiếu hỗ trợ nào.
												</td>
											</tr>
										) : (
											profile.tickets.map((t) => (
												<tr key={t.id}>
													<td>#{t.id}</td>
													<td className='small fw-semibold'>
														{t.subject}
													</td>
													<td className='small'>
														{t.order_id ? `#${t.order_id}` : '-'}
													</td>
													<td>
														<span className='badge bg-l10-info text-info'>
															{t.status}
														</span>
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
					</>
				) : null}
			</ModalBody>
			<ModalFooter>
				<Button color='light' onClick={onClose}>
					Đóng
				</Button>
			</ModalFooter>
		</Modal>
	);
};

export default AdminUser360Modal;
