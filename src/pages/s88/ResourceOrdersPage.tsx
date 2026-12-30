import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
	exportTableToExcel,
	formatDateTime,
	formatNumber,
	formatVnd,
	IResourceOrder,
	IResourceStockItem,
	IResourceWarrantyClaim,
} from '../../services/api';

type TTimeRange = 'all' | 'today' | '7d' | '30d';

const parseUtcMs = (raw?: string): number => {
	if (!raw) return 0;
	const s = String(raw).trim();
	const normalized = s.includes('T')
		? s
		: `${s.replace(' ', 'T')}${s.endsWith('Z') ? '' : 'Z'}`;
	const t = Date.parse(normalized);
	return Number.isNaN(t) ? 0 : t;
};

const matchesTimeRange = (rawDate: string | undefined, range: TTimeRange): boolean => {
	if (range === 'all') return true;
	const ts = parseUtcMs(rawDate);
	if (!ts) return true;
	const now = Date.now();
	if (range === 'today') {
		const d = new Date();
		const startOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
		return ts >= startOfDay;
	}
	const days = range === '7d' ? 7 : 30;
	return now - ts <= days * 86400 * 1000;
};

const getResStatusMeta = (status: string) => {
	if (status === 'completed') return { label: 'Hoàn thành', tone: 'success' };
	if (status === 'refunded') return { label: 'Đã hoàn tiền', tone: 'danger' };
	return { label: 'Đang xử lý', tone: 'warning' };
};

const getWarrantyStatusMeta = (status: string) => {
	if (status === 'replaced') return { label: 'Đã đổi mới', tone: 'success' };
	if (status === 'refunded') return { label: 'Đã hoàn ví', tone: 'info' };
	if (status === 'rejected') return { label: 'Từ chối', tone: 'danger' };
	return { label: 'Đang xử lý', tone: 'warning' };
};

