import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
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
import SiteConfigContext from '../../../contexts/siteConfigContext';
import { AdminCatalogGroupsModal } from '../../../components/s88/AdminCatalogGroupsModal';
import BrandLogo from '../../../components/s88/BrandLogo';
import { CountryBadge, inferServiceOrigin } from '../../../components/s88/CountryFlag';
import {
	apiRequest,
	buildPlatformListFromGroups,
	formatDateTime,
	formatNumber,
	formatVnd,
	getPlatformMeta,
	IApiProvider,
	IFreeTrialAdminConfig,
	IFreeTrialClaim,
	IServiceCombo,
	ISmmService,
} from '../../../services/api';

interface IComboFormItem {
	service_id: number;
	quantity: number;
}

interface IComboForm {
	id?: number;
	platform: string;
	name: string;
	badge: string;
	description: string;
	combo_price: number;
	is_active: boolean;
	items: IComboFormItem[];
}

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
	const { smmGroups } = useContext(SiteConfigContext);
	const [groupsModalOpen, setGroupsModalOpen] = useState<boolean>(false);
	const dynamicPlatforms = useMemo(() => buildPlatformListFromGroups(smmGroups), [smmGroups]);
	const [activeTab, setActiveTab] = useState<'services' | 'combos' | 'trial'>('services');
	const [services, setServices] = useState<ISmmService[]>([]);
	const [allServicesForCombo, setAllServicesForCombo] = useState<ISmmService[]>([]);
	const [providers, setProviders] = useState<IApiProvider[]>([]);
	const [combos, setCombos] = useState<IServiceCombo[]>([]);
	const [trialConfig, setTrialConfig] = useState<IFreeTrialAdminConfig | null>(null);
	const [trialClaims, setTrialClaims] = useState<IFreeTrialClaim[]>([]);
	const [savingTrial, setSavingTrial] = useState<boolean>(false);
	const [loading, setLoading] = useState<boolean>(true);
	const [platform, setPlatform] = useState<string>('all');
	const [providerFilter, setProviderFilter] = useState<string>('all');
	const [sortBy, setSortBy] = useState<'default' | 'cost_asc' | 'sell_asc'>('default');
	const [search, setSearch] = useState<string>('');
	const [bulkMarkup, setBulkMarkup] = useState<number>(25);
	const [applyingBulk, setApplyingBulk] = useState<boolean>(false);

	// Full Create / Edit Service modal state
	const [modalOpen, setModalOpen] = useState<boolean>(false);
	const [savingModal, setSavingModal] = useState<boolean>(false);
	const [form, setForm] = useState<IServiceForm>(EMPTY_FORM);

	// Smart Combo Builder modal state
	const [comboModalOpen, setComboModalOpen] = useState<boolean>(false);
	const [savingCombo, setSavingCombo] = useState<boolean>(false);
	const [comboForm, setComboForm] = useState<IComboForm>({
		platform: 'tiktok',
		name: '',
		badge: 'Tiết kiệm 15%',
		description: '',
		combo_price: 49000,
		is_active: true,
		items: [],
	});

	const loadServices = useCallback(async () => {
		setLoading(true);
		try {
			const params = new URLSearchParams();
			if (platform !== 'all') params.set('platform', platform);
			if (providerFilter !== 'all') params.set('provider_id', providerFilter);
			if (search.trim()) params.set('q', search.trim());
			const [svcRes, allSvcRes, provRes, cbRes, trRes] = await Promise.all([
				apiRequest<{ services: ISmmService[] }>(`/api/admin/services?${params.toString()}`),
				apiRequest<{ services: ISmmService[] }>('/api/admin/services'),
				apiRequest<{ providers: IApiProvider[] }>('/api/admin/providers'),
				apiRequest<{ combos: IServiceCombo[] }>('/api/admin/combos'),
				apiRequest<{ config: IFreeTrialAdminConfig; claims: IFreeTrialClaim[] }>(
					'/api/admin/free-trial',
				),
			]);
			setServices(svcRes.services || []);
			setAllServicesForCombo(allSvcRes.services || []);
			setProviders(provRes.providers || []);
			setCombos(cbRes.combos || []);
			setTrialConfig(trRes.config || null);
			setTrialClaims(trRes.claims || []);
		} catch (err: any) {
			showNotification('Lỗi tải danh sách dịch vụ', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, [platform, providerFilter, search]);

	// --- Smart Combo CRUD ---
	const openCreateCombo = () => {
		const firstSvc = allServicesForCombo[0];
		setComboForm({
			platform: firstSvc?.platform || 'tiktok',
			name: '',
			badge: 'Tiết kiệm 15%',
			description: '',
			combo_price: 39000,
			is_active: true,
			items: firstSvc ? [{ service_id: firstSvc.id, quantity: 1000 }] : [],
		});
		setComboModalOpen(true);
	};

	const openEditCombo = (cb: IServiceCombo) => {
		setComboForm({
			id: cb.id,
			platform: cb.platform,
			name: cb.name,
			badge: cb.badge || '',
			description: cb.description || '',
			combo_price: cb.combo_price,
			is_active: cb.is_active,
			items: cb.items.map((it) => ({ service_id: it.service_id, quantity: it.quantity })),
		});
		setComboModalOpen(true);
	};

	const comboFormStats = useMemo(() => {
		let retail = 0;
		let cost = 0;
		comboForm.items.forEach((it) => {
			const s = allServicesForCombo.find((x) => x.id === it.service_id);
			if (s) {
				retail += Math.round(((s.sell_rate || 0) * it.quantity) / 1000);
				cost += Math.round(((s.provider_rate || 0) * it.quantity) / 1000);
			}
		});
		const profit = comboForm.combo_price - cost;
		return { retail, cost, profit };
	}, [comboForm.items, comboForm.combo_price, allServicesForCombo]);

	const handleSaveCombo = async (e: React.FormEvent) => {
		e.preventDefault();
		if (comboForm.items.length === 0) {
			showNotification(
				'Thiếu dịch vụ',
				'Hãy thêm ít nhất 1 dịch vụ vào gói Combo.',
				'warning',
			);
			return;
		}
		setSavingCombo(true);
		try {
			if (comboForm.id) {
				const res = await apiRequest<{ message: string }>(
					`/api/admin/combos/${comboForm.id}`,
					{ method: 'PUT', body: comboForm },
				);
				showNotification('Đã cập nhật Combo', res.message, 'success');
			} else {
				const res = await apiRequest<{ message: string }>('/api/admin/combos', {
					method: 'POST',
					body: comboForm,
				});
				showNotification('Tạo Combo thành công', res.message, 'success');
			}
			setComboModalOpen(false);
			await loadServices();
		} catch (err: any) {
			showNotification('Lỗi lưu Combo', err.message, 'danger');
		} finally {
			setSavingCombo(false);
		}
	};

	const handleDeleteCombo = async (id: number) => {
		try {
			await apiRequest(`/api/admin/combos/${id}`, { method: 'DELETE' });
			showNotification('Đã xóa Combo', 'Gói Combo đã được gỡ khỏi hệ thống.', 'info');
			await loadServices();
		} catch (err: any) {
			showNotification('Lỗi xóa Combo', err.message, 'danger');
		}
	};

	const handleSaveFreeTrial = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!trialConfig) return;
		setSavingTrial(true);
		try {
			const res = await apiRequest<{ message: string }>('/api/admin/free-trial', {
				method: 'PUT',
				body: trialConfig,
			});
			showNotification('Lưu cấu hình Dùng thử 0đ', res.message, 'success');
			await loadServices();
		} catch (err: any) {
			showNotification('Lỗi lưu cấu hình', err.message, 'danger');
		} finally {
			setSavingTrial(false);
		}
	};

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
							color='info'
							isLight
							icon='Category'
							onClick={() => setGroupsModalOpen(true)}>
							Nền tảng MXH
						</Button>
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
				{/* Main 3 Tabs: Single Services | Smart Combos | Free Trial 0đ */}
				<div className='d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4'>
					<div className='s88-hub-bar'>
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'services' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('services')}>
							<Icon icon='ListAlt' size='sm' />
							<span>1. Dịch vụ SMM lẻ ({sortedServices.length})</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'combos' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('combos')}>
							<Icon icon='AutoAwesome' size='sm' />
							<span>2. Combo 1 Chạm ({combos.length})</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'trial' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('trial')}>
							<Icon icon='CardGiftcard' size='sm' />
							<span>3. Dùng thử 0đ ({trialClaims.length})</span>
						</button>
					</div>
					{activeTab === 'combos' && (
						<Button color='primary' icon='Add' onClick={openCreateCombo}>
							Tạo gói Combo 1 chạm mới
						</Button>
					)}
				</div>

				{activeTab === 'combos' ? (
					<Card className='border-0 shadow-sm'>
						<CardHeader borderSize={1}>
							<CardLabel icon='AutoAwesome' iconColor='warning'>
								<CardTitle>
									Quản lý Gói Combo 1 Chạm (Tăng biên lãi &amp; AOV) (
									{combos.length})
								</CardTitle>
							</CardLabel>
						</CardHeader>
						<CardBody>
							<div className='table-responsive'>
								<table className='table table-modern table-hover align-middle mb-0'>
									<thead>
										<tr>
											<th>Gói Combo &amp; Thành phần</th>
											<th>Giá lẻ / Giá bán Combo</th>
											<th>Vốn / Lãi dự kiến</th>
											<th>Đã bán</th>
											<th>Trạng thái</th>
											<th className='text-end'>Thao tác</th>
										</tr>
									</thead>
									<tbody>
										{combos.length === 0 ? (
											<tr>
												<td
													colSpan={6}
													className='text-center py-4 text-muted small'>
													Chưa có gói Combo nào. Bấm “Tạo gói Combo 1 chạm
													mới” để ghép nhiều dịch vụ ăn lãi dày hơn!
												</td>
											</tr>
										) : (
											combos.map((cb) => {
												const pm = getPlatformMeta(cb.platform);
												return (
													<tr key={cb.id}>
														<td>
															<div className='d-flex align-items-center gap-2 mb-1'>
																<Icon
																	icon={pm.icon}
																	color={pm.color}
																/>
																<span className='fw-bold'>
																	{cb.name}
																</span>
																{cb.badge && (
																	<span className='badge bg-l10-warning text-warning'>
																		{cb.badge}
																	</span>
																)}
															</div>
															<div className='small text-muted'>
																{cb.items
																	.map(
																		(it) =>
																			`${formatNumber(
																				it.quantity,
																			)}× #${
																				it.provider_service_id
																			}`,
																	)
																	.join(' + ')}
															</div>
														</td>
														<td>
															<div className='fw-bold text-primary'>
																{formatVnd(cb.combo_price)}
															</div>
															<div className='small text-muted text-decoration-line-through'>
																Lẻ: {formatVnd(cb.original_price)}
															</div>
														</td>
														<td className='small'>
															<div className='text-muted'>
																Vốn: {formatVnd(cb.estimated_cost)}
															</div>
															<div className='fw-bold text-success'>
																Lãi: +
																{formatVnd(cb.estimated_profit)}
															</div>
														</td>
														<td className='fw-bold'>
															{formatNumber(cb.sold_count)}
														</td>
														<td>
															<span
																className={`badge ${
																	cb.is_active
																		? 'bg-l10-success text-success'
																		: 'bg-l10-danger text-danger'
																}`}>
																{cb.is_active
																	? 'Đang mở bán'
																	: 'Đang ẩn'}
															</span>
														</td>
														<td className='text-end'>
															<div className='d-flex justify-content-end gap-1'>
																<Button
																	size='sm'
																	color='primary'
																	isLight
																	icon='Edit'
																	onClick={() =>
																		openEditCombo(cb)
																	}>
																	Sửa
																</Button>
																<Button
																	size='sm'
																	color='danger'
																	isLight
																	icon='Delete'
																	onClick={() =>
																		handleDeleteCombo(cb.id)
																	}
																/>
															</div>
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
				) : activeTab === 'trial' ? (
					<div className='row g-4'>
						<div className='col-lg-5'>
							<Card className='border-0 shadow-sm'>
								<CardHeader borderSize={1}>
									<CardLabel icon='CardGiftcard' iconColor='success'>
										<CardTitle>
											Cấu hình Gói Dùng thử 0đ (Chống lạm dụng)
										</CardTitle>
									</CardLabel>
								</CardHeader>
								<CardBody>
									{trialConfig && (
										<form onSubmit={handleSaveFreeTrial} className='row g-3'>
											<div className='col-12'>
												<div className='form-check form-switch'>
													<input
														id='tr-enabled'
														type='checkbox'
														className='form-check-input'
														checked={trialConfig.enabled}
														onChange={(e) =>
															setTrialConfig((prev) =>
																prev
																	? {
																			...prev,
																			enabled:
																				e.target.checked,
																	  }
																	: prev,
															)
														}
													/>
													<label
														htmlFor='tr-enabled'
														className='form-check-label fw-bold'>
														Bật tặng Dùng thử Miễn phí 0đ cho khách mới
													</label>
												</div>
											</div>
											<div className='col-12'>
												<label
													htmlFor='tr-svc'
													className='form-label small fw-bold'>
													Chọn dịch vụ dùng để tặng thử (nên chọn gói giá
													vốn siêu rẻ)
												</label>
												<select
													id='tr-svc'
													className='form-select'
													value={trialConfig.service_id}
													onChange={(e) =>
														setTrialConfig((prev) =>
															prev
																? {
																		...prev,
																		service_id: Number(
																			e.target.value,
																		),
																  }
																: prev,
														)
													}>
													{allServicesForCombo.map((s) => (
														<option key={s.id} value={s.id}>
															#{s.provider_service_id} - {s.name}{' '}
															(Vốn: {formatVnd(s.provider_rate || 0)}
															/1k)
														</option>
													))}
												</select>
											</div>
											<div className='col-6'>
												<label
													htmlFor='tr-qty'
													className='form-label small fw-bold'>
													Số lượng tặng (lượt)
												</label>
												<Input
													id='tr-qty'
													type='number'
													min={10}
													max={10000}
													value={trialConfig.quantity}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) =>
														setTrialConfig((prev) =>
															prev
																? {
																		...prev,
																		quantity: Number(
																			e.target.value,
																		),
																  }
																: prev,
														)
													}
													required
												/>
											</div>
											<div className='col-6'>
												<label
													htmlFor='tr-ip'
													className='form-label small fw-bold'>
													Tối đa lượt / 1 IP (chống clone)
												</label>
												<Input
													id='tr-ip'
													type='number'
													min={1}
													max={20}
													value={trialConfig.max_per_ip}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) =>
														setTrialConfig((prev) =>
															prev
																? {
																		...prev,
																		max_per_ip: Number(
																			e.target.value,
																		),
																  }
																: prev,
														)
													}
													required
												/>
											</div>
											<div className='col-12'>
												<label
													htmlFor='tr-title'
													className='form-label small fw-bold'>
													Tiêu đề banner Dùng thử
												</label>
												<Input
													id='tr-title'
													value={trialConfig.title}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) =>
														setTrialConfig((prev) =>
															prev
																? {
																		...prev,
																		title: e.target.value,
																  }
																: prev,
														)
													}
												/>
											</div>
											<div className='col-12'>
												<label
													htmlFor='tr-note'
													className='form-label small fw-bold'>
													Mô tả ngắn
												</label>
												<textarea
													id='tr-note'
													className='form-control'
													rows={2}
													value={trialConfig.note}
													onChange={(e) =>
														setTrialConfig((prev) =>
															prev
																? { ...prev, note: e.target.value }
																: prev,
														)
													}
												/>
											</div>
											<div className='col-12'>
												<Button
													type='submit'
													color='success'
													icon='CheckCircle'
													className='w-100 fw-bold'
													isDisable={savingTrial}>
													{savingTrial && (
														<Spinner isSmall inButton isGrow />
													)}
													Lưu cấu hình Dùng thử 0đ
												</Button>
											</div>
										</form>
									)}
								</CardBody>
							</Card>
						</div>

						<div className='col-lg-7'>
							<Card stretch className='border-0 shadow-sm mb-0'>
								<CardHeader borderSize={1}>
									<CardLabel icon='People' iconColor='info'>
										<CardTitle>
											Lịch sử khách nhận Dùng thử 0đ ({trialClaims.length})
										</CardTitle>
									</CardLabel>
								</CardHeader>
								<CardBody>
									<div className='table-responsive'>
										<table className='table table-modern table-sm align-middle mb-0'>
											<thead>
												<tr>
													<th>Khách / Đơn</th>
													<th>Link chạy thử</th>
													<th>SL</th>
													<th>IP</th>
													<th>Thời gian</th>
												</tr>
											</thead>
											<tbody>
												{trialClaims.length === 0 ? (
													<tr>
														<td
															colSpan={5}
															className='text-center py-4 text-muted small'>
															Chưa có khách nào nhận Dùng thử 0đ.
														</td>
													</tr>
												) : (
													trialClaims.map((c) => (
														<tr key={c.id}>
															<td className='small'>
																<div className='fw-bold'>
																	@{c.username}
																</div>
																<div className='text-muted'>
																	Đơn #{c.order_id}
																</div>
															</td>
															<td
																className='small text-truncate'
																style={{ maxWidth: 180 }}
																title={c.link}>
																{c.link}
															</td>
															<td className='fw-bold small'>
																{formatNumber(c.quantity)}
															</td>
															<td className='small'>
																<code>{c.client_ip}</code>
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
								</CardBody>
							</Card>
						</div>
					</div>
				) : (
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
											#{p.id} - {p.name}
										</option>
									))}
								</select>
								<select
									className='form-select'
									style={{ minWidth: 160, maxWidth: 210, flex: '1 1 160px' }}
									value={sortBy}
									onChange={(e) =>
										setSortBy(
											e.target.value as 'default' | 'cost_asc' | 'sell_asc',
										)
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
								{dynamicPlatforms.map((p) => (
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
												const origin = inferServiceOrigin(s);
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
																<BrandLogo
																	brand={s.platform}
																	size={24}
																/>
																<div>
																	<div className='fw-semibold small d-flex align-items-center gap-2 flex-wrap'>
																		<span>{s.name}</span>
																		<CountryBadge
																			code={origin.code}
																			compact
																		/>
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
																Vốn:{' '}
																{formatVnd(s.provider_rate || 0)}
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
																	value={
																		s.service_status || 'active'
																	}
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
																{Boolean(s.auto_status_locked) && (
																	<span className='badge bg-l10-info text-info text-start'>
																		🤖 Auto-Guard (tự mở khi
																		nguồn khỏe)
																	</span>
																)}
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
																	onClick={() =>
																		openEditModal(s)
																	}>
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
				)}
			</Page>

			{/* Smart Combo Builder Modal (with Live Cost & Profit Margin Preview) */}
			<Modal
				isOpen={comboModalOpen}
				setIsOpen={setComboModalOpen}
				size='lg'
				isCentered
				titleId='combo-builder-modal'>
				<ModalHeader setIsOpen={setComboModalOpen}>
					<ModalTitle id='combo-builder-modal'>
						{comboForm.id
							? `Chỉnh sửa Combo #${comboForm.id}`
							: 'Tạo gói Combo 1 chạm mới'}
					</ModalTitle>
				</ModalHeader>
				<form onSubmit={handleSaveCombo}>
					<ModalBody className='row g-3'>
						<div className='col-sm-4'>
							<label htmlFor='cb-plat' className='form-label small fw-bold'>
								Nền tảng chính
							</label>
							<select
								id='cb-plat'
								className='form-select'
								value={comboForm.platform}
								onChange={(e) =>
									setComboForm((f) => ({ ...f, platform: e.target.value }))
								}>
								{dynamicPlatforms
									.filter((p) => p.key !== 'all')
									.map((p) => (
										<option key={p.key} value={p.key}>
											{p.label}
										</option>
									))}
							</select>
						</div>
						<div className='col-sm-5'>
							<label htmlFor='cb-name' className='form-label small fw-bold'>
								Tên gói Combo hiển thị
							</label>
							<Input
								id='cb-name'
								placeholder='VD: 🔥 Combo Đẩy Xu Hướng TikTok'
								value={comboForm.name}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setComboForm((f) => ({ ...f, name: e.target.value }))
								}
								required
							/>
						</div>
						<div className='col-sm-3'>
							<label htmlFor='cb-badge' className='form-label small fw-bold'>
								Nhãn nổi bật
							</label>
							<Input
								id='cb-badge'
								placeholder='Bán chạy, Hot...'
								value={comboForm.badge}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setComboForm((f) => ({ ...f, badge: e.target.value }))
								}
							/>
						</div>
						<div className='col-12'>
							<label htmlFor='cb-desc' className='form-label small fw-bold'>
								Mô tả hấp dẫn (khách đọc là muốn chốt ngay)
							</label>
							<textarea
								id='cb-desc'
								className='form-control'
								rows={2}
								value={comboForm.description}
								onChange={(e) =>
									setComboForm((f) => ({ ...f, description: e.target.value }))
								}
							/>
						</div>

						{/* Component Services Builder */}
						<div className='col-12'>
							<div className='d-flex justify-content-between align-items-center mb-2'>
								<span className='small fw-bold'>
									Các dịch vụ con chạy song song trong Combo (
									{comboForm.items.length})
								</span>
								<Button
									size='sm'
									color='info'
									isLight
									icon='Add'
									onClick={() => {
										const first = allServicesForCombo[0];
										if (!first) return;
										setComboForm((f) => ({
											...f,
											items: [
												...f.items,
												{ service_id: first.id, quantity: 500 },
											],
										}));
									}}>
									+ Thêm dịch vụ vào Combo
								</Button>
							</div>
							<div className='d-flex flex-column gap-2'>
								{comboForm.items.map((it, idx) => (
									<div
										key={`${it.service_id}-${idx}`}
										className='d-flex gap-2 align-items-center'>
										<select
											aria-label='Chọn dịch vụ con'
											className='form-select form-select-sm flex-grow-1'
											value={it.service_id}
											onChange={(e) => {
												const nextId = Number(e.target.value);
												setComboForm((f) => ({
													...f,
													items: f.items.map((row, i) =>
														i === idx
															? { ...row, service_id: nextId }
															: row,
													),
												}));
											}}>
											{allServicesForCombo.map((s) => (
												<option key={s.id} value={s.id}>
													[{s.platform.toUpperCase()}] #
													{s.provider_service_id} - {s.name} (
													{formatVnd(s.sell_rate)}/1k)
												</option>
											))}
										</select>
										<Input
											type='number'
											size='sm'
											min={10}
											style={{ width: 110 }}
											value={it.quantity}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
												const q = Number(e.target.value);
												setComboForm((f) => ({
													...f,
													items: f.items.map((row, i) =>
														i === idx ? { ...row, quantity: q } : row,
													),
												}));
											}}
										/>
										<Button
											size='sm'
											color='danger'
											isLight
											icon='Delete'
											onClick={() =>
												setComboForm((f) => ({
													...f,
													items: f.items.filter((_, i) => i !== idx),
												}))
											}
										/>
									</div>
								))}
							</div>
						</div>

						{/* Live Cost & Profit Margin Preview */}
						<div className='col-sm-5'>
							<label htmlFor='cb-price' className='form-label small fw-bold'>
								Giá bán trọn gói Combo (VNĐ)
							</label>
							<Input
								id='cb-price'
								type='number'
								min={1000}
								step={1000}
								value={comboForm.combo_price}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setComboForm((f) => ({
										...f,
										combo_price: Number(e.target.value),
									}))
								}
								required
							/>
						</div>
						<div className='col-sm-7'>
							<div className='p-2 px-3 rounded-3 bg-l10-success border border-success small h-100 d-flex flex-column justify-content-center'>
								<div className='d-flex justify-content-between'>
									<span>Tổng giá bán lẻ cộng lại:</span>
									<strong>{formatVnd(comboFormStats.retail)}</strong>
								</div>
								<div className='d-flex justify-content-between'>
									<span>Tổng giá vốn nguồn ước tính:</span>
									<strong>{formatVnd(comboFormStats.cost)}</strong>
								</div>
								<div className='d-flex justify-content-between fw-bold'>
									<span>Lãi ròng dự kiến mỗi Combo:</span>
									<span
										className={
											comboFormStats.profit >= 0
												? 'text-success'
												: 'text-danger'
										}>
										{comboFormStats.profit >= 0 ? '+' : ''}
										{formatVnd(comboFormStats.profit)}
									</span>
								</div>
							</div>
						</div>

						<div className='col-12'>
							<div className='form-check'>
								<input
									id='cb-active'
									type='checkbox'
									className='form-check-input'
									checked={comboForm.is_active}
									onChange={(e) =>
										setComboForm((f) => ({ ...f, is_active: e.target.checked }))
									}
								/>
								<label
									htmlFor='cb-active'
									className='form-check-label small fw-semibold'>
									Mở bán gói Combo này trên trang khách hàng
								</label>
							</div>
						</div>
					</ModalBody>
					<ModalFooter>
						<Button color='light' onClick={() => setComboModalOpen(false)}>
							Đóng
						</Button>
						<Button
							type='submit'
							color='warning'
							icon='CheckCircle'
							isDisable={savingCombo}>
							{savingCombo && <Spinner isSmall inButton isGrow />}
							{comboForm.id ? 'Lưu gói Combo' : 'Tạo gói Combo'}
						</Button>
					</ModalFooter>
				</form>
			</Modal>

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
										#{p.id} - {p.name} ({p.mode.toUpperCase()})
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
								{dynamicPlatforms
									.filter((p) => p.key !== 'all')
									.map((p) => (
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
									Nguồn dự phòng (Auto-Failover - tự chuyển nguồn khi nguồn chính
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
											<option value=''>- Không dùng nguồn dự phòng -</option>
											{providers.map((p) => (
												<option key={p.id} value={p.id}>
													#{p.id} - {p.name} ({p.mode.toUpperCase()})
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

			<AdminCatalogGroupsModal
				isOpen={groupsModalOpen}
				setIsOpen={setGroupsModalOpen}
				scope='smm'
				onChanged={loadServices}
			/>
		</PageWrapper>
	);
};

export default AdminServicesPage;
