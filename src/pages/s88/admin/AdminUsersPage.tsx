import React, { useCallback, useEffect, useState } from 'react';
import PageWrapper from '../../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft } from '../../../layout/SubHeader/SubHeader';
import Page from '../../../layout/Page/Page';
import Card, {
	CardBody,
	CardHeader,
	CardLabel,
	CardTitle,
} from '../../../components/bootstrap/Card';
import Button from '../../../components/bootstrap/Button';
import Icon from '../../../components/icon/Icon';
import Input from '../../../components/bootstrap/forms/Input';
import Spinner from '../../../components/bootstrap/Spinner';
import Modal, {
	ModalBody,
	ModalFooter,
	ModalHeader,
	ModalTitle,
} from '../../../components/bootstrap/Modal';
import showNotification from '../../../components/extras/showNotification';
import {
	apiRequest,
	formatDateTime,
	formatNumber,
	formatVnd,
	IAnnouncement,
	IChildPanelRequest,
	IDeposit,
	ISmmUser,
	ITransaction,
	IVoucher,
} from '../../../services/api';

const AdminUsersPage = () => {
	const [activeTab, setActiveTab] = useState<
		'users' | 'deposits' | 'announcements' | 'vouchers' | 'childpanels'
	>('users');
	const [users, setUsers] = useState<ISmmUser[]>([]);
	const [deposits, setDeposits] = useState<IDeposit[]>([]);
	const [announcements, setAnnouncements] = useState<IAnnouncement[]>([]);
	const [vouchers, setVouchers] = useState<IVoucher[]>([]);
	const [childPanels, setChildPanels] = useState<IChildPanelRequest[]>([]);
	const [loading, setLoading] = useState<boolean>(true);

	// Balance adjust form
	const [adjustUserId, setAdjustUserId] = useState<number>(0);
	const [adjustAmount, setAdjustAmount] = useState<number>(100000);
	const [adjustReason, setAdjustReason] = useState<string>('Admin cộng tiền tài khoản');
	const [userSearch, setUserSearch] = useState<string>('');

	// User transaction ledger modal
	const [ledgerUser, setLedgerUser] = useState<ISmmUser | null>(null);
	const [ledgerRows, setLedgerRows] = useState<ITransaction[]>([]);
	const [loadingLedger, setLoadingLedger] = useState<boolean>(false);

	// New announcement form
	const [annTitle, setAnnTitle] = useState<string>('');
	const [annContent, setAnnContent] = useState<string>('');
	const [annLevel, setAnnLevel] = useState<string>('info');

	// New voucher / giftcode form
	const [vCode, setVCode] = useState<string>('');
	const [vType, setVType] = useState<'order_percent' | 'order_fixed' | 'wallet_gift'>(
		'order_percent',
	);
	const [vValue, setVValue] = useState<number>(10);
	const [vMinOrder, setVMinOrder] = useState<number>(10000);
	const [vMaxDiscount, setVMaxDiscount] = useState<number>(50000);
	const [vMaxUses, setVMaxUses] = useState<number>(100);
	const [vExpiresAt, setVExpiresAt] = useState<string>('');
	const [vNote, setVNote] = useState<string>('');
	const [savingVoucher, setSavingVoucher] = useState<boolean>(false);

	const loadAll = useCallback(async () => {
		setLoading(true);
		try {
			const [uRes, dRes, aRes, vRes, cpRes] = await Promise.all([
				apiRequest<{ users: ISmmUser[] }>('/api/admin/users'),
				apiRequest<{ deposits: IDeposit[] }>('/api/admin/deposits'),
				apiRequest<{ announcements: IAnnouncement[] }>('/api/admin/announcements'),
				apiRequest<{ vouchers: IVoucher[] }>('/api/admin/vouchers'),
				apiRequest<{ panels: IChildPanelRequest[] }>('/api/admin/child-panels'),
			]);
			setUsers(uRes.users || []);
			setDeposits(dRes.deposits || []);
			setAnnouncements(aRes.announcements || []);
			setVouchers(vRes.vouchers || []);
			setChildPanels(cpRes.panels || []);
			if (uRes.users?.length > 0) {
				setAdjustUserId((prev) => prev || uRes.users[0].id);
			}
		} catch (err: any) {
			showNotification('Lỗi tải dữ liệu', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadAll();
	}, [loadAll]);

	const handleAdjustBalance = async (sign: 1 | -1) => {
		if (!adjustUserId || !adjustAmount) return;
		try {
			const res = await apiRequest<{ message: string }>(
				`/api/admin/users/${adjustUserId}/adjust-balance`,
				{
					method: 'POST',
					body: { amount: Math.abs(adjustAmount) * sign, reason: adjustReason },
				},
			);
			showNotification('Điều chỉnh số dư', res.message, 'success');
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi điều chỉnh số dư', err.message, 'danger');
		}
	};

	const handleChangeTier = async (userId: number, tier: string) => {
		try {
			await apiRequest(`/api/admin/users/${userId}`, {
				method: 'PATCH',
				body: { tier },
			});
			showNotification('Đã đổi cấp bậc thành viên', 'Cập nhật thành công.', 'success');
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi đổi cấp bậc', err.message, 'danger');
		}
	};

	const handleToggleLockUser = async (u: ISmmUser) => {
		try {
			await apiRequest(`/api/admin/users/${u.id}`, {
				method: 'PATCH',
				body: { is_active: !u.is_active },
			});
			showNotification(
				u.is_active ? 'Đã khóa tài khoản' : 'Đã mở khóa tài khoản',
				`@${u.username}`,
				u.is_active ? 'warning' : 'success',
			);
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi cập nhật tài khoản', err.message, 'danger');
		}
	};

	const openUserLedger = async (u: ISmmUser) => {
		setLedgerUser(u);
		setLedgerRows([]);
		setLoadingLedger(true);
		try {
			const res = await apiRequest<{ transactions: ITransaction[] }>(
				`/api/admin/users/${u.id}/transactions`,
			);
			setLedgerRows(res.transactions || []);
		} catch (err: any) {
			showNotification('Lỗi tải sổ cái thành viên', err.message, 'danger');
		} finally {
			setLoadingLedger(false);
		}
	};

	const handleAdminResetPassword = async (u: ISmmUser) => {
		const newPass = window.prompt(
			`Nhập mật khẩu mới cho tài khoản @${u.username} (tối thiểu 6 ký tự):`,
		);
		if (!newPass) return;
		if (newPass.trim().length < 6) {
			showNotification(
				'Mật khẩu quá ngắn',
				'Mật khẩu mới phải có ít nhất 6 ký tự.',
				'warning',
			);
			return;
		}
		try {
			const res = await apiRequest<{ message: string }>(
				`/api/admin/users/${u.id}/reset-password`,
				{
					method: 'POST',
					body: { new_password: newPass.trim() },
				},
			);
			showNotification('Đặt lại mật khẩu', res.message, 'success');
		} catch (err: any) {
			showNotification('Lỗi đặt lại mật khẩu', err.message, 'danger');
		}
	};

	const handleDepositAction = async (depId: number, action: 'approve' | 'reject') => {
		try {
			const res = await apiRequest<{ message: string }>(
				`/api/admin/deposits/${depId}/${action}`,
				{ method: 'POST', body: {} },
			);
			showNotification(
				'Xử lý phiếu nạp',
				res.message,
				action === 'approve' ? 'success' : 'warning',
			);
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi xử lý nạp', err.message, 'danger');
		}
	};

	const handleCreateAnnouncement = async (e: React.FormEvent) => {
		e.preventDefault();
		try {
			await apiRequest('/api/admin/announcements', {
				method: 'POST',
				body: { title: annTitle, content: annContent, level: annLevel, is_pinned: 1 },
			});
			showNotification(
				'Đã đăng thông báo',
				'Thông báo đã hiển thị trên Dashboard khách hàng.',
				'success',
			);
			setAnnTitle('');
			setAnnContent('');
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi đăng thông báo', err.message, 'danger');
		}
	};

	const handleBroadcastToChannel = async (payload: {
		title: string;
		content: string;
		badge?: string;
		promo_code?: string;
	}) => {
		try {
			const res = await apiRequest<{ message: string }>(
				'/api/admin/integrations/broadcast-promo',
				{ method: 'POST', body: payload },
			);
			showNotification('Đã đăng lên Kênh Telegram khách', res.message, 'success');
		} catch (err: any) {
			showNotification('Chưa bắn được lên Kênh Telegram', err.message, 'warning');
		}
	};

	const handleDeleteAnnouncement = async (id: number) => {
		try {
			await apiRequest(`/api/admin/announcements/${id}`, { method: 'DELETE' });
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi xóa thông báo', err.message, 'danger');
		}
	};

	const handleCreateVoucher = async (e: React.FormEvent) => {
		e.preventDefault();
		setSavingVoucher(true);
		try {
			const res = await apiRequest<{ message: string }>('/api/admin/vouchers', {
				method: 'POST',
				body: {
					code: vCode.trim().toUpperCase(),
					type: vType,
					value: vValue,
					min_order: vType === 'wallet_gift' ? 0 : vMinOrder,
					max_discount: vType === 'order_percent' ? vMaxDiscount : 0,
					max_uses: vMaxUses,
					expires_at: vExpiresAt.trim(),
					note: vNote.trim(),
				},
			});
			showNotification('Tạo mã khuyến mãi thành công', res.message, 'success');
			setVCode('');
			setVNote('');
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi tạo mã', err.message, 'danger');
		} finally {
			setSavingVoucher(false);
		}
	};

	const handleToggleVoucher = async (v: IVoucher) => {
		try {
			await apiRequest(`/api/admin/vouchers/${v.id}`, {
				method: 'PATCH',
				body: { is_active: !v.is_active },
			});
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi cập nhật mã', err.message, 'danger');
		}
	};

	const handleDeleteVoucher = async (id: number) => {
		try {
			await apiRequest(`/api/admin/vouchers/${id}`, { method: 'DELETE' });
			showNotification('Đã xóa mã khuyến mãi', 'Mã đã được gỡ khỏi hệ thống.', 'info');
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi xóa mã', err.message, 'danger');
		}
	};

	const handleUpdateChildPanel = async (
		id: number,
		status: 'active' | 'suspended' | 'rejected',
	) => {
		try {
			const res = await apiRequest<{ message: string }>(`/api/admin/child-panels/${id}`, {
				method: 'PATCH',
				body: { status },
			});
			showNotification(
				'Cập nhật Web Con',
				res.message,
				status === 'rejected' ? 'warning' : 'success',
			);
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi cập nhật Web Con', err.message, 'danger');
		}
	};

	const pendingCount = deposits.filter((d) => d.status === 'pending').length;

	return (
		<PageWrapper requireAdmin title='Quản lý Thành viên, Nạp tiền & Thông báo'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='People' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Thành viên, Duyệt nạp VietQR & Thông báo</div>
						<div className='small text-muted'>
							Cộng/trừ tiền, nâng cấp đại lý, duyệt giao dịch chuyển khoản và đăng tin
							mới
						</div>
					</div>
				</SubHeaderLeft>
			</SubHeader>

			<Page>
				<div className='mb-4'>
					<div className='s88-hub-bar'>
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'users' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('users')}>
							<Icon icon='People' size='sm' />
							<span>Thành viên ({users.length})</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'deposits' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('deposits')}>
							<Icon icon='QrCode2' size='sm' />
							<span>
								Duyệt nạp VietQR {pendingCount > 0 ? `(${pendingCount} chờ)` : ''}
							</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${
								activeTab === 'announcements' ? 'is-active' : ''
							}`}
							onClick={() => setActiveTab('announcements')}>
							<Icon icon='Campaign' size='sm' />
							<span>Thông báo ({announcements.length})</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'vouchers' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('vouchers')}>
							<Icon icon='LocalOffer' size='sm' />
							<span>Voucher ({vouchers.length})</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${
								activeTab === 'childpanels' ? 'is-active' : ''
							}`}
							onClick={() => setActiveTab('childpanels')}>
							<Icon icon='Public' size='sm' />
							<span>Web Con Đại lý ({childPanels.length})</span>
						</button>
					</div>
				</div>

				{loading ? (
					<div className='text-center py-5'>
						<Spinner color='primary' />
					</div>
				) : (
					<>
						{activeTab === 'users' && (
							<div className='row g-4'>
								<div className='col-12'>
									<Card className='border-0 shadow-sm mb-0'>
										<CardHeader borderSize={1}>
											<CardLabel
												icon='AccountBalanceWallet'
												iconColor='success'>
												<CardTitle>
													Cộng / Trừ số dư nhanh cho thành viên
												</CardTitle>
											</CardLabel>
										</CardHeader>
										<CardBody>
											<div className='row g-3 align-items-end'>
												<div className='col-md-3'>
													<label
														htmlFor='adj-user'
														className='form-label small fw-bold'>
														Chọn tài khoản
													</label>
													<select
														id='adj-user'
														className='form-select'
														value={adjustUserId}
														onChange={(e) =>
															setAdjustUserId(Number(e.target.value))
														}>
														{users.map((u) => (
															<option key={u.id} value={u.id}>
																@{u.username} (
																{formatVnd(u.balance)})
															</option>
														))}
													</select>
												</div>
												<div className='col-md-2'>
													<label
														htmlFor='adj-amt'
														className='form-label small fw-bold'>
														Số tiền (VNĐ)
													</label>
													<Input
														id='adj-amt'
														type='number'
														step={10000}
														value={adjustAmount}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) =>
															setAdjustAmount(Number(e.target.value))
														}
													/>
												</div>
												<div className='col-md-4'>
													<label
														htmlFor='adj-reason'
														className='form-label small fw-bold'>
														Lý do ghi sổ cái
													</label>
													<Input
														id='adj-reason'
														value={adjustReason}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setAdjustReason(e.target.value)}
													/>
												</div>
												<div className='col-md-3 d-flex gap-2'>
													<Button
														color='success'
														icon='Add'
														className='flex-grow-1'
														onClick={() => handleAdjustBalance(1)}>
														Cộng tiền
													</Button>
													<Button
														color='danger'
														isLight
														className='flex-grow-1'
														onClick={() => handleAdjustBalance(-1)}>
														Trừ tiền
													</Button>
												</div>
											</div>
										</CardBody>
									</Card>
								</div>

								<div className='col-12'>
									<Card className='border-0 shadow-sm'>
										<CardHeader borderSize={1}>
											<CardLabel icon='People' iconColor='primary'>
												<CardTitle>
													Danh sách thành viên ({users.length})
												</CardTitle>
											</CardLabel>
											<Input
												placeholder='Tìm username, tên, email...'
												value={userSearch}
												onChange={(
													e: React.ChangeEvent<HTMLInputElement>,
												) => setUserSearch(e.target.value)}
												style={{ maxWidth: 250 }}
											/>
										</CardHeader>
										<CardBody>
											<div className='table-responsive'>
												<table className='table table-modern table-hover align-middle mb-0'>
													<thead>
														<tr>
															<th>ID</th>
															<th>Tài khoản</th>
															<th>Số dư</th>
															<th>Tổng nạp / Tiêu</th>
															<th>Cấp bậc</th>
															<th>Trạng thái</th>
															<th className='text-end'>Thao tác</th>
														</tr>
													</thead>
													<tbody>
														{users
															.filter((u) => {
																const q = userSearch
																	.trim()
																	.toLowerCase();
																if (!q) return true;
																return (
																	u.username
																		.toLowerCase()
																		.includes(q) ||
																	(u.full_name || '')
																		.toLowerCase()
																		.includes(q) ||
																	(u.email || '')
																		.toLowerCase()
																		.includes(q)
																);
															})
															.map((u) => (
																<tr key={u.id}>
																	<td>#{u.id}</td>
																	<td>
																		<div className='fw-bold'>
																			@{u.username}{' '}
																			{u.role === 'admin' && (
																				<span className='badge bg-l10-warning text-warning ms-1'>
																					Admin
																				</span>
																			)}
																		</div>
																		<div className='small text-muted'>
																			{u.full_name} •{' '}
																			{u.email}
																		</div>
																	</td>
																	<td className='fw-bold text-primary'>
																		{formatVnd(u.balance)}
																	</td>
																	<td className='small'>
																		<div className='text-success'>
																			Nạp:{' '}
																			{formatVnd(
																				u.total_deposited,
																			)}
																		</div>
																		<div className='text-muted'>
																			Tiêu:{' '}
																			{formatVnd(
																				u.total_spent,
																			)}
																		</div>
																	</td>
																	<td>
																		<select
																			className='form-select form-select-sm'
																			style={{ width: 145 }}
																			value={u.tier}
																			onChange={(e) =>
																				handleChangeTier(
																					u.id,
																					e.target.value,
																				)
																			}>
																			<option value='member'>
																				Thành viên (0%)
																			</option>
																			<option value='ctv'>
																				Cộng tác viên (-3%)
																			</option>
																			<option value='agency'>
																				Đại lý (-6%)
																			</option>
																			<option value='npp'>
																				Nhà phân phối (-10%)
																			</option>
																		</select>
																	</td>
																	<td>
																		<span
																			className={`badge ${
																				u.is_active
																					? 'bg-l10-success text-success'
																					: 'bg-l10-danger text-danger'
																			}`}>
																			{u.is_active
																				? 'Hoạt động'
																				: 'Đã khóa'}
																		</span>
																	</td>
																	<td className='text-end'>
																		<div className='d-flex justify-content-end gap-1'>
																			<Button
																				size='sm'
																				color='info'
																				isLight
																				icon='ReceiptLong'
																				onClick={() =>
																					openUserLedger(
																						u,
																					)
																				}>
																				Sổ cái
																			</Button>
																			<Button
																				size='sm'
																				color='light'
																				className='border'
																				icon='VpnKey'
																				onClick={() =>
																					handleAdminResetPassword(
																						u,
																					)
																				}>
																				Đổi MK
																			</Button>
																			{u.role !== 'admin' && (
																				<Button
																					size='sm'
																					color={
																						u.is_active
																							? 'danger'
																							: 'success'
																					}
																					isLight
																					onClick={() =>
																						handleToggleLockUser(
																							u,
																						)
																					}>
																					{u.is_active
																						? 'Khóa'
																						: 'Mở'}
																				</Button>
																			)}
																		</div>
																	</td>
																</tr>
															))}
													</tbody>
												</table>
											</div>
										</CardBody>
									</Card>
								</div>
							</div>
						)}

						{activeTab === 'deposits' && (
							<Card className='border-0 shadow-sm'>
								<CardHeader borderSize={1}>
									<CardLabel icon='QrCode2' iconColor='success'>
										<CardTitle>Danh sách phiếu nạp VietQR</CardTitle>
									</CardLabel>
								</CardHeader>
								<CardBody>
									<div className='table-responsive'>
										<table className='table table-modern table-hover align-middle mb-0'>
											<thead>
												<tr>
													<th>#ID</th>
													<th>Khách hàng</th>
													<th>Số tiền</th>
													<th>Nội dung CK</th>
													<th>Trạng thái</th>
													<th>Thời gian</th>
													<th className='text-end'>Duyệt</th>
												</tr>
											</thead>
											<tbody>
												{deposits.map((d) => (
													<tr key={d.id}>
														<td className='fw-bold'>#{d.id}</td>
														<td>
															<div className='fw-semibold'>
																@{d.username}
															</div>
															<div className='small text-muted'>
																{d.note}
															</div>
														</td>
														<td className='fw-bold text-success'>
															+{formatVnd(d.amount)}
														</td>
														<td>
															<code>{d.transfer_code}</code>
														</td>
														<td>
															{d.status === 'pending' && (
																<span className='badge bg-l10-warning text-warning'>
																	Chờ duyệt
																</span>
															)}
															{d.status === 'approved' && (
																<span className='badge bg-l10-success text-success'>
																	Đã duyệt
																</span>
															)}
															{d.status === 'rejected' && (
																<span className='badge bg-l10-danger text-danger'>
																	Từ chối
																</span>
															)}
														</td>
														<td className='small text-muted'>
															{formatDateTime(d.created_at)}
														</td>
														<td className='text-end'>
															{d.status === 'pending' && (
																<div className='d-flex justify-content-end gap-1'>
																	<Button
																		size='sm'
																		color='success'
																		icon='Check'
																		onClick={() =>
																			handleDepositAction(
																				d.id,
																				'approve',
																			)
																		}>
																		Duyệt cộng tiền
																	</Button>
																	<Button
																		size='sm'
																		color='danger'
																		isLight
																		icon='Cancel'
																		onClick={() =>
																			handleDepositAction(
																				d.id,
																				'reject',
																			)
																		}>
																		Từ chối
																	</Button>
																</div>
															)}
														</td>
													</tr>
												))}
											</tbody>
										</table>
									</div>
								</CardBody>
							</Card>
						)}

						{activeTab === 'announcements' && (
							<div className='row g-4'>
								<div className='col-lg-5'>
									<Card className='border-0 shadow-sm'>
										<CardHeader borderSize={1}>
											<CardLabel icon='Campaign' iconColor='info'>
												<CardTitle>Đăng thông báo mới</CardTitle>
											</CardLabel>
										</CardHeader>
										<CardBody>
											<form
												onSubmit={handleCreateAnnouncement}
												className='row g-3'>
												<div className='col-12'>
													<label
														htmlFor='ann-title'
														className='form-label small fw-bold'>
														Tiêu đề
													</label>
													<Input
														id='ann-title'
														placeholder='Ví dụ: Khuyến mãi nạp tiền +10% đầu tháng...'
														value={annTitle}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setAnnTitle(e.target.value)}
														required
													/>
												</div>
												<div className='col-12'>
													<label
														htmlFor='ann-level'
														className='form-label small fw-bold'>
														Mức độ hiển thị
													</label>
													<select
														id='ann-level'
														className='form-select'
														value={annLevel}
														onChange={(e) =>
															setAnnLevel(e.target.value)
														}>
														<option value='primary'>
															Nổi bật (Tím Primary)
														</option>
														<option value='success'>
															Tin vui / Cập nhật (Xanh lá)
														</option>
														<option value='info'>
															Thông tin (Xanh dương)
														</option>
														<option value='warning'>
															Lưu ý quan trọng (Vàng)
														</option>
														<option value='danger'>
															Bảo trì / Cảnh báo (Đỏ)
														</option>
													</select>
												</div>
												<div className='col-12'>
													<label
														htmlFor='ann-content'
														className='form-label small fw-bold'>
														Nội dung
													</label>
													<textarea
														id='ann-content'
														className='form-control'
														rows={4}
														value={annContent}
														onChange={(e) =>
															setAnnContent(e.target.value)
														}
														required
													/>
												</div>
												<div className='col-12'>
													<Button
														type='submit'
														color='primary'
														icon='Send'
														className='w-100'>
														Đăng thông báo
													</Button>
												</div>
											</form>
										</CardBody>
									</Card>
								</div>

								<div className='col-lg-7'>
									<Card className='border-0 shadow-sm'>
										<CardHeader borderSize={1}>
											<CardLabel icon='Notifications' iconColor='primary'>
												<CardTitle>Thông báo đang hiển thị</CardTitle>
											</CardLabel>
										</CardHeader>
										<CardBody className='d-flex flex-column gap-3'>
											{announcements.map((a) => (
												<div
													key={a.id}
													className={`p-3 rounded-3 bg-l10-${
														a.level || 'info'
													} d-flex justify-content-between align-items-start gap-3`}>
													<div>
														<div className='fw-bold'>{a.title}</div>
														<div className='small text-muted mt-1'>
															{a.content}
														</div>
														<div className='small text-muted mt-1'>
															{formatDateTime(a.created_at)}
														</div>
													</div>
													<div className='d-flex gap-1 flex-shrink-0'>
														<Button
															size='sm'
															color='info'
															isLight
															icon='Send'
															title='Đăng thông báo này lên Kênh Telegram Khách hàng'
															onClick={() =>
																handleBroadcastToChannel({
																	badge: 'THÔNG BÁO S88',
																	title: a.title,
																	content: a.content,
																})
															}>
															Kênh Tele
														</Button>
														<Button
															size='sm'
															color='danger'
															isLight
															icon='Delete'
															onClick={() =>
																handleDeleteAnnouncement(a.id)
															}
														/>
													</div>
												</div>
											))}
										</CardBody>
									</Card>
								</div>
							</div>
						)}

						{activeTab === 'vouchers' && (
							<div className='row g-4'>
								<div className='col-lg-4'>
									<Card className='border-0 shadow-sm'>
										<CardHeader borderSize={1}>
											<CardLabel icon='LocalOffer' iconColor='warning'>
												<CardTitle>Tạo Voucher / Giftcode mới</CardTitle>
											</CardLabel>
										</CardHeader>
										<CardBody>
											<form
												onSubmit={handleCreateVoucher}
												className='row g-3'>
												<div className='col-12'>
													<label
														htmlFor='v-code'
														className='form-label small fw-bold'>
														Mã khuyến mãi (viết liền không dấu)
													</label>
													<Input
														id='v-code'
														placeholder='VD: S88SALE15 hoặc GIFT50K'
														value={vCode}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setVCode(e.target.value.toUpperCase())}
														required
													/>
												</div>
												<div className='col-12'>
													<label
														htmlFor='v-type'
														className='form-label small fw-bold'>
														Loại ưu đãi
													</label>
													<select
														id='v-type'
														className='form-select'
														value={vType}
														onChange={(e) => {
															const next = e.target.value as
																| 'order_percent'
																| 'order_fixed'
																| 'wallet_gift';
															setVType(next);
															setVValue(
																next === 'order_percent'
																	? 10
																	: 20000,
															);
														}}>
														<option value='order_percent'>
															Giảm % giá trị đơn hàng
														</option>
														<option value='order_fixed'>
															Giảm thẳng tiền VNĐ trên đơn hàng
														</option>
														<option value='wallet_gift'>
															Giftcode cộng thẳng tiền vào ví khách
														</option>
													</select>
												</div>
												<div className='col-6'>
													<label
														htmlFor='v-val'
														className='form-label small fw-bold'>
														{vType === 'order_percent'
															? 'Phần trăm giảm (%)'
															: 'Số tiền (VNĐ)'}
													</label>
													<Input
														id='v-val'
														type='number'
														min={1}
														value={vValue}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setVValue(Number(e.target.value))}
														required
													/>
												</div>
												<div className='col-6'>
													<label
														htmlFor='v-maxuses'
														className='form-label small fw-bold'>
														Tổng lượt dùng tối đa
													</label>
													<Input
														id='v-maxuses'
														type='number'
														min={1}
														value={vMaxUses}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setVMaxUses(Number(e.target.value))}
														required
													/>
												</div>
												{vType !== 'wallet_gift' && (
													<div className='col-6'>
														<label
															htmlFor='v-min'
															className='form-label small fw-bold'>
															Đơn tối thiểu (đ)
														</label>
														<Input
															id='v-min'
															type='number'
															min={0}
															step={5000}
															value={vMinOrder}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) =>
																setVMinOrder(Number(e.target.value))
															}
														/>
													</div>
												)}
												{vType === 'order_percent' && (
													<div className='col-6'>
														<label
															htmlFor='v-maxdisc'
															className='form-label small fw-bold'>
															Giảm tối đa (đ)
														</label>
														<Input
															id='v-maxdisc'
															type='number'
															min={0}
															step={10000}
															value={vMaxDiscount}
															onChange={(
																e: React.ChangeEvent<HTMLInputElement>,
															) =>
																setVMaxDiscount(
																	Number(e.target.value),
																)
															}
														/>
													</div>
												)}
												<div className='col-12'>
													<label
														htmlFor='v-exp'
														className='form-label small fw-bold'>
														Hạn sử dụng (tùy chọn)
													</label>
													<Input
														id='v-exp'
														type='date'
														value={vExpiresAt}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setVExpiresAt(e.target.value)}
													/>
												</div>
												<div className='col-12'>
													<label
														htmlFor='v-note'
														className='form-label small fw-bold'>
														Mô tả ngắn
													</label>
													<Input
														id='v-note'
														placeholder='VD: Chào mừng khách mới tháng 12'
														value={vNote}
														onChange={(
															e: React.ChangeEvent<HTMLInputElement>,
														) => setVNote(e.target.value)}
													/>
												</div>
												<div className='col-12'>
													<Button
														type='submit'
														color='warning'
														icon='Add'
														className='w-100 fw-bold'
														isDisable={savingVoucher}>
														{savingVoucher && (
															<Spinner isSmall inButton isGrow />
														)}
														Tạo mã khuyến mãi
													</Button>
												</div>
											</form>
										</CardBody>
									</Card>
								</div>

								<div className='col-lg-8'>
									<Card className='border-0 shadow-sm'>
										<CardHeader borderSize={1}>
											<CardLabel icon='CardGiftcard' iconColor='primary'>
												<CardTitle>
													Danh sách Voucher & Giftcode ({vouchers.length})
												</CardTitle>
											</CardLabel>
										</CardHeader>
										<CardBody>
											<div className='table-responsive'>
												<table className='table table-modern table-hover align-middle mb-0'>
													<thead>
														<tr>
															<th>Mã</th>
															<th>Loại & Giá trị</th>
															<th>Điều kiện</th>
															<th>Đã dùng</th>
															<th>Trạng thái</th>
															<th className='text-end'>Thao tác</th>
														</tr>
													</thead>
													<tbody>
														{vouchers.length === 0 ? (
															<tr>
																<td
																	colSpan={6}
																	className='text-center py-4 text-muted small'>
																	Chưa có mã khuyến mãi nào.
																</td>
															</tr>
														) : (
															vouchers.map((v) => (
																<tr key={v.id}>
																	<td>
																		<code className='fw-bold fs-6 text-primary'>
																			{v.code}
																		</code>
																		{v.note && (
																			<div className='small text-muted'>
																				{v.note}
																			</div>
																		)}
																	</td>
																	<td>
																		{v.type ===
																			'wallet_gift' && (
																			<span className='badge bg-l10-success text-success me-1'>
																				Giftcode Ví
																			</span>
																		)}
																		{v.type ===
																			'order_percent' && (
																			<span className='badge bg-l10-primary text-primary me-1'>
																				Giảm % Đơn
																			</span>
																		)}
																		{v.type ===
																			'order_fixed' && (
																			<span className='badge bg-l10-info text-info me-1'>
																				Giảm tiền Đơn
																			</span>
																		)}
																		<div className='fw-bold mt-1'>
																			{v.type ===
																			'order_percent'
																				? `-${v.value}%`
																				: v.type ===
																				  'wallet_gift'
																				? `+${formatVnd(
																						v.value,
																				  )}`
																				: `-${formatVnd(
																						v.value,
																				  )}`}
																		</div>
																	</td>
																	<td className='small text-muted'>
																		{v.min_order > 0 && (
																			<div>
																				Đơn ≥{' '}
																				{formatVnd(
																					v.min_order,
																				)}
																			</div>
																		)}
																		{v.max_discount > 0 && (
																			<div>
																				Tối đa{' '}
																				{formatVnd(
																					v.max_discount,
																				)}
																			</div>
																		)}
																		{v.expires_at ? (
																			<div>
																				HSD: {v.expires_at}
																			</div>
																		) : (
																			<div>Không hết hạn</div>
																		)}
																	</td>
																	<td className='fw-semibold small'>
																		{formatNumber(v.used_count)}{' '}
																		/ {formatNumber(v.max_uses)}
																	</td>
																	<td>
																		<Button
																			size='sm'
																			color={
																				v.is_active
																					? 'success'
																					: 'danger'
																			}
																			isLight
																			onClick={() =>
																				handleToggleVoucher(
																					v,
																				)
																			}>
																			{v.is_active
																				? 'Đang bật'
																				: 'Đã tắt'}
																		</Button>
																	</td>
																	<td className='text-end'>
																		<div className='d-flex justify-content-end gap-1'>
																			<Button
																				size='sm'
																				color='info'
																				isLight
																				icon='Send'
																				title='Bắn mã ưu đãi này lên Kênh Telegram Khách hàng'
																				onClick={() => {
																					const desc =
																						v.type ===
																						'wallet_gift'
																							? `Tặng ngay +${formatVnd(
																									v.value,
																							  )} vào ví khi nhập mã Giftcode!`
																							: v.type ===
																							  'order_percent'
																							? `Giảm ngay ${
																									v.value
																							  }% giá trị đơn hàng${
																									v.max_discount >
																									0
																										? ` (tối đa ${formatVnd(
																												v.max_discount,
																										  )})`
																										: ''
																							  }!`
																							: `Giảm thẳng ${formatVnd(
																									v.value,
																							  )} khi đặt đơn dịch vụ!`;
																					handleBroadcastToChannel(
																						{
																							badge: 'MÃ GIẢM GIÁ S88',
																							title:
																								v.note ||
																								`Ưu đãi nóng: Tặng mã ${v.code}`,
																							content: `${desc}\nSố lượng giới hạn: ${formatNumber(
																								v.max_uses,
																							)} lượt${
																								v.expires_at
																									? ` • HSD: ${v.expires_at}`
																									: ''
																							}. Nhanh tay áp dụng ngay trên S88!`,
																							promo_code:
																								v.code,
																						},
																					);
																				}}>
																				Kênh Tele
																			</Button>
																			<Button
																				size='sm'
																				color='danger'
																				isLight
																				icon='Delete'
																				onClick={() =>
																					handleDeleteVoucher(
																						v.id,
																					)
																				}
																			/>
																		</div>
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

						{activeTab === 'childpanels' && (
							<Card className='border-0 shadow-sm'>
								<CardHeader borderSize={1}>
									<CardLabel icon='Public' iconColor='primary'>
										<CardTitle>
											Yêu cầu thuê Web Con (Child Panel White-Label) (
											{childPanels.length})
										</CardTitle>
									</CardLabel>
								</CardHeader>
								<CardBody>
									<div className='table-responsive'>
										<table className='table table-modern table-hover align-middle mb-0'>
											<thead>
												<tr>
													<th>#ID</th>
													<th>Đại lý</th>
													<th>Tên miền &amp; Thương hiệu</th>
													<th>Phí tháng</th>
													<th>Trạng thái</th>
													<th>Hạn dùng</th>
													<th className='text-end'>Duyệt</th>
												</tr>
											</thead>
											<tbody>
												{childPanels.length === 0 ? (
													<tr>
														<td
															colSpan={7}
															className='text-center py-4 text-muted small'>
															Chưa có đại lý nào gửi yêu cầu thuê Web
															Con.
														</td>
													</tr>
												) : (
													childPanels.map((p) => (
														<tr key={p.id}>
															<td className='fw-bold'>#{p.id}</td>
															<td className='fw-semibold'>
																@{p.username}
															</td>
															<td>
																<div className='fw-bold text-primary'>
																	{p.domain}
																</div>
																<div className='small text-muted'>
																	{p.brand_name} • Admin:{' '}
																	<code>{p.admin_username}</code>{' '}
																	({p.currency})
																</div>
															</td>
															<td className='fw-bold'>
																{formatVnd(p.monthly_price)}
															</td>
															<td>
																{p.status === 'pending' && (
																	<span className='badge bg-l10-warning text-warning'>
																		Chờ cài đặt
																	</span>
																)}
																{p.status === 'active' && (
																	<span className='badge bg-l10-success text-success'>
																		Đang hoạt động
																	</span>
																)}
																{p.status === 'suspended' && (
																	<span className='badge bg-l10-secondary text-secondary'>
																		Tạm ngưng
																	</span>
																)}
																{p.status === 'rejected' && (
																	<span className='badge bg-l10-danger text-danger'>
																		Từ chối
																	</span>
																)}
															</td>
															<td className='small text-muted'>
																{formatDateTime(p.expires_at)}
															</td>
															<td className='text-end'>
																<div className='d-flex justify-content-end gap-1 flex-wrap'>
																	{p.status !== 'active' && (
																		<Button
																			size='sm'
																			color='success'
																			onClick={() =>
																				handleUpdateChildPanel(
																					p.id,
																					'active',
																				)
																			}>
																			Kích hoạt
																		</Button>
																	)}
																	{p.status === 'active' && (
																		<Button
																			size='sm'
																			color='warning'
																			isLight
																			onClick={() =>
																				handleUpdateChildPanel(
																					p.id,
																					'suspended',
																				)
																			}>
																			Tạm ngưng
																		</Button>
																	)}
																	{p.status === 'pending' && (
																		<Button
																			size='sm'
																			color='danger'
																			isLight
																			onClick={() =>
																				handleUpdateChildPanel(
																					p.id,
																					'rejected',
																				)
																			}>
																			Từ chối &amp; Hoàn
																		</Button>
																	)}
																</div>
															</td>
														</tr>
													))
												)}
											</tbody>
										</table>
									</div>
								</CardBody>
							</Card>
						)}
					</>
				)}
			</Page>

			{/* User Transaction Ledger Modal */}
			<Modal
				isOpen={Boolean(ledgerUser)}
				setIsOpen={(open) => {
					if (!open) setLedgerUser(null);
				}}
				size='xl'
				isCentered
				titleId='user-ledger-modal'>
				<ModalHeader
					setIsOpen={(open) => {
						if (!open) setLedgerUser(null);
					}}>
					<ModalTitle id='user-ledger-modal'>
						Sổ cái giao dịch — @{ledgerUser?.username} (Số dư:{' '}
						{formatVnd(ledgerUser?.balance)})
					</ModalTitle>
				</ModalHeader>
				<ModalBody>
					{loadingLedger ? (
						<div className='text-center py-4'>
							<Spinner color='primary' />
						</div>
					) : ledgerRows.length === 0 ? (
						<div className='text-center py-4 text-muted small'>
							Tài khoản này chưa phát sinh giao dịch nào.
						</div>
					) : (
						<div
							className='table-responsive'
							style={{ maxHeight: 420, overflowY: 'auto' }}>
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
									{ledgerRows.map((tx) => (
										<tr key={tx.id}>
											<td className='small'>
												<code>{tx.ref_id || `TX-${tx.id}`}</code>
											</td>
											<td
												className={`fw-bold ${
													tx.amount > 0 ? 'text-success' : 'text-danger'
												}`}>
												{tx.amount > 0 ? '+' : ''}
												{formatVnd(tx.amount)}
											</td>
											<td className='small'>
												{formatVnd(tx.balance_before)} →{' '}
												<strong>{formatVnd(tx.balance_after)}</strong>
											</td>
											<td className='small'>{tx.description}</td>
											<td className='small text-muted'>
												{formatDateTime(tx.created_at)}
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					)}
				</ModalBody>
				<ModalFooter>
					<Button color='light' onClick={() => setLedgerUser(null)}>
						Đóng
					</Button>
				</ModalFooter>
			</Modal>
		</PageWrapper>
	);
};

export default AdminUsersPage;
