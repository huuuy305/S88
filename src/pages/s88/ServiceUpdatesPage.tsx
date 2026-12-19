import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../layout/SubHeader/SubHeader';
import Page from '../../layout/Page/Page';
import Card, {
	CardBody,
	CardHeader,
	CardLabel,
	CardSubTitle,
	CardTitle,
} from '../../components/bootstrap/Card';
import Button from '../../components/bootstrap/Button';
import Icon from '../../components/icon/Icon';
import Spinner from '../../components/bootstrap/Spinner';
import showNotification from '../../components/extras/showNotification';
import { SmmHubTabs } from '../../components/s88/SmmHubTabs';
import BrandLogo from '../../components/s88/BrandLogo';
import { CountryBadge, inferServiceOrigin } from '../../components/s88/CountryFlag';
import {
	apiRequest,
	formatCategoryDisplayName,
	formatDateTime,
	formatServiceDisplayName,
	formatVnd,
	getServiceOpStatusMeta,
	IServiceUpdate,
	ISmmService,
	PLATFORM_LIST,
} from '../../services/api';

const CHANGE_BADGES: Record<string, { label: string; color: string }> = {
	price_down: { label: 'Giảm giá', color: 'success' },
	price_up: { label: 'Điều chỉnh giá', color: 'warning' },
	new: { label: 'Mới mở bán', color: 'primary' },
	enabled: { label: 'Mở lại Server', color: 'info' },
	disabled: { label: 'Tạm bảo trì', color: 'danger' },
	info: { label: 'Cập nhật', color: 'secondary' },
};

