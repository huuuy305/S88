import React, { useCallback, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../layout/SubHeader/SubHeader';
import Page from '../../layout/Page/Page';
import Card, {
	CardActions,
	CardBody,
	CardHeader,
	CardLabel,
	CardSubTitle,
	CardTitle,
} from '../../components/bootstrap/Card';
import Button from '../../components/bootstrap/Button';
import Icon from '../../components/icon/Icon';
import Chart from '../../components/extras/Chart';
import Spinner from '../../components/bootstrap/Spinner';
import AuthContext from '../../contexts/authContext';
import useDarkMode from '../../hooks/useDarkMode';
import {
	apiRequest,
	formatDateTime,
	formatNumber,
	formatVnd,
	getOrderStatusMeta,
	getPlatformMeta,
	IAnnouncement,
	ISmmOrder,
	ISmmUser,
	ITierInfo,
} from '../../services/api';

interface IWalletSummary {
	user: ISmmUser;
	order_stats: {
		total_orders: number;
		active_orders: number;
		completed_orders: number;
	};
	chart: {
		categories: string[];
		spent: number[];
		orders: number[];
	};
	bank: {
		provider_mode: 'demo' | 'live';
	};
	next_tier: ITierInfo | null;
	recent_orders: ISmmOrder[];
	announcements: IAnnouncement[];
}

const UserDashboardPage = () => {
	const { currentUser, setCurrentUser } = useContext(AuthContext);
	const { darkModeStatus } = useDarkMode();
	const navigate = useNavigate();

	const [data, setData] = useState<IWalletSummary | null>(null);
	const [loading, setLoading] = useState<boolean>(true);

	const loadSummary = useCallback(async () => {
		try {
			const res = await apiRequest<IWalletSummary>('/api/wallet/summary');
			setData(res);
			if (res.user) setCurrentUser(res.user);
		} catch (err) {
			// ignore silently
		} finally {
			setLoading(false);
		}
	}, [setCurrentUser]);

	useEffect(() => {
		loadSummary();
	}, [loadSummary]);

	const user = data?.user || currentUser;
	const nextTier = data?.next_tier;
	const tierProgress = nextTier
		? Math.min(100, Math.round(((user?.total_deposited || 0) / nextTier.minDeposit) * 100))
		: 100;

	return (
		<PageWrapper title='Tổng quan hệ thống'>
			<SubHeader>
				<SubHeaderLeft>
					<div className='d-flex align-items-center' data-tour='s88-welcome'>
						<Icon icon='Dashboard' size='2x' color='primary' className='me-2' />
						<div>
							<div className='fw-bold fs-5'>
								Xin chào, {user?.full_name || user?.username}!
							</div>
							<div className='small text-muted'>
								Cấp bậc:{' '}
								<strong className='text-primary'>{user?.tier_label}</strong> (Chiết
								khấu {user?.tier_discount || 0}% mọi dịch vụ)
							</div>
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<span
						className={`badge px-3 py-2 rounded-pill ${
							data?.bank?.provider_mode === 'live'
								? 'bg-l10-success text-success'
								: 'bg-l10-warning text-warning'
						}`}>
						<Icon icon='SyncAlt' size='sm' className='me-1' />
						{data?.bank?.provider_mode === 'live'
							? 'Đa Nguồn API: Live'
							: 'Chế độ Demo (Thử nghiệm)'}
					</span>
					<Button
						color='primary'
						icon='AddShoppingCart'
						onClick={() => navigate('/new-order')}>
						Tạo đơn mới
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
						{/* Quick Action Shortcuts (1-tap on Mobile & Desktop) */}
						<div className='row g-3 mb-4'>
							{[
								{
									title: 'Tạo đơn MXH',
									sub: 'Like, Follow, View, Live...',
									icon: 'AddShoppingCart' as const,
									color: 'primary' as const,
									path: '/new-order',
									tourKey: 's88-tile-order',
								},
								{
									title: 'Mua Tài Nguyên',
									sub: 'Via, Kênh, Proxy, AI...',
									icon: 'Storefront' as const,
									color: 'info' as const,
									path: '/resources',
									tourKey: 's88-tile-resources',
								},
								{
									title: 'Nạp tiền VietQR',
									sub: 'Quét QR cộng ví nhanh',
									icon: 'QrCode2' as const,
									color: 'success' as const,
									path: '/deposit',
									tourKey: 's88-tile-deposit',
								},
								{
									title: 'Hỗ trợ & Bảo hành',
									sub: 'Gửi ticket & Refill đơn',
									icon: 'SupportAgent' as const,
									color: 'warning' as const,
									path: '/tickets',
									tourKey: 's88-tile-support',
								},
							].map((q) => (
								<div className='col-6 col-xl-3' key={q.path} data-tour={q.tourKey}>
									<Card
										stretch
										className='mb-0 border-0 shadow-sm s88-quick-tile'
										onClick={() => navigate(q.path)}>
										<CardBody className='p-3 d-flex align-items-center gap-3'>
											<div
												className={`p-2 p-sm-3 rounded-3 bg-l10-${q.color} flex-shrink-0`}>
												<Icon icon={q.icon} size='lg' color={q.color} />
											</div>
											<div className='min-w-0'>
												<div className='fw-bold small text-truncate'>
													{q.title}
												</div>
												<div className='small text-muted text-truncate d-none d-sm-block'>
													{q.sub}
												</div>
											</div>
										</CardBody>
									</Card>
								</div>
							))}
						</div>

						{/* Top 4 KPI Cards */}
						<div className='row g-4 mb-4'>
							<div className='col-sm-6 col-xl-3'>
								<Card stretch className='mb-0 border-0 shadow-sm'>
									<CardBody className='d-flex align-items-center justify-content-between'>
										<div>
											<div className='text-muted small fw-semibold mb-1'>
												Số dư khả dụng
											</div>
											<div className='h3 fw-bold text-primary mb-1'>
												{formatVnd(user?.balance)}
											</div>
											<Button
												size='sm'
												color='success'
												isLight
												icon='QrCode2'
												onClick={() => navigate('/deposit')}>
												Nạp VietQR
											</Button>
										</div>
										<div className='p-3 rounded-3 bg-l10-primary'>
											<Icon
												icon='AccountBalanceWallet'
												size='2x'
												color='primary'
											/>
										</div>
									</CardBody>
								</Card>
							</div>

							<div className='col-sm-6 col-xl-3'>
								<Card stretch className='mb-0 border-0 shadow-sm'>
									<CardBody className='d-flex align-items-center justify-content-between'>
										<div>
											<div className='text-muted small fw-semibold mb-1'>
												Tổng tiền đã nạp
											</div>
											<div className='h3 fw-bold text-success mb-1'>
												{formatVnd(user?.total_deposited)}
											</div>
											<div className='small text-muted'>
												Cấp hiện tại: <strong>{user?.tier_label}</strong>
											</div>
										</div>
										<div className='p-3 rounded-3 bg-l10-success'>
											<Icon icon='Payments' size='2x' color='success' />
										</div>
									</CardBody>
								</Card>
							</div>

							<div className='col-sm-6 col-xl-3'>
								<Card stretch className='mb-0 border-0 shadow-sm'>
									<CardBody className='d-flex align-items-center justify-content-between'>
										<div>
											<div className='text-muted small fw-semibold mb-1'>
												Tổng đã chi tiêu
											</div>
											<div className='h3 fw-bold text-info mb-1'>
												{formatVnd(user?.total_spent)}
											</div>
											<div className='small text-muted'>
												Chiết khấu tự động:{' '}
												<strong>{user?.tier_discount || 0}%</strong>
											</div>
										</div>
										<div className='p-3 rounded-3 bg-l10-info'>
											<Icon icon='TrendingUp' size='2x' color='info' />
										</div>
									</CardBody>
								</Card>
							</div>

							<div className='col-sm-6 col-xl-3'>
								<Card stretch className='mb-0 border-0 shadow-sm'>
									<CardBody className='d-flex align-items-center justify-content-between'>
										<div>
											<div className='text-muted small fw-semibold mb-1'>
												Đơn hàng của bạn
											</div>
											<div className='h3 fw-bold mb-1'>
												{formatNumber(data?.order_stats.total_orders || 0)}
											</div>
											<div className='small text-muted'>
												<span className='text-info fw-semibold'>
													{data?.order_stats.active_orders || 0} đang chạy
												</span>{' '}
												•{' '}
												<span className='text-success fw-semibold'>
													{data?.order_stats.completed_orders || 0} hoàn
													thành
												</span>
											</div>
										</div>
										<div className='p-3 rounded-3 bg-l10-warning'>
											<Icon icon='ReceiptLong' size='2x' color='warning' />
										</div>
									</CardBody>
								</Card>
							</div>
						</div>

						{/* Chart + Tier & Announcements */}
						<div className='row g-4 mb-4'>
							<div className='col-xl-7'>
								<Card stretch className='mb-0 border-0 shadow-sm'>
									<CardHeader borderSize={1}>
										<CardLabel icon='TrendingUp' iconColor='primary'>
											<CardTitle>Chi tiêu 7 ngày gần nhất</CardTitle>
											<CardSubTitle>Thống kê theo ngày (VNĐ)</CardSubTitle>
										</CardLabel>
										<CardActions>
											<Button
												color='primary'
												isLight
												size='sm'
												icon='Refresh'
												onClick={loadSummary}>
												Làm mới
											</Button>
										</CardActions>
									</CardHeader>
									<CardBody>
										<Chart
											type='area'
											height={270}
											series={[
												{
													name: 'Chi tiêu (VNĐ)',
													data: data?.chart.spent || [
														0, 0, 0, 0, 0, 0, 0,
													],
												},
											]}
											options={{
												chart: {
													toolbar: { show: false },
													background: 'transparent',
													fontFamily: "'Inter', sans-serif",
												},
												theme: { mode: darkModeStatus ? 'dark' : 'light' },
												stroke: { curve: 'smooth', width: 3 },
												dataLabels: { enabled: false },
												xaxis: {
													categories: data?.chart.categories || [],
												},
												yaxis: {
													labels: {
														formatter: (val: number) =>
															`${Math.round(val).toLocaleString(
																'vi-VN',
															)} đ`,
													},
												},
												fill: {
													type: 'gradient',
													gradient: {
														opacityFrom: 0.45,
														opacityTo: 0.05,
													},
												},
											}}
										/>
									</CardBody>
								</Card>
							</div>

							<div className='col-xl-5'>
								<div className='row g-4 h-100'>
									<div className='col-12'>
										<Card className='mb-0 border-0 shadow-sm'>
											<CardHeader borderSize={1}>
												<CardLabel icon='Star' iconColor='warning'>
													<CardTitle>Tiến độ nâng cấp bậc</CardTitle>
												</CardLabel>
											</CardHeader>
											<CardBody>
												{nextTier ? (
													<>
														<div className='d-flex justify-content-between small mb-2'>
															<span>
																Hiện tại:{' '}
																<strong>{user?.tier_label}</strong>
															</span>
															<span>
																Mục tiêu:{' '}
																<strong className='text-primary'>
																	{nextTier.label} (-
																	{nextTier.discountPercent}%)
																</strong>
															</span>
														</div>
														<div
															className='progress'
															style={{ height: 10 }}>
															<div
																className='progress-bar bg-primary'
																role='progressbar'
																style={{
																	width: `${tierProgress}%`,
																}}
																aria-valuenow={tierProgress}
																aria-valuemin={0}
																aria-valuemax={100}
															/>
														</div>
														<div className='small text-muted mt-2'>
															Còn thiếu{' '}
															<strong className='text-primary'>
																{formatVnd(
																	Math.max(
																		0,
																		nextTier.minDeposit -
																			(user?.total_deposited ||
																				0),
																	),
																)}
															</strong>{' '}
															tổng nạp để tự động lên cấp{' '}
															<strong>{nextTier.label}</strong>.
														</div>
													</>
												) : (
													<div className='d-flex align-items-center text-success fw-semibold'>
														<Icon icon='Verified' className='me-2' />
														Bạn đã đạt cấp bậc cao nhất (Nhà phân phối —
														giảm 10% mọi dịch vụ)!
													</div>
												)}
											</CardBody>
										</Card>
									</div>

									<div className='col-12'>
										<Card stretch className='mb-0 border-0 shadow-sm'>
											<CardHeader borderSize={1}>
												<CardLabel icon='Campaign' iconColor='info'>
													<CardTitle>Thông báo hệ thống</CardTitle>
												</CardLabel>
											</CardHeader>
											<CardBody style={{ maxHeight: 260, overflowY: 'auto' }}>
												{(data?.announcements || []).map((a) => (
													<div
														key={a.id}
														className={`p-3 rounded-3 mb-2 bg-l10-${
															a.level || 'info'
														}`}>
														<div className='d-flex justify-content-between align-items-start gap-2 mb-1'>
															<div className='fw-bold small'>
																{a.title}
															</div>
															<span className='small text-muted text-nowrap'>
																{
																	formatDateTime(
																		a.created_at,
																	).split(' ')[0]
																}
															</span>
														</div>
														<div className='small text-muted'>
															{a.content}
														</div>
													</div>
												))}
											</CardBody>
										</Card>
									</div>
								</div>
							</div>
						</div>

						{/* Recent Orders Table */}
						<Card className='border-0 shadow-sm'>
							<CardHeader borderSize={1}>
								<CardLabel icon='ReceiptLong' iconColor='primary'>
									<CardTitle>Đơn hàng gần đây</CardTitle>
								</CardLabel>
								<CardActions>
									<Button
										color='primary'
										isLight
										size='sm'
										icon='ArrowForward'
										onClick={() => navigate('/orders')}>
										Xem tất cả đơn hàng
									</Button>
								</CardActions>
							</CardHeader>
							<CardBody>
								<div className='table-responsive d-none d-md-block'>
									<table className='table table-modern table-hover align-middle mb-0'>
										<thead>
											<tr>
												<th>Mã đơn</th>
												<th>Dịch vụ</th>
												<th>Link / UID</th>
												<th>Số lượng</th>
												<th>Thành tiền</th>
												<th>Trạng thái</th>
												<th>Thời gian</th>
											</tr>
										</thead>
										<tbody>
											{!data?.recent_orders ||
											data.recent_orders.length === 0 ? (
												<tr>
													<td
														colSpan={7}
														className='text-center py-4 text-muted'>
														Bạn chưa có đơn hàng nào.{' '}
														<Button
															size='sm'
															color='primary'
															isLink
															onClick={() => navigate('/new-order')}>
															Tạo đơn đầu tiên ngay!
														</Button>
													</td>
												</tr>
											) : (
												data.recent_orders.map((o) => {
													const pm = getPlatformMeta(o.platform);
													const sm = getOrderStatusMeta(o.status);
													return (
														<tr key={o.id}>
															<td className='fw-bold'>#{o.id}</td>
															<td>
																<div className='d-flex align-items-center gap-2'>
																	<Icon
																		icon={pm.icon}
																		color={pm.color}
																	/>
																	<span className='fw-semibold small'>
																		{o.service_name}
																	</span>
																</div>
															</td>
															<td>
																<span
																	className='d-inline-block text-truncate small text-muted'
																	style={{ maxWidth: 220 }}
																	title={o.link}>
																	{o.link}
																</span>
															</td>
															<td className='fw-semibold'>
																{formatNumber(o.quantity)}
															</td>
															<td className='fw-bold text-primary'>
																{formatVnd(o.charge)}
															</td>
															<td>
																<span
																	className={`badge bg-l10-${sm.color} text-${sm.color} px-3 py-2`}>
																	{sm.label}
																</span>
															</td>
															<td className='small text-muted'>
																{formatDateTime(o.created_at)}
															</td>
														</tr>
													);
												})
											)}
										</tbody>
									</table>
								</div>

								{/* Mobile Card View for Recent Orders */}
								<div className='d-md-none d-flex flex-column gap-2'>
									{!data?.recent_orders || data.recent_orders.length === 0 ? (
										<div className='text-center py-4 text-muted small'>
											Bạn chưa có đơn hàng nào.{' '}
											<Button
												size='sm'
												color='primary'
												isLink
												onClick={() => navigate('/new-order')}>
												Tạo đơn ngay!
											</Button>
										</div>
									) : (
										data.recent_orders.map((o) => {
											const pm = getPlatformMeta(o.platform);
											const sm = getOrderStatusMeta(o.status);
											return (
												<div
													key={o.id}
													role='presentation'
													className='p-3 rounded-3 border cursor-pointer'
													onClick={() => navigate('/orders')}>
													<div className='d-flex justify-content-between align-items-center mb-1'>
														<span className='fw-bold small d-flex align-items-center gap-1'>
															<Icon
																icon={pm.icon}
																color={pm.color}
																size='sm'
															/>
															#{o.id}
														</span>
														<span
															className={`badge bg-l10-${sm.color} text-${sm.color}`}>
															{sm.label}
														</span>
													</div>
													<div className='fw-semibold small text-truncate mb-1'>
														{o.service_name}
													</div>
													<div className='d-flex justify-content-between small text-muted'>
														<span>SL: {formatNumber(o.quantity)}</span>
														<strong className='text-primary'>
															{formatVnd(o.charge)}
														</strong>
													</div>
												</div>
											);
										})
									)}
								</div>
							</CardBody>
						</Card>
					</>
				)}
			</Page>
		</PageWrapper>
	);
};

export default UserDashboardPage;
