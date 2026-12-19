import React, { useCallback, useContext, useEffect, useState } from 'react';
import PageWrapper from '../../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../../layout/SubHeader/SubHeader';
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
import AuthContext from '../../../contexts/authContext';
import {
	apiRequest,
	downloadAdminCsv,
	formatDateTime,
	formatNumber,
	formatVnd,
	getOrderStatusMeta,
	IApiProvider,
	IAwaitingFundingGroup,
	ISmmOrder,
	IVipSubscription,
} from '../../../services/api';

const AdminOrdersPage = () => {
	const { isAdmin } = useContext(AuthContext);
	const [activeTab, setActiveTab] = useState<'orders' | 'subscriptions'>('orders');
	const [orders, setOrders] = useState<ISmmOrder[]>([]);
	const [awaitingSummary, setAwaitingSummary] = useState<IAwaitingFundingGroup[]>([]);
	const [subscriptions, setSubscriptions] = useState<IVipSubscription[]>([]);
	const [providers, setProviders] = useState<IApiProvider[]>([]);
	const [loading, setLoading] = useState<boolean>(true);
	const [syncingAll, setSyncingAll] = useState<boolean>(false);
	const [busyQueueProviderId, setBusyQueueProviderId] = useState<number | null>(null);
	const [busyRetryOrderId, setBusyRetryOrderId] = useState<number | null>(null);
	const [simulatingHold, setSimulatingHold] = useState<boolean>(false);
	const [statusFilter, setStatusFilter] = useState<string>('all');
	const [providerFilter, setProviderFilter] = useState<string>('all');
	const [search, setSearch] = useState<string>('');

	// Partial refund modal
	const [partialOrder, setPartialOrder] = useState<ISmmOrder | null>(null);
	const [partialRemains, setPartialRemains] = useState<number>(0);
	const [savingPartial, setSavingPartial] = useState<boolean>(false);

	const loadOrders = useCallback(async () => {
		setLoading(true);
		try {
			const params = new URLSearchParams();
			if (statusFilter !== 'all') params.set('status', statusFilter);
			if (providerFilter !== 'all') params.set('provider_id', providerFilter);
			if (search.trim()) params.set('q', search.trim());
			const [ordRes, provRes, subRes] = await Promise.all([
				apiRequest<{ orders: ISmmOrder[]; awaiting_summary?: IAwaitingFundingGroup[] }>(
					`/api/admin/orders?${params.toString()}`,
				),
				isAdmin
					? apiRequest<{ providers: IApiProvider[] }>('/api/admin/providers')
					: Promise.resolve({ providers: [] }),
				isAdmin
					? apiRequest<{ subscriptions: IVipSubscription[] }>('/api/admin/subscriptions')
					: Promise.resolve({ subscriptions: [] }),
			]);
			setOrders(ordRes.orders || []);
			setAwaitingSummary(ordRes.awaiting_summary || []);
			setProviders(provRes.providers || []);
			setSubscriptions(subRes.subscriptions || []);
		} catch (err: any) {
			showNotification('Lỗi tải đơn hàng', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, [isAdmin, statusFilter, providerFilter, search]);

	useEffect(() => {
		loadOrders();
	}, [loadOrders]);

	const handleSyncAll = async () => {
		setSyncingAll(true);
		try {
			const res = await apiRequest<{ message: string }>('/api/admin/orders/sync-all', {
				method: 'POST',
			});
			showNotification('Đồng bộ hoàn tất', res.message, 'success');
			await loadOrders();
		} catch (err: any) {
			showNotification('Lỗi đồng bộ', err.message, 'danger');
		} finally {
			setSyncingAll(false);
		}
	};

	const handleRetryOrder = async (orderId: number) => {
		setBusyRetryOrderId(orderId);
		try {
			const res = await apiRequest<{ message: string }>(
				`/api/admin/orders/${orderId}/retry-dispatch`,
				{ method: 'POST' },
			);
			showNotification('Đã đẩy đơn chạy tiếp', res.message, 'success');
			await loadOrders();
		} catch (err: any) {
			showNotification('Đẩy đơn chưa thành công', err.message, 'danger');
		} finally {
			setBusyRetryOrderId(null);
		}
	};

	const handleResumeProviderQueue = async (providerId: number) => {
		setBusyQueueProviderId(providerId);
		try {
			const res = await apiRequest<{ message: string }>(
				'/api/admin/orders/retry-funding-queue',
				{
					method: 'POST',
					body: { provider_id: providerId },
				},
			);
			showNotification('Đẩy lại hàng đợi nguồn API', res.message, 'success');
			await loadOrders();
		} catch (err: any) {
			showNotification('Lỗi đẩy hàng đợi', err.message, 'danger');
		} finally {
			setBusyQueueProviderId(null);
		}
	};

	const handleSimulateFundingHold = async () => {
		setSimulatingHold(true);
		try {
			const res = await apiRequest<{ message: string }>(
				'/api/admin/orders/simulate-funding-hold',
				{ method: 'POST' },
			);
			showNotification('Đã mô phỏng thiếu tiền nguồn', res.message, 'warning');
			await loadOrders();
		} catch (err: any) {
			showNotification('Lỗi mô phỏng', err.message, 'danger');
		} finally {
			setSimulatingHold(false);
		}
	};

	const totalAwaitingCount = awaitingSummary.reduce((sum, g) => sum + g.order_count, 0);
	const totalAwaitingCost = awaitingSummary.reduce((sum, g) => sum + g.total_cost, 0);

	const handleChangeStatus = async (orderId: number, status: string, refund = false) => {
		try {
			const res = await apiRequest<{ message: string }>(`/api/admin/orders/${orderId}`, {
				method: 'PATCH',
				body: { status, refund },
			});
			showNotification('Cập nhật đơn hàng', res.message, 'success');
			await loadOrders();
		} catch (err: any) {
			showNotification('Lỗi cập nhật đơn', err.message, 'danger');
		}
	};

	const handleUpdateSubscription = async (
		subId: number,
		patch: { status?: string; posts_delivered?: number },
	) => {
		try {
			const res = await apiRequest<{ message: string }>(`/api/admin/subscriptions/${subId}`, {
				method: 'PATCH',
				body: patch,
			});
			showNotification('Cập nhật gói VIP', res.message, 'success');
			await loadOrders();
		} catch (err: any) {
			showNotification('Lỗi cập nhật gói VIP', err.message, 'danger');
		}
	};

	const openPartialModal = (o: ISmmOrder) => {
		setPartialOrder(o);
		setPartialRemains(o.remains > 0 ? o.remains : Math.max(1, Math.round(o.quantity * 0.5)));
	};

	const handlePartialRefund = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!partialOrder) return;
		setSavingPartial(true);
		try {
			const res = await apiRequest<{ message: string }>(
				`/api/admin/orders/${partialOrder.id}/partial-refund`,
				{
					method: 'POST',
					body: { remains: partialRemains },
				},
			);
			showNotification('Hoàn 1 phần thành công', res.message, 'success');
			setPartialOrder(null);
			await loadOrders();
		} catch (err: any) {
			showNotification('Lỗi hoàn 1 phần', err.message, 'danger');
		} finally {
			setSavingPartial(false);
		}
	};

	const previewPartialRefund =
		partialOrder && partialOrder.quantity > 0
			? Math.round(
					(partialOrder.charge * Math.max(0, partialRemains)) / partialOrder.quantity,
			  )
			: 0;

	return (
		<PageWrapper requireStaff title='Quản lý Đơn hàng toàn hệ thống'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='Assignment' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Quản lý toàn bộ Đơn hàng SMM Đa Nguồn</div>
						<div className='small text-muted'>
							Lọc theo nguồn API, đồng bộ tiến độ hàng loạt, hoàn tiền 1 phần
							(Partial) hoặc hủy + hoàn 100%
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					{isAdmin && (
						<>
							<Button
								color='success'
								isLight
								icon='Download'
								onClick={() =>
									downloadAdminCsv('orders').catch((err) =>
										showNotification('Lỗi xuất CSV', err.message, 'danger'),
									)
								}>
								Xuất Excel (.csv)
							</Button>
							<Button
								color='warning'
								isLight
								icon='Warning'
								isDisable={simulatingHold}
								onClick={handleSimulateFundingHold}>
								{simulatingHold && <Spinner isSmall inButton isGrow />}
								Test thiếu vốn nguồn
							</Button>
						</>
					)}
					<Button color='info' icon='Sync' isDisable={syncingAll} onClick={handleSyncAll}>
						{syncingAll && <Spinner isSmall inButton isGrow />}
						Đồng bộ tất cả nguồn
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				{awaitingSummary.length > 0 && (
					<Card className='border-danger border-opacity-50 shadow-sm mb-4 bg-l10-danger'>
						<CardBody className='py-3'>
							<div className='d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3'>
								<div className='d-flex align-items-center gap-2'>
									<Icon icon='Warning' size='2x' color='danger' />
									<div>
										<div className='fw-bold text-danger fs-5'>
											🚨 Có {totalAwaitingCount} đơn hàng đang chờ nạp vốn
											nguồn API (~{formatVnd(totalAwaitingCost)} vốn cần nạp)
										</div>
										<div className='small text-muted'>
											Khách vẫn thấy đơn bình thường (Chờ xử lý). Bạn nạp đủ
											tiền vào web nguồn bên dưới → S88 tự động đẩy chạy tiếp
											sau 1–2 phút, hoặc bấm <strong>Đẩy chạy ngay</strong>!
										</div>
									</div>
								</div>
								<Button
									size='sm'
									color={statusFilter === 'awaiting_funding' ? 'danger' : 'light'}
									onClick={() => {
										setActiveTab('orders');
										setStatusFilter(
											statusFilter === 'awaiting_funding'
												? 'all'
												: 'awaiting_funding',
										);
									}}>
									{statusFilter === 'awaiting_funding'
										? 'Hiện tất cả đơn'
										: `Chỉ lọc ${totalAwaitingCount} đơn chờ vốn`}
								</Button>
							</div>
							<div className='row g-3'>
								{awaitingSummary.map((g) => (
									<div className='col-lg-6' key={g.provider_id}>
										<div className='p-3 rounded-3 bg-white border border-danger border-opacity-25 d-flex flex-wrap justify-content-between align-items-center gap-3'>
											<div>
												<div className='fw-bold text-dark d-flex align-items-center gap-2 flex-wrap'>
													<span>{g.provider_name}</span>
													<span className='badge bg-l10-danger text-danger'>
														{g.order_count} đơn chờ
													</span>
												</div>
												<div className='small text-muted mt-1'>
													Vốn cần nạp:{' '}
													<strong className='text-danger'>
														~{formatVnd(g.total_cost)}
													</strong>{' '}
													• Khách đã trả:{' '}
													<strong className='text-success'>
														{formatVnd(g.total_charge)}
													</strong>
												</div>
												{g.site_url && (
													<a
														href={g.site_url}
														target='_blank'
														rel='noreferrer'
														className='small fw-semibold text-primary text-decoration-none'>
														Mở trang nạp tiền: {g.site_url} ↗
													</a>
												)}
											</div>
											<Button
												size='sm'
												color='success'
												icon='Bolt'
												isDisable={busyQueueProviderId === g.provider_id}
												onClick={() =>
													handleResumeProviderQueue(g.provider_id)
												}>
												{busyQueueProviderId === g.provider_id && (
													<Spinner isSmall inButton isGrow />
												)}
												Đã nạp xong → Đẩy chạy ngay
											</Button>
										</div>
									</div>
								))}
							</div>
						</CardBody>
					</Card>
				)}

				<div className='mb-4'>
					<div className='s88-hub-bar'>
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'orders' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('orders')}>
							<Icon icon='ReceiptLong' size='sm' />
							<span>Đơn hàng lẻ SMM ({orders.length})</span>
						</button>
						{isAdmin && (
							<button
								type='button'
								className={`s88-hub-tab ${
									activeTab === 'subscriptions' ? 'is-active' : ''
								}`}
								onClick={() => setActiveTab('subscriptions')}>
								<Icon icon='WorkspacePremium' size='sm' />
								<span>Gói VIP Tự động tháng ({subscriptions.length})</span>
							</button>
						)}
					</div>
				</div>

				{activeTab === 'subscriptions' ? (
					<Card className='border-0 shadow-sm'>
						<CardHeader borderSize={1}>
							<CardLabel icon='WorkspacePremium' iconColor='warning'>
								<CardTitle>
									Danh sách Gói VIP Tự động theo tháng ({subscriptions.length})
								</CardTitle>
							</CardLabel>
						</CardHeader>
						<CardBody>
							<div className='table-responsive'>
								<table className='table table-modern table-hover align-middle mb-0'>
									<thead>
										<tr>
											<th>#VIP</th>
											<th>Khách hàng</th>
											<th>Kênh / Dịch vụ</th>
											<th>Cấu hình &amp; Tiến độ</th>
											<th>Thanh toán</th>
											<th>Trạng thái</th>
											<th className='text-end'>Điều khiển</th>
										</tr>
									</thead>
									<tbody>
										{subscriptions.length === 0 ? (
											<tr>
												<td
													colSpan={7}
													className='text-center py-4 text-muted small'>
													Chưa có khách hàng nào đăng ký Gói VIP tự động.
												</td>
											</tr>
										) : (
											subscriptions.map((s) => (
												<tr key={s.id}>
													<td className='fw-bold'>#{s.id}</td>
													<td>
														<div className='fw-semibold'>
															@{s.username}
														</div>
														<div className='small text-muted'>
															Hết hạn: {formatDateTime(s.expires_at)}
														</div>
													</td>
													<td>
														<div className='fw-semibold small'>
															{s.target_label} — {s.service_name}
														</div>
														<div
															className='small text-muted text-truncate'
															style={{ maxWidth: 230 }}>
															{s.target_link}
														</div>
													</td>
													<td className='small'>
														<div>
															<strong>
																{s.posts_per_day} bài/ngày ×{' '}
																{formatNumber(s.qty_per_post)}
															</strong>{' '}
															({s.duration_days} ngày)
														</div>
														<div className='text-muted'>
															Đã chạy:{' '}
															<strong>{s.posts_delivered} bài</strong>
														</div>
													</td>
													<td className='fw-bold text-primary'>
														{formatVnd(s.total_charge)}
													</td>
													<td>
														<span
															className={`badge ${
																s.status === 'active'
																	? 'bg-l10-success text-success'
																	: s.status === 'paused'
																	? 'bg-l10-warning text-warning'
																	: 'bg-l10-danger text-danger'
															}`}>
															{s.status === 'active'
																? 'Đang chạy'
																: s.status === 'paused'
																? 'Tạm dừng'
																: s.status}
														</span>
													</td>
													<td className='text-end'>
														<div className='d-flex justify-content-end gap-1 flex-wrap'>
															<Button
																size='sm'
																color='info'
																isLight
																onClick={() =>
																	handleUpdateSubscription(s.id, {
																		posts_delivered:
																			s.posts_delivered + 1,
																	})
																}>
																+1 bài
															</Button>
															<Button
																size='sm'
																color={
																	s.status === 'active'
																		? 'warning'
																		: 'success'
																}
																isLight
																onClick={() =>
																	handleUpdateSubscription(s.id, {
																		status:
																			s.status === 'active'
																				? 'paused'
																				: 'active',
																	})
																}>
																{s.status === 'active'
																	? 'Tạm dừng'
																	: 'Bật lại'}
															</Button>
															{s.status !== 'canceled' && (
																<Button
																	size='sm'
																	color='danger'
																	isLight
																	onClick={() =>
																		handleUpdateSubscription(
																			s.id,
																			{ status: 'canceled' },
																		)
																	}>
																	Hủy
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
				) : (
					<Card className='border-0 shadow-sm'>
						<CardHeader borderSize={1}>
							<CardLabel icon='ReceiptLong' iconColor='primary'>
								<CardTitle>Đơn hàng ({orders.length})</CardTitle>
							</CardLabel>
							<div className='d-flex gap-2 flex-wrap w-100 w-xl-auto'>
								<select
									className='form-select'
									style={{ minWidth: 160, maxWidth: 220, flex: '1 1 160px' }}
									value={providerFilter}
									onChange={(e) => setProviderFilter(e.target.value)}>
									<option value='all'>Tất cả Nguồn API</option>
									{providers.map((p) => (
										<option key={p.id} value={String(p.id)}>
											#{p.id} — {p.name}
										</option>
									))}
								</select>
								<select
									className='form-select'
									style={{ minWidth: 150, maxWidth: 190, flex: '1 1 150px' }}
									value={statusFilter}
									onChange={(e) => setStatusFilter(e.target.value)}>
									<option value='all'>Tất cả trạng thái</option>
									<option value='awaiting_funding'>
										🚨 Chờ nạp vốn nguồn ({totalAwaitingCount})
									</option>
									<option value='Pending'>Chờ xử lý</option>
									<option value='Processing'>Đang xử lý</option>
									<option value='In progress'>Đang chạy</option>
									<option value='Completed'>Hoàn thành</option>
									<option value='Partial'>Hoàn 1 phần</option>
									<option value='Canceled'>Đã hủy</option>
								</select>
								<Input
									placeholder='Tìm mã đơn, username, link...'
									value={search}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setSearch(e.target.value)
									}
									style={{ minWidth: 170, maxWidth: 240, flex: '1 1 170px' }}
								/>
							</div>
						</CardHeader>
						<CardBody>
							{loading ? (
								<div className='text-center py-5'>
									<Spinner color='primary' />
								</div>
							) : (
								<div className='table-responsive'>
									<table className='table table-modern table-hover align-middle mb-0'>
										<thead>
											<tr>
												<th>#ID / Nguồn API</th>
												<th>Khách</th>
												<th>Dịch vụ & Link</th>
												<th>SL / Còn lại</th>
												<th>Thu / Vốn</th>
												<th>Trạng thái</th>
												<th className='text-end'>Xử lý nhanh</th>
											</tr>
										</thead>
										<tbody>
											{orders.map((o) => {
												const sm = getOrderStatusMeta(o.status);
												return (
													<tr key={o.id}>
														<td>
															<div className='fw-bold'>#{o.id}</div>
															<div className='small text-info fw-semibold'>
																{o.provider_name ||
																	`Nguồn #${o.provider_id || 1}`}
															</div>
															<div className='small text-muted'>
																{o.provider_order_id || o.mode}
															</div>
														</td>
														<td>
															<div className='fw-semibold'>
																@{o.username}
															</div>
															<div className='small text-muted'>
																{formatDateTime(o.created_at)}
															</div>
														</td>
														<td>
															<div className='small fw-semibold'>
																{o.service_name}
															</div>
															<div
																className='small text-muted text-truncate'
																style={{ maxWidth: 220 }}
																title={o.link}>
																{o.link}
															</div>
														</td>
														<td className='small'>
															<strong>
																{formatNumber(o.quantity)}
															</strong>
															<div className='text-muted'>
																Còn: {formatNumber(o.remains)}
															</div>
														</td>
														<td>
															<div className='fw-bold text-primary'>
																{formatVnd(o.charge)}
															</div>
															<div className='small text-muted'>
																Vốn: {formatVnd(o.provider_cost)}
															</div>
														</td>
														<td>
															{Boolean(o.awaiting_funding) ? (
																<div>
																	<span className='badge bg-l10-danger text-danger px-2 py-1'>
																		💰 Chờ nạp vốn nguồn
																	</span>
																	{o.funding_error && (
																		<div
																			className='small text-danger mt-1 text-truncate'
																			style={{
																				maxWidth: 180,
																			}}
																			title={o.funding_error}>
																			{o.funding_error}
																		</div>
																	)}
																</div>
															) : (
																<span
																	className={`badge bg-l10-${sm.color} text-${sm.color} px-2 py-1`}>
																	{sm.label}
																</span>
															)}
														</td>
														<td className='text-end'>
															<div className='d-flex justify-content-end gap-1 flex-wrap'>
																{isAdmin &&
																	Boolean(o.awaiting_funding) && (
																		<Button
																			size='sm'
																			color='success'
																			icon='Bolt'
																			isDisable={
																				busyRetryOrderId ===
																				o.id
																			}
																			onClick={() =>
																				handleRetryOrder(
																					o.id,
																				)
																			}>
																			{busyRetryOrderId ===
																				o.id && (
																				<Spinner
																					isSmall
																					inButton
																					isGrow
																				/>
																			)}
																			Đẩy chạy ngay
																		</Button>
																	)}
																{isAdmin &&
																	![
																		'Completed',
																		'Canceled',
																		'Partial',
																	].includes(o.status) && (
																		<>
																			<Button
																				size='sm'
																				color='success'
																				isLight
																				onClick={() =>
																					handleChangeStatus(
																						o.id,
																						'Completed',
																					)
																				}>
																				Xong
																			</Button>
																			<Button
																				size='sm'
																				color='warning'
																				isLight
																				onClick={() =>
																					openPartialModal(
																						o,
																					)
																				}>
																				Hoàn 1 phần
																			</Button>
																		</>
																	)}
																{isAdmin &&
																	![
																		'Canceled',
																		'Partial',
																	].includes(o.status) && (
																		<Button
																			size='sm'
																			color='danger'
																			isLight
																			onClick={() =>
																				handleChangeStatus(
																					o.id,
																					'Canceled',
																					true,
																				)
																			}>
																			Hủy & Hoàn
																		</Button>
																	)}
																{!isAdmin && (
																	<span className='small text-muted'>
																		Chỉ xem / Đồng bộ
																	</span>
																)}
															</div>
														</td>
													</tr>
												);
											})}
										</tbody>
									</table>
								</div>
							)}
						</CardBody>
					</Card>
				)}
			</Page>

			{/* Partial Refund Modal */}
			<Modal
				isOpen={Boolean(partialOrder)}
				setIsOpen={(open) => {
					if (!open) setPartialOrder(null);
				}}
				isCentered
				titleId='partial-modal'>
				<ModalHeader
					setIsOpen={(open) => {
						if (!open) setPartialOrder(null);
					}}>
					<ModalTitle id='partial-modal'>
						Hoàn tiền 1 phần (Partial) — Đơn #{partialOrder?.id}
					</ModalTitle>
				</ModalHeader>
				<form onSubmit={handlePartialRefund}>
					<ModalBody>
						{partialOrder && (
							<>
								<div className='small text-muted mb-3'>
									Tổng đặt: <strong>{formatNumber(partialOrder.quantity)}</strong>{' '}
									• Khách đã thanh toán:{' '}
									<strong>{formatVnd(partialOrder.charge)}</strong>
								</div>
								<div className='mb-3'>
									<label htmlFor='part-rem' className='form-label small fw-bold'>
										Số lượng còn thiếu (Remains) cần hoàn lại
									</label>
									<Input
										id='part-rem'
										type='number'
										min={1}
										max={partialOrder.quantity}
										value={partialRemains}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setPartialRemains(Number(e.target.value))
										}
										required
									/>
								</div>
								<div className='p-3 rounded-3 bg-l10-warning'>
									Số tiền tự động hoàn lại vào ví khách{' '}
									<strong>@{partialOrder.username}</strong>:{' '}
									<span className='fw-bold text-primary fs-5'>
										{formatVnd(previewPartialRefund)}
									</span>
								</div>
							</>
						)}
					</ModalBody>
					<ModalFooter>
						<Button color='light' onClick={() => setPartialOrder(null)}>
							Đóng
						</Button>
						<Button type='submit' color='warning' isDisable={savingPartial}>
							{savingPartial && <Spinner isSmall inButton isGrow />}
							Xác nhận hoàn 1 phần
						</Button>
					</ModalFooter>
				</form>
			</Modal>
		</PageWrapper>
	);
};

export default AdminOrdersPage;