const ResourceOrdersPage = () => {
	const navigate = useNavigate();
	const [activeTab, setActiveTab] = useState<'orders' | 'warranties'>('orders');
	const [orders, setOrders] = useState<IResourceOrder[]>([]);
	const [allClaims, setAllClaims] = useState<IResourceWarrantyClaim[]>([]);
	const [loading, setLoading] = useState<boolean>(true);

	// Order filters
	const [search, setSearch] = useState<string>('');
	const [groupFilter, setGroupFilter] = useState<'all' | 'marketing' | 'premium'>('all');
	const [statusFilter, setStatusFilter] = useState<string>('all');
	const [timeFilter, setTimeFilter] = useState<TTimeRange>('all');

	// Warranty filters
	const [claimSearch, setClaimSearch] = useState<string>('');
	const [claimStatus, setClaimStatus] = useState<string>('all');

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

	const filteredOrders = useMemo(() => {
		const q = search.trim().toLowerCase();
		return orders.filter((o) => {
			const grp = (o.group_slug || 'marketing').toLowerCase();
			if (groupFilter === 'premium' && grp !== 'premium') return false;
			if (groupFilter === 'marketing' && grp === 'premium') return false;
			if (statusFilter !== 'all' && o.status !== statusFilter) return false;
			if (!matchesTimeRange(o.created_at, timeFilter)) return false;
			if (q) {
				const hay = `${o.order_code} ${o.product_name} ${o.category}`.toLowerCase();
				if (!hay.includes(q)) return false;
			}
			return true;
		});
	}, [orders, search, groupFilter, statusFilter, timeFilter]);

	const handleExportExcel = () => {
		const dateStr = new Date().toISOString().slice(0, 10);
		if (activeTab === 'warranties') {
			if (filteredClaims.length === 0) {
				showNotification(
					'Chưa có dữ liệu',
					'Không có yêu cầu bảo hành nào để xuất file Excel.',
					'info',
				);
				return;
			}
			exportTableToExcel(
				`s88-bao-hanh-tai-nguyen-${dateStr}.xlsx`,
				'Bao hanh doi loi',
				[
					{ header: 'Mã YC', type: 'text', width: 10 },
					{ header: 'Mã đơn', type: 'text', width: 18 },
					{ header: 'Sản phẩm', type: 'text', width: 30 },
					{ header: 'Dòng lỗi', type: 'text', width: 30 },
					{ header: 'Lý do', type: 'text', width: 24 },
					{ header: 'Trạng thái', type: 'status', width: 16 },
					{ header: 'Kết quả đổi / hoàn', type: 'text', width: 26 },
					{ header: 'Thời gian', type: 'text', width: 19 },
				],
				filteredClaims.map((c) => [
					`#${c.id}`,
					c.order_code,
					c.product_name,
					c.faulty_content,
					c.reason,
					getWarrantyStatusMeta(c.status).label,
					c.replacement_content ||
						(c.refund_amount > 0 ? `+${formatVnd(c.refund_amount)}` : c.admin_note || ''),
					formatDateTime(c.created_at),
				]),
				'S88 SOCIAL MEDIA — LỊCH SỬ BẢO HÀNH ĐỔI LỖI',
			);
			showNotification(
				'Đã xuất file Excel',
				`Đã tải xuống ${filteredClaims.length} yêu cầu bảo hành.`,
				'success',
			);
			return;
		}
		if (filteredOrders.length === 0) {
			showNotification('Chưa có dữ liệu', 'Không có đơn hàng nào để xuất file Excel.', 'info');
			return;
		}
		exportTableToExcel(
			`s88-tai-nguyen-phan-mem-${dateStr}.xlsx`,
			'Tai nguyen Phan mem',
			[
				{ header: 'Mã đơn', type: 'text', width: 18 },
				{ header: 'Loại kho', type: 'text', width: 18 },
				{ header: 'Danh mục', type: 'text', width: 20 },
				{ header: 'Sản phẩm', type: 'text', width: 34 },
				{ header: 'Số lượng', type: 'number', width: 12, sum: true },
				{ header: 'Đơn giá (VNĐ)', type: 'currency', width: 16 },
				{ header: 'Thành tiền (VNĐ)', type: 'currency', width: 18, sum: true },
				{ header: 'Trạng thái', type: 'status', width: 15 },
				{ header: 'Hạn sử dụng', type: 'text', width: 20 },
				{ header: 'Thời gian mua', type: 'text', width: 19 },
			],
			filteredOrders.map((o) => [
				o.order_code,
				(o.group_slug || '').toLowerCase() === 'premium'
					? 'Phần mềm & AI'
					: 'Kho Tài Nguyên',
				o.category,
				o.product_name,
				Number(o.quantity || 0),
				Number(o.unit_price || 0),
				Number(o.total_price || 0),
				getResStatusMeta(o.status).label,
				o.expires_at ? formatDateTime(o.expires_at) : 'Không giới hạn',
				formatDateTime(o.created_at),
			]),
			'S88 SOCIAL MEDIA — LỊCH SỬ TÀI NGUYÊN & PHẦN MỀM ĐÃ MUA',
		);
		showNotification(
			'Đã xuất file Excel',
			`Đã tải xuống ${filteredOrders.length} đơn tài nguyên & phần mềm.`,
			'success',
		);
	};

	const hasOrderFilters =
		search.trim().length > 0 ||
		groupFilter !== 'all' ||
		statusFilter !== 'all' ||
		timeFilter !== 'all';

	const resetOrderFilters = () => {
		setSearch('');
		setGroupFilter('all');
		setStatusFilter('all');
		setTimeFilter('all');
	};

	const filteredClaims = useMemo(() => {
		const q = claimSearch.trim().toLowerCase();
		return allClaims.filter((c) => {
			if (claimStatus !== 'all' && c.status !== claimStatus) return false;
			if (q) {
				const hay = `${c.id} ${c.order_code} ${c.product_name} ${c.reason} ${c.faulty_content}`.toLowerCase();
				if (!hay.includes(q)) return false;
			}
			return true;
		});
	}, [allClaims, claimSearch, claimStatus]);

	const hasClaimFilters = claimSearch.trim().length > 0 || claimStatus !== 'all';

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
		<PageWrapper title='Lịch sử đơn hàng'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='ReceiptLong' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Tài nguyên &amp; Phần mềm đã mua</div>
						<div className='small text-muted'>
							Tra cứu dữ liệu bàn giao, tải file <code>.txt</code> và theo dõi bảo
							hành đổi lỗi
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<Button
						color='light'
						icon='Storefront'
						className='border fw-semibold'
						onClick={() => navigate('/resources')}>
						Kho Tài Nguyên
					</Button>
					<Button
						color='primary'
						icon='AutoAwesome'
						onClick={() => navigate('/software')}>
						Phần mềm &amp; AI
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				<OrderHistoryHubTabs />

				<Card className='border-0 shadow-sm'>
					<CardHeader borderSize={1}>
						<div className='d-flex gap-2 flex-wrap'>
							<Button
								color={activeTab === 'orders' ? 'primary' : 'light'}
								isLight={activeTab !== 'orders'}
								icon='Storefront'
								onClick={() => setActiveTab('orders')}>
								Đơn hàng đã mua ({orders.length})
							</Button>
							<Button
								color={activeTab === 'warranties' ? 'warning' : 'light'}
								isLight={activeTab !== 'warranties'}
								icon='Verified'
								onClick={() => setActiveTab('warranties')}>
								Bảo hành đổi lỗi ({allClaims.length})
							</Button>
						</div>
						<div className='d-flex align-items-center gap-2 flex-wrap'>
							<Button
								size='sm'
								color='success'
								isLight
								icon='FileDownload'
								isDisable={
									activeTab === 'orders'
										? filteredOrders.length === 0
										: filteredClaims.length === 0
								}
								onClick={handleExportExcel}>
								Xuất Excel
							</Button>
							<Button size='sm' color='light' icon='Refresh' onClick={loadOrders}>
								Làm mới
							</Button>
						</div>
					</CardHeader>
					<CardBody className='pt-3'>
						{activeTab === 'orders' ? (
							<div className='s88-hist-controls mb-3'>
								<div className='s88-hist-search-wrap'>
									<Icon icon='Search' size='sm' className='s88-hist-search-ico' />
									<Input
										className='s88-hist-search-input'
										placeholder='Tìm mã đơn RES-..., tên sản phẩm, danh mục...'
										value={search}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setSearch(e.target.value)
										}
									/>
									{search && (
										<button
											type='button'
											className='s88-hist-clear-btn'
											aria-label='Xóa từ khóa'
											onClick={() => setSearch('')}>
											<Icon icon='Close' size='sm' />
										</button>
									)}
								</div>

								<div className='s88-hist-selects'>
									<select
										aria-label='Lọc theo loại kho'
										className='form-select s88-hist-select'
										value={groupFilter}
										onChange={(e) =>
											setGroupFilter(
												e.target.value as 'all' | 'marketing' | 'premium',
											)
										}>
										<option value='all'>Tất cả kho</option>
										<option value='marketing'>Kho Tài Nguyên</option>
										<option value='premium'>Phần mềm &amp; AI</option>
									</select>

									<select
										aria-label='Lọc theo trạng thái'
										className='form-select s88-hist-select'
										value={statusFilter}
										onChange={(e) => setStatusFilter(e.target.value)}>
										<option value='all'>Tất cả trạng thái</option>
										<option value='completed'>Hoàn thành</option>
										<option value='pending'>Đang xử lý</option>
										<option value='refunded'>Đã hoàn tiền</option>
									</select>

									<select
										aria-label='Lọc theo thời gian'
										className='form-select s88-hist-select'
										value={timeFilter}
										onChange={(e) =>
											setTimeFilter(e.target.value as TTimeRange)
										}>
										<option value='all'>Mọi thời gian</option>
										<option value='today'>Hôm nay</option>
										<option value='7d'>7 ngày qua</option>
										<option value='30d'>30 ngày qua</option>
									</select>

									{hasOrderFilters && (
										<button
											type='button'
											className='s88-hist-reset-btn'
											onClick={resetOrderFilters}>
											<Icon icon='Close' size='sm' />
											<span>Xóa lọc</span>
										</button>
									)}
								</div>
							</div>
						) : (
							<div className='s88-hist-controls mb-3'>
								<div className='s88-hist-search-wrap'>
									<Icon icon='Search' size='sm' className='s88-hist-search-ico' />
									<Input
										className='s88-hist-search-input'
										placeholder='Tìm mã yêu cầu, mã đơn, sản phẩm, lý do...'
										value={claimSearch}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setClaimSearch(e.target.value)
										}
									/>
									{claimSearch && (
										<button
											type='button'
											className='s88-hist-clear-btn'
											aria-label='Xóa từ khóa'
											onClick={() => setClaimSearch('')}>
											<Icon icon='Close' size='sm' />
										</button>
									)}
								</div>

								<div className='s88-hist-selects'>
									<select
										aria-label='Lọc trạng thái bảo hành'
										className='form-select s88-hist-select'
										value={claimStatus}
										onChange={(e) => setClaimStatus(e.target.value)}>
										<option value='all'>Tất cả trạng thái</option>
										<option value='pending'>Đang xử lý</option>
										<option value='replaced'>Đã đổi dòng mới</option>
										<option value='refunded'>Đã hoàn tiền ví</option>
										<option value='rejected'>Từ chối</option>
									</select>

									{hasClaimFilters && (
										<button
											type='button'
											className='s88-hist-reset-btn'
											onClick={() => {
												setClaimSearch('');
												setClaimStatus('all');
											}}>
											<Icon icon='Close' size='sm' />
											<span>Xóa lọc</span>
										</button>
									)}
								</div>
							</div>
						)}

						{loading ? (
							<div className='text-center py-5'>
								<Spinner color='primary' />
							</div>
						) : activeTab === 'warranties' ? (
							<div className='table-responsive s88-orders-table-wrap'>
								<table className='table table-modern table-hover align-middle mb-0 s88-ord-table'>
									<colgroup>
										<col style={{ width: 76 }} />
										<col style={{ width: 210 }} />
										<col />
										<col style={{ width: 128 }} />
										<col style={{ width: 196 }} />
										<col style={{ width: 100 }} />
									</colgroup>
									<thead>
										<tr>
											<th>#YC</th>
											<th>Đơn / Sản phẩm</th>
											<th>Dòng lỗi &amp; Lý do</th>
											<th>Trạng thái</th>
											<th>Kết quả đổi / hoàn</th>
											<th>Thời gian</th>
										</tr>
									</thead>
									<tbody>
										{filteredClaims.length === 0 ? (
											<tr>
												<td
													colSpan={6}
													className='text-center py-4 text-muted small'>
													{hasClaimFilters
														? 'Không có yêu cầu bảo hành nào khớp bộ lọc.'
														: 'Chưa có yêu cầu bảo hành đổi lỗi nào. Để báo lỗi, bấm “Xem & Tải .TXT” ở đơn đã mua rồi chọn Báo lỗi trên từng dòng.'}
												</td>
											</tr>
										) : (
											filteredClaims.map((c) => {
												const wm = getWarrantyStatusMeta(c.status);
												const dtParts = formatDateTime(c.created_at).split(
													' ',
												);
												return (
													<tr key={c.id} className='s88-order-row'>
														<td className='text-nowrap'>
															<span className='s88-order-id-pill s88-num'>
																#{c.id}
															</span>
														</td>
														<td className='s88-ord-service-cell'>
															<code
																className='fw-bold d-block text-truncate'
																title={c.order_code}>
																{c.order_code}
															</code>
															<div
																className='small text-muted text-truncate'
																title={c.product_name}>
																{c.product_name}
															</div>
														</td>
														<td className='s88-ord-service-cell'>
															<code
																className='small text-danger d-block text-truncate'
																title={c.faulty_content}>
																{c.faulty_content}
															</code>
															<div
																className='small text-muted text-truncate'
																title={c.reason}>
																{c.reason}
															</div>
														</td>
														<td className='text-nowrap'>
															<span
																className={`s88-ord-status-pill is-${wm.tone}`}>
																<span className='s88-ord-status-dot' />
																<span>{wm.label}</span>
															</span>
														</td>
														<td>
															{c.replacement_content ? (
																<div className='s88-ord-link-row'>
																	<code
																		className='s88-ord-link text-success'
																		title={
																			c.replacement_content
																		}>
																		{c.replacement_content}
																	</code>
																	<button
																		type='button'
																		className='s88-ord-copy-btn'
																		title='Sao chép dòng đổi mới'
																		onClick={async () => {
																			await copyTextToClipboard(
																				c.replacement_content,
																			);
																			showNotification(
																				'Đã sao chép dòng đổi mới',
																				c.replacement_content,
																				'success',
																			);
																		}}>
																		<Icon
																			icon='ContentCopy'
																			size='sm'
																		/>
																	</button>
																</div>
															) : c.refund_amount > 0 ? (
																<span className='fw-bold text-info s88-num text-nowrap'>
																	+{formatVnd(c.refund_amount)}
																</span>
															) : (
																<span
																	className='small text-muted d-block text-truncate'
																	title={
																		c.admin_note ||
																		'Đang chờ duyệt'
																	}>
																	{c.admin_note ||
																		'Đang chờ duyệt'}
																</span>
															)}
														</td>
														<td className='text-nowrap'>
															<div
																className='fw-medium text-body s88-num'
																style={{ fontSize: '0.79rem' }}>
																{dtParts[0] || ''}
															</div>
															<div
																className='text-muted s88-num'
																style={{ fontSize: '0.72rem' }}>
																{dtParts.slice(1).join(' ')}
															</div>
														</td>
													</tr>
												);
											})
										)}
									</tbody>
								</table>
							</div>
						) : filteredOrders.length === 0 ? (
							<div className='text-center py-5 text-muted'>
								{hasOrderFilters ? (
									<>
										<div className='mb-2'>
											Không tìm thấy đơn hàng nào khớp bộ lọc.
										</div>
										<Button
											size='sm'
											color='primary'
											isLight
											onClick={resetOrderFilters}>
											Đặt lại bộ lọc
										</Button>
									</>
								) : (
									<div className='s88-empty-inline'>
										<span>Bạn chưa mua tài nguyên hoặc phần mềm nào.</span>
										<div className='d-flex justify-content-center gap-2 mt-3 flex-wrap'>
											<Button
												size='sm'
												color='primary'
												isLight
												icon='Storefront'
												onClick={() => navigate('/resources')}>
												Mở Kho Tài Nguyên
											</Button>
											<Button
												size='sm'
												color='warning'
												isLight
												icon='AutoAwesome'
												onClick={() => navigate('/software')}>
												Xem Phần mềm &amp; AI
											</Button>
										</div>
									</div>
								)}
							</div>
						) : (
							<>
								{/* Desktop Fixed-Layout Overflow-Proof Table */}
								<div className='table-responsive s88-orders-table-wrap d-none d-md-block'>
									<table className='table table-modern table-hover align-middle mb-0 s88-ord-table'>
										<colgroup>
											<col style={{ width: 126 }} />
											<col />
											<col style={{ width: 132 }} />
											<col style={{ width: 138 }} />
											<col style={{ width: 126 }} />
											<col style={{ width: 96 }} />
											<col style={{ width: 142 }} />
										</colgroup>
										<thead>
											<tr>
												<th>Mã đơn</th>
												<th>Sản phẩm &amp; Phân loại</th>
												<th>SL &amp; Đơn giá</th>
												<th>Thành tiền</th>
												<th>Trạng thái</th>
												<th>Thời gian</th>
												<th className='text-end'>Dữ liệu</th>
											</tr>
										</thead>
										<tbody>
											{filteredOrders.map((o) => {
												const sm = getResStatusMeta(o.status);
												const isAi =
													(o.group_slug || '').toLowerCase() ===
													'premium';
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
																className='s88-order-id-pill s88-num text-truncate d-inline-block'
																style={{ maxWidth: '100%' }}
																title={`Sao chép mã đơn ${o.order_code}`}
																onClick={async () => {
																	await copyTextToClipboard(
																		o.order_code,
																	);
																	showNotification(
																		'Đã sao chép',
																		`Mã đơn ${o.order_code}`,
																		'info',
																	);
																}}>
																{o.order_code}
															</button>
														</td>
														<td className='s88-ord-service-cell'>
															<div className='s88-ord-title-row mb-1'>
																<span
																	className='s88-ord-name fw-semibold small lh-sm'
																	title={o.product_name}>
																	{o.product_name}
																</span>
															</div>
															<div className='s88-ord-link-row'>
																<span
																	className={`badge flex-shrink-0 ${
																		isAi
																			? 'bg-l10-warning text-warning'
																			: 'bg-l10-info text-info'
																	}`}>
																	{isAi
																		? 'Phần mềm & AI'
																		: 'Kho Tài Nguyên'}
																</span>
																<span
																	className='s88-ord-link text-muted'
																	title={o.category}>
																	{o.category}
																</span>
																{o.expires_at ? (
																	<span
																		className='badge bg-l10-primary text-primary flex-shrink-0 s88-num'
																		title={`HSD: ${formatDateTime(
																			o.expires_at,
																		)}`}>
																		HSD:{' '}
																		{
																			formatDateTime(
																				o.expires_at,
																			).split(' ')[1]
																		}
																	</span>
																) : null}
															</div>
														</td>
														<td className='text-nowrap'>
															<div
																className='fw-semibold s88-num'
																style={{ fontSize: '0.82rem' }}>
																SL: {formatNumber(o.quantity)}
															</div>
															<div
																className='text-muted s88-num text-truncate'
																style={{ fontSize: '0.73rem' }}
																title={`Đơn giá: ${formatVnd(
																	o.unit_price,
																)}`}>
																{formatVnd(o.unit_price)}
															</div>
														</td>
														<td className='text-nowrap'>
															<div
																className='fw-bold text-primary s88-num s88-ord-amt'
																title={formatVnd(o.total_price)}>
																{formatVnd(o.total_price)}
															</div>
															{Number(o.discount_percent || 0) >
																0 && (
																<div
																	className='text-success s88-num'
																	style={{ fontSize: '0.72rem' }}>
																	Giảm {o.discount_percent}%
																</div>
															)}
														</td>
														<td className='text-nowrap'>
															<span
																className={`s88-ord-status-pill is-${sm.tone}`}>
																<span className='s88-ord-status-dot' />
																<span>{sm.label}</span>
															</span>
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
															<button
																type='button'
																className='s88-ord-act-btn is-primary-soft has-label'
																onClick={() => openOrderItems(o)}>
																<Icon
																	icon='Visibility'
																	size='sm'
																/>
																<span>Xem &amp; .TXT</span>
															</button>
														</td>
													</tr>
												);
											})}
										</tbody>
									</table>
								</div>

								{/* Mobile Card View */}
								<div className='d-md-none d-flex flex-column gap-3'>
									{filteredOrders.map((o) => {
										const sm = getResStatusMeta(o.status);
										const isAi =
											(o.group_slug || '').toLowerCase() === 'premium';
										return (
											<div key={o.id} className='p-3 rounded-3 border'>
												<div className='d-flex justify-content-between align-items-center gap-2 mb-1'>
													<code className='fw-bold text-truncate'>
														{o.order_code}
													</code>
													<span
														className={`s88-ord-status-pill is-${sm.tone}`}>
														<span className='s88-ord-status-dot' />
														<span>{sm.label}</span>
													</span>
												</div>
												<div
													className='fw-bold small mb-1 s88-line-clamp-2'
													title={o.product_name}>
													{o.product_name}
												</div>
												<div className='small text-muted d-flex flex-wrap align-items-center gap-1 mb-2'>
													<span
														className={`badge ${
															isAi
																? 'bg-l10-warning text-warning'
																: 'bg-l10-info text-info'
														}`}>
														{isAi ? 'Phần mềm & AI' : 'Kho Tài Nguyên'}
													</span>
													<span className='text-truncate'>
														{o.category}
													</span>
													<span className='s88-num'>
														· SL {formatNumber(o.quantity)}
													</span>
												</div>
												<div className='d-flex justify-content-between align-items-center pt-2 border-top gap-2'>
													<div>
														<div className='fw-bold text-primary s88-num text-nowrap'>
															{formatVnd(o.total_price)}
														</div>
														<div
															className='text-muted s88-num'
															style={{ fontSize: '0.72rem' }}>
															{formatDateTime(o.created_at)}
														</div>
													</div>
													<Button
														size='sm'
														color='primary'
														isLight
														icon='Visibility'
														onClick={() => openOrderItems(o)}>
														Xem &amp; .TXT
													</Button>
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
									<strong>Thời hạn sử dụng đến:</strong>{' '}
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
							<div className='small fw-bold mb-2 d-flex align-items-center justify-content-between flex-wrap gap-1'>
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
