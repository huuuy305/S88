import React, { useCallback, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageWrapper from '../../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../../layout/SubHeader/SubHeader';
import Page from '../../../layout/Page/Page';
import Card, {
	CardActions,
	CardBody,
	CardHeader,
	CardLabel,
	CardSubTitle,
	CardTitle,
} from '../../../components/bootstrap/Card';
import Button from '../../../components/bootstrap/Button';
import Icon from '../../../components/icon/Icon';
import Chart from '../../../components/extras/Chart';
import Spinner from '../../../components/bootstrap/Spinner';
import showNotification from '../../../components/extras/showNotification';
import AuthContext from '../../../contexts/authContext';
import useDarkMode from '../../../hooks/useDarkMode';
import {
	apiRequest,
	formatDateTime,
	formatNumber,
	formatVnd,
	getOrderStatusMeta,
	getPlatformMeta,
	IAwaitingFundingGroup,
	IDeposit,
	IProfitAnalytics,
	ISmmOrder,
} from '../../../services/api';

interface IAdminStatsResponse {
	stats: {
		total_orders: number;
		smm_orders?: number;
		smm_revenue?: number;
		resource_orders?: number;
		resource_revenue?: number;
		resource_cost?: number;
		resource_profit?: number;
		pending_manual_resources?: number;
		resource_stock?: number;
		active_orders: number;
		awaiting_funding_orders?: number;
		completed_orders: number;
		total_revenue: number;
		total_cost: number;
		estimated_profit: number;
		total_users: number;
		total_user_balance: number;
		total_approved_deposits: number;
		pending_deposits: number;
		open_tickets: number;
		total_services: number;
		active_services: number;
		provider_count?: number;
		provider_mode: 'demo' | 'live';
		has_provider_key: boolean;
	};
	chart: {
		categories: string[];
		revenue: number[];
		profit: number[];
	};
	providers_summary?: {
		id: number;
		name: string;
		api_url: string;
		mode: string;
		last_balance: number;
		last_balance_currency: string;
		has_key: number;
		active_services: number;
		is_active: number;
	}[];
	awaiting_funding_summary?: IAwaitingFundingGroup[];
	low_stock_resources?: {
		id: number;
		name: string;
		category: string;
		available_stock: number;
	}[];
	recent_orders: ISmmOrder[];
	pending_deposits: IDeposit[];
}

const AdminDashboardPage = () => {
	const { darkModeStatus } = useDarkMode();
	const { isAdmin } = useContext(AuthContext);
	const navigate = useNavigate();

	const [data, setData] = useState<IAdminStatsResponse | null>(null);
	const [profitData, setProfitData] = useState<IProfitAnalytics | null>(null);
	const [loading, setLoading] = useState<boolean>(true);
	const [busyDepId, setBusyDepId] = useState<number | null>(null);

	const loadStats = useCallback(async () => {
		try {
			const res = await apiRequest<IAdminStatsResponse>('/api/admin/stats');
			setData(res);
			if (isAdmin) {
				try {
					const profRes = await apiRequest<{ analytics: IProfitAnalytics }>(
						'/api/admin/analytics/profit?days=14',
					);
					setProfitData(profRes.analytics || null);
				} catch {
					setProfitData(null);
				}
			}
		} catch (err: any) {
			showNotification('Lỗi tải thống kê Admin', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, [isAdmin]);

	useEffect(() => {
		loadStats();
	}, [loadStats]);

	const handleQuickApprove = async (depId: number) => {
		setBusyDepId(depId);
		try {
			const res = await apiRequest<{ message: string }>(
				`/api/admin/deposits/${depId}/approve`,
				{
					method: 'POST',
				},
			);
			showNotification('Đã duyệt nạp tiền', res.message, 'success');
			await loadStats();
		} catch (err: any) {
			showNotification('Lỗi duyệt nạp', err.message, 'danger');
		} finally {
			setBusyDepId(null);
		}
	};

	const st = data?.stats;

	return (
		<PageWrapper requireStaff title='Quản trị tổng quan (Admin)'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='AdminPanelSettings' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>
							Bảng điều khiển Quản trị viên S88 Social Media
						</div>
						<div className='small text-muted'>
							Theo dõi doanh thu, lợi nhuận, duyệt nạp VietQR và quản lý Đa Nguồn API
							SMM
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					{isAdmin && (
						<Button
							color='primary'
							icon='SyncAlt'
							className='fw-semibold'
							onClick={() => navigate('/admin/provider')}>
							Quản lý Đa Nguồn API
						</Button>
					)}
					<Button
						color='light'
						icon='Refresh'
						className='border fw-semibold'
						onClick={loadStats}>
						Làm mới
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				{loading ? (
					<div className='text-center py-5'>
						<Spinner color='primary' size='3rem' />
					</div>
				) : (
					<>
						{Number(st?.awaiting_funding_orders || 0) > 0 && (
							<Card className='border-danger border-opacity-50 shadow-sm mb-4 bg-l10-danger'>
								<CardBody className='py-3 d-flex flex-wrap justify-content-between align-items-center gap-3'>
									<div className='d-flex align-items-center gap-3'>
										<Icon icon='Warning' size='2x' color='danger' />
										<div>
											<div className='fw-bold text-danger'>
												🚨 Có {st?.awaiting_funding_orders} đơn khách đang
												chờ nạp vốn tại{' '}
												{data?.awaiting_funding_summary?.length || 1} web
												nguồn!
											</div>
											<div className='small text-muted'>
												{(data?.awaiting_funding_summary || [])
													.map(
														(g) =>
															`${g.provider_name}: ${
																g.order_count
															} đơn (~${formatVnd(g.total_cost)})`,
													)
													.join(' • ')}
											</div>
										</div>
									</div>
									<Button
										color='danger'
										icon='ArrowForward'
										onClick={() => navigate('/admin/orders')}>
										Vào nạp &amp; Đẩy chạy đơn ngay
									</Button>
								</CardBody>
							</Card>
						)}

						{Number(st?.pending_manual_resources || 0) > 0 && (
							<Card className='border-warning border-opacity-50 shadow-sm mb-4 bg-l10-warning'>
								<CardBody className='py-3 d-flex flex-wrap justify-content-between align-items-center gap-3'>
									<div className='d-flex align-items-center gap-3'>
										<Icon icon='PendingActions' size='2x' color='warning' />
										<div>
											<div className='fw-bold text-warning'>
												📦 Có {st?.pending_manual_resources} đơn Nâng cấp
												chính chủ / Proxy đang chờ xử lý giao hàng!
											</div>
											<div className='small text-muted'>
												Vào Kho Tài Nguyên → tab Đơn hàng đã bán để giao
												thông tin cho khách hoặc hoàn tiền.
											</div>
										</div>
									</div>
									<Button
										color='warning'
										icon='ArrowForward'
										onClick={() => navigate('/admin/resources')}>
										Vào giao đơn ngay
									</Button>
								</CardBody>
							</Card>
						)}

						{/* Admin KPI Row */}
						<div className='row g-4 mb-4'>
							<div className='col-sm-6 col-xl-3'>
								<Card stretch className='mb-0 s88-kpi-card'>
									<CardBody className='d-flex justify-content-between align-items-center'>
										<div>
											<div className='small text-muted fw-semibold mb-1'>
												Tổng doanh thu đơn
											</div>
											<div className='h3 fw-bold text-primary mb-1'>
												{formatVnd(st?.total_revenue)}
											</div>
											<div className='small text-muted'>
												SMM: {formatVnd(st?.smm_revenue || 0)} • Kho:{' '}
												{formatVnd(st?.resource_revenue || 0)}
											</div>
										</div>
										<div className='s88-kpi-icon'>
											<Icon icon='AttachMoney' size='lg' color='primary' />
										</div>
									</CardBody>
								</Card>
							</div>

							<div className='col-sm-6 col-xl-3'>
								<Card stretch className='mb-0 s88-kpi-card'>
									<CardBody className='d-flex justify-content-between align-items-center'>
										<div>
											<div className='small text-muted fw-semibold mb-1'>
												Lợi nhuận ước tính
											</div>
											<div className='h3 fw-bold text-success mb-1'>
												{formatVnd(st?.estimated_profit)}
											</div>
											<div className='small text-muted'>
												Lãi Kho: {formatVnd(st?.resource_profit || 0)} • Nạp
												duyệt: {formatVnd(st?.total_approved_deposits)}
											</div>
										</div>
										<div className='s88-kpi-icon'>
											<Icon icon='TrendingUp' size='lg' color='success' />
										</div>
									</CardBody>
								</Card>
							</div>

							<div className='col-sm-6 col-xl-3'>
								<Card stretch className='mb-0 s88-kpi-card'>
									<CardBody className='d-flex justify-content-between align-items-center'>
										<div>
											<div className='small text-muted fw-semibold mb-1'>
												Đơn hàng &amp; Dịch vụ
											</div>
											<div className='h3 fw-bold mb-1'>
												{formatNumber(st?.total_orders)} đơn
											</div>
											<div className='small text-muted'>
												{st?.active_orders} đang chạy •{' '}
												{st?.active_services} dịch vụ mở
											</div>
										</div>
										<div className='s88-kpi-icon'>
											<Icon icon='Assignment' size='lg' color='info' />
										</div>
									</CardBody>
								</Card>
							</div>

							<div className='col-sm-6 col-xl-3'>
								<Card stretch className='mb-0 s88-kpi-card'>
									<CardBody className='d-flex justify-content-between align-items-center'>
										<div>
											<div className='small text-muted fw-semibold mb-1'>
												Cần xử lý ngay
											</div>
											<div className='h3 fw-bold text-warning mb-1'>
												{(st?.pending_deposits || 0) +
													(st?.open_tickets || 0) +
													(st?.pending_manual_resources || 0)}{' '}
												mục
											</div>
											<div className='small text-muted'>
												{st?.pending_deposits} nạp •{' '}
												{st?.pending_manual_resources || 0} đơn kho •{' '}
												{st?.open_tickets} ticket
											</div>
										</div>
										<div className='s88-kpi-icon'>
											<Icon icon='Notifications' size='lg' color='warning' />
										</div>
									</CardBody>
								</Card>
							</div>
						</div>

						{/* Chart + Pending VietQR Deposits */}
						<div className='row g-4 mb-4'>
							<div className='col-xl-7'>
								<Card stretch className='mb-0 border-0 shadow-sm'>
									<CardHeader borderSize={1}>
										<CardLabel icon='TrendingUp' iconColor='primary'>
											<CardTitle>
												Doanh thu & Lợi nhuận 7 ngày gần nhất
											</CardTitle>
											<CardSubTitle>
												Trạng thái Đa Nguồn API:{' '}
												<strong
													className={
														st?.provider_mode === 'live'
															? 'text-success'
															: 'text-warning'
													}>
													{st?.provider_mode === 'live'
														? 'Đang kết nối LIVE'
														: 'Chế độ DEMO'}
												</strong>
											</CardSubTitle>
										</CardLabel>
									</CardHeader>
									<CardBody>
										<Chart
											type='bar'
											height={280}
											series={[
												{
													name: 'Doanh thu (VNĐ)',
													data: data?.chart.revenue || [],
												},
												{
													name: 'Lợi nhuận (VNĐ)',
													data: data?.chart.profit || [],
												},
											]}
											options={{
												colors: ['#d92d20', '#059669'],
												chart: {
													toolbar: { show: false },
													background: 'transparent',
													fontFamily: "'Inter', sans-serif",
												},
												theme: { mode: darkModeStatus ? 'dark' : 'light' },
												plotOptions: {
													bar: { borderRadius: 6, columnWidth: '46%' },
												},
												grid: {
													borderColor: darkModeStatus
														? 'rgba(255,255,255,0.08)'
														: '#e2e8f0',
													strokeDashArray: 4,
												},
												dataLabels: { enabled: false },
												xaxis: { categories: data?.chart.categories || [] },
												yaxis: {
													labels: {
														formatter: (v: number) =>
															`${Math.round(v).toLocaleString(
																'vi-VN',
															)} đ`,
													},
												},
											}}
										/>
									</CardBody>
								</Card>
							</div>

							<div className='col-xl-5'>
								<Card stretch className='mb-0 border-0 shadow-sm'>
									<CardHeader borderSize={1}>
										<CardLabel icon='QrCode2' iconColor='success'>
											<CardTitle>
												Phiếu nạp VietQR chờ duyệt (
												{data?.pending_deposits.length || 0})
											</CardTitle>
										</CardLabel>
										{isAdmin && (
											<CardActions>
												<Button
													size='sm'
													color='primary'
													isLight
													onClick={() => navigate('/admin/users')}>
													Xem tất cả
												</Button>
											</CardActions>
										)}
									</CardHeader>
									<CardBody style={{ maxHeight: 340, overflowY: 'auto' }}>
										{!data?.pending_deposits ||
										data.pending_deposits.length === 0 ? (
											<div className='text-center py-5 text-muted small'>
												Không có yêu cầu nạp tiền nào đang chờ duyệt.
											</div>
										) : (
											<div className='d-flex flex-column gap-2'>
												{data.pending_deposits.map((d) => (
													<div
														key={d.id}
														className='p-3 rounded-3 border d-flex justify-content-between align-items-center gap-2'>
														<div>
															<div className='fw-bold small'>
																@{d.username} •{' '}
																<span className='text-success'>
																	+{formatVnd(d.amount)}
																</span>
															</div>
															<div className='small text-muted'>
																CK: <code>{d.transfer_code}</code> •{' '}
																{formatDateTime(d.created_at)}
															</div>
														</div>
														{isAdmin ? (
															<Button
																size='sm'
																color='success'
																icon='Check'
																isDisable={busyDepId === d.id}
																onClick={() =>
																	handleQuickApprove(d.id)
																}>
																Duyệt
															</Button>
														) : (
															<span className='badge bg-l10-warning text-warning'>
																Chờ Admin duyệt
															</span>
														)}
													</div>
												))}
											</div>
										)}
									</CardBody>
								</Card>
							</div>
						</div>

						{/* Multi-Provider Status & Low Stock Alerts */}
						<div className='row g-4 mb-4'>
							<div className='col-lg-7'>
								<Card stretch className='mb-0 border-0 shadow-sm'>
									<CardHeader borderSize={1}>
										<CardLabel icon='SyncAlt' iconColor='primary'>
											<CardTitle>
												Các Nguồn API đang kết nối (
												{data?.providers_summary?.length || 0})
											</CardTitle>
										</CardLabel>
										{isAdmin && (
											<CardActions>
												<Button
													size='sm'
													color='primary'
													isLight
													icon='Add'
													onClick={() => navigate('/admin/provider')}>
													Quản lý / Thêm nguồn
												</Button>
											</CardActions>
										)}
									</CardHeader>
									<CardBody>
										<div className='table-responsive'>
											<table className='table table-modern table-sm align-middle mb-0'>
												<thead>
													<tr>
														<th>Nguồn API</th>
														<th>Chế độ</th>
														<th>Số dư nguồn</th>
														<th>Dịch vụ mở</th>
													</tr>
												</thead>
												<tbody>
													{(data?.providers_summary || []).map((p) => (
														<tr key={p.id}>
															<td>
																<div className='fw-bold small'>
																	{p.name}
																</div>
																<div className='small text-muted'>
																	<code>{p.api_url}</code>
																</div>
															</td>
															<td>
																<span
																	className={`badge ${
																		p.mode === 'live' &&
																		p.has_key
																			? 'bg-l10-success text-success'
																			: 'bg-l10-warning text-warning'
																	}`}>
																	{p.mode === 'live' && p.has_key
																		? 'LIVE'
																		: 'DEMO'}
																</span>
															</td>
															<td className='fw-bold text-success small'>
																{formatNumber(p.last_balance)}{' '}
																{p.last_balance_currency}
															</td>
															<td className='small fw-semibold'>
																{formatNumber(p.active_services)}{' '}
																gói
															</td>
														</tr>
													))}
												</tbody>
											</table>
										</div>
									</CardBody>
								</Card>
							</div>

							<div className='col-lg-5'>
								<Card stretch className='mb-0 border-0 shadow-sm'>
									<CardHeader borderSize={1}>
										<CardLabel icon='Warning' iconColor='warning'>
											<CardTitle>
												Kho Tài Nguyên sắp hết (
												{data?.low_stock_resources?.length || 0})
											</CardTitle>
										</CardLabel>
										<CardActions>
											<Button
												size='sm'
												color='success'
												isLight
												icon='PlaylistAdd'
												onClick={() => navigate('/admin/resources')}>
												Nhập kho
											</Button>
										</CardActions>
									</CardHeader>
									<CardBody>
										{!data?.low_stock_resources ||
										data.low_stock_resources.length === 0 ? (
											<div className='text-center py-4 text-success small fw-semibold'>
												Tất cả sản phẩm Kho Tài Nguyên đều còn đủ tồn kho!
											</div>
										) : (
											<div className='d-flex flex-column gap-2'>
												{data.low_stock_resources.map((item) => (
													<div
														key={item.id}
														className='p-2 px-3 rounded-3 border d-flex justify-content-between align-items-center'>
														<div>
															<div className='fw-semibold small'>
																{item.name}
															</div>
															<div className='small text-muted'>
																{item.category}
															</div>
														</div>
														<span
															className={`badge ${
																item.available_stock === 0
																	? 'bg-danger'
																	: 'bg-l10-warning text-warning'
															}`}>
															Còn {item.available_stock}
														</span>
													</div>
												))}
											</div>
										)}
									</CardBody>
								</Card>
							</div>
						</div>

						{/* Profit Intelligence: Top Profitable Services & Provider Reliability Scorecard */}
						{profitData && (
							<div className='row g-4 mb-4'>
								<div className='col-lg-7'>
									<Card stretch className='mb-0 border-0 shadow-sm'>
										<CardHeader borderSize={1}>
											<CardLabel icon='TrendingUp' iconColor='success'>
												<CardTitle>
													Báo cáo Lãi ròng 14 ngày &amp; Top gói sinh lời
												</CardTitle>
												<CardSubTitle>
													Doanh thu:{' '}
													<strong>
														{formatVnd(profitData.summary.revenue)}
													</strong>{' '}
													• Vốn:{' '}
													<strong>
														{formatVnd(profitData.summary.cost)}
													</strong>{' '}
													• Lãi ròng:{' '}
													<strong className='text-success'>
														{formatVnd(profitData.summary.profit)} (
														{profitData.summary.margin_percent}%)
													</strong>
												</CardSubTitle>
											</CardLabel>
										</CardHeader>
										<CardBody>
											<div className='table-responsive'>
												<table className='table table-modern table-sm align-middle mb-0'>
													<thead>
														<tr>
															<th>Dịch vụ</th>
															<th>Đơn</th>
															<th>Doanh thu</th>
															<th>Lãi ròng</th>
															<th>Biên lãi</th>
														</tr>
													</thead>
													<tbody>
														{profitData.top_services.length === 0 ? (
															<tr>
																<td
																	colSpan={5}
																	className='text-center py-4 text-muted small'>
																	Chưa có đủ dữ liệu đơn hàng để
																	xếp hạng lợi nhuận.
																</td>
															</tr>
														) : (
															profitData.top_services.map((s) => {
																const pm = getPlatformMeta(
																	s.platform,
																);
																return (
																	<tr key={s.service_id}>
																		<td>
																			<div className='d-flex align-items-center gap-2'>
																				<Icon
																					icon={pm.icon}
																					color={pm.color}
																					size='sm'
																				/>
																				<span
																					className='small fw-semibold text-truncate d-inline-block'
																					style={{
																						maxWidth: 220,
																					}}
																					title={
																						s.service_name
																					}>
																					{s.service_name}
																				</span>
																			</div>
																		</td>
																		<td className='small fw-bold'>
																			{s.order_count}
																		</td>
																		<td className='small'>
																			{formatVnd(s.revenue)}
																		</td>
																		<td className='small fw-bold text-success'>
																			+{formatVnd(s.profit)}
																		</td>
																		<td>
																			<span className='badge bg-l10-success text-success'>
																				{s.margin_percent}%
																			</span>
																		</td>
																	</tr>
																);
															})
														)}
													</tbody>
												</table>
											</div>
										</CardBody>
									</Card>
								</div>

								<div className='col-lg-5'>
									<Card stretch className='mb-0 border-0 shadow-sm'>
										<CardHeader borderSize={1}>
											<CardLabel icon='Verified' iconColor='info'>
												<CardTitle>
													Độ ổn định &amp; Tỉ lệ hủy Nguồn API
												</CardTitle>
												<CardSubTitle>
													Tự cảnh báo nguồn có tỉ lệ hủy cao để đổi nguồn
													rẻ hơn
												</CardSubTitle>
											</CardLabel>
										</CardHeader>
										<CardBody>
											<div className='d-flex flex-column gap-2'>
												{profitData.provider_scorecard.map((p) => (
													<div
														key={p.id}
														className='p-3 rounded-3 border d-flex justify-content-between align-items-center gap-2'>
														<div>
															<div className='fw-bold small'>
																#{p.id} — {p.name}
															</div>
															<div className='small text-muted'>
																{p.total_orders} đơn • Hủy:{' '}
																<strong>{p.canceled_orders}</strong>{' '}
																({p.cancel_rate}%) • Lãi:{' '}
																<strong className='text-success'>
																	{formatVnd(p.profit)}
																</strong>
															</div>
														</div>
														<span
															className={`badge px-2 py-1 ${
																p.health === 'warning'
																	? 'bg-l10-danger text-danger'
																	: 'bg-l10-success text-success'
															}`}>
															{p.health === 'warning'
																? '🔴 Hủy cao'
																: '🟢 Ổn định'}
														</span>
													</div>
												))}
											</div>
										</CardBody>
									</Card>
								</div>
							</div>
						)}

						{/* Recent Global Orders */}
						<Card className='border-0 shadow-sm'>
							<CardHeader borderSize={1}>
								<CardLabel icon='Assignment' iconColor='info'>
									<CardTitle>Đơn hàng mới nhất toàn hệ thống</CardTitle>
								</CardLabel>
								<CardActions>
									<Button
										size='sm'
										color='primary'
										isLight
										onClick={() => navigate('/admin/orders')}>
										Quản lý đơn hàng
									</Button>
								</CardActions>
							</CardHeader>
							<CardBody>
								<div className='table-responsive'>
									<table className='table table-modern table-hover align-middle mb-0'>
										<thead>
											<tr>
												<th>#ID</th>
												<th>Khách hàng</th>
												<th>Dịch vụ</th>
												<th>SL</th>
												<th>Thu / Vốn</th>
												<th>Trạng thái</th>
												<th>Thời gian</th>
											</tr>
										</thead>
										<tbody>
											{(data?.recent_orders || []).map((o) => {
												const sm = getOrderStatusMeta(o.status);
												return (
													<tr key={o.id}>
														<td className='fw-bold'>#{o.id}</td>
														<td className='fw-semibold'>
															@{o.username}
														</td>
														<td className='small'>{o.service_name}</td>
														<td>{formatNumber(o.quantity)}</td>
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
																className={`badge bg-l10-${sm.color} text-${sm.color}`}>
																{sm.label}
															</span>
														</td>
														<td className='small text-muted'>
															{formatDateTime(o.created_at)}
														</td>
													</tr>
												);
											})}
										</tbody>
									</table>
								</div>
							</CardBody>
						</Card>
					</>
				)}
			</Page>
		</PageWrapper>
	);
};

export default AdminDashboardPage;
