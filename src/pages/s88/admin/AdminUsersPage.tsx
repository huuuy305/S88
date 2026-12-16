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
	formatVnd,
	IAnnouncement,
	IDeposit,
	ISmmUser,
	ITransaction,
} from '../../../services/api';

const AdminUsersPage = () => {
	const [activeTab, setActiveTab] = useState<'users' | 'deposits' | 'announcements'>('users');
	const [users, setUsers] = useState<ISmmUser[]>([]);
	const [deposits, setDeposits] = useState<IDeposit[]>([]);
	const [announcements, setAnnouncements] = useState<IAnnouncement[]>([]);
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

	const loadAll = useCallback(async () => {
		setLoading(true);
		try {
			const [uRes, dRes, aRes] = await Promise.all([
				apiRequest<{ users: ISmmUser[] }>('/api/admin/users'),
				apiRequest<{ deposits: IDeposit[] }>('/api/admin/deposits'),
				apiRequest<{ announcements: IAnnouncement[] }>('/api/admin/announcements'),
			]);
			setUsers(uRes.users || []);
			setDeposits(dRes.deposits || []);
			setAnnouncements(aRes.announcements || []);
			if (!adjustUserId && uRes.users?.length > 0) {
				setAdjustUserId(uRes.users[0].id);
			}
		} catch (err: any) {
			showNotification('Lỗi tải dữ liệu', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, [adjustUserId]);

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

	const handleDeleteAnnouncement = async (id: number) => {
		try {
			await apiRequest(`/api/admin/announcements/${id}`, { method: 'DELETE' });
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi xóa thông báo', err.message, 'danger');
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
				<div className='d-flex flex-wrap gap-2 mb-4'>
					<Button
						color={activeTab === 'users' ? 'primary' : 'light'}
						isLight={activeTab !== 'users'}
						icon='People'
						onClick={() => setActiveTab('users')}>
						Thành viên ({users.length})
					</Button>
					<Button
						color={activeTab === 'deposits' ? 'success' : 'light'}
						isLight={activeTab !== 'deposits'}
						icon='QrCode2'
						onClick={() => setActiveTab('deposits')}>
						Duyệt nạp VietQR {pendingCount > 0 ? `(${pendingCount} chờ)` : ''}
					</Button>
					<Button
						color={activeTab === 'announcements' ? 'info' : 'light'}
						isLight={activeTab !== 'announcements'}
						icon='Campaign'
						onClick={() => setActiveTab('announcements')}>
						Thông báo hệ thống ({announcements.length})
					</Button>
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
											))}
										</CardBody>
									</Card>
								</div>
							</div>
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
