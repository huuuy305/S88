import React, { useCallback, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../layout/SubHeader/SubHeader';
import Page from '../../layout/Page/Page';
import Card, { CardBody, CardHeader, CardLabel, CardTitle } from '../../components/bootstrap/Card';
import Button from '../../components/bootstrap/Button';
import Icon from '../../components/icon/Icon';
import Input from '../../components/bootstrap/forms/Input';
import Spinner from '../../components/bootstrap/Spinner';
import showNotification from '../../components/extras/showNotification';
import AuthContext from '../../contexts/authContext';
import { OrderHistoryHubTabs } from '../../components/s88/SmmHubTabs';
import BrandLogo from '../../components/s88/BrandLogo';
import {
	apiRequest,
	copyTextToClipboard,
	formatDateTime,
	formatNumber,
	formatServiceDisplayName,
	formatVnd,
	getOrderStatusMeta,
	ISmmOrder,
	ISmmUser,
} from '../../services/api';

const STATUS_TABS = [
	{ key: 'all', label: 'Tất cả' },
	{ key: 'Pending', label: 'Chờ xử lý' },
	{ key: 'Processing', label: 'Đang xử lý' },
	{ key: 'In progress', label: 'Đang chạy' },
	{ key: 'Completed', label: 'Hoàn thành' },
	{ key: 'Partial', label: 'Hoàn 1 phần' },
	{ key: 'Canceled', label: 'Đã hủy' },
];

const OrdersPage = () => {
	const { setCurrentUser } = useContext(AuthContext);
	const navigate = useNavigate();
	const [orders, setOrders] = useState<ISmmOrder[]>([]);
	const [loading, setLoading] = useState<boolean>(true);
	const [syncingAll, setSyncingAll] = useState<boolean>(false);
	const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
	const [openMenuOrderId, setOpenMenuOrderId] = useState<number | null>(null);

	const [statusFilter, setStatusFilter] = useState<string>('all');
	const [search, setSearch] = useState<string>('');

	useEffect(() => {
		if (openMenuOrderId === null) return undefined;
		const onDocClick = (e: MouseEvent) => {
			const target = e.target as HTMLElement | null;
			if (!target?.closest('.s88-ord-menu-wrap')) {
				setOpenMenuOrderId(null);
			}
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') setOpenMenuOrderId(null);
		};
		document.addEventListener('mousedown', onDocClick);
		document.addEventListener('keydown', onKey);
		return () => {
			document.removeEventListener('mousedown', onDocClick);
			document.removeEventListener('keydown', onKey);
		};
	}, [openMenuOrderId]);

	const loadOrders = useCallback(async () => {
		setLoading(true);
		try {
			const params = new URLSearchParams();
			if (statusFilter !== 'all') params.set('status', statusFilter);
			if (search.trim()) params.set('q', search.trim());
			const res = await apiRequest<{ orders: ISmmOrder[] }>(
				`/api/orders?${params.toString()}`,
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
			const res = await apiRequest<{ updated_count: number }>('/api/orders/sync-mine', {
				method: 'POST',
			});
			showNotification(
				'Đã đồng bộ trạng thái',
				`Cập nhật tiến độ cho ${res.updated_count} đơn đang chạy.`,
				'info',
			);
			await loadOrders();
		} catch (err: any) {
			showNotification('Lỗi đồng bộ', err.message, 'danger');
		} finally {
			setSyncingAll(false);
		}
	};

	const handleSyncOne = async (orderId: number) => {
		setBusyOrderId(orderId);
		try {
			const res = await apiRequest<{ order: ISmmOrder }>(`/api/orders/${orderId}/sync`, {
				method: 'POST',
			});
			setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
			showNotification(
				'Đã cập nhật đơn',
				`Đơn #${orderId}: ${getOrderStatusMeta(res.order.status).label}`,
				'info',
			);
		} catch (err: any) {
			showNotification('Lỗi cập nhật đơn', err.message, 'danger');
		} finally {
			setBusyOrderId(null);
		}
	};

	const handleRefill = async (orderId: number) => {
		setBusyOrderId(orderId);
		try {
			const res = await apiRequest<{ order: ISmmOrder; message: string }>(
				`/api/orders/${orderId}/refill`,
				{ method: 'POST' },
			);
			setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
			showNotification('Bảo hành thành công', res.message, 'success');
		} catch (err: any) {
			showNotification('Không thể bảo hành', err.message, 'danger');
		} finally {
			setBusyOrderId(null);
		}
	};

	const handleCancelOrder = async (orderId: number) => {
		if (
			!window.confirm(
				`Bạn chắc chắn muốn gửi yêu cầu hủy đơn #${orderId}? Nếu máy chủ chấp nhận hủy, tiền sẽ tự động hoàn 100% về ví của bạn.`,
			)
		) {
			return;
		}
		setBusyOrderId(orderId);
		try {
			const res = await apiRequest<{
				order: ISmmOrder;
				user?: ISmmUser;
				message: string;
			}>(`/api/orders/${orderId}/cancel`, { method: 'POST' });
			setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
			if (res.user) setCurrentUser(res.user);
			showNotification('Yêu cầu hủy đơn', res.message, 'success');
		} catch (err: any) {
			showNotification('Không thể hủy đơn', err.message, 'warning');
		} finally {
			setBusyOrderId(null);
		}
	};

	return (
		<PageWrapper title='Lịch sử đơn hàng'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='ReceiptLong' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Lịch sử đơn hàng</div>
						<div className='small text-muted'>
							Theo dõi tiến độ và yêu cầu bảo hành (Refill)
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<Button
						color='info'
						isLight
						icon='Refresh'
						isDisable={syncingAll}
						onClick={handleSyncAll}>
						{syncingAll && <Spinner isSmall inButton isGrow />}
						Đồng bộ tiến độ
					</Button>
					<Button
						color='light'
						icon='SupportAgent'
						className='border fw-semibold'
						onClick={() => navigate('/tickets')}>
						Gửi bảo hành
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				<OrderHistoryHubTabs />
				<Card className='border-0 shadow-sm'>
					<CardHeader borderSize={1}>
						<CardLabel icon='FilterList' iconColor='primary'>
							<CardTitle>Danh sách đơn hàng ({orders.length})</CardTitle>
						</CardLabel>
						<div className='w-100 w-sm-auto' style={{ maxWidth: 300 }}>
							<Input
								placeholder='Tìm mã đơn, link, tên dịch vụ...'
								value={search}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setSearch(e.target.value)
								}
							/>
						</div>
					</CardHeader>
					<CardBody>
						<div className='s88-scroll-x mb-4'>
							{STATUS_TABS.map((tab) => (
								<Button
									key={tab.key}
									size='sm'
									color={statusFilter === tab.key ? 'primary' : 'light'}
									isLight={statusFilter !== tab.key}
									onClick={() => setStatusFilter(tab.key)}>
									{tab.label}
								</Button>
							))}
						</div>

						{loading ? (
							<div className='text-center py-5'>
								<Spinner color='primary' />
							</div>
						) : orders.length === 0 ? (
							<div className='text-center py-5 text-muted'>
								Chưa có đơn hàng nào khớp bộ lọc.
							</div>
						) : (
							<>
								{/* Desktop Table */}
								<div className='table-responsive s88-orders-table-wrap d-none d-md-block'>
									<table className='table table-modern table-hover align-middle mb-0'>
										<thead>
											<tr>
												<th>Mã đơn</th>
												<th>Dịch vụ & Link</th>
												<th>Tiến độ</th>
												<th>Thành tiền</th>
												<th>Trạng thái</th>
												<th>Thời gian</th>
												<th className='text-end'>Thao tác</th>
											</tr>
										</thead>
										<tbody>
											{orders.map((o, rowIdx) => {
												const sm = getOrderStatusMeta(o.status);
												const delivered = Math.max(
													0,
													o.quantity - o.remains,
												);
												const pct =
													o.status === 'Completed'
														? 100
														: o.quantity > 0
														? Math.min(
																100,
																Math.round(
																	(delivered / o.quantity) * 100,
																),
														  )
														: 0;
												const canRefill =
													Boolean(o.refill_available) &&
													['Completed', 'Partial'].includes(o.status);
												const canCancel =
													Boolean(o.cancel_available) &&
													!o.cancel_requested &&
													!['Completed', 'Canceled', 'Partial'].includes(
														o.status,
													);

												const dtParts = formatDateTime(o.created_at).split(
													' ',
												);
												const timePart = dtParts[0] || '';
												const datePart = dtParts.slice(1).join(' ');

												return (
													<tr key={o.id} className='s88-order-row'>
														<td className='text-nowrap'>
															<button
																type='button'
																className='s88-order-id-pill'
																title='Bấm để sao chép mã đơn'
																onClick={async () => {
																	await copyTextToClipboard(
																		String(o.id),
																	);
																	showNotification(
																		'Đã sao chép',
																		`Mã đơn #${o.id}`,
																		'info',
																	);
																}}>
																#{o.id}
															</button>
														</td>
														<td
															style={{
																minWidth: 260,
																maxWidth: 340,
															}}>
															<div className='d-flex align-items-start gap-2'>
																<div className='flex-shrink-0 mt-1'>
																	<BrandLogo
																		brand={o.platform}
																		size={24}
																	/>
																</div>
																<div className='min-w-0 flex-grow-1'>
																	<div className='d-flex align-items-center gap-1 flex-wrap mb-1'>
																		<span className='fw-semibold small lh-sm text-truncate'>
																			{formatServiceDisplayName(
																				o.service_name,
																			)}
																		</span>
																		{Number(o.drip_runs || 1) >
																			1 && (
																			<span className='badge bg-l10-info text-info'>
																				Drip {o.drip_runs}x
																			</span>
																		)}
																		{o.voucher_code && (
																			<span className='badge bg-l10-success text-success'>
																				{o.voucher_code}
																			</span>
																		)}
																	</div>
																	<div className='d-flex align-items-center gap-1'>
																		<span
																			className='text-muted text-truncate d-inline-block'
																			style={{
																				maxWidth: 235,
																				fontSize: '0.76rem',
																			}}
																			title={o.link}>
																			{o.link}
																		</span>
																		<button
																			type='button'
																			className='s88-ord-copy-btn'
																			title='Sao chép link'
																			aria-label='Sao chép link'
																			onClick={async () => {
																				await copyTextToClipboard(
																					o.link,
																				);
																				showNotification(
																					'Đã sao chép link',
																					o.link,
																					'info',
																				);
																			}}>
																			<Icon
																				icon='ContentCopy'
																				size='sm'
																			/>
																		</button>
																	</div>
																</div>
															</div>
														</td>
														<td style={{ minWidth: 165 }}>
															<div
																className='d-flex justify-content-between align-items-center mb-1'
																style={{ fontSize: '0.78rem' }}>
																<span className='fw-semibold s88-num'>
																	{formatNumber(o.quantity)}
																</span>
																<span className='text-muted fw-semibold s88-num'>
																	{pct}%
																</span>
															</div>
															<div
																className='progress rounded-pill'
																style={{ height: 5 }}>
																<div
																	className={`progress-bar bg-${sm.color} rounded-pill`}
																	style={{ width: `${pct}%` }}
																/>
															</div>
															<div
																className='text-muted mt-1 text-nowrap'
																style={{ fontSize: '0.72rem' }}>
																Gốc {formatNumber(o.start_count)} ·
																Còn {formatNumber(o.remains)}
															</div>
														</td>
														<td className='text-nowrap'>
															<div className='fw-bold text-primary s88-num'>
																{formatVnd(o.charge)}
															</div>
															{Number(o.discount_amount || 0) > 0 && (
																<div
																	className='text-success fw-normal'
																	style={{ fontSize: '0.72rem' }}>
																	-{formatVnd(o.discount_amount)}
																</div>
															)}
														</td>
														<td className='text-nowrap'>
															<span
																className={`s88-ord-status-pill is-${sm.color}`}>
																<span className='s88-ord-status-dot' />
																<span>{sm.label}</span>
															</span>
															{o.refill_id && (
																<div
																	className='text-success mt-1'
																	style={{ fontSize: '0.72rem' }}>
																	BH:{' '}
																	{o.refill_status || 'Đã gửi'}
																</div>
															)}
															{Boolean(o.cancel_requested) &&
																o.status !== 'Canceled' && (
																	<div
																		className='text-warning mt-1 fw-semibold'
																		style={{
																			fontSize: '0.72rem',
																		}}>
																		Đang chờ hủy
																	</div>
																)}
														</td>
														<td className='text-nowrap'>
															<div
																className='fw-medium text-body s88-num'
																style={{ fontSize: '0.79rem' }}>
																{timePart}
															</div>
															<div
																className='text-muted s88-num'
																style={{ fontSize: '0.72rem' }}>
																{datePart}
															</div>
														</td>
														<td className='text-end text-nowrap'>
															<div className='s88-ord-menu-wrap'>
																{canRefill ? (
																	<button
																		type='button'
																		disabled={
																			busyOrderId === o.id
																		}
																		className='s88-ord-act-btn is-success has-label'
																		onClick={() =>
																			handleRefill(o.id)
																		}>
																		<Icon
																			icon='Verified'
																			size='sm'
																		/>
																		<span>Bảo hành</span>
																	</button>
																) : (
																	<button
																		type='button'
																		className='s88-ord-act-btn is-neutral has-label'
																		onClick={() =>
																			navigate(
																				`/new-order?reorder=${o.id}`,
																			)
																		}>
																		<Icon
																			icon='Replay'
																			size='sm'
																		/>
																		<span>Đặt lại</span>
																	</button>
																)}

																<button
																	type='button'
																	className={`s88-ord-more-btn ${
																		openMenuOrderId === o.id
																			? 'is-open'
																			: ''
																	}`}
																	aria-label='Thao tác khác'
																	title='Thao tác khác'
																	onClick={() =>
																		setOpenMenuOrderId((prev) =>
																			prev === o.id
																				? null
																				: o.id,
																		)
																	}>
																	<Icon
																		icon='MoreHoriz'
																		size='sm'
																	/>
																</button>

																{openMenuOrderId === o.id && (
																	<div
																		className={`s88-ord-menu ${
																			orders.length > 2 &&
																			rowIdx >=
																				orders.length - 2
																				? 'is-up'
																				: ''
																		}`}>
																		{![
																			'Completed',
																			'Canceled',
																		].includes(o.status) && (
																			<button
																				type='button'
																				disabled={
																					busyOrderId ===
																					o.id
																				}
																				className='s88-ord-menu-item'
																				onClick={() => {
																					setOpenMenuOrderId(
																						null,
																					);
																					handleSyncOne(
																						o.id,
																					);
																				}}>
																				<Icon
																					icon='Sync'
																					size='sm'
																					color='info'
																				/>
																				<span>
																					Cập nhật tiến độ
																				</span>
																			</button>
																		)}
																		{canRefill && (
																			<button
																				type='button'
																				className='s88-ord-menu-item'
																				onClick={() => {
																					setOpenMenuOrderId(
																						null,
																					);
																					navigate(
																						`/new-order?reorder=${o.id}`,
																					);
																				}}>
																				<Icon
																					icon='Replay'
																					size='sm'
																					color='primary'
																				/>
																				<span>
																					Đặt lại đơn này
																				</span>
																			</button>
																		)}
																		<button
																			type='button'
																			className='s88-ord-menu-item'
																			onClick={() => {
																				setOpenMenuOrderId(
																					null,
																				);
																				navigate(
																					`/tickets?orderId=${o.id}`,
																				);
																			}}>
																			<Icon
																				icon='SupportAgent'
																				size='sm'
																			/>
																			<span>
																				Gửi phiếu hỗ trợ
																			</span>
																		</button>
																		{canCancel && (
																			<button
																				type='button'
																				disabled={
																					busyOrderId ===
																					o.id
																				}
																				className='s88-ord-menu-item is-danger'
																				onClick={() => {
																					setOpenMenuOrderId(
																						null,
																					);
																					handleCancelOrder(
																						o.id,
																					);
																				}}>
																				<Icon
																					icon='Cancel'
																					size='sm'
																				/>
																				<span>
																					Yêu cầu hủy đơn
																				</span>
																			</button>
																		)}
																	</div>
																)}
															</div>
														</td>
													</tr>
												);
											})}
										</tbody>
									</table>
								</div>

								{/* Mobile Card View */}
								<div className='d-md-none d-flex flex-column gap-3'>
									{orders.map((o) => {
										const sm = getOrderStatusMeta(o.status);
										const delivered = Math.max(0, o.quantity - o.remains);
										const pct =
											o.status === 'Completed'
												? 100
												: o.quantity > 0
												? Math.min(
														100,
														Math.round((delivered / o.quantity) * 100),
												  )
												: 0;
										const canRefill =
											Boolean(o.refill_available) &&
											['Completed', 'Partial'].includes(o.status);
										const canCancel =
											Boolean(o.cancel_available) &&
											!o.cancel_requested &&
											!['Completed', 'Canceled', 'Partial'].includes(
												o.status,
											);

										return (
											<div key={o.id} className='p-3 rounded-3 border'>
												<div className='d-flex justify-content-between align-items-center mb-2'>
													<div className='fw-bold d-flex align-items-center gap-2'>
														<BrandLogo brand={o.platform} size={18} />
														<span>Đơn #{o.id}</span>
													</div>
													<span
														className={`badge bg-l10-${sm.color} text-${sm.color}`}>
														{sm.label}
													</span>
												</div>
												<div className='fw-semibold small mb-1 d-flex align-items-center gap-1 flex-wrap'>
													<span>{o.service_name}</span>
													{Number(o.drip_runs || 1) > 1 && (
														<span className='badge bg-l10-info text-info'>
															Drip {o.drip_runs}x
														</span>
													)}
													{o.voucher_code && (
														<span className='badge bg-l10-success text-success'>
															Mã {o.voucher_code}
														</span>
													)}
												</div>
												<div className='small text-muted text-truncate mb-2'>
													{o.link}
												</div>
												<div className='d-flex justify-content-between small mb-1'>
													<span>
														SL:{' '}
														<strong>{formatNumber(o.quantity)}</strong>{' '}
														(Còn {formatNumber(o.remains)})
													</span>
													<span className='fw-bold text-primary'>
														{formatVnd(o.charge)}
													</span>
												</div>
												<div
													className='progress mb-2'
													style={{ height: 6 }}>
													<div
														className={`progress-bar bg-${sm.color}`}
														style={{ width: `${pct}%` }}
													/>
												</div>
												<div className='d-flex justify-content-between align-items-center pt-2 border-top flex-wrap gap-2'>
													<span className='small text-muted'>
														{formatDateTime(o.created_at)}
													</span>
													<div className='d-flex gap-1'>
														{!['Completed', 'Canceled'].includes(
															o.status,
														) && (
															<Button
																size='sm'
																color='info'
																isLight
																icon='Sync'
																isDisable={busyOrderId === o.id}
																onClick={() => handleSyncOne(o.id)}>
																Sync
															</Button>
														)}
														{canCancel && (
															<Button
																size='sm'
																color='danger'
																isLight
																icon='Cancel'
																isDisable={busyOrderId === o.id}
																onClick={() =>
																	handleCancelOrder(o.id)
																}>
																Hủy
															</Button>
														)}
														{canRefill && (
															<Button
																size='sm'
																color='success'
																isLight
																icon='Verified'
																isDisable={busyOrderId === o.id}
																onClick={() => handleRefill(o.id)}>
																Refill
															</Button>
														)}
														<Button
															size='sm'
															color='primary'
															isLight
															icon='Replay'
															onClick={() =>
																navigate(
																	`/new-order?reorder=${o.id}`,
																)
															}>
															Đặt lại
														</Button>
														<Button
															size='sm'
															color='light'
															icon='SupportAgent'
															onClick={() =>
																navigate(`/tickets?orderId=${o.id}`)
															}>
															Hỗ trợ
														</Button>
													</div>
												</div>
											</div>
										);
									})}
								</div>
							</>
						)}
					</CardBody>
				</Card>
			</Page>
		</PageWrapper>
	);
};

export default OrdersPage;
