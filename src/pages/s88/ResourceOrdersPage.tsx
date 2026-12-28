import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../layout/SubHeader/SubHeader';
import Page from '../../layout/Page/Page';
import Card, { CardBody, CardHeader } from '../../components/bootstrap/Card';
import Button from '../../components/bootstrap/Button';
import Icon from '../../components/icon/Icon';
import Spinner from '../../components/bootstrap/Spinner';
import Modal, {
	ModalBody,
	ModalFooter,
	ModalHeader,
	ModalTitle,
} from '../../components/bootstrap/Modal';
import Input from '../../components/bootstrap/forms/Input';
import showNotification from '../../components/extras/showNotification';
import { OrderHistoryHubTabs } from '../../components/s88/SmmHubTabs';
import {
	apiRequest,
	copyTextToClipboard,
	downloadTextFile,
	formatDateTime,
	formatNumber,
	formatVnd,
	IResourceOrder,
	IResourceStockItem,
	IResourceWarrantyClaim,
} from '../../services/api';

const ResourceOrdersPage = () => {
	const navigate = useNavigate();
	const [activeTab, setActiveTab] = useState<'orders' | 'warranties'>('orders');
	const [orders, setOrders] = useState<IResourceOrder[]>([]);
	const [allClaims, setAllClaims] = useState<IResourceWarrantyClaim[]>([]);
	const [loading, setLoading] = useState<boolean>(true);

	const [viewModalOpen, setViewModalOpen] = useState<boolean>(false);
	const [viewingOrder, setViewingOrder] = useState<IResourceOrder | null>(null);
	const [viewingItems, setViewingItems] = useState<IResourceStockItem[]>([]);
	const [orderClaims, setOrderClaims] = useState<IResourceWarrantyClaim[]>([]);
	const [loadingItems, setLoadingItems] = useState<boolean>(false);

	// 1-Click Warranty Report state
	const [reportingItem, setReportingItem] = useState<IResourceStockItem | null>(null);
	const [reportReason, setReportReason] = useState<string>(
		'Tài khoản die / sai mật khẩu ngay lúc kiểm tra',
	);
	const [submittingClaim, setSubmittingClaim] = useState<boolean>(false);

	const loadOrders = useCallback(async () => {
		setLoading(true);
		try {
			const [ordRes, warRes] = await Promise.all([
				apiRequest<{ orders: IResourceOrder[] }>('/api/resources/orders'),
				apiRequest<{ claims: IResourceWarrantyClaim[] }>('/api/resources/warranties'),
			]);
			setOrders(ordRes.orders || []);
			setAllClaims(warRes.claims || []);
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
		setOrderClaims([]);
		setReportingItem(null);
		setViewModalOpen(true);
		setLoadingItems(true);
		try {
			const res = await apiRequest<{
				order: IResourceOrder;
				items: IResourceStockItem[];
				claims?: IResourceWarrantyClaim[];
			}>(`/api/resources/orders/${order.id}`);
			setViewingItems(res.items || []);
			setOrderClaims(res.claims || []);
		} catch (err: any) {
			showNotification('Lỗi tải dữ liệu đơn', err.message, 'danger');
		} finally {
			setLoadingItems(false);
		}
	};

	const handleSubmitWarrantyClaim = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!viewingOrder || !reportingItem) return;
		setSubmittingClaim(true);
		try {
			const res = await apiRequest<{ claim: IResourceWarrantyClaim; message: string }>(
				`/api/resources/orders/${viewingOrder.id}/warranty`,
				{
					method: 'POST',
					body: {
						stock_item_id: reportingItem.id,
						reason: reportReason.trim(),
					},
				},
			);
			showNotification('Đã gửi bảo hành đổi lỗi', res.message, 'success');
			setOrderClaims((prev) => [res.claim, ...prev]);
			setAllClaims((prev) => [res.claim, ...prev]);
			setReportingItem(null);
		} catch (err: any) {
			showNotification('Không thể gửi bảo hành', err.message, 'danger');
		} finally {
			setSubmittingClaim(false);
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
				<OrderHistoryHubTabs />
				{/* Cross-Sell SMM Banner */}
				<div className='p-3 px-4 rounded-3 bg-l10-primary border border-primary mb-4 d-flex flex-wrap align-items-center justify-content-between gap-3'>
					<div className='d-flex align-items-center gap-3'>
						<Icon icon='Bolt' size='2x' color='primary' />
						<div>
							<div className='fw-bold'>
								Vừa mua Via / Fanpage / Kênh TikTok? Tăng tương tác ngay để tạo độ
								uy tín!
							</div>
							<div className='small text-muted'>
								Buff Follow, Like bài viết, Mắt livestream dùng chung Số dư chính - hỗ trợ
								chạy nhỏ giọt Drip-Feed tự nhiên chống tụt.
							</div>
						</div>
					</div>
					<Button
						color='primary'
						icon='AddShoppingCart'
						onClick={() => navigate('/new-order')}>
						Tăng tương tác MXH ngay →
					</Button>
				</div>

				<Card className='border-0 shadow-sm'>
					<CardHeader borderSize={1}>
						<div className='d-flex gap-2 flex-wrap'>
							<Button
								color={activeTab === 'orders' ? 'primary' : 'light'}
								isLight={activeTab !== 'orders'}
								icon='Storefront'
								onClick={() => setActiveTab('orders')}>
								Đơn hàng tài nguyên ({orders.length})
							</Button>
							<Button
								color={activeTab === 'warranties' ? 'warning' : 'light'}
								isLight={activeTab !== 'warranties'}
								icon='Verified'
								onClick={() => setActiveTab('warranties')}>
								Bảo hành đổi lỗi ({allClaims.length})
							</Button>
						</div>
						<Button size='sm' color='light' icon='Refresh' onClick={loadOrders}>
							Làm mới
						</Button>
					</CardHeader>
					<CardBody>
						{loading ? (
							<div className='text-center py-5'>
								<Spinner color='primary' />
							</div>
						) : activeTab === 'warranties' ? (
							<div className='table-responsive'>
								<table className='table table-modern table-hover align-middle mb-0'>
									<thead>
										<tr>
											<th>#YC</th>
											<th>Đơn / Sản phẩm</th>
											<th>Dòng lỗi & Lý do</th>
											<th>Trạng thái</th>
											<th>Kết quả đổi / hoàn</th>
											<th>Thời gian</th>
										</tr>
									</thead>
									<tbody>
										{allClaims.length === 0 ? (
											<tr>
												<td
													colSpan={6}
													className='text-center py-4 text-muted small'>
													Chưa có yêu cầu bảo hành đổi lỗi nào. Để báo
													lỗi, bấm “Xem &amp; Tải .TXT” ở đơn đã mua rồi
													bấm nút Đổi lỗi trên từng dòng.
												</td>
											</tr>
										) : (
											allClaims.map((c) => (
												<tr key={c.id}>
													<td className='fw-bold'>#{c.id}</td>
													<td>
														<code className='fw-bold'>
															{c.order_code}
														</code>
														<div className='small text-muted'>
															{c.product_name}
														</div>
													</td>
													<td>
														<code
															className='small text-danger d-block text-truncate'
															style={{ maxWidth: 220 }}>
															{c.faulty_content}
														</code>
														<div className='small text-muted'>
															{c.reason}
														</div>
													</td>
													<td>
														{c.status === 'pending' && (
															<span className='badge bg-l10-warning text-warning'>
																Đang xử lý
															</span>
														)}
														{c.status === 'replaced' && (
															<span className='badge bg-l10-success text-success'>
																Đã đổi dòng mới
															</span>
														)}
														{c.status === 'refunded' && (
															<span className='badge bg-l10-info text-info'>
																Đã hoàn tiền ví
															</span>
														)}
														{c.status === 'rejected' && (
															<span className='badge bg-l10-danger text-danger'>
																Từ chối
															</span>
														)}
													</td>
													<td>
														{c.replacement_content ? (
															<div className='d-flex align-items-center gap-1'>
																<code
																	className='small text-success text-truncate d-inline-block'
																	style={{ maxWidth: 200 }}>
																	{c.replacement_content}
																</code>
																<Button
																	size='sm'
																	color='success'
																	isLight
																	icon='ContentCopy'
																	onClick={async () => {
																		await copyTextToClipboard(
																			c.replacement_content,
																		);
																		showNotification(
																			'Đã sao chép dòng đổi mới',
																			c.replacement_content,
																			'success',
																		);
																	}}
																/>
															</div>
														) : c.refund_amount > 0 ? (
															<span className='fw-bold text-info'>
																+{formatVnd(c.refund_amount)}
															</span>
														) : (
															<span className='small text-muted'>
																{c.admin_note || 'Đang chờ duyệt'}
															</span>
														)}
													</td>
													<td className='small text-muted'>
														{formatDateTime(c.created_at)}
													</td>
												</tr>
											))
										)}
									</tbody>
								</table>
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
														<div className='small text-muted d-flex flex-wrap align-items-center gap-1'>
															<span>{o.category}</span>
															<span
																className={`badge ${
																	o.status === 'completed'
																		? 'bg-l10-success text-success'
																		: o.status === 'refunded'
																		? 'bg-l10-danger text-danger'
																		: 'bg-l10-warning text-warning'
																}`}>
																{o.status === 'completed'
																	? 'Hoàn thành'
																	: o.status === 'refunded'
																	? 'Đã hoàn tiền'
																	: 'Đang xử lý'}
															</span>
															{o.expires_at ? (
																<span className='badge bg-l10-info text-info'>
																	HSD:{' '}
																	{formatDateTime(o.expires_at)}
																</span>
															) : null}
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
							{viewingOrder?.expires_at && (
								<div className='alert alert-info py-2 px-3 small mb-2'>
									📅 <strong>Thời hạn sử dụng đến:</strong>{' '}
									{formatDateTime(viewingOrder.expires_at)}
								</div>
							)}
							{viewingOrder?.delivery_type === 'manual_fulfill' && (
								<div className='p-3 rounded-3 bg-light border small mb-3'>
									<div className='mb-1'>
										<strong>Thông tin bạn đã gửi:</strong>{' '}
										<code>{viewingOrder.customer_input || '-'}</code>
									</div>
									<div className='mb-1'>
										<strong>Trạng thái:</strong>{' '}
										<span
											className={`badge ${
												viewingOrder.status === 'completed'
													? 'bg-success'
													: viewingOrder.status === 'refunded'
													? 'bg-danger'
													: 'bg-warning text-dark'
											}`}>
											{viewingOrder.status === 'completed'
												? 'Đã hoàn thành'
												: viewingOrder.status === 'refunded'
												? 'Đã hủy & hoàn tiền'
												: 'Đang xử lý nâng cấp'}
										</span>
									</div>
									{viewingOrder.fulfillment_data && (
										<div className='mt-2'>
											<div className='fw-bold text-success mb-1'>
												Kết quả bàn giao từ S88:
											</div>
											<pre className='p-2 rounded bg-white border mb-0 small'>
												{viewingOrder.fulfillment_data}
											</pre>
										</div>
									)}
									{viewingOrder.admin_note && (
										<div className='text-muted mt-1'>
											Ghi chú: {viewingOrder.admin_note}
										</div>
									)}
								</div>
							)}
							{viewingItems.length > 0 && (
								<textarea
									readOnly
									className='form-control font-monospace small mb-3'
									rows={Math.min(8, Math.max(4, viewingItems.length + 1))}
									value={joinedText}
								/>
							)}

							{/* Individual items with 1-Click Warranty Report */}
							<div className='small fw-bold mb-2 d-flex align-items-center justify-content-between'>
								<span>
									Chi tiết từng dòng &amp; Bảo hành đổi lỗi 1 chạm (
									{viewingItems.length})
								</span>
								<span className='text-muted fw-normal'>
									Gặp tài khoản die/sai pass? Bấm Báo lỗi ngay!
								</span>
							</div>
							<div
								className='border rounded-3 p-2 d-flex flex-column gap-2'
								style={{ maxHeight: 240, overflowY: 'auto' }}>
								{viewingItems.map((item) => {
									const claim = orderClaims.find(
										(c) => c.stock_item_id === item.id,
									);
									return (
										<div
											key={item.id}
											className='p-2 rounded-2 border d-flex justify-content-between align-items-center flex-wrap gap-2'>
											<code
												className='small text-truncate'
												style={{ maxWidth: '68%' }}
												title={item.content}>
												{item.content}
											</code>
											<div className='d-flex align-items-center gap-1'>
												<Button
													size='sm'
													color='light'
													icon='ContentCopy'
													onClick={async () => {
														await copyTextToClipboard(item.content);
														showNotification(
															'Đã sao chép',
															'Đã copy dòng tài nguyên.',
															'info',
														);
													}}
												/>
												{claim ? (
													<span
														className={`badge ${
															claim.status === 'replaced'
																? 'bg-l10-success text-success'
																: claim.status === 'refunded'
																? 'bg-l10-info text-info'
																: claim.status === 'rejected'
																? 'bg-l10-danger text-danger'
																: 'bg-l10-warning text-warning'
														}`}>
														{claim.status === 'replaced'
															? 'Đã đổi mới'
															: claim.status === 'refunded'
															? 'Đã hoàn tiền'
															: claim.status === 'rejected'
															? 'Từ chối'
															: 'Đang chờ đổi'}
													</span>
												) : (
													<Button
														size='sm'
														color='warning'
														isLight
														icon='Verified'
														onClick={() => setReportingItem(item)}>
														Báo lỗi
													</Button>
												)}
											</div>
										</div>
									);
								})}
							</div>

							{reportingItem && (
								<form
									onSubmit={handleSubmitWarrantyClaim}
									className='mt-3 p-3 rounded-3 border border-warning bg-l10-warning'>
									<div className='small fw-bold text-warning mb-2'>
										Gửi yêu cầu bảo hành đổi lỗi cho dòng:{' '}
										<code>{reportingItem.content.slice(0, 40)}...</code>
									</div>
									<div className='d-flex gap-2 flex-wrap'>
										<Input
											className='flex-grow-1'
											size='sm'
											placeholder='Mô tả lỗi: sai pass, checkpoint, die...'
											value={reportReason}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setReportReason(e.target.value)
											}
											required
										/>
										<Button
											type='submit'
											size='sm'
											color='warning'
											isDisable={submittingClaim}>
											{submittingClaim && <Spinner isSmall inButton isGrow />}
											Gửi đổi bảo hành
										</Button>
										<Button
											size='sm'
											color='light'
											onClick={() => setReportingItem(null)}>
											Hủy
										</Button>
									</div>
								</form>
							)}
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
