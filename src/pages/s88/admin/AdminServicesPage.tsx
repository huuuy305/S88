import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
import Modal, {
	ModalBody,
	ModalFooter,
	ModalHeader,
	ModalTitle,
} from '../../../components/bootstrap/Modal';
import showNotification from '../../../components/extras/showNotification';
import {
	apiRequest,
	formatNumber,
	formatVnd,
	getPlatformMeta,
	IApiProvider,
	ISmmService,
	PLATFORM_LIST,
} from '../../../services/api';

interface IServiceForm {
	id?: number;
	provider_id: number;
	remote_service_id: string;
	provider_service_id: string;
	backup_provider_id: number | null;
	backup_remote_service_id: string;
	backup_provider_rate: number;
	platform: string;
	category: string;
	name: string;
	description: string;
	provider_rate: number;
	sell_rate: number;
	min_qty: number;
	max_qty: number;
	average_time: string;
	refill: boolean;
	cancel: boolean;
	dripfeed: boolean;
	service_status: 'active' | 'slow' | 'maintenance';
	status_note: string;
	is_active: boolean;
}

const EMPTY_FORM: IServiceForm = {
	provider_id: 1,
	remote_service_id: '',
	provider_service_id: '',
	backup_provider_id: null,
	backup_remote_service_id: '',
	backup_provider_rate: 0,
	platform: 'facebook',
	category: 'Facebook - Like bài viết',
	name: '',
	description: '',
	provider_rate: 15000,
	sell_rate: 22000,
	min_qty: 100,
	max_qty: 50000,
	average_time: '15 - 60 phút',
	refill: true,
	cancel: false,
	dripfeed: true,
	service_status: 'active',
	status_note: '',
	is_active: true,
};

