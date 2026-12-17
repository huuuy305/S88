import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../layout/SubHeader/SubHeader';
import Page from '../../layout/Page/Page';
import Card, { CardBody, CardHeader, CardLabel, CardTitle } from '../../components/bootstrap/Card';
import Button from '../../components/bootstrap/Button';
import Icon from '../../components/icon/Icon';
import Spinner from '../../components/bootstrap/Spinner';
import Modal, {
	ModalBody,
	ModalFooter,
	ModalHeader,
	ModalTitle,
} from '../../components/bootstrap/Modal';
import showNotification from '../../components/extras/showNotification';
import {
	apiRequest,
	copyTextToClipboard,
	downloadTextFile,
	formatDateTime,
	formatNumber,
	formatVnd,
	IResourceOrder,
	IResourceStockItem,
} from '../../services/api';

const ResourceOrdersPage = () => {
	const navigate = useNavigate();
	const [orders, setOrders] = useState<IResourceOrder[]>([]);
	const [loading, setLoading] = useState<boolean>(true);

	const [viewModalOpen, setViewModalOpen] = useState<boolean>(false);
	const [viewingOrder, setViewingOrder] = useState<IResourceOrder | null>(null);
	const [viewingItems, setViewingItems] = useState<IResourceStockItem[]>([]);
	const [loadingItems, setLoadingItems] = useState<boolean>(false);

	const loadOrders = useCallback(async () => {
		setLoading(true);
		try {
			const res = await apiRequest<{ orders: IResourceOrder[] }>('/api/resources/orders');
			setOrders(res.orders || []);
		} catch (err: any) {
			showNotification('Lỗi tải đơn tài nguyên', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadOrders();
	}, [loadOrders]);

	const openOrderItems = async (order: IResourceOrder) => {
		setViewingOrder(order);
		setViewingItems([]);
		setViewModalOpen(true);
		setLoadingItems(true);
		try {
			const res = await apiRequest<{ order: IResourceOrder; items: IResourceStockItem[] }>(
				`/api/resources/orders/${order.id}`,
			);
			setViewingItems(res.items || []);
		} catch (err: any) {
			showNotification('Lỗi tải dữ liệu đơn', err.message, 'danger');
		} finally {
			setLoadingItems(false);
		}
	};

	const joinedText = viewingItems.map((i) => i.content).join('\n');

	return (
		<PageWrapper title='Tài nguyên đã mua'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='ReceiptLong' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Lịch sử Tài nguyên số đã mua</div>
						<div className='small text-muted'>
							Xem lại dữ liệu tài khoản/proxy đã bàn giao, sao chép hoặc tải file{' '}
							<code>.txt</code> mọi lúc
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<Button
						color='primary'
						icon='Storefront'
						onClick={() => navigate('/resources')}>
						Mua thêm tài nguyên
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				<Card className='border-0 shadow-sm'>
					<CardHeader borderSize={1}>
						<CardLabel icon='Storefront' iconColor='primary'>
							<CardTitle>Đơn hàng tài nguyên ({orders.length})</CardTitle>
						</CardLabel>
						<Button size='sm' color='light' icon='Refresh' onClick={loadOrders}>
							Làm mới
						</Button>
					</CardHeader>
					<CardBody>
						{loading ? (
							<div className='text-center py-5'>
								<Spinner color='primary' />
							</div>
						) : orders.length === 0 ? (
							<div className='text-center py-5 text-muted'>
								Bạn chưa mua tài nguyên nào.{' '}
								<Button
									size='sm'
									color='primary'
									isLink
									onClick={() => navigate('/resources')}>
									Vào kho tài nguyên ngay!
								</Button>
							</div>
						) : (
							<>
								<div className='table-responsive d-none d-md-block'>
									<table className='table table-modern table-hover align-middle mb-0'>
										<thead>
											<tr>
												<th>Mã đơn</th>
												<th>Sản phẩm tài nguyên</th>
												<th>Số lượng</th>
												<th>Đơn giá</th>
												<th>Tổng tiền</th>
												<th>Thời gian mua</th>
												<th className='text-end'>Dữ liệu</th>
											</tr>
										</thead>
										<tbody>
											{orders.map((o) => (
												<tr key={o.id}>
													<td className='fw-bold'>
														<code>{o.order_code}</code>
													</td>
													<td>
														<div className='fw-semibold'>
															{o.product_name}
														</div>
														<div className='small text-muted'>
															{o.category}
														</div>
													</td>
													<td className='fw-bold'>
														{formatNumber(o.quantity)}
													</td>
													<td className='small text-muted'>
														{formatVnd(o.unit_price)}
													</td>
													<td className='fw-bold text-primary'>
														{formatVnd(o.total_price)}
													</td>
													<td className='small text-muted'>
														{formatDateTime(o.created_at)}
													</td>
													<td className='text-end'>
														<Button
															size='sm'
															color='primary'
															isLight
															icon='Visibility'
															onClick={() => openOrderItems(o)}>
															Xem & Tải .TXT
														</Button>
													</td>
												</tr>
											))}
										</tbody>
									</table>
								</div>

								{/* Mobile Card View */}
								<div className='d-md-none d-flex flex-column gap-3'>
									{orders.map((o) => (
										<div key={o.id} className='p-3 rounded-3 border'>
											<div className='d-flex justify-content-between align-items-center mb-1'>
												<code className='fw-bold'>{o.order_code}</code>
												<span className='badge bg-l10-success text-success'>
													SL: {formatNumber(o.quantity)}
												</span>
											</div>
											<div className='fw-bold small mb-1'>
												{o.product_name}
											</div>
											<div className='small text-muted mb-2'>
												{o.category} • {formatDateTime(o.created_at)}
											</div>
											<div className='d-flex justify-content-between align-items-center pt-2 border-top'>
												<span className='fw-bold text-primary'>
													{formatVnd(o.total_price)}
												</span>
												<Button
													size='sm'
													color='primary'
													isLight
													icon='Visibility'
													onClick={() => openOrderItems(o)}>
													Xem & Tải .TXT
												</Button>
											</div>
										</div>
									))}
								</div>
							</>
						)}
					</CardBody>
				</Card>
			</Page>

			<Modal
				isOpen={viewModalOpen}
				setIsOpen={setViewModalOpen}
				size='lg'
				isCentered
				titleId='view-res-order'>
				<ModalHeader setIsOpen={setViewModalOpen}>
					<ModalTitle id='view-res-order'>
						Dữ liệu đơn {viewingOrder?.order_code} ({viewingOrder?.quantity} tài nguyên)
					</ModalTitle>
				</ModalHeader>
				<ModalBody>
					{loadingItems ? (
						<div className='text-center py-4'>
							<Spinner color='primary' />
						</div>
					) : (
						<>
							<div className='small fw-bold mb-2'>{viewingOrder?.product_name}</div>
							<textarea
								readOnly
								className='form-control font-monospace small'
								rows={Math.min(12, Math.max(5, viewingItems.length + 1))}
								value={joinedText}
							/>
						</>
					)}
				</ModalBody>
				<ModalFooter>
					<Button
						color='info'
						isLight
						icon='ContentCopy'
						isDisable={viewingItems.length === 0}
						onClick={async () => {
							await copyTextToClipboard(joinedText);
							showNotification(
								'Đã sao chép',
								`Đã copy ${viewingItems.length} dòng dữ liệu.`,
								'success',
							);
						}}>
						Copy toàn bộ
					</Button>
					<Button
						color='success'
						icon='ReceiptLong'
						isDisable={viewingItems.length === 0}
						onClick={() =>
							downloadTextFile(
								`${viewingOrder?.order_code || 's88-resource'}.txt`,
								joinedText,
							)
						}>
						Tải file .TXT
					</Button>
					<Button color='light' onClick={() => setViewModalOpen(false)}>
						Đóng
					</Button>
				</ModalFooter>
			</Modal>
		</PageWrapper>
	);
};

export default ResourceOrdersPage;
