import React, { useCallback, useEffect, useState } from 'react';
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
import useDarkMode from '../../../hooks/useDarkMode';
import {
	apiRequest,
	formatDateTime,
	formatNumber,
	formatVnd,
	getOrderStatusMeta,
	IDeposit,
	ISmmOrder,
} from '../../../services/api';

interface IAdminStatsResponse {
	stats: {
		total_orders: number;
		active_orders: number;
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
		provider_mode: 'demo' | 'live';
		has_provider_key: boolean;
	};
	chart: {
		categories: string[];
		revenue: number[];
		profit: number[];
	};
	recent_orders: ISmmOrder[];
	pending_deposits: IDeposit[];
}

const AdminDashboardPage = () => {
	const { darkModeStatus } = useDarkMode();
	const navigate = useNavigate();

	const [data, setData] = useState<IAdminStatsResponse | null>(null);
	const [loading, setLoading] = useState<boolean>(true);
	const [busyDepId, setBusyDepId] = useState<number | null>(null);

	const loadStats = useCallback(async () => {
		try {
			const res = await apiRequest<IAdminStatsResponse>('/api/admin/stats');
			setData(res);
		} catch (err: any) {
			showNotification('Lỗi tải thống kê Admin', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, []);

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
		<PageWrapper requireAdmin title='Quản trị tổng quan (Admin)'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='AdminPanelSettings' size='2x' color='warning' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Bảng điều khiển Quản trị viên S88</div>
						<div className='small text-muted'>
							Theo dõi doanh thu, lợi nhuận, duyệt nạp VietQR và đồng bộ API nguồn
							smm.baostar.net
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<Button
						color='primary'
						icon='SyncAlt'
						onClick={() => navigate('/admin/provider')}>
						Cấu hình API Baostar
					</Button>
					<Button color='light' icon='Refresh' onClick={loadStats}>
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
						{/* Admin KPI Row */}
						<div className='row g-4 mb-4'>
							<div className='col-sm-6 col-xl-3'>
								<Card stretch className='mb-0 border-0 shadow-sm'>
									<CardBody className='d-flex justify-content-between align-items-center'>
										<div>
											<div className='small text-muted fw-semibold mb-1'>
												Tổng doanh thu đơn
											</div>
											<div className='h3 fw-bold text-primary mb-1'>
												{formatVnd(st?.total_revenue)}
											</div>
											<div className='small text-muted'>
												Giá vốn nguồn: {formatVnd(st?.total_cost)}
											</div>
										</div>
										<div className='p-3 rounded-3 bg-l10-primary'>
											<Icon icon='AttachMoney' size='2x' color='primary' />
										</div>
									</CardBody>
								</Card>
							</div>

							<div className='col-sm-6 col-xl-3'>
								<Card stretch className='mb-0 border-0 shadow-sm'>
									<CardBody className='d-flex justify-content-between align-items-center'>
										<div>
											<div className='small text-muted fw-semibold mb-1'>
												Lợi nhuận ước tính
											</div>
											<div className='h3 fw-bold text-success mb-1'>
												{formatVnd(st?.estimated_profit)}
											</div>
											<div className='small text-muted'>
												Tổng nạp duyệt:{' '}
												{formatVnd(st?.total_approved_deposits)}
											</div>
										</div>
										<div className='p-3 rounded-3 bg-l10-success'>
											<Icon icon='TrendingUp' size='2x' color='success' />
										</div>
									</CardBody>
								</Card>
							</div>

							<div className='col-sm-6 col-xl-3'>
								<Card stretch className='mb-0 border-0 shadow-sm'>
									<CardBody className='d-flex justify-content-between align-items-center'>
										<div>
											<div className='small text-muted fw-semibold mb-1'>
												Đơn hàng & Dịch vụ
											</div>
											<div className='h3 fw-bold text-info mb-1'>
												{formatNumber(st?.total_orders)} đơn
											</div>
											<div className='small text-muted'>
												{st?.active_orders} đang chạy •{' '}
												{st?.active_services} dịch vụ mở
											</div>
										</div>
										<div className='p-3 rounded-3 bg-l10-info'>
											<Icon icon='Assignment' size='2x' color='info' />
										</div>
									</CardBody>
								</Card>
							</div>

							<div className='col-sm-6 col-xl-3'>
								<Card stretch className='mb-0 border-0 shadow-sm'>
									<CardBody className='d-flex justify-content-between align-items-center'>
										<div>
											<div className='small text-muted fw-semibold mb-1'>
												Cần xử lý ngay
											</div>
											<div className='h3 fw-bold text-warning mb-1'>
												{(st?.pending_deposits || 0) +
													(st?.open_tickets || 0)}{' '}
												mục
											</div>
											<div className='small text-muted'>
												{st?.pending_deposits} nạp chờ duyệt •{' '}
												{st?.open_tickets} ticket mở
											</div>
										</div>
										<div className='p-3 rounded-3 bg-l10-warning'>
											<Icon icon='Notifications' size='2x' color='warning' />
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
												Trạng thái nguồn Baostar:{' '}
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
												chart: {
													toolbar: { show: false },
													background: 'transparent',
												},
												theme: { mode: darkModeStatus ? 'dark' : 'light' },
												plotOptions: {
													bar: { borderRadius: 6, columnWidth: '48%' },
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
										<CardActions>
											<Button
												size='sm'
												color='primary'
												isLight
												onClick={() => navigate('/admin/users')}>
												Xem tất cả
											</Button>
										</CardActions>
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
													</div>
												))}
											</div>
										)}
									</CardBody>
								</Card>
							</div>
						</div>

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
