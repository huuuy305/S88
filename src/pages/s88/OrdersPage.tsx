import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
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
	exportTableToExcel,
	formatDateTime,
	formatNumber,
	formatServiceDisplayName,
	formatVnd,
	getOrderStatusMeta,
	ISmmOrder,
	ISmmUser,
	PLATFORM_LIST,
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

const OrdersPage = () => {
	const { setCurrentUser } = useContext(AuthContext);
	const navigate = useNavigate();
	const [orders, setOrders] = useState<ISmmOrder[]>([]);
	const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
	const [loading, setLoading] = useState<boolean>(true);
	const [syncingAll, setSyncingAll] = useState<boolean>(false);
	const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
	const [openMenuOrderId, setOpenMenuOrderId] = useState<number | null>(null);

	const [statusFilter, setStatusFilter] = useState<string>('all');
	const [platformFilter, setPlatformFilter] = useState<string>('all');
	const [timeFilter, setTimeFilter] = useState<TTimeRange>('all');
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
			if (platformFilter !== 'all') params.set('platform', platformFilter);
			if (search.trim()) params.set('q', search.trim());
			const res = await apiRequest<{
				orders: ISmmOrder[];
				counts?: { status: string; count: number }[];
			}>(`/api/orders?${params.toString()}`);
			setOrders(res.orders || []);
			if (Array.isArray(res.counts)) {
				const map: Record<string, number> = {};
				let total = 0;
				res.counts.forEach((c) => {
					const k = String(c.status || '').toLowerCase();
					const n = Number(c.count || 0);
					map[k] = (map[k] || 0) + n;
					total += n;
				});
				map.all = total;
				setStatusCounts(map);
			}
		} catch (err: any) {
			showNotification('Lỗi tải đơn hàng', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, [statusFilter, platformFilter, search]);

	useEffect(() => {
		loadOrders();
	}, [loadOrders]);

	const filteredOrders = useMemo(
		() => orders.filter((o) => matchesTimeRange(o.created_at, timeFilter)),
		[orders, timeFilter],
	);

	const handleExportExcel = () => {
		if (filteredOrders.length === 0) {
			showNotification('Chưa có dữ liệu', 'Không có đơn hàng nào để xuất file Excel.', 'info');
			return;
		}
		exportTableToExcel(
			`s88-don-hang-mxh-${new Date().toISOString().slice(0, 10)}.xlsx`,
			'Don hang MXH',
			[
				{ header: 'Mã đơn', type: 'text', width: 11 },
				{ header: 'Nền tảng', type: 'text', width: 13 },
				{ header: 'Dịch vụ', type: 'text', width: 34 },
				{ header: 'Link mục tiêu', type: 'text', width: 36 },
				{ header: 'Tiến độ', type: 'text', width: 18 },
				{ header: 'Số lượng', type: 'number', width: 13, sum: true },
				{ header: 'Thành tiền (VNĐ)', type: 'currency', width: 18, sum: true },
				{ header: 'Trạng thái', type: 'status', width: 16 },
				{ header: 'Thời gian', type: 'text', width: 19 },
			],
			filteredOrders.map((o) => {
				const qty = Number(o.quantity || 0);
				const delivered = Math.max(0, qty - Number(o.remains || 0));
				const pct =
					o.status === 'Completed'
						? 100
						: qty > 0
						? Math.min(100, Math.round((delivered / qty) * 100))
						: 0;
				return [
					`#${o.id}`,
					String(o.platform || '').toUpperCase(),
					formatServiceDisplayName(o.service_name),
					o.link,
					`${formatNumber(delivered)} / ${formatNumber(qty)} (${pct}%)`,
					qty,
					Number(o.charge || 0),
					getOrderStatusMeta(o.status).label,
					formatDateTime(o.created_at),
				];
			}),
			'S88 SOCIAL MEDIA — LỊCH SỬ ĐƠN HÀNG DỊCH VỤ MXH',
		);
		showNotification(
			'Đã xuất file Excel',
			`Đã tải xuống ${filteredOrders.length} đơn hàng dịch vụ MXH.`,
			'success',
		);
	};

	const hasActiveFilters =
		statusFilter !== 'all' ||
		platformFilter !== 'all' ||
		timeFilter !== 'all' ||
		search.trim().length > 0;

	const resetFilters = () => {
		setStatusFilter('all');
		setPlatformFilter('all');
		setTimeFilter('all');
		setSearch('');
	};

	const platformOptions = useMemo(
		() => PLATFORM_LIST.filter((p) => p.key !== 'all'),
		[],
	);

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
							Theo dõi tiến độ, lọc nhanh và bảo hành (Refill) 1 chạm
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
						<CardLabel icon='ReceiptLong' iconColor='primary'>
							<CardTitle>Danh sách đơn hàng ({filteredOrders.length})</CardTitle>
						</CardLabel>
						<div className='d-flex align-items-center gap-2 flex-wrap'>
							<Button
								size='sm'
								color='success'
								isLight
								icon='FileDownload'
								isDisable={filteredOrders.length === 0}
								onClick={handleExportExcel}>
								Xuất Excel
							</Button>
							<Button size='sm' color='light' icon='Refresh' onClick={loadOrders}>
								Làm mới
							</Button>
						</div>
					</CardHeader>
					<CardBody className='pt-3'>
						{/* Clean Integrated Filter Bar (No Boxy Frame) */}
						<div className='s88-hist-controls mb-3'>
							<div className='s88-hist-search-wrap'>
								<Icon icon='Search' size='sm' className='s88-hist-search-ico' />
								<Input
									className='s88-hist-search-input'
									placeholder='Tìm mã đơn #, link bài viết, tên dịch vụ...'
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
									aria-label='Lọc theo nền tảng'
									className='form-select s88-hist-select'
									value={platformFilter}
									onChange={(e) => setPlatformFilter(e.target.value)}>
									<option value='all'>Tất cả nền tảng</option>
									{platformOptions.map((p) => (
										<option key={p.key} value={p.key}>
											{p.label}
										</option>
									))}
								</select>

								<select
									aria-label='Lọc theo thời gian'
									className='form-select s88-hist-select'
									value={timeFilter}
									onChange={(e) => setTimeFilter(e.target.value as TTimeRange)}>
									<option value='all'>Mọi thời gian</option>
									<option value='today'>Hôm nay</option>
									<option value='7d'>7 ngày qua</option>
									<option value='30d'>30 ngày qua</option>
								</select>

								{hasActiveFilters && (
									<button
										type='button'
										className='s88-hist-reset-btn'
										onClick={resetFilters}>
										<Icon icon='Close' size='sm' />
										<span>Xóa lọc</span>
									</button>
								)}
							</div>
						</div>

						{/* Clean Status Filter Tabs */}
						<div className='s88-hist-status-bar mb-3'>
							{STATUS_TABS.map((tab) => {
								const cnt = statusCounts[tab.key.toLowerCase()];
								const active = statusFilter === tab.key;
								return (
									<button
										key={tab.key}
										type='button'
										className={`s88-hist-pill ${active ? 'is-active' : ''}`}
										onClick={() => setStatusFilter(tab.key)}>
										<span>{tab.label}</span>
										{typeof cnt === 'number' && cnt > 0 && (
											<span className='s88-hist-pill-cnt s88-num'>{cnt}</span>
										)}
									</button>
								);
							})}
						</div>

						{loading ? (
							<div className='text-center py-5'>
								<Spinner color='primary' />
							</div>
						) : filteredOrders.length === 0 ? (
							<div className='text-center py-5 text-muted'>
								<div className='mb-2'>Chưa có đơn hàng nào khớp bộ lọc.</div>
								{hasActiveFilters && (
									<Button
										size='sm'
										color='primary'
										isLight
										onClick={resetFilters}>
										Đặt lại bộ lọc
									</Button>
								)}
							</div>
						) : (
							<>
								{/* Desktop Fixed-Layout Overflow-Proof Table */}
								<div className='table-responsive s88-orders-table-wrap d-none d-md-block'>
									<table className='table table-modern table-hover align-middle mb-0 s88-ord-table'>
										<colgroup>
											<col style={{ width: 82 }} />
											<col />
											<col style={{ width: 158 }} />
											<col style={{ width: 138 }} />
											<col style={{ width: 126 }} />
											<col style={{ width: 96 }} />
											<col style={{ width: 136 }} />
										</colgroup>
										<thead>
											<tr>
												<th>Mã đơn</th>
												<th>Dịch vụ &amp; Link</th>
												<th>Tiến độ</th>
												<th>Thành tiền</th>
												<th>Trạng thái</th>
												<th>Thời gian</th>
												<th className='text-end'>Thao tác</th>
											</tr>
										</thead>
										<tbody>
											{filteredOrders.map((o, rowIdx) => {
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
												const displayName = formatServiceDisplayName(
													o.service_name,
												);
												const progressMeta = `Gốc ${formatNumber(
													o.start_count,
												)} · Còn ${formatNumber(o.remains)}`;

												return (
													<tr key={o.id} className='s88-order-row'>
														<td className='text-nowrap'>
															<button
																type='button'
																className='s88-order-id-pill s88-num'
																title={`Sao chép mã đơn #${o.id}`}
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
														<td className='s88-ord-service-cell'>
															<div className='d-flex align-items-start gap-2 min-w-0'>
																<div className='flex-shrink-0 mt-1'>
																	<BrandLogo
																		brand={o.platform}
																		size={24}
																	/>
																</div>
																<div className='min-w-0 flex-grow-1'>
																	<div className='s88-ord-title-row mb-1'>
																		<span
																			className='s88-ord-name fw-semibold small lh-sm'
																			title={displayName}>
																			{displayName}
																		</span>
																		{Number(o.drip_runs || 1) >
																			1 && (
																			<span className='badge bg-l10-info text-info flex-shrink-0'>
																				Drip {o.drip_runs}x
																			</span>
																		)}
																		{o.voucher_code && (
																			<span className='badge bg-l10-success text-success flex-shrink-0'>
																				{o.voucher_code}
																			</span>
																		)}
																	</div>
																	<div className='s88-ord-link-row'>
																		<span
																			className='s88-ord-link text-muted'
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
														<td>
															<div
																className='d-flex justify-content-between align-items-center mb-1 text-nowrap'
																style={{ fontSize: '0.78rem' }}>
																<span className='fw-semibold s88-num text-truncate'>
																	{formatNumber(o.quantity)}
																</span>
																<span className='text-muted fw-semibold s88-num ms-1'>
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
																className='text-muted mt-1 text-truncate s88-num'
																style={{ fontSize: '0.72rem' }}
																title={progressMeta}>
																{progressMeta}
															</div>
														</td>
														<td className='text-nowrap'>
															<div
																className='fw-bold text-primary s88-num s88-ord-amt'
																title={formatVnd(o.charge)}>
																{formatVnd(o.charge)}
															</div>
															{Number(o.discount_amount || 0) > 0 && (
																<div
																	className='text-success fw-normal s88-num text-truncate'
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
																	className='text-success mt-1 text-truncate'
																	style={{ fontSize: '0.72rem' }}
																	title={`BH: ${
																		o.refill_status || 'Đã gửi'
																	}`}>
																	BH:{' '}
																	{o.refill_status || 'Đã gửi'}
																</div>
															)}
															{Boolean(o.cancel_requested) &&
																o.status !== 'Canceled' && (
																	<div
																		className='text-warning mt-1 fw-semibold text-truncate'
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
																			filteredOrders.length >
																				2 &&
																			rowIdx >=
																				filteredOrders.length -
																					2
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
									{filteredOrders.map((o) => {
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
										const displayName = formatServiceDisplayName(
											o.service_name,
										);

										return (
											<div key={o.id} className='p-3 rounded-3 border'>
												<div className='d-flex justify-content-between align-items-center gap-2 mb-2'>
													<div className='fw-bold d-flex align-items-center gap-2 text-nowrap'>
														<BrandLogo brand={o.platform} size={18} />
														<span className='s88-num'>Đơn #{o.id}</span>
													</div>
													<span
														className={`s88-ord-status-pill is-${sm.color}`}>
														<span className='s88-ord-status-dot' />
														<span>{sm.label}</span>
													</span>
												</div>
												<div
													className='fw-semibold small mb-1 s88-line-clamp-2'
													title={displayName}>
													{displayName}
												</div>
												{(Number(o.drip_runs || 1) > 1 ||
													o.voucher_code) && (
													<div className='d-flex align-items-center gap-1 flex-wrap mb-1'>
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
												)}
												<div
													className='small text-muted text-truncate mb-2'
													title={o.link}>
													{o.link}
												</div>
												<div className='d-flex justify-content-between align-items-center gap-2 small mb-1'>
													<span className='text-truncate s88-num'>
														SL:{' '}
														<strong>{formatNumber(o.quantity)}</strong>{' '}
														(Còn {formatNumber(o.remains)})
													</span>
													<span className='fw-bold text-primary text-nowrap s88-num'>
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
													<span className='small text-muted s88-num'>
														{formatDateTime(o.created_at)}
													</span>
													<div className='d-flex gap-1 flex-wrap'>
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