const AdminServicesPage = () => {
	const navigate = useNavigate();
	const [services, setServices] = useState<ISmmService[]>([]);
	const [providers, setProviders] = useState<IApiProvider[]>([]);
	const [loading, setLoading] = useState<boolean>(true);
	const [platform, setPlatform] = useState<string>('all');
	const [providerFilter, setProviderFilter] = useState<string>('all');
	const [sortBy, setSortBy] = useState<'default' | 'cost_asc' | 'sell_asc'>('default');
	const [search, setSearch] = useState<string>('');
	const [bulkMarkup, setBulkMarkup] = useState<number>(25);
	const [applyingBulk, setApplyingBulk] = useState<boolean>(false);

	// Full Create / Edit modal state
	const [modalOpen, setModalOpen] = useState<boolean>(false);
	const [savingModal, setSavingModal] = useState<boolean>(false);
	const [form, setForm] = useState<IServiceForm>(EMPTY_FORM);

	const loadServices = useCallback(async () => {
		setLoading(true);
		try {
			const params = new URLSearchParams();
			if (platform !== 'all') params.set('platform', platform);
			if (providerFilter !== 'all') params.set('provider_id', providerFilter);
			if (search.trim()) params.set('q', search.trim());
			const [svcRes, provRes] = await Promise.all([
				apiRequest<{ services: ISmmService[] }>(`/api/admin/services?${params.toString()}`),
				apiRequest<{ providers: IApiProvider[] }>('/api/admin/providers'),
			]);
			setServices(svcRes.services || []);
			setProviders(provRes.providers || []);
		} catch (err: any) {
			showNotification('Lỗi tải danh sách dịch vụ', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, [platform, providerFilter, search]);

	useEffect(() => {
		loadServices();
	}, [loadServices]);

	const sortedServices = useMemo(() => {
		if (sortBy === 'cost_asc') {
			return [...services].sort(
				(a, b) => Number(a.provider_rate || 0) - Number(b.provider_rate || 0),
			);
		}
		if (sortBy === 'sell_asc') {
			return [...services].sort(
				(a, b) => Number(a.sell_rate || 0) - Number(b.sell_rate || 0),
			);
		}
		return services;
	}, [services, sortBy]);

	const openCreateModal = () => {
		const nextCode = String(900 + services.length + 1);
		setForm({
			...EMPTY_FORM,
			provider_id: providers[0]?.id || 1,
			remote_service_id: nextCode,
			provider_service_id: nextCode,
		});
		setModalOpen(true);
	};

	const openEditModal = (svc: ISmmService) => {
		setForm({
			id: svc.id,
			provider_id: Number(svc.provider_id || 1),
			remote_service_id: svc.remote_service_id || svc.provider_service_id,
			provider_service_id: svc.provider_service_id,
			backup_provider_id: svc.backup_provider_id ? Number(svc.backup_provider_id) : null,
			backup_remote_service_id: svc.backup_remote_service_id || '',
			backup_provider_rate: Number(svc.backup_provider_rate || 0),
			platform: svc.platform,
			category: svc.category,
			name: svc.name,
			description: svc.description || '',
			provider_rate: Number(svc.provider_rate || 0),
			sell_rate: Number(svc.sell_rate || 0),
			min_qty: Number(svc.min_qty || 100),
			max_qty: Number(svc.max_qty || 50000),
			average_time: svc.average_time || '15 - 60 phút',
			refill: Boolean(svc.refill),
			cancel: Boolean(svc.cancel),
			dripfeed: Boolean(svc.dripfeed),
			service_status: (svc.service_status as 'active' | 'slow' | 'maintenance') || 'active',
			status_note: svc.status_note || '',
			is_active: Boolean(svc.is_active),
		});
		setModalOpen(true);
	};

	const handleSaveModal = async (e: React.FormEvent) => {
		e.preventDefault();
		setSavingModal(true);
		try {
			if (form.id) {
				await apiRequest(`/api/admin/services/${form.id}`, {
					method: 'PUT',
					body: form,
				});
				showNotification(
					'Đã cập nhật dịch vụ',
					`Lưu thành công gói ${form.name}`,
					'success',
				);
			} else {
				await apiRequest('/api/admin/services', {
					method: 'POST',
					body: form,
				});
				showNotification('Đã thêm dịch vụ mới', `Đã tạo gói ${form.name}`, 'success');
			}
			setModalOpen(false);
			await loadServices();
		} catch (err: any) {
			showNotification('Lỗi lưu dịch vụ', err.message, 'danger');
		} finally {
			setSavingModal(false);
		}
	};

	const handleDeleteService = async (svc: ISmmService) => {
		try {
			const res = await apiRequest<{ message: string }>(`/api/admin/services/${svc.id}`, {
				method: 'DELETE',
			});
			showNotification('Xóa / Ẩn dịch vụ', res.message, 'info');
			await loadServices();
		} catch (err: any) {
			showNotification('Lỗi xóa dịch vụ', err.message, 'danger');
		}
	};

	const handleBulkMarkup = async () => {
		setApplyingBulk(true);
		try {
			const res = await apiRequest<{ message: string }>('/api/admin/services/bulk-markup', {
				method: 'POST',
				body: {
					markup_percent: bulkMarkup,
					provider_id: providerFilter,
					platform,
				},
			});
			showNotification('Cập nhật lãi đồng loạt', res.message, 'success');
			await loadServices();
		} catch (err: any) {
			showNotification('Lỗi cập nhật', err.message, 'danger');
		} finally {
			setApplyingBulk(false);
		}
	};

	const handleChangeOpStatus = async (
		svc: ISmmService,
		nextStatus: 'active' | 'slow' | 'maintenance',
	) => {
		try {
			await apiRequest(`/api/admin/services/${svc.id}`, {
				method: 'PUT',
				body: { service_status: nextStatus },
			});
			setServices((prev) =>
				prev.map((s) => (s.id === svc.id ? { ...s, service_status: nextStatus } : s)),
			);
			const labels = {
				active: '🟢 Hoạt động tốt',
				slow: '🟡 Đang chậm / Quá tải',
				maintenance: '🔴 Đang bảo trì (khóa đặt đơn)',
			};
			showNotification(
				'Đã đổi trạng thái Server',
				`${svc.name} → ${labels[nextStatus]}`,
				'info',
			);
		} catch (err: any) {
			showNotification('Lỗi đổi trạng thái', err.message, 'danger');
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

	return (
		<PageWrapper requireAdmin title='Quản lý Dịch vụ SMM & Đa Nguồn'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='Tune' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>
							Quản lý Dịch vụ SMM & So sánh giá Đa Nguồn
						</div>
						<div className='small text-muted'>
							Gắn dịch vụ với bất kỳ nguồn API nào, sắp xếp tìm giá rẻ nhất và áp %
							lãi theo từng nguồn/nền tảng
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<div className='d-flex align-items-center gap-2 flex-wrap'>
						<Button
							color='success'
							isLight
							icon='SyncAlt'
							onClick={() => navigate('/admin/provider')}>
							Nhập gói từ Nguồn API
						</Button>
						<Button color='primary' icon='Add' onClick={openCreateModal}>
							Thêm thủ công
						</Button>
						<Input
							type='number'
							min={0}
							max={500}
							value={bulkMarkup}
							onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
								setBulkMarkup(Number(e.target.value))
							}
							style={{ width: 78 }}
						/>
						<Button
							color='warning'
							isLight
							icon='TrendingUp'
							isDisable={applyingBulk}
							onClick={handleBulkMarkup}>
							{applyingBulk && <Spinner isSmall inButton isGrow />}
							Áp +{bulkMarkup}% theo lọc
						</Button>
					</div>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				<Card className='border-0 shadow-sm'>
					<CardHeader borderSize={1}>
						<CardLabel icon='ListAlt' iconColor='primary'>
							<CardTitle>Toàn bộ dịch vụ ({sortedServices.length})</CardTitle>
						</CardLabel>
						<div className='d-flex gap-2 flex-wrap w-100 w-xl-auto'>
							<select
								className='form-select'
								style={{ minWidth: 160, maxWidth: 220, flex: '1 1 160px' }}
								value={providerFilter}
								onChange={(e) => setProviderFilter(e.target.value)}>
								<option value='all'>Tất cả Nguồn API</option>
								{providers.map((p) => (
									<option key={p.id} value={String(p.id)}>
										#{p.id} — {p.name}
									</option>
								))}
							</select>
							<select
								className='form-select'
								style={{ minWidth: 160, maxWidth: 210, flex: '1 1 160px' }}
								value={sortBy}
								onChange={(e) =>
									setSortBy(e.target.value as 'default' | 'cost_asc' | 'sell_asc')
								}>
								<option value='default'>Sắp xếp: Mặc định</option>
								<option value='cost_asc'>Giá vốn: Rẻ → Đắt</option>
								<option value='sell_asc'>Giá bán: Rẻ → Đắt</option>
							</select>
							<Input
								placeholder='Tìm theo ID, tên gói...'
								value={search}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setSearch(e.target.value)
								}
								style={{ minWidth: 170, maxWidth: 240, flex: '1 1 170px' }}
							/>
						</div>
					</CardHeader>
					<CardBody>
						<div className='s88-scroll-x mb-4'>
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
											<th>Mã / Nguồn API</th>
											<th>Dịch vụ</th>
											<th>Giá vốn / Giá bán (/1k)</th>
											<th>Lãi</th>
											<th>Min – Max</th>
											<th>Trạng thái</th>
											<th className='text-end'>Thao tác</th>
										</tr>
									</thead>
									<tbody>
										{sortedServices.map((s) => {
											const pm = getPlatformMeta(s.platform);
											return (
												<tr key={s.id}>
													<td>
														<div>
															<span className='badge bg-l10-primary text-primary'>
																#{s.provider_service_id}
															</span>
														</div>
														<div className='small text-muted mt-1'>
															{s.provider_name ||
																`Nguồn #${s.provider_id || 1}`}
														</div>
														{Boolean(s.backup_provider_id) && (
															<div className='mt-1'>
																<span className='badge bg-l10-warning text-warning'>
																	⚡ Dự phòng:{' '}
																	{s.backup_provider_name ||
																		`#${s.backup_provider_id}`}
																</span>
															</div>
														)}
													</td>
													<td>
														<div className='d-flex align-items-center gap-2'>
															<Icon icon={pm.icon} color={pm.color} />
															<div>
																<div className='fw-semibold small d-flex align-items-center gap-1 flex-wrap'>
																	<span>{s.name}</span>
																	{Boolean(s.dripfeed) && (
																		<span className='badge bg-l10-info text-info'>
																			Drip-Feed
																		</span>
																	)}
																</div>
																<div className='small text-muted'>
																	{s.category}
																</div>
															</div>
														</div>
													</td>
													<td>
														<div className='fw-bold text-primary'>
															{formatVnd(s.sell_rate)}
														</div>
														<div className='small text-success'>
															Vốn: {formatVnd(s.provider_rate || 0)}
														</div>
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
														<div className='d-flex flex-column gap-1'>
															<select
																aria-label='Trạng thái hoạt động server'
																className='form-select form-select-sm'
																style={{ minWidth: 145 }}
																value={s.service_status || 'active'}
																onChange={(e) =>
																	handleChangeOpStatus(
																		s,
																		e.target.value as
																			| 'active'
																			| 'slow'
																			| 'maintenance',
																	)
																}>
																<option value='active'>
																	🟢 Hoạt động tốt
																</option>
																<option value='slow'>
																	🟡 Đang chậm
																</option>
																<option value='maintenance'>
																	🔴 Đang bảo trì
																</option>
															</select>
															<Button
																size='sm'
																color={
																	s.is_active
																		? 'success'
																		: 'secondary'
																}
																isLight
																onClick={() =>
																	handleToggleActive(s)
																}>
																{s.is_active
																	? 'Đang hiện'
																	: 'Đã ẩn hẳn'}
															</Button>
														</div>
													</td>
													<td className='text-end'>
														<div className='d-flex justify-content-end gap-1'>
															<Button
																size='sm'
																color='primary'
																isLight
																icon='Edit'
																onClick={() => openEditModal(s)}>
																Sửa
															</Button>
															<Button
																size='sm'
																color='danger'
																isLight
																icon='Delete'
																onClick={() =>
																	handleDeleteService(s)
																}
															/>
														</div>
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

			{/* Create / Edit Service Modal (with Provider Assignment) */}
			<Modal
				isOpen={modalOpen}
				setIsOpen={setModalOpen}
				size='lg'
				isCentered
				titleId='svc-modal'>
				<ModalHeader setIsOpen={setModalOpen}>
					<ModalTitle id='svc-modal'>
						{form.id
							? `Chỉnh sửa dịch vụ #${form.provider_service_id}`
							: 'Thêm dịch vụ mới'}
					</ModalTitle>
				</ModalHeader>
				<form onSubmit={handleSaveModal}>
					<ModalBody className='row g-3'>
						<div className='col-sm-6'>
							<label htmlFor='sf-prov' className='form-label small fw-bold'>
								Gắn với Nguồn API nào
							</label>
							<select
								id='sf-prov'
								className='form-select'
								value={form.provider_id}
								onChange={(e) =>
									setForm((f) => ({ ...f, provider_id: Number(e.target.value) }))
								}>
								{providers.map((p) => (
									<option key={p.id} value={p.id}>
										#{p.id} — {p.name} ({p.mode.toUpperCase()})
									</option>
								))}
							</select>
						</div>
						<div className='col-sm-3'>
							<label htmlFor='sf-rem' className='form-label small fw-bold'>
								ID tại nguồn ngoài
							</label>
							<Input
								id='sf-rem'
								value={form.remote_service_id}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setForm((f) => ({
										...f,
										remote_service_id: e.target.value,
										provider_service_id: f.id
											? f.provider_service_id
											: e.target.value,
									}))
								}
								required
							/>
						</div>
						<div className='col-sm-3'>
							<label htmlFor='sf-id' className='form-label small fw-bold'>
								Mã hiển thị S88
							</label>
							<Input
								id='sf-id'
								value={form.provider_service_id}
								disabled={Boolean(form.id)}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setForm((f) => ({ ...f, provider_service_id: e.target.value }))
								}
								required
							/>
						</div>
						<div className='col-sm-4'>
							<label htmlFor='sf-plat' className='form-label small fw-bold'>
								Nền tảng
							</label>
							<select
								id='sf-plat'
								className='form-select'
								value={form.platform}
								onChange={(e) =>
									setForm((f) => ({ ...f, platform: e.target.value }))
								}>
								{PLATFORM_LIST.filter((p) => p.key !== 'all').map((p) => (
									<option key={p.key} value={p.key}>
										{p.label}
									</option>
								))}
								<option value='other'>Dịch vụ khác</option>
							</select>
						</div>
						<div className='col-sm-4'>
							<label htmlFor='sf-time' className='form-label small fw-bold'>
								Thời gian trung bình
							</label>
							<Input
								id='sf-time'
								value={form.average_time}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setForm((f) => ({ ...f, average_time: e.target.value }))
								}
							/>
						</div>
						<div className='col-sm-4'>
							<label htmlFor='sf-cat' className='form-label small fw-bold'>
								Danh mục (Category)
							</label>
							<Input
								id='sf-cat'
								value={form.category}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setForm((f) => ({ ...f, category: e.target.value }))
								}
								required
							/>
						</div>
						<div className='col-12'>
							<label htmlFor='sf-name' className='form-label small fw-bold'>
								Tên gói / Server hiển thị
							</label>
							<Input
								id='sf-name'
								value={form.name}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setForm((f) => ({ ...f, name: e.target.value }))
								}
								required
							/>
						</div>
						<div className='col-sm-3'>
							<label htmlFor='sf-prate' className='form-label small fw-bold'>
								Giá vốn / 1k (đ)
							</label>
							<Input
								id='sf-prate'
								type='number'
								value={form.provider_rate}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setForm((f) => ({
										...f,
										provider_rate: Number(e.target.value),
									}))
								}
							/>
						</div>
						<div className='col-sm-3'>
							<label htmlFor='sf-srate' className='form-label small fw-bold'>
								Giá bán S88 / 1k (đ)
							</label>
							<Input
								id='sf-srate'
								type='number'
								value={form.sell_rate}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setForm((f) => ({ ...f, sell_rate: Number(e.target.value) }))
								}
								required
							/>
						</div>
						<div className='col-sm-3'>
							<label htmlFor='sf-min' className='form-label small fw-bold'>
								Min số lượng
							</label>
							<Input
								id='sf-min'
								type='number'
								value={form.min_qty}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setForm((f) => ({ ...f, min_qty: Number(e.target.value) }))
								}
							/>
						</div>
						<div className='col-sm-3'>
							<label htmlFor='sf-max' className='form-label small fw-bold'>
								Max số lượng
							</label>
							<Input
								id='sf-max'
								type='number'
								value={form.max_qty}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setForm((f) => ({ ...f, max_qty: Number(e.target.value) }))
								}
							/>
						</div>
						<div className='col-12'>
							<label htmlFor='sf-desc' className='form-label small fw-bold'>
								Mô tả chi tiết & điều kiện bảo hành
							</label>
							<textarea
								id='sf-desc'
								className='form-control'
								rows={3}
								value={form.description}
								onChange={(e) =>
									setForm((f) => ({ ...f, description: e.target.value }))
								}
							/>
						</div>
						<div className='col-sm-4'>
							<label htmlFor='sf-opst' className='form-label small fw-bold'>
								Trạng thái vận hành hiển thị cho khách
							</label>
							<select
								id='sf-opst'
								className='form-select'
								value={form.service_status}
								onChange={(e) =>
									setForm((f) => ({
										...f,
										service_status: e.target.value as
											| 'active'
											| 'slow'
											| 'maintenance',
									}))
								}>
								<option value='active'>🟢 Hoạt động tốt (Khuyên dùng)</option>
								<option value='slow'>🟡 Đang chậm / Quá tải (Cảnh báo)</option>
								<option value='maintenance'>
									🔴 Đang bảo trì (Khóa nút đặt đơn)
								</option>
							</select>
						</div>
						<div className='col-sm-8'>
							<label htmlFor='sf-opnote' className='form-label small fw-bold'>
								Ghi chú trạng thái hiển thị cho khách (VD: FB đang quét, mở lại 20h)
							</label>
							<Input
								id='sf-opnote'
								placeholder='Để trống nếu hoạt động bình thường...'
								value={form.status_note}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setForm((f) => ({ ...f, status_note: e.target.value }))
								}
							/>
						</div>

						<div className='col-12'>
							<div className='p-3 rounded-3 border bg-l10-warning'>
								<div className='small fw-bold text-warning mb-2 d-flex align-items-center gap-1'>
									<Icon icon='Bolt' size='sm' />
									Nguồn dự phòng (Auto-Failover — tự chuyển nguồn khi nguồn chính
									bảo trì/hết tiền)
								</div>
								<div className='row g-2'>
									<div className='col-sm-5'>
										<label
											htmlFor='sf-bk-prov'
											className='form-label small fw-semibold mb-1'>
											Nguồn API dự phòng
										</label>
										<select
											id='sf-bk-prov'
											className='form-select form-select-sm'
											value={form.backup_provider_id || ''}
											onChange={(e) =>
												setForm((f) => ({
													...f,
													backup_provider_id: e.target.value
														? Number(e.target.value)
														: null,
												}))
											}>
											<option value=''>— Không dùng nguồn dự phòng —</option>
											{providers.map((p) => (
												<option key={p.id} value={p.id}>
													#{p.id} — {p.name} ({p.mode.toUpperCase()})
												</option>
											))}
										</select>
									</div>
									<div className='col-sm-4'>
										<label
											htmlFor='sf-bk-rem'
											className='form-label small fw-semibold mb-1'>
											ID gói tại nguồn dự phòng
										</label>
										<Input
											id='sf-bk-rem'
											size='sm'
											placeholder='VD: 204'
											disabled={!form.backup_provider_id}
											value={form.backup_remote_service_id}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setForm((f) => ({
													...f,
													backup_remote_service_id: e.target.value,
												}))
											}
										/>
									</div>
									<div className='col-sm-3'>
										<label
											htmlFor='sf-bk-rate'
											className='form-label small fw-semibold mb-1'>
											Giá vốn dự phòng (/1k)
										</label>
										<Input
											id='sf-bk-rate'
											size='sm'
											type='number'
											disabled={!form.backup_provider_id}
											value={form.backup_provider_rate}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setForm((f) => ({
													...f,
													backup_provider_rate: Number(e.target.value),
												}))
											}
										/>
									</div>
								</div>
							</div>
						</div>

						<div className='col-12 d-flex gap-4 flex-wrap pt-1'>
							<div className='form-check'>
								<input
									id='sf-refill'
									type='checkbox'
									className='form-check-input'
									checked={form.refill}
									onChange={(e) =>
										setForm((f) => ({ ...f, refill: e.target.checked }))
									}
								/>
								<label
									htmlFor='sf-refill'
									className='form-check-label small fw-semibold'>
									Có hỗ trợ Bảo hành (Refill)
								</label>
							</div>
							<div className='form-check'>
								<input
									id='sf-cancel'
									type='checkbox'
									className='form-check-input'
									checked={form.cancel}
									onChange={(e) =>
										setForm((f) => ({ ...f, cancel: e.target.checked }))
									}
								/>
								<label
									htmlFor='sf-cancel'
									className='form-check-label small fw-semibold'>
									Hỗ trợ yêu cầu hủy đơn
								</label>
							</div>
							<div className='form-check'>
								<input
									id='sf-dripfeed'
									type='checkbox'
									className='form-check-input'
									checked={form.dripfeed}
									onChange={(e) =>
										setForm((f) => ({ ...f, dripfeed: e.target.checked }))
									}
								/>
								<label
									htmlFor='sf-dripfeed'
									className='form-check-label small fw-semibold'>
									Hỗ trợ chạy nhỏ giọt (Drip-Feed)
								</label>
							</div>
							<div className='form-check'>
								<input
									id='sf-active'
									type='checkbox'
									className='form-check-input'
									checked={form.is_active}
									onChange={(e) =>
										setForm((f) => ({ ...f, is_active: e.target.checked }))
									}
								/>
								<label
									htmlFor='sf-active'
									className='form-check-label small fw-semibold'>
									Hiển thị cho khách đặt
								</label>
							</div>
						</div>
					</ModalBody>
					<ModalFooter>
						<Button color='light' onClick={() => setModalOpen(false)}>
							Đóng
						</Button>
						<Button
							type='submit'
							color='primary'
							icon='CheckCircle'
							isDisable={savingModal}>
							{savingModal && <Spinner isSmall inButton isGrow />}
							{form.id ? 'Lưu thay đổi' : 'Tạo dịch vụ'}
						</Button>
					</ModalFooter>
				</form>
			</Modal>
		</PageWrapper>
	);
};

export default AdminServicesPage;