const ServiceUpdatesPage = () => {
	const navigate = useNavigate();
	const [activeTab, setActiveTab] = useState<'updates' | 'health'>('updates');
	const [updates, setUpdates] = useState<IServiceUpdate[]>([]);
	const [services, setServices] = useState<ISmmService[]>([]);
	const [typeFilter, setTypeFilter] = useState<string>('all');
	const [platformFilter, setPlatformFilter] = useState<string>('all');
	const [loading, setLoading] = useState<boolean>(true);

	const loadData = useCallback(async () => {
		setLoading(true);
		try {
			const [updRes, svcRes] = await Promise.all([
				apiRequest<{ updates: IServiceUpdate[] }>('/api/public/service-updates?limit=100'),
				apiRequest<{ services: ISmmService[] }>('/api/services'),
			]);
			setUpdates(updRes.updates || []);
			setServices(svcRes.services || []);
		} catch (err: any) {
			showNotification('Lỗi tải nhật ký dịch vụ', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadData();
	}, [loadData]);

	const filteredUpdates = useMemo(
		() =>
			updates.filter((u) => {
				if (typeFilter !== 'all' && u.change_type !== typeFilter) return false;
				if (platformFilter !== 'all' && u.platform !== platformFilter) return false;
				return true;
			}),
		[updates, typeFilter, platformFilter],
	);

	const filteredServices = useMemo(
		() =>
			services.filter((s) =>
				platformFilter === 'all' ? true : s.platform === platformFilter,
			),
		[services, platformFilter],
	);

	const fastCount = services.filter(
		(s) =>
			(s.service_status || 'active') === 'active' &&
			s.health?.status !== 'issue' &&
			s.health?.status !== 'slow',
	).length;

	return (
		<PageWrapper title='Nhật ký Biến động & Sức khỏe Server'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='Timeline' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>
							Nhật Ký Cập Nhật Dịch Vụ &amp; Trạng Thái Server Thời Gian Thực
						</div>
						<div className='small text-muted'>
							Minh bạch 100% lịch sử giảm giá, bảo trì và điểm ổn định thật đo từ đơn
							hàng trên hệ thống S88
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<span className='badge bg-l10-success text-success px-3 py-2 rounded-pill'>
						🟢 {fastCount}/{services.length} Server đang ổn định
					</span>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				<SmmHubTabs />
				<div className='d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4'>
					<div className='d-flex gap-2 flex-wrap'>
						<Button
							color={activeTab === 'updates' ? 'primary' : 'light'}
							isLight={activeTab !== 'updates'}
							icon='NotificationsActive'
							onClick={() => setActiveTab('updates')}>
							Nhật ký Biến động giá &amp; Bảo trì ({updates.length})
						</Button>
						<Button
							color={activeTab === 'health' ? 'success' : 'light'}
							isLight={activeTab !== 'health'}
							icon='Verified'
							onClick={() => setActiveTab('health')}>
							Bảng Sức khỏe &amp; Tốc độ Server ({services.length})
						</Button>
					</div>
					<Button size='sm' color='light' icon='Refresh' onClick={loadData}>
						Làm mới
					</Button>
				</div>

				{/* Platform filter pills */}
				<div className='s88-scroll-x mb-4'>
					{PLATFORM_LIST.map((p) => (
						<Button
							key={p.key}
							size='sm'
							color={platformFilter === p.key ? 'primary' : 'light'}
							isLight={platformFilter !== p.key}
							icon={p.icon}
							onClick={() => setPlatformFilter(p.key)}>
							{p.label}
						</Button>
					))}
				</div>

				{loading ? (
					<div className='text-center py-5'>
						<Spinner color='primary' size='3rem' />
					</div>
				) : activeTab === 'updates' ? (
					<Card className='border-0 shadow-sm'>
						<CardHeader borderSize={1}>
							<CardLabel icon='Campaign' iconColor='primary'>
								<CardTitle>Lịch sử cập nhật dịch vụ mới nhất</CardTitle>
								<CardSubTitle>
									Tự động ghi nhận mỗi khi có giảm giá, server mới hoặc bảo trì
								</CardSubTitle>
							</CardLabel>
							<div className='d-flex gap-1 flex-wrap'>
								{[
									{ k: 'all', l: 'Tất cả' },
									{ k: 'price_down', l: 'Giảm giá' },
									{ k: 'new', l: 'Mới mở' },
									{ k: 'enabled', l: 'Mở lại' },
									{ k: 'disabled', l: 'Bảo trì' },
								].map((t) => (
									<Button
										key={t.k}
										size='sm'
										color={typeFilter === t.k ? 'info' : 'light'}
										isLight={typeFilter !== t.k}
										onClick={() => setTypeFilter(t.k)}>
										{t.l}
									</Button>
								))}
							</div>
						</CardHeader>
						<CardBody>
							<div className='table-responsive'>
								<table className='table table-modern table-hover align-middle mb-0'>
									<thead>
										<tr>
											<th>Loại</th>
											<th>Dịch vụ</th>
											<th>Thay đổi</th>
											<th>Ghi chú</th>
											<th>Thời gian</th>
											<th className='text-end'>Đặt đơn</th>
										</tr>
									</thead>
									<tbody>
										{filteredUpdates.length === 0 ? (
											<tr>
												<td
													colSpan={6}
													className='text-center py-4 text-muted small'>
													Chưa có bản ghi biến động nào khớp bộ lọc.
												</td>
											</tr>
										) : (
											filteredUpdates.map((u) => {
												const badge =
													CHANGE_BADGES[u.change_type] ||
													CHANGE_BADGES.info;
												return (
													<tr key={u.id}>
														<td>
															<span
																className={`badge bg-l10-${badge.color} text-${badge.color} px-2 py-1`}>
																{badge.label}
															</span>
														</td>
														<td>
															<div className='d-flex align-items-center gap-2'>
																<BrandLogo
																	brand={u.platform}
																	size={22}
																/>
																<div>
																	<div className='fw-semibold small'>
																		{u.provider_service_id
																			? `#${u.provider_service_id} — `
																			: ''}
																		{formatServiceDisplayName(
																			u.service_name,
																		)}
																	</div>
																</div>
															</div>
														</td>
														<td className='small'>
															{u.old_value && (
																<span className='text-muted text-decoration-line-through me-1'>
																	{u.old_value}
																</span>
															)}
															{u.new_value && (
																<strong className='text-primary'>
																	{u.old_value ? '→ ' : ''}
																	{u.new_value}
																</strong>
															)}
														</td>
														<td className='small text-muted'>
															{u.note || '—'}
														</td>
														<td className='small text-muted text-nowrap'>
															{formatDateTime(u.created_at)}
														</td>
														<td className='text-end'>
															{u.service_id &&
																u.change_type !== 'disabled' && (
																	<Button
																		size='sm'
																		color='primary'
																		isLight
																		icon='AddShoppingCart'
																		onClick={() =>
																			navigate(
																				`/new-order?service=${u.service_id}`,
																			)
																		}>
																		Đặt ngay
																	</Button>
																)}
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
				) : (
					<Card className='border-0 shadow-sm'>
						<CardHeader borderSize={1}>
							<CardLabel icon='Verified' iconColor='success'>
								<CardTitle>Bảng Sức khỏe &amp; Độ ổn định từng Server</CardTitle>
								<CardSubTitle>
									Tự động đo lường từ đơn hàng thực tế 30 ngày qua trên S88
								</CardSubTitle>
							</CardLabel>
						</CardHeader>
						<CardBody>
							<div className='table-responsive'>
								<table className='table table-modern table-hover align-middle mb-0'>
									<thead>
										<tr>
											<th>Mã</th>
											<th>Server / Dịch vụ</th>
											<th>Giá hiện tại (/1k)</th>
											<th>Tỉ lệ ổn định</th>
											<th>Tốc độ TB</th>
											<th className='text-end'>Thao tác</th>
										</tr>
									</thead>
									<tbody>
										{filteredServices.map((s) => {
											const origin = inferServiceOrigin(s);
											const h = s.health;
											const op = getServiceOpStatusMeta(s.service_status);
											return (
												<tr key={s.id}>
													<td>
														<span className='badge bg-l10-primary text-primary'>
															#{s.provider_service_id}
														</span>
													</td>
													<td>
														<div className='d-flex align-items-center gap-2'>
															<BrandLogo
																brand={s.platform}
																size={22}
															/>
															<div>
																<div className='fw-semibold small d-flex align-items-center gap-1 flex-wrap'>
																	<span>
																		{formatServiceDisplayName(
																			s.name,
																		)}
																	</span>
																	<CountryBadge
																		code={origin.code}
																		compact
																	/>
																</div>
																<div className='small text-muted'>
																	{formatCategoryDisplayName(
																		s.category,
																	)}
																	{s.status_note && (
																		<span
																			className={`ms-2 text-${op.color} fw-semibold`}>
																			• {s.status_note}
																		</span>
																	)}
																</div>
															</div>
														</div>
													</td>
													<td className='fw-bold text-primary'>
														{formatVnd(s.effective_rate)}
													</td>
													<td>
														<span
															className={`badge px-3 py-2 bg-l10-${op.color} text-${op.color}`}>
															{op.dot} {op.label}
															{op.key === 'active' && h
																? ` · ${h.success_rate}%`
																: ''}
														</span>
													</td>
													<td className='small text-muted'>
														{h?.avg_minutes
															? `~${h.avg_minutes} phút (đo thật)`
															: s.average_time}
													</td>
													<td className='text-end'>
														<Button
															size='sm'
															color={
																op.key === 'maintenance'
																	? 'light'
																	: 'primary'
															}
															isLight
															icon={
																op.key === 'maintenance'
																	? 'Block'
																	: 'AddShoppingCart'
															}
															isDisable={op.key === 'maintenance'}
															onClick={() =>
																navigate(
																	`/new-order?service=${s.id}`,
																)
															}>
															{op.key === 'maintenance'
																? 'Đang bảo trì'
																: 'Đặt ngay'}
														</Button>
													</td>
												</tr>
											);
										})}
									</tbody>
								</table>
							</div>
						</CardBody>
					</Card>
				)}
			</Page>
		</PageWrapper>
	);
};

export default ServiceUpdatesPage;
