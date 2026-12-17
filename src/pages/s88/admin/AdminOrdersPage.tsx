import React, { useCallback, useEffect, useState } from 'react';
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
import {
	apiRequest,
	formatDateTime,
	formatNumber,
	formatVnd,
	getOrderStatusMeta,
	IApiProvider,
	ISmmOrder,
} from '../../../services/api';

const AdminOrdersPage = () => {
	const [orders, setOrders] = useState<ISmmOrder[]>([]);
	const [providers, setProviders] = useState<IApiProvider[]>([]);
	const [loading, setLoading] = useState<boolean>(true);
	const [syncingAll, setSyncingAll] = useState<boolean>(false);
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
			const [ordRes, provRes] = await Promise.all([
				apiRequest<{ orders: ISmmOrder[] }>(`/api/admin/orders?${params.toString()}`),
				apiRequest<{ providers: IApiProvider[] }>('/api/admin/providers'),
			]);
			setOrders(ordRes.orders || []);
			setProviders(provRes.providers || []);
		} catch (err: any) {
			showNotification('Lỗi tải đơn hàng', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, [statusFilter, providerFilter, search]);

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
		<PageWrapper requireAdmin title='Quản lý Đơn hàng toàn hệ thống'>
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
					<Button color='info' icon='Sync' isDisable={syncingAll} onClick={handleSyncAll}>
						{syncingAll && <Spinner isSmall inButton isGrow />}
						Đồng bộ tất cả nguồn
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page>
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
														<strong>{formatNumber(o.quantity)}</strong>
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
														<span
															className={`badge bg-l10-${sm.color} text-${sm.color} px-2 py-1`}>
															{sm.label}
														</span>
													</td>
													<td className='text-end'>
														<div className='d-flex justify-content-end gap-1 flex-wrap'>
															{![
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
																			openPartialModal(o)
																		}>
																		Hoàn 1 phần
																	</Button>
																</>
															)}
															{!['Canceled', 'Partial'].includes(
																o.status,
															) && (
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
