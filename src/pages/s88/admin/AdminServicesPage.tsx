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
	formatNumber,
	formatVnd,
	getPlatformMeta,
	ISmmService,
	PLATFORM_LIST,
} from '../../../services/api';

const AdminServicesPage = () => {
	const [services, setServices] = useState<ISmmService[]>([]);
	const [loading, setLoading] = useState<boolean>(true);
	const [platform, setPlatform] = useState<string>('all');
	const [search, setSearch] = useState<string>('');
	const [bulkMarkup, setBulkMarkup] = useState<number>(25);
	const [applyingBulk, setApplyingBulk] = useState<boolean>(false);
	const [editingId, setEditingId] = useState<number | null>(null);
	const [editSellRate, setEditSellRate] = useState<number>(0);

	const loadServices = useCallback(async () => {
		setLoading(true);
		try {
			const params = new URLSearchParams();
			if (platform !== 'all') params.set('platform', platform);
			if (search.trim()) params.set('q', search.trim());
			const res = await apiRequest<{ services: ISmmService[] }>(
				`/api/admin/services?${params.toString()}`,
			);
			setServices(res.services || []);
		} catch (err: any) {
			showNotification('Lỗi tải danh sách dịch vụ', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, [platform, search]);

	useEffect(() => {
		loadServices();
	}, [loadServices]);

	const handleBulkMarkup = async () => {
		setApplyingBulk(true);
		try {
			const res = await apiRequest<{ message: string }>('/api/admin/services/bulk-markup', {
				method: 'POST',
				body: { markup_percent: bulkMarkup },
			});
			showNotification('Cập nhật lãi đồng loạt', res.message, 'success');
			await loadServices();
		} catch (err: any) {
			showNotification('Lỗi cập nhật', err.message, 'danger');
		} finally {
			setApplyingBulk(false);
		}
	};

	const handleToggleActive = async (svc: ISmmService) => {
		try {
			await apiRequest(`/api/admin/services/${svc.id}`, {
				method: 'PUT',
				body: { is_active: !svc.is_active },
			});
			setServices((prev) =>
				prev.map((s) => (s.id === svc.id ? { ...s, is_active: !svc.is_active } : s)),
			);
		} catch (err: any) {
			showNotification('Lỗi cập nhật trạng thái', err.message, 'danger');
		}
	};

	const handleSaveRate = async (svcId: number) => {
		try {
			const res = await apiRequest<{ service: ISmmService }>(`/api/admin/services/${svcId}`, {
				method: 'PUT',
				body: { sell_rate: editSellRate },
			});
			setServices((prev) => prev.map((s) => (s.id === svcId ? res.service : s)));
			setEditingId(null);
			showNotification(
				'Đã cập nhật giá bán',
				`Giá mới: ${formatVnd(editSellRate)} / 1.000`,
				'success',
			);
		} catch (err: any) {
			showNotification('Lỗi lưu giá', err.message, 'danger');
		}
	};

	return (
		<PageWrapper requireAdmin title='Quản lý Dịch vụ & Bảng giá'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='Tune' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Quản lý Dịch vụ & Biên lợi nhuận</div>
						<div className='small text-muted'>
							Chỉnh giá bán từng server, bật/tắt dịch vụ hoặc cộng % lợi nhuận đồng
							loạt
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<div className='d-flex align-items-center gap-2'>
						<span className='small fw-semibold text-nowrap'>Lãi đồng loạt (%):</span>
						<Input
							type='number'
							min={0}
							max={500}
							value={bulkMarkup}
							onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
								setBulkMarkup(Number(e.target.value))
							}
							style={{ width: 85 }}
						/>
						<Button
							color='warning'
							icon='TrendingUp'
							isDisable={applyingBulk}
							onClick={handleBulkMarkup}>
							{applyingBulk && <Spinner isSmall inButton isGrow />}
							Áp dụng toàn bộ
						</Button>
					</div>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				<Card className='border-0 shadow-sm'>
					<CardHeader borderSize={1}>
						<CardLabel icon='ListAlt' iconColor='primary'>
							<CardTitle>Toàn bộ dịch vụ ({services.length})</CardTitle>
						</CardLabel>
						<Input
							placeholder='Tìm theo ID, tên gói, danh mục...'
							value={search}
							onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
								setSearch(e.target.value)
							}
							style={{ maxWidth: 260 }}
						/>
					</CardHeader>
					<CardBody>
						<div className='d-flex flex-wrap gap-2 mb-4'>
							{PLATFORM_LIST.map((p) => (
								<Button
									key={p.key}
									size='sm'
									color={platform === p.key ? 'primary' : 'light'}
									isLight={platform !== p.key}
									icon={p.icon}
									onClick={() => setPlatform(p.key)}>
									{p.label}
								</Button>
							))}
						</div>

						{loading ? (
							<div className='text-center py-5'>
								<Spinner color='primary' />
							</div>
						) : (
							<div className='table-responsive'>
								<table className='table table-modern table-hover align-middle mb-0'>
									<thead>
										<tr>
											<th>ID nguồn</th>
											<th>Dịch vụ</th>
											<th>Giá gốc nguồn</th>
											<th>Giá bán S88 (/1k)</th>
											<th>Lãi (%)</th>
											<th>Min – Max</th>
											<th>Trạng thái</th>
											<th className='text-end'>Sửa giá</th>
										</tr>
									</thead>
									<tbody>
										{services.map((s) => {
											const pm = getPlatformMeta(s.platform);
											const isEditing = editingId === s.id;
											return (
												<tr key={s.id}>
													<td>
														<span className='badge bg-l10-primary text-primary'>
															#{s.provider_service_id}
														</span>
													</td>
													<td>
														<div className='d-flex align-items-center gap-2'>
															<Icon icon={pm.icon} color={pm.color} />
															<div>
																<div className='fw-semibold small'>
																	{s.name}
																</div>
																<div className='small text-muted'>
																	{s.category}
																</div>
															</div>
														</div>
													</td>
													<td className='small text-muted'>
														{formatVnd(s.provider_rate || 0)}
													</td>
													<td>
														{isEditing ? (
															<div className='d-flex gap-1 align-items-center'>
																<Input
																	type='number'
																	value={editSellRate}
																	onChange={(
																		e: React.ChangeEvent<HTMLInputElement>,
																	) =>
																		setEditSellRate(
																			Number(e.target.value),
																		)
																	}
																	style={{ width: 110 }}
																/>
																<Button
																	size='sm'
																	color='success'
																	icon='Check'
																	onClick={() =>
																		handleSaveRate(s.id)
																	}
																/>
																<Button
																	size='sm'
																	color='light'
																	icon='Cancel'
																	onClick={() =>
																		setEditingId(null)
																	}
																/>
															</div>
														) : (
															<span className='fw-bold text-primary'>
																{formatVnd(s.sell_rate)}
															</span>
														)}
													</td>
													<td>
														<span className='badge bg-l10-success text-success'>
															+{s.markup_percent || 0}%
														</span>
													</td>
													<td className='small text-muted'>
														{formatNumber(s.min_qty)} –{' '}
														{formatNumber(s.max_qty)}
													</td>
													<td>
														<Button
															size='sm'
															color={
																s.is_active ? 'success' : 'danger'
															}
															isLight
															onClick={() => handleToggleActive(s)}>
															{s.is_active ? 'Đang mở' : 'Đang ẩn'}
														</Button>
													</td>
													<td className='text-end'>
														<Button
															size='sm'
															color='primary'
															isLight
															icon='Edit'
															onClick={() => {
																setEditingId(s.id);
																setEditSellRate(s.sell_rate);
															}}>
															Sửa giá
														</Button>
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

export default AdminServicesPage;
