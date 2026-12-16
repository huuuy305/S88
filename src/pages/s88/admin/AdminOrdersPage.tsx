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
import showNotification from '../../../components/extras/showNotification';
import {
	apiRequest,
	formatDateTime,
	formatNumber,
	formatVnd,
	getOrderStatusMeta,
	ISmmOrder,
} from '../../../services/api';

const AdminOrdersPage = () => {
	const [orders, setOrders] = useState<ISmmOrder[]>([]);
	const [loading, setLoading] = useState<boolean>(true);
	const [syncingAll, setSyncingAll] = useState<boolean>(false);
	const [statusFilter, setStatusFilter] = useState<string>('all');
	const [search, setSearch] = useState<string>('');

	const loadOrders = useCallback(async () => {
		setLoading(true);
		try {
			const params = new URLSearchParams();
			if (statusFilter !== 'all') params.set('status', statusFilter);
			if (search.trim()) params.set('q', search.trim());
			const res = await apiRequest<{ orders: ISmmOrder[] }>(
				`/api/admin/orders?${params.toString()}`,
			);
			setOrders(res.orders || []);
		} catch (err: any) {
			showNotification('Lỗi tải đơn hàng', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, [statusFilter, search]);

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

	return (
		<PageWrapper requireAdmin title='Quản lý Đơn hàng toàn hệ thống'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='Assignment' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Quản lý toàn bộ Đơn hàng khách đặt</div>
						<div className='small text-muted'>
							Đồng bộ trạng thái hàng loạt với Baostar API, hoàn thành hoặc hủy + hoàn
							tiền cho khách
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<Button color='info' icon='Sync' isDisable={syncingAll} onClick={handleSyncAll}>
						{syncingAll && <Spinner isSmall inButton isGrow />}
						Đồng bộ trạng thái tất cả đơn
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				<Card className='border-0 shadow-sm'>
					<CardHeader borderSize={1}>
						<CardLabel icon='ReceiptLong' iconColor='primary'>
							<CardTitle>Đơn hàng ({orders.length})</CardTitle>
						</CardLabel>
						<div className='d-flex gap-2 flex-wrap'>
							<select
								className='form-select'
								style={{ width: 170 }}
								value={statusFilter}
								onChange={(e) => setStatusFilter(e.target.value)}>
								<option value='all'>Tất cả trạng thái</option>
								<option value='Pending'>Chờ xử lý</option>
								<option value='Processing'>Đang xử lý</option>
								<option value='In progress'>Đang chạy</option>
								<option value='Completed'>Hoàn thành</option>
								<option value='Canceled'>Đã hủy</option>
							</select>
							<Input
								placeholder='Tìm mã đơn, username, link...'
								value={search}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setSearch(e.target.value)
								}
								style={{ width: 240 }}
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
											<th>#ID / Nguồn</th>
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
															style={{ maxWidth: 230 }}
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
															{o.status !== 'Completed' &&
																o.status !== 'Canceled' && (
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
																		Hoàn thành
																	</Button>
																)}
															{o.status !== 'Canceled' && (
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
																	Hủy & Hoàn tiền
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
		</PageWrapper>
	);
};

export default AdminOrdersPage;
