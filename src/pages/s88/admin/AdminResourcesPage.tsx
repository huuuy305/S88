import React, { useCallback, useContext, useEffect, useState } from 'react';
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
import AuthContext from '../../../contexts/authContext';
import SiteConfigContext from '../../../contexts/siteConfigContext';
import { AdminCatalogGroupsModal } from '../../../components/s88/AdminCatalogGroupsModal';
import { AdminResourceProvidersTab } from '../../../components/s88/AdminResourceProvidersTab';
import BrandLogo, { inferResourceBrand } from '../../../components/s88/BrandLogo';
import {
	COUNTRY_OPTIONS,
	CountryBadge,
	CountryFlag,
	normalizeCountryCode,
} from '../../../components/s88/CountryFlag';
import {
	apiRequest,
	downloadAdminCsv,
	formatDateTime,
	formatNumber,
	formatVnd,
	ICatalogGroup,
	IResourceApiProvider,
	IResourceOrder,
	IResourceProduct,
	IResourceStockItem,
	IResourceWarrantyClaim,
	TResourceSourceMode,
} from '../../../services/api';

interface IProductForm {
	id?: number;
	group_slug: string;
	category: string;
	name: string;
	description: string;
	country: string;
	warranty: string;
	format_hint: string;
	delivery_type: 'instant_stock' | 'manual_fulfill';
	source_mode: TResourceSourceMode;
	api_provider_id: number | null;
	remote_product_id: string;
	remote_stock: number;
	remote_cost_price: number;
	auto_sync_price: boolean;
	api_markup_percent: number;
	customer_input_label: string;
	customer_input_placeholder: string;
	cost_price: number;
	duration_days: number;
	price: number;
	original_price: number;
	badge: string;
	service_status: 'active' | 'slow' | 'maintenance';
	status_note: string;
	is_active: boolean;
}

const EMPTY_PRODUCT: IProductForm = {
	group_slug: 'marketing',
	category: 'Tài khoản Facebook / Fanpage',
	name: '',
	description: '',
	country: 'VN',
	warranty: 'Bảo hành đăng nhập lần đầu 24h',
	format_hint: 'UID|PASS|2FA|MAIL',
	delivery_type: 'instant_stock',
	source_mode: 'local_only',
	api_provider_id: null,
	remote_product_id: '',
	remote_stock: 0,
	remote_cost_price: 0,
	auto_sync_price: false,
	api_markup_percent: 30,
	customer_input_label: '',
	customer_input_placeholder: '',
	cost_price: 25000,
	duration_days: 0,
	price: 50000,
	original_price: 70000,
	badge: 'Mới',
	service_status: 'active',
	status_note: '',
	is_active: true,
};

const AdminResourcesPage = () => {
	const { isAdmin } = useContext(AuthContext);
	const { resourceGroups, refreshSiteConfig } = useContext(SiteConfigContext);
	const [activeTab, setActiveTab] = useState<'products' | 'providers' | 'orders' | 'warranties'>(
		isAdmin ? 'products' : 'orders',
	);
	const [products, setProducts] = useState<IResourceProduct[]>([]);
	const [demoSeedCount, setDemoSeedCount] = useState<number>(0);
	const [providers, setProviders] = useState<IResourceApiProvider[]>([]);
	const [syncingAllApi, setSyncingAllApi] = useState<boolean>(false);
	const [clearingDemo, setClearingDemo] = useState<boolean>(false);
	const [catalogGroups, setCatalogGroups] = useState<ICatalogGroup[]>([]);
	const [groupsModalOpen, setGroupsModalOpen] = useState<boolean>(false);
	const [orders, setOrders] = useState<IResourceOrder[]>([]);
	const [warranties, setWarranties] = useState<IResourceWarrantyClaim[]>([]);
	const [resolvingClaimId, setResolvingClaimId] = useState<number | null>(null);
	const [loading, setLoading] = useState<boolean>(true);

	// Create/Edit Product Modal
	const [prodModalOpen, setProdModalOpen] = useState<boolean>(false);
	const [prodForm, setProdForm] = useState<IProductForm>(EMPTY_PRODUCT);
	const [savingProd, setSavingProd] = useState<boolean>(false);

	// Stock Import & Management Modal
	const [stockModalOpen, setStockModalOpen] = useState<boolean>(false);
	const [stockProduct, setStockProduct] = useState<IResourceProduct | null>(null);
	const [stockItems, setStockItems] = useState<IResourceStockItem[]>([]);
	const [loadingStock, setLoadingStock] = useState<boolean>(false);
	const [importText, setImportText] = useState<string>('');
	const [importing, setImporting] = useState<boolean>(false);

	// View / Fulfill Resource Order Modal
	const [orderModalOpen, setOrderModalOpen] = useState<boolean>(false);
	const [viewOrder, setViewOrder] = useState<IResourceOrder | null>(null);
	const [viewOrderItems, setViewOrderItems] = useState<IResourceStockItem[]>([]);
	const [fulfillData, setFulfillData] = useState<string>('');
	const [fulfillNote, setFulfillNote] = useState<string>('');
	const [savingFulfill, setSavingFulfill] = useState<boolean>(false);

	const loadAll = useCallback(async () => {
		setLoading(true);
		try {
			const [pRes, provRes, oRes, wRes, gRes] = await Promise.all([
				isAdmin
					? apiRequest<{ products: IResourceProduct[]; demo_seed_count?: number }>(
							'/api/admin/resources/products',
					  )
					: Promise.resolve({ products: [], demo_seed_count: 0 }),
				isAdmin
					? apiRequest<{ providers: IResourceApiProvider[] }>(
							'/api/admin/resources/providers',
					  ).catch(() => ({ providers: [] }))
					: Promise.resolve({ providers: [] }),
				apiRequest<{ orders: IResourceOrder[] }>('/api/admin/resources/orders'),
				apiRequest<{ claims: IResourceWarrantyClaim[] }>('/api/admin/resource-warranties'),
				apiRequest<{ groups: ICatalogGroup[] }>(
					'/api/admin/catalog-groups?scope=resource',
				).catch(() => ({ groups: [] })),
			]);
			setProducts(pRes.products || []);
			setDemoSeedCount(Number(pRes.demo_seed_count || 0));
			setProviders(provRes.providers || []);
			setOrders(oRes.orders || []);
			setWarranties(wRes.claims || []);
			setCatalogGroups(gRes.groups || []);
		} catch (err: any) {
			showNotification('Lỗi tải kho tài nguyên', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, [isAdmin]);

	const handleSyncAllProviders = async () => {
		setSyncingAllApi(true);
		try {
			const res = await apiRequest<{ message: string }>(
				'/api/admin/resources/providers/sync-all',
				{ method: 'POST' },
			);
			showNotification('Đồng bộ tồn kho API', res.message, 'success');
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi đồng bộ API', err.message, 'danger');
		} finally {
			setSyncingAllApi(false);
		}
	};

	const handleClearDemoResources = async () => {
		if (
			!window.confirm(
				'Xóa toàn bộ dữ liệu mẫu Kho Tài Nguyên (dòng kho ảo @s88mail.vn, sản phẩm mẫu chưa có đơn thật và reset số đã bán ảo)? Các sản phẩm thật bạn thêm sẽ được giữ nguyên.',
			)
		) {
			return;
		}
		setClearingDemo(true);
		try {
			const res = await apiRequest<{ message: string }>('/api/admin/resources/clear-demo', {
				method: 'POST',
			});
			showNotification('Đã dọn dữ liệu mẫu', res.message, 'success');
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi dọn dữ liệu mẫu', err.message, 'danger');
		} finally {
			setClearingDemo(false);
		}
	};

	const handleResolveWarranty = async (
		claimId: number,
		action: 'replace' | 'refund' | 'reject',
	) => {
		setResolvingClaimId(claimId);
		try {
			const res = await apiRequest<{ message: string }>(
				`/api/admin/resource-warranties/${claimId}/resolve`,
				{ method: 'POST', body: { action } },
			);
			showNotification(
				'Xử lý bảo hành',
				res.message,
				action === 'reject' ? 'warning' : 'success',
			);
			await loadAll();
		} catch (err: any) {
			showNotification('Không thể xử lý bảo hành', err.message, 'danger');
		} finally {
			setResolvingClaimId(null);
		}
	};

	useEffect(() => {
		loadAll();
	}, [loadAll]);

	const openCreateProduct = () => {
		setProdForm(EMPTY_PRODUCT);
		setProdModalOpen(true);
	};

	const openEditProduct = (p: IResourceProduct) => {
		setProdForm({
			id: p.id,
			group_slug: p.group_slug || 'marketing',
			category: p.category,
			name: p.name,
			description: p.description || '',
			country: p.country || 'VN',
			warranty: p.warranty || '',
			format_hint: p.format_hint || '',
			delivery_type:
				p.delivery_type === 'manual_fulfill' ? 'manual_fulfill' : 'instant_stock',
			source_mode: (p.source_mode as TResourceSourceMode) || 'local_only',
			api_provider_id: p.api_provider_id || null,
			remote_product_id: p.remote_product_id || '',
			remote_stock: Number(p.remote_stock || 0),
			remote_cost_price: Number(p.remote_cost_price || 0),
			auto_sync_price: Boolean(p.auto_sync_price),
			api_markup_percent: Number(p.api_markup_percent ?? 30),
			customer_input_label: p.customer_input_label || '',
			customer_input_placeholder: p.customer_input_placeholder || '',
			cost_price: Number(p.cost_price || 0),
			duration_days: Number(p.duration_days || 0),
			price: Number(p.price || 0),
			original_price: Number(p.original_price || 0),
			badge: p.badge || '',
			service_status: (p.service_status as 'active' | 'slow' | 'maintenance') || 'active',
			status_note: p.status_note || '',
			is_active: Boolean(p.is_active),
		});
		setProdModalOpen(true);
	};

	const handleSaveProduct = async (e: React.FormEvent) => {
		e.preventDefault();
		setSavingProd(true);
		try {
			if (prodForm.id) {
				await apiRequest(`/api/admin/resources/products/${prodForm.id}`, {
					method: 'PUT',
					body: prodForm,
				});
				showNotification('Đã cập nhật sản phẩm', prodForm.name, 'success');
			} else {
				await apiRequest('/api/admin/resources/products', {
					method: 'POST',
					body: prodForm,
				});
				showNotification('Đã tạo sản phẩm mới', prodForm.name, 'success');
			}
			setProdModalOpen(false);
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi lưu sản phẩm', err.message, 'danger');
		} finally {
			setSavingProd(false);
		}
	};

	const handleChangeResOpStatus = async (
		p: IResourceProduct,
		nextStatus: 'active' | 'slow' | 'maintenance',
	) => {
		try {
			await apiRequest(`/api/admin/resources/products/${p.id}`, {
				method: 'PUT',
				body: { service_status: nextStatus },
			});
			setProducts((prev) =>
				prev.map((item) =>
					item.id === p.id ? { ...item, service_status: nextStatus } : item,
				),
			);
			showNotification('Đã đổi trạng thái sản phẩm kho', p.name, 'info');
		} catch (err: any) {
			showNotification('Lỗi đổi trạng thái', err.message, 'danger');
		}
	};

	const handleDeleteProduct = async (p: IResourceProduct) => {
		try {
			const res = await apiRequest<{ message: string }>(
				`/api/admin/resources/products/${p.id}`,
				{
					method: 'DELETE',
				},
			);
			showNotification('Xóa / Ẩn sản phẩm', res.message, 'info');
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi xóa sản phẩm', err.message, 'danger');
		}
	};

	const openStockModal = async (p: IResourceProduct) => {
		setStockProduct(p);
		setImportText('');
		setStockModalOpen(true);
		setLoadingStock(true);
		try {
			const res = await apiRequest<{ items: IResourceStockItem[] }>(
				`/api/admin/resources/products/${p.id}/stock`,
			);
			setStockItems(res.items || []);
		} catch (err: any) {
			showNotification('Lỗi tải tồn kho', err.message, 'danger');
		} finally {
			setLoadingStock(false);
		}
	};

	const handleImportStock = async () => {
		if (!stockProduct || !importText.trim()) return;
		setImporting(true);
		try {
			const res = await apiRequest<{ message: string }>(
				`/api/admin/resources/products/${stockProduct.id}/stock`,
				{
					method: 'POST',
					body: { content: importText, dedupe: true },
				},
			);
			showNotification('Nhập kho thành công', res.message, 'success');
			setImportText('');
			await openStockModal(stockProduct);
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi nhập kho', err.message, 'danger');
		} finally {
			setImporting(false);
		}
	};

	const handleDeleteStockItem = async (itemId: number) => {
		try {
			await apiRequest(`/api/admin/resources/stock/${itemId}`, { method: 'DELETE' });
			setStockItems((prev) => prev.filter((i) => i.id !== itemId));
			await loadAll();
		} catch (err: any) {
			showNotification('Không xóa được dòng kho', err.message, 'danger');
		}
	};

	const handleClearAvailableStock = async () => {
		if (!stockProduct) return;
		try {
			const res = await apiRequest<{ message: string }>(
				`/api/admin/resources/products/${stockProduct.id}/stock-available`,
				{ method: 'DELETE' },
			);
			showNotification('Đã dọn tồn kho', res.message, 'warning');
			await openStockModal(stockProduct);
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi dọn kho', err.message, 'danger');
		}
	};

	const handleViewOrder = async (o: IResourceOrder) => {
		setViewOrder(o);
		setViewOrderItems([]);
		setFulfillData(o.fulfillment_data || '');
		setFulfillNote(o.admin_note || '');
		setOrderModalOpen(true);
		try {
			const res = await apiRequest<{ items: IResourceStockItem[] }>(
				`/api/resources/orders/${o.id}`,
			);
			setViewOrderItems(res.items || []);
		} catch (err: any) {
			showNotification('Lỗi tải chi tiết đơn', err.message, 'danger');
		}
	};

	const handleFulfillOrder = async (action: 'complete' | 'processing' | 'refund') => {
		if (!viewOrder) return;
		setSavingFulfill(true);
		try {
			const res = await apiRequest<{ order: IResourceOrder; message: string }>(
				`/api/admin/resources/orders/${viewOrder.id}/fulfill`,
				{
					method: 'POST',
					body: {
						action,
						fulfillment_data: fulfillData.trim(),
						admin_note: fulfillNote.trim(),
					},
				},
			);
			showNotification(
				'Xử lý đơn tài nguyên',
				res.message,
				action === 'refund' ? 'warning' : 'success',
			);
			setViewOrder(res.order);
			await loadAll();
		} catch (err: any) {
			showNotification('Lỗi xử lý đơn', err.message, 'danger');
		} finally {
			setSavingFulfill(false);
		}
	};

	const allVerticalOptions = catalogGroups.length > 0 ? catalogGroups : resourceGroups;
	const pendingManualCount = orders.filter(
		(o) => o.status === 'pending' || o.status === 'processing',
	).length;
	const totalLocalStock = products.reduce(
		(acc, p) => acc + Number(p.local_stock ?? p.available_stock ?? 0),
		0,
	);
	const totalApiStock = products.reduce((acc, p) => acc + Number(p.api_stock || 0), 0);
	const totalEffectiveStock = totalLocalStock + totalApiStock;
	const totalResRevenue = products.reduce((acc, p) => acc + Number(p.total_revenue || 0), 0);
	const totalResProfit = products.reduce(
		(acc, p) => acc + Math.max(0, Number(p.total_revenue || 0) - Number(p.total_cost || 0)),
		0,
	);

	return (
		<PageWrapper requireStaff title='Quản lý Kho Tài Nguyên Số (Admin)'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='Storefront' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>
							Cửa hàng Số: Marketing, Proxy, Premium &amp; Phần mềm
						</div>
						<div className='small text-muted'>
							Kho nhà:{' '}
							<strong className='text-success'>
								{formatNumber(totalLocalStock)}
							</strong>{' '}
							+ Kho API:{' '}
							<strong className='text-info'>{formatNumber(totalApiStock)}</strong> (=
							<strong className='text-dark ms-1'>
								{formatNumber(totalEffectiveStock)}
							</strong>{' '}
							khách thấy) • Doanh thu:{' '}
							<strong className='text-primary'>{formatVnd(totalResRevenue)}</strong> •
							Lãi ròng kho:{' '}
							<strong className='text-success'>{formatVnd(totalResProfit)}</strong>
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					{isAdmin && (
						<>
							<Button
								color='info'
								isLight
								icon='Category'
								onClick={() => setGroupsModalOpen(true)}>
								Quản lý Nhóm ngành
							</Button>
							<Button color='primary' icon='Add' onClick={openCreateProduct}>
								Thêm sản phẩm mới
							</Button>
						</>
					)}
				</SubHeaderRight>
			</SubHeader>

			<Page>
				<div className='mb-4'>
					<div className='s88-hub-bar'>
						{isAdmin && (
							<>
								<button
									type='button'
									className={`s88-hub-tab ${
										activeTab === 'products' ? 'is-active' : ''
									}`}
									onClick={() => setActiveTab('products')}>
									<Icon icon='Storefront' size='sm' />
									<span>Sản phẩm &amp; Tồn kho ({products.length})</span>
								</button>
								<button
									type='button'
									className={`s88-hub-tab ${
										activeTab === 'providers' ? 'is-active' : ''
									}`}
									onClick={() => setActiveTab('providers')}>
									<Icon icon='SyncAlt' size='sm' />
									<span>Nguồn API Tài Nguyên ({providers.length})</span>
								</button>
							</>
						)}
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'orders' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('orders')}>
							<Icon icon='ReceiptLong' size='sm' />
							<span>
								Đơn mua / Nâng cấp (
								{pendingManualCount > 0 ? `${pendingManualCount} chờ / ` : ''}
								{orders.length})
							</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${
								activeTab === 'warranties' ? 'is-active' : ''
							}`}
							onClick={() => setActiveTab('warranties')}>
							<Icon icon='Verified' size='sm' />
							<span>
								Bảo hành Đổi lỗi (
								{warranties.filter((w) => w.status === 'pending').length} chờ /{' '}
								{warranties.length})
							</span>
						</button>
					</div>
				</div>

				{loading ? (
					<div className='text-center py-5'>
						<Spinner color='primary' />
					</div>
				) : activeTab === 'warranties' ? (
					<Card className='border-0 shadow-sm'>
						<CardHeader borderSize={1}>
							<CardLabel icon='Verified' iconColor='warning'>
								<CardTitle>
									Yêu cầu Bảo hành Đổi lỗi 1 chạm ({warranties.length})
								</CardTitle>
							</CardLabel>
						</CardHeader>
						<CardBody>
							<div className='table-responsive'>
								<table className='table table-modern table-hover align-middle mb-0'>
									<thead>
										<tr>
											<th>#YC</th>
											<th>Khách &amp; Đơn</th>
											<th>Dòng lỗi &amp; Lý do</th>
											<th>Tồn kho đổi</th>
											<th>Trạng thái</th>
											<th className='text-end'>Xử lý 1 chạm</th>
										</tr>
									</thead>
									<tbody>
										{warranties.length === 0 ? (
											<tr>
												<td
													colSpan={6}
													className='text-center py-4 text-muted small'>
													Chưa có yêu cầu bảo hành tài nguyên nào.
												</td>
											</tr>
										) : (
											warranties.map((c) => (
												<tr key={c.id}>
													<td className='fw-bold'>#{c.id}</td>
													<td>
														<div className='fw-semibold'>
															@{c.username} •{' '}
															<code>{c.order_code}</code>
														</div>
														<div className='small text-muted'>
															{c.product_name}
														</div>
														<div className='mt-1'>
															{c.item_source_type === 'api' ? (
																<span className='badge bg-l10-info text-info'>
																	🌐 API:{' '}
																	{c.item_provider_name ||
																		'Nguồn ngoài'}
																	{c.item_remote_order_id
																		? ` • #${c.item_remote_order_id}`
																		: ''}
																</span>
															) : (
																<span className='badge bg-l10-success text-success'>
																	📦 Kho tự nhập
																</span>
															)}
														</div>
													</td>
													<td>
														<code
															className='small text-danger d-block text-truncate'
															style={{ maxWidth: 220 }}>
															{c.faulty_content}
														</code>
														<div className='small text-muted'>
															Lý do: {c.reason}
														</div>
														{c.replacement_content && (
															<div className='small text-success'>
																Đã đổi:{' '}
																<code>
																	{c.replacement_content.slice(
																		0,
																		36,
																	)}
																	...
																</code>
															</div>
														)}
													</td>
													<td>
														<span className='badge bg-l10-info text-info'>
															Còn {c.available_stock ?? 0} trong kho
														</span>
													</td>
													<td>
														{c.status === 'pending' && (
															<span className='badge bg-l10-warning text-warning'>
																Chờ xử lý
															</span>
														)}
														{c.status === 'replaced' && (
															<span className='badge bg-l10-success text-success'>
																Đã đổi kho
															</span>
														)}
														{c.status === 'refunded' && (
															<span className='badge bg-l10-info text-info'>
																Đã hoàn {formatVnd(c.refund_amount)}
															</span>
														)}
														{c.status === 'rejected' && (
															<span className='badge bg-l10-danger text-danger'>
																Từ chối
															</span>
														)}
													</td>
													<td className='text-end'>
														{c.status === 'pending' && (
															<div className='d-flex justify-content-end gap-1 flex-wrap'>
																<Button
																	size='sm'
																	color='success'
																	icon='Autorenew'
																	isDisable={
																		resolvingClaimId === c.id
																	}
																	onClick={() =>
																		handleResolveWarranty(
																			c.id,
																			'replace',
																		)
																	}>
																	Đổi mới từ kho
																</Button>
																<Button
																	size='sm'
																	color='info'
																	isLight
																	isDisable={
																		resolvingClaimId === c.id
																	}
																	onClick={() =>
																		handleResolveWarranty(
																			c.id,
																			'refund',
																		)
																	}>
																	Hoàn tiền
																</Button>
																<Button
																	size='sm'
																	color='danger'
																	isLight
																	isDisable={
																		resolvingClaimId === c.id
																	}
																	onClick={() =>
																		handleResolveWarranty(
																			c.id,
																			'reject',
																		)
																	}>
																	Từ chối
																</Button>
															</div>
														)}
													</td>
												</tr>
											))
										)}
									</tbody>
								</table>
							</div>
						</CardBody>
					</Card>
				) : activeTab === 'providers' && isAdmin ? (
					<AdminResourceProvidersTab providers={providers} onRefresh={loadAll} />
				) : activeTab === 'products' ? (
					<Card className='border-0 shadow-sm'>
						<CardHeader borderSize={1}>
							<CardLabel icon='Storefront' iconColor='primary'>
								<CardTitle>Danh sách sản phẩm kho ({products.length})</CardTitle>
							</CardLabel>
							<div className='d-flex align-items-center gap-2 flex-wrap'>
								{providers.length > 0 && (
									<Button
										size='sm'
										color='info'
										isLight
										icon='Sync'
										isDisable={syncingAllApi}
										onClick={handleSyncAllProviders}>
										{syncingAllApi && <Spinner isSmall inButton isGrow />}
										Đồng bộ tồn kho API
									</Button>
								)}
								{demoSeedCount > 0 && (
									<Button
										size='sm'
										color='warning'
										isLight
										icon='CleaningServices'
										isDisable={clearingDemo}
										onClick={handleClearDemoResources}>
										{clearingDemo && <Spinner isSmall inButton isGrow />}
										Dọn dữ liệu mẫu ({demoSeedCount})
									</Button>
								)}
								<Button size='sm' color='light' icon='Refresh' onClick={loadAll}>
									Làm mới
								</Button>
							</div>
						</CardHeader>
						<CardBody>
							<div className='table-responsive'>
								<table className='table table-modern table-hover align-middle mb-0'>
									<thead>
										<tr>
											<th>Sản phẩm &amp; Chế độ nguồn</th>
											<th>Giá bán / Vốn</th>
											<th>Tồn kho (Nhà + API)</th>
											<th>Đã bán</th>
											<th>Trạng thái</th>
											<th className='text-end'>Quản lý</th>
										</tr>
									</thead>
									<tbody>
										{products.map((p) => {
											const isManual = p.delivery_type === 'manual_fulfill';
											const localQty = Number(
												p.local_stock ?? p.available_stock ?? 0,
											);
											const apiQty = Number(p.api_stock || 0);
											const effQty = Number(
												p.effective_stock ?? localQty + apiQty,
											);
											const sMode = p.source_mode || 'local_only';
											return (
												<tr key={p.id}>
													<td>
														<div className='d-flex align-items-start gap-2'>
															<BrandLogo
																brand={inferResourceBrand(p)}
																size={28}
																className='mt-1'
															/>
															<div>
																<div className='fw-bold d-flex align-items-center gap-2 flex-wrap'>
																	<span>{p.name}</span>
																	<CountryBadge
																		code={p.country}
																		compact
																	/>
																	{isManual ? (
																		<span className='badge bg-l10-info text-info'>
																			🛠️ Thủ công
																		</span>
																	) : sMode === 'hybrid' ? (
																		<span className='badge bg-l10-primary text-primary'>
																			⚡ Kho Lai (Nhà → API)
																		</span>
																	) : sMode === 'api_only' ? (
																		<span className='badge bg-l10-warning text-warning'>
																			🌐 API ăn chênh
																		</span>
																	) : (
																		<span className='badge bg-l10-secondary text-secondary'>
																			📦 Kho nhà
																		</span>
																	)}
																	{p.is_demo_seed && (
																		<span className='badge bg-l10-warning text-warning'>
																			Mẫu
																		</span>
																	)}
																</div>
																<div className='small text-muted'>
																	{p.category} •{' '}
																	<code>{p.format_hint}</code>
																	{p.provider_name &&
																		sMode !== 'local_only' && (
																			<span className='ms-2 text-info fw-semibold'>
																				• API:{' '}
																				{p.provider_name} (
																				<code>
																					{p.remote_product_id ||
																						'-'}
																				</code>
																				)
																			</span>
																		)}
																</div>
															</div>
														</div>
													</td>
													<td>
														<div className='fw-bold text-primary'>
															{formatVnd(p.price)}
														</div>
														<div
															className='text-muted'
															style={{ fontSize: '0.73rem' }}>
															Vốn nhà: {formatVnd(p.cost_price || 0)}
															{sMode !== 'local_only' && (
																<>
																	{' '}
																	• API:{' '}
																	{formatVnd(
																		p.remote_cost_price || 0,
																	)}
																</>
															)}
														</div>
													</td>
													<td>
														{isManual ? (
															<span className='badge bg-l10-info text-info px-2 py-1'>
																Nhận đơn liên tục
															</span>
														) : (
															<div>
																<span
																	className={`badge px-2 py-1 ${
																		effQty > 0
																			? 'bg-l10-success text-success'
																			: 'bg-l10-danger text-danger'
																	}`}>
																	{effQty > 0
																		? `Khách thấy: ${formatNumber(
																				effQty,
																		  )}`
																		: 'Hết cả 2 kho'}
																</span>
																<div
																	className='text-muted mt-1'
																	style={{ fontSize: '0.73rem' }}>
																	Nhà:{' '}
																	<strong>
																		{formatNumber(localQty)}
																	</strong>
																	{sMode !== 'local_only' && (
																		<>
																			{' '}
																			• API:{' '}
																			<strong className='text-info'>
																				{formatNumber(
																					apiQty,
																				)}
																			</strong>
																		</>
																	)}
																</div>
															</div>
														)}
													</td>
													<td className='small'>
														<strong>
															{formatNumber(p.sold_count)}
														</strong>
														<div className='text-muted'>
															Thu: {formatVnd(p.total_revenue || 0)}
														</div>
													</td>
													<td>
														<select
															aria-label='Trạng thái sản phẩm kho'
															className='form-select form-select-sm'
															style={{ minWidth: 145 }}
															value={p.service_status || 'active'}
															onChange={(e) =>
																handleChangeResOpStatus(
																	p,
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
																🟡 Hạn chế / Chậm
															</option>
															<option value='maintenance'>
																🔴 Đang bảo trì
															</option>
														</select>
													</td>
													<td className='text-end'>
														<div className='d-flex justify-content-end gap-1 flex-wrap'>
															<Button
																size='sm'
																color='success'
																isLight
																icon='PlaylistAdd'
																onClick={() => openStockModal(p)}>
																Nhập kho
															</Button>
															<Button
																size='sm'
																color='primary'
																isLight
																icon='Edit'
																onClick={() => openEditProduct(p)}>
																Sửa
															</Button>
															<Button
																size='sm'
																color='danger'
																isLight
																icon='Delete'
																onClick={() =>
																	handleDeleteProduct(p)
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
						</CardBody>
					</Card>
				) : (
					<Card className='border-0 shadow-sm'>
						<CardHeader borderSize={1}>
							<CardLabel icon='ReceiptLong' iconColor='info'>
								<CardTitle>
									Toàn bộ đơn mua &amp; nâng cấp tài nguyên ({orders.length})
								</CardTitle>
							</CardLabel>
							{isAdmin && (
								<Button
									size='sm'
									color='success'
									isLight
									icon='Download'
									onClick={() =>
										downloadAdminCsv('resource_orders').catch((err) =>
											showNotification('Lỗi xuất CSV', err.message, 'danger'),
										)
									}>
									Xuất Excel (.csv)
								</Button>
							)}
						</CardHeader>
						<CardBody>
							<div className='table-responsive'>
								<table className='table table-modern table-hover align-middle mb-0'>
									<thead>
										<tr>
											<th>Mã đơn</th>
											<th>Khách hàng</th>
											<th>Sản phẩm &amp; Trạng thái</th>
											<th>SL</th>
											<th>Doanh thu / Lãi</th>
											<th>Thời gian</th>
											<th className='text-end'>Xử lý</th>
										</tr>
									</thead>
									<tbody>
										{orders.length === 0 ? (
											<tr>
												<td
													colSpan={7}
													className='text-center py-4 text-muted'>
													Chưa có đơn mua tài nguyên nào.
												</td>
											</tr>
										) : (
											orders.map((o) => {
												const profit = Math.max(
													0,
													Number(o.total_price || 0) -
														Number(o.total_cost || 0),
												);
												const isPendingManual =
													o.status === 'pending' ||
													o.status === 'processing';
												return (
													<tr key={o.id}>
														<td>
															<code>{o.order_code}</code>
														</td>
														<td className='fw-semibold'>
															@{o.username}
														</td>
														<td>
															<div className='small fw-semibold d-flex align-items-center gap-1 flex-wrap'>
																<span>{o.product_name}</span>
																<span
																	className={`badge ${
																		o.status === 'completed'
																			? 'bg-l10-success text-success'
																			: o.status ===
																			  'refunded'
																			? 'bg-l10-danger text-danger'
																			: 'bg-warning text-dark'
																	}`}>
																	{o.status === 'completed'
																		? 'Hoàn thành'
																		: o.status === 'refunded'
																		? 'Đã hoàn tiền'
																		: '⏳ Chờ xử lý'}
																</span>
															</div>
															<div className='small text-muted'>
																{o.category}
																{o.source_summary === 'hybrid' && (
																	<span className='badge bg-l10-primary text-primary ms-2'>
																		⚡ Kho Lai: Nhà{' '}
																		{o.local_qty || 0} + API{' '}
																		{o.api_qty || 0}
																	</span>
																)}
																{o.source_summary === 'api' && (
																	<span className='badge bg-l10-info text-info ms-2'>
																		🌐 API:{' '}
																		{o.api_provider_name ||
																			'Nguồn ngoài'}
																		{o.api_order_ref
																			? ` #${o.api_order_ref}`
																			: ''}
																	</span>
																)}
																{o.customer_input ? (
																	<span className='ms-2 text-primary'>
																		• Input:{' '}
																		<code>
																			{o.customer_input}
																		</code>
																	</span>
																) : null}
															</div>
														</td>
														<td className='fw-bold'>
															{formatNumber(o.quantity)}
														</td>
														<td className='small'>
															<div className='fw-bold text-primary'>
																{formatVnd(o.total_price)}
															</div>
															{Number(o.total_cost || 0) > 0 && (
																<div className='text-success'>
																	Lãi: +{formatVnd(profit)}
																</div>
															)}
														</td>
														<td className='small text-muted'>
															<div>
																{formatDateTime(o.created_at)}
															</div>
															{o.expires_at ? (
																<div className='text-info'>
																	HSD:{' '}
																	{formatDateTime(o.expires_at)}
																</div>
															) : null}
														</td>
														<td className='text-end'>
															<Button
																size='sm'
																color={
																	isPendingManual
																		? 'warning'
																		: 'info'
																}
																isLight={!isPendingManual}
																icon={
																	isPendingManual
																		? 'Build'
																		: 'Visibility'
																}
																onClick={() => handleViewOrder(o)}>
																{isPendingManual
																	? 'Xử lý giao đơn'
																	: 'Xem dữ liệu'}
															</Button>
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
				)}
			</Page>

			{/* Create / Edit Product Modal */}
			<Modal
				isOpen={prodModalOpen}
				setIsOpen={setProdModalOpen}
				size='lg'
				isCentered
				titleId='admin-res-prod'>
				<ModalHeader setIsOpen={setProdModalOpen}>
					<ModalTitle id='admin-res-prod'>
						{prodForm.id
							? 'Chỉnh sửa sản phẩm tài nguyên'
							: 'Thêm sản phẩm tài nguyên mới'}
					</ModalTitle>
				</ModalHeader>
				<form onSubmit={handleSaveProduct}>
					<ModalBody className='row g-3'>
						<div className='col-sm-6'>
							<label htmlFor='rp-group' className='form-label small fw-bold'>
								Nhóm ngành lớn (Marketing / Proxy / Premium / Phần mềm)
							</label>
							<select
								id='rp-group'
								className='form-select'
								value={prodForm.group_slug}
								onChange={(e) =>
									setProdForm((f) => ({ ...f, group_slug: e.target.value }))
								}>
								{allVerticalOptions.map((g) => (
									<option key={g.slug} value={g.slug}>
										{g.name}
									</option>
								))}
							</select>
						</div>
						<div className='col-sm-6'>
							<label htmlFor='rp-delivery' className='form-label small fw-bold'>
								Chế độ giao hàng
							</label>
							<select
								id='rp-delivery'
								className='form-select'
								value={prodForm.delivery_type}
								onChange={(e) =>
									setProdForm((f) => ({
										...f,
										delivery_type: e.target.value as
											| 'instant_stock'
											| 'manual_fulfill',
									}))
								}>
								<option value='instant_stock'>
									⚡ Giao kho tức thì (Via, Clone, Proxy tĩnh, Netflix cấp sẵn)
								</option>
								<option value='manual_fulfill'>
									🛠️ Nâng cấp chính chủ / Cấp thủ công (Khách nhập Email/Link)
								</option>
							</select>
						</div>
						<div className='col-sm-6'>
							<label htmlFor='rp-cat' className='form-label small fw-bold'>
								Danh mục con (tự đặt mới thoải mái)
							</label>
							<Input
								id='rp-cat'
								placeholder='VD: Proxy IPv4 VN, Netflix 4K, Canva Pro...'
								value={prodForm.category}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setProdForm((f) => ({ ...f, category: e.target.value }))
								}
								required
							/>
						</div>
						<div className='col-sm-3'>
							<label
								htmlFor='rp-country'
								className='form-label small fw-bold d-flex align-items-center gap-2'>
								<span>Quốc gia</span>
								<CountryFlag code={prodForm.country} width={18} />
							</label>
							<select
								id='rp-country'
								className='form-select'
								value={normalizeCountryCode(prodForm.country)}
								onChange={(e) =>
									setProdForm((f) => ({ ...f, country: e.target.value }))
								}>
								{COUNTRY_OPTIONS.map((c) => (
									<option key={c.code} value={c.code}>
										{c.code === 'GLOBAL'
											? 'Global - Quốc tế'
											: `${c.code} - ${c.label}`}
									</option>
								))}
							</select>
						</div>
						<div className='col-sm-3'>
							<label htmlFor='rp-badge' className='form-label small fw-bold'>
								Nhãn nổi bật
							</label>
							<Input
								id='rp-badge'
								placeholder='Hot, Bán chạy...'
								value={prodForm.badge}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setProdForm((f) => ({ ...f, badge: e.target.value }))
								}
							/>
						</div>
						<div className='col-12'>
							<label htmlFor='rp-name' className='form-label small fw-bold'>
								Tên sản phẩm
							</label>
							<Input
								id='rp-name'
								value={prodForm.name}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setProdForm((f) => ({ ...f, name: e.target.value }))
								}
								required
							/>
						</div>
						{prodForm.delivery_type === 'instant_stock' && (
							<div className='col-12'>
								<div className='p-3 rounded-3 border bg-light row g-2'>
									<div className='col-sm-6'>
										<label
											htmlFor='rp-source-mode'
											className='form-label small fw-bold mb-1'>
											Chế độ nguồn hàng (Kho nhà &amp; API ăn chênh lệch)
										</label>
										<select
											id='rp-source-mode'
											className='form-select form-select-sm'
											value={prodForm.source_mode}
											onChange={(e) =>
												setProdForm((f) => ({
													...f,
													source_mode: e.target
														.value as TResourceSourceMode,
												}))
											}>
											<option value='local_only'>
												📦 Chỉ bán kho tự nhập (hết kho mình → báo hết)
											</option>
											<option value='hybrid'>
												⚡ Kho Lai - Ưu tiên kho nhà trước, hết/thiếu tự mua
												API ăn chênh
											</option>
											<option value='api_only'>
												🌐 Chỉ API nguồn (100% mua từ API ăn chênh lệch)
											</option>
										</select>
									</div>

									{prodForm.source_mode !== 'local_only' && (
										<>
											<div className='col-sm-6'>
												<label
													htmlFor='rp-api-prov'
													className='form-label small fw-bold mb-1'>
													Chọn Nguồn API Tài Nguyên
												</label>
												<select
													id='rp-api-prov'
													className='form-select form-select-sm'
													value={prodForm.api_provider_id || ''}
													onChange={(e) =>
														setProdForm((f) => ({
															...f,
															api_provider_id: e.target.value
																? Number(e.target.value)
																: null,
														}))
													}>
													<option value=''>-- Chọn nguồn API --</option>
													{providers.map((prov) => (
														<option key={prov.id} value={prov.id}>
															{prov.name} ({prov.adapter_type})
														</option>
													))}
												</select>
											</div>
											<div className='col-sm-4'>
												<label
													htmlFor='rp-remote-id'
													className='form-label small fw-semibold mb-1'>
													ID SP / Kiosk Token bên nguồn API
												</label>
												<Input
													id='rp-remote-id'
													size='sm'
													placeholder='VD: 12 hoặc KIOSK_TOKEN...'
													value={prodForm.remote_product_id}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) =>
														setProdForm((f) => ({
															...f,
															remote_product_id: e.target.value,
														}))
													}
												/>
											</div>
											<div className='col-sm-4'>
												<label
													htmlFor='rp-remote-cost'
													className='form-label small fw-semibold mb-1'>
													Giá nhập API (VNĐ)
												</label>
												<Input
													id='rp-remote-cost'
													size='sm'
													type='number'
													min={0}
													value={prodForm.remote_cost_price}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) =>
														setProdForm((f) => ({
															...f,
															remote_cost_price: Number(
																e.target.value,
															),
														}))
													}
												/>
											</div>
											<div className='col-sm-4'>
												<label
													htmlFor='rp-remote-stock'
													className='form-label small fw-semibold mb-1'>
													Tồn kho API (tự cập nhật khi Sync)
												</label>
												<Input
													id='rp-remote-stock'
													size='sm'
													type='number'
													min={0}
													value={prodForm.remote_stock}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) =>
														setProdForm((f) => ({
															...f,
															remote_stock: Number(e.target.value),
														}))
													}
												/>
											</div>
											<div className='col-sm-7 d-flex align-items-center'>
												<div className='form-check form-switch mb-0'>
													<input
														id='rp-auto-price'
														type='checkbox'
														className='form-check-input'
														checked={prodForm.auto_sync_price}
														onChange={(e) =>
															setProdForm((f) => ({
																...f,
																auto_sync_price: e.target.checked,
															}))
														}
													/>
													<label
														htmlFor='rp-auto-price'
														className='form-check-label small fw-semibold'>
														Tự tính giá bán theo % ăn chênh khi Sync API
													</label>
												</div>
											</div>
											<div className='col-sm-5'>
												<div className='input-group input-group-sm'>
													<span className='input-group-text'>
														Lãi API (%)
													</span>
													<input
														type='number'
														min={0}
														className='form-control'
														value={prodForm.api_markup_percent}
														onChange={(e) =>
															setProdForm((f) => ({
																...f,
																api_markup_percent: Number(
																	e.target.value,
																),
															}))
														}
													/>
												</div>
											</div>
										</>
									)}
								</div>
							</div>
						)}
						{prodForm.delivery_type === 'manual_fulfill' && (
							<>
								<div className='col-sm-6'>
									<label
										htmlFor='rp-cin-lbl'
										className='form-label small fw-bold'>
										Nhãn ô thông tin khách cần nhập
									</label>
									<Input
										id='rp-cin-lbl'
										placeholder='VD: Nhập Gmail cần nâng cấp Canva Pro / YouTube'
										value={prodForm.customer_input_label}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setProdForm((f) => ({
												...f,
												customer_input_label: e.target.value,
											}))
										}
									/>
								</div>
								<div className='col-sm-6'>
									<label htmlFor='rp-cin-ph' className='form-label small fw-bold'>
										Gợi ý trong ô nhập (Placeholder)
									</label>
									<Input
										id='rp-cin-ph'
										placeholder='VD: tenban@gmail.com'
										value={prodForm.customer_input_placeholder}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setProdForm((f) => ({
												...f,
												customer_input_placeholder: e.target.value,
											}))
										}
									/>
								</div>
							</>
						)}
						<div className='col-sm-3'>
							<label htmlFor='rp-cost' className='form-label small fw-bold'>
								Giá nhập gốc (VNĐ)
							</label>
							<Input
								id='rp-cost'
								type='number'
								min={0}
								value={prodForm.cost_price}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setProdForm((f) => ({
										...f,
										cost_price: Number(e.target.value),
									}))
								}
							/>
						</div>
						<div className='col-sm-3'>
							<label htmlFor='rp-price' className='form-label small fw-bold'>
								Giá bán (VNĐ / cái)
							</label>
							<Input
								id='rp-price'
								type='number'
								value={prodForm.price}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setProdForm((f) => ({ ...f, price: Number(e.target.value) }))
								}
								required
							/>
							<div className='form-text text-success fw-semibold'>
								Lãi:{' '}
								{formatVnd(
									Math.max(0, (prodForm.price || 0) - (prodForm.cost_price || 0)),
								)}
							</div>
						</div>
						<div className='col-sm-3'>
							<label htmlFor='rp-orig' className='form-label small fw-bold'>
								Giá gạch ngang
							</label>
							<Input
								id='rp-orig'
								type='number'
								value={prodForm.original_price}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setProdForm((f) => ({
										...f,
										original_price: Number(e.target.value),
									}))
								}
							/>
						</div>
						<div className='col-sm-3'>
							<label htmlFor='rp-dur' className='form-label small fw-bold'>
								Thời hạn (ngày, 0=VV)
							</label>
							<Input
								id='rp-dur'
								type='number'
								min={0}
								placeholder='0 / 30 / 365'
								value={prodForm.duration_days}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setProdForm((f) => ({
										...f,
										duration_days: Number(e.target.value),
									}))
								}
							/>
						</div>
						<div className='col-12'>
							<label htmlFor='rp-fmt' className='form-label small fw-bold'>
								Định dạng bàn giao (VD: IP:PORT:USER:PASS hoặc MAIL|PASS|PROFILE)
							</label>
							<Input
								id='rp-fmt'
								value={prodForm.format_hint}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setProdForm((f) => ({ ...f, format_hint: e.target.value }))
								}
							/>
						</div>
						<div className='col-12'>
							<label htmlFor='rp-war' className='form-label small fw-bold'>
								Chính sách bảo hành
							</label>
							<Input
								id='rp-war'
								value={prodForm.warranty}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setProdForm((f) => ({ ...f, warranty: e.target.value }))
								}
							/>
						</div>
						<div className='col-12'>
							<label htmlFor='rp-desc' className='form-label small fw-bold'>
								Mô tả chi tiết sản phẩm
							</label>
							<textarea
								id='rp-desc'
								className='form-control'
								rows={3}
								value={prodForm.description}
								onChange={(e) =>
									setProdForm((f) => ({ ...f, description: e.target.value }))
								}
							/>
						</div>
						<div className='col-sm-4'>
							<label htmlFor='rp-opst' className='form-label small fw-bold'>
								Trạng thái vận hành
							</label>
							<select
								id='rp-opst'
								className='form-select'
								value={prodForm.service_status}
								onChange={(e) =>
									setProdForm((f) => ({
										...f,
										service_status: e.target.value as
											| 'active'
											| 'slow'
											| 'maintenance',
									}))
								}>
								<option value='active'>🟢 Hoạt động tốt</option>
								<option value='slow'>🟡 Hạn chế / Chậm</option>
								<option value='maintenance'>🔴 Đang bảo trì (Khóa mua)</option>
							</select>
						</div>
						<div className='col-sm-8'>
							<label htmlFor='rp-opnote' className='form-label small fw-bold'>
								Ghi chú trạng thái cho khách (tùy chọn)
							</label>
							<Input
								id='rp-opnote'
								placeholder='VD: Đang nạp thêm lô Via mới, mở lại sau 30p...'
								value={prodForm.status_note}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setProdForm((f) => ({ ...f, status_note: e.target.value }))
								}
							/>
						</div>
						<div className='col-12'>
							<div className='form-check'>
								<input
									id='rp-active'
									type='checkbox'
									className='form-check-input'
									checked={prodForm.is_active}
									onChange={(e) =>
										setProdForm((f) => ({ ...f, is_active: e.target.checked }))
									}
								/>
								<label
									htmlFor='rp-active'
									className='form-check-label small fw-semibold'>
									Mở bán trên cửa hàng khách hàng
								</label>
							</div>
						</div>
					</ModalBody>
					<ModalFooter>
						<Button color='light' onClick={() => setProdModalOpen(false)}>
							Đóng
						</Button>
						<Button
							type='submit'
							color='primary'
							icon='CheckCircle'
							isDisable={savingProd}>
							{savingProd && <Spinner isSmall inButton isGrow />}
							{prodForm.id ? 'Lưu thay đổi' : 'Tạo sản phẩm'}
						</Button>
					</ModalFooter>
				</form>
			</Modal>

			{/* Bulk Stock Import & Inspection Modal */}
			<Modal
				isOpen={stockModalOpen}
				setIsOpen={setStockModalOpen}
				size='xl'
				isCentered
				titleId='admin-res-stock'>
				<ModalHeader setIsOpen={setStockModalOpen}>
					<ModalTitle id='admin-res-stock'>
						Quản lý kho: {stockProduct?.name || ''}
					</ModalTitle>
				</ModalHeader>
				<ModalBody>
					<div className='row g-4'>
						<div className='col-lg-5'>
							<div className='fw-bold mb-1'>
								Nhập thêm tài nguyên vào kho (Mỗi dòng = 1 sản phẩm)
							</div>
							<div className='small text-muted mb-2'>
								Định dạng gợi ý: <code>{stockProduct?.format_hint}</code> (Tự động
								lọc bỏ dòng trùng)
							</div>
							<textarea
								className='form-control font-monospace small mb-3'
								rows={9}
								placeholder={
									'Dán danh sách tài nguyên tại đây...\nMỗi dòng tương ứng 1 sản phẩm giao cho khách.'
								}
								value={importText}
								onChange={(e) => setImportText(e.target.value)}
							/>
							<div className='d-flex gap-2'>
								<Button
									color='success'
									icon='PlaylistAdd'
									className='flex-grow-1 fw-bold'
									isDisable={importing || !importText.trim()}
									onClick={handleImportStock}>
									{importing && <Spinner isSmall inButton isGrow />}
									Nhập kho ngay (
									{importText.split('\n').filter((l) => l.trim()).length} dòng)
								</Button>
								<Button
									color='danger'
									isLight
									icon='Delete'
									onClick={handleClearAvailableStock}>
									Xóa tồn kho
								</Button>
							</div>
						</div>

						<div className='col-lg-7'>
							<div className='fw-bold mb-2'>
								Danh sách trong kho (
								{stockItems.filter((i) => i.status === 'available').length} sẵn bán
								/ {stockItems.filter((i) => i.status === 'sold').length} đã bán)
							</div>
							{loadingStock ? (
								<div className='text-center py-4'>
									<Spinner color='primary' />
								</div>
							) : (
								<div style={{ maxHeight: 340, overflowY: 'auto' }}>
									<table className='table table-sm align-middle mb-0'>
										<thead>
											<tr>
												<th>Trạng thái</th>
												<th>Dữ liệu tài nguyên</th>
												<th className='text-end'>Xóa</th>
											</tr>
										</thead>
										<tbody>
											{stockItems.length === 0 ? (
												<tr>
													<td
														colSpan={3}
														className='text-center py-4 text-muted small'>
														Kho đang trống. Dán dữ liệu ở khung bên trái
														để nhập kho.
													</td>
												</tr>
											) : (
												stockItems.map((item) => (
													<tr key={item.id}>
														<td>
															<span
																className={`badge ${
																	item.status === 'available'
																		? 'bg-l10-success text-success'
																		: 'bg-l10-light text-muted'
																}`}>
																{item.status === 'available'
																	? 'Sẵn bán'
																	: 'Đã giao'}
															</span>
														</td>
														<td className='font-monospace small text-break'>
															{item.content}
														</td>
														<td className='text-end'>
															{item.status === 'available' && (
																<Button
																	size='sm'
																	color='danger'
																	isLight
																	icon='Delete'
																	onClick={() =>
																		handleDeleteStockItem(
																			item.id,
																		)
																	}
																/>
															)}
														</td>
													</tr>
												))
											)}
										</tbody>
									</table>
								</div>
							)}
						</div>
					</div>
				</ModalBody>
				<ModalFooter>
					<Button color='light' onClick={() => setStockModalOpen(false)}>
						Đóng
					</Button>
				</ModalFooter>
			</Modal>

			{/* Admin Order Inspection Modal */}
			<Modal
				isOpen={orderModalOpen}
				setIsOpen={setOrderModalOpen}
				size='lg'
				isCentered
				titleId='admin-res-ord-view'>
				<ModalHeader setIsOpen={setOrderModalOpen}>
					<ModalTitle id='admin-res-ord-view'>
						Chi tiết đơn {viewOrder?.order_code} (@{viewOrder?.username})
					</ModalTitle>
				</ModalHeader>
				<ModalBody>
					<div className='small fw-bold mb-2'>{viewOrder?.product_name}</div>
					{viewOrder?.delivery_type === 'manual_fulfill' && (
						<div className='p-3 rounded-3 bg-light border mb-3'>
							<div className='small mb-2'>
								<strong>Thông tin khách gửi:</strong>{' '}
								<code className='fs-6 text-primary'>
									{viewOrder.customer_input || '-'}
								</code>
							</div>
							<div className='mb-2'>
								<label htmlFor='fulfill-data' className='form-label small fw-bold'>
									Kết quả bàn giao / Thông tin tài khoản gửi khách
								</label>
								<textarea
									id='fulfill-data'
									className='form-control font-monospace small'
									rows={4}
									placeholder='VD: Đã kích hoạt YouTube Premium thành công cho Gmail của bạn (HSD 365 ngày)...'
									value={fulfillData}
									onChange={(e) => setFulfillData(e.target.value)}
								/>
							</div>
							<div className='mb-2'>
								<label htmlFor='fulfill-note' className='form-label small fw-bold'>
									Ghi chú xử lý (tùy chọn)
								</label>
								<Input
									id='fulfill-note'
									size='sm'
									value={fulfillNote}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setFulfillNote(e.target.value)
									}
								/>
							</div>
							<div className='d-flex flex-wrap gap-2 mt-3'>
								<Button
									size='sm'
									color='success'
									icon='CheckCircle'
									isDisable={savingFulfill}
									onClick={() => handleFulfillOrder('complete')}>
									{savingFulfill && <Spinner isSmall inButton isGrow />}
									Hoàn thành &amp; Bàn giao khách
								</Button>
								{viewOrder.status === 'pending' && (
									<Button
										size='sm'
										color='info'
										isLight
										isDisable={savingFulfill}
										onClick={() => handleFulfillOrder('processing')}>
										Đánh dấu Đang xử lý
									</Button>
								)}
								{viewOrder.status !== 'refunded' && (
									<Button
										size='sm'
										color='danger'
										isLight
										icon='Replay'
										isDisable={savingFulfill}
										onClick={() => handleFulfillOrder('refund')}>
										Hủy &amp; Hoàn tiền 100%
									</Button>
								)}
							</div>
						</div>
					)}
					{viewOrderItems.length > 0 && (
						<textarea
							readOnly
							className='form-control font-monospace small'
							rows={8}
							value={viewOrderItems.map((i) => i.content).join('\n')}
						/>
					)}
				</ModalBody>
				<ModalFooter>
					<Button color='light' onClick={() => setOrderModalOpen(false)}>
						Đóng
					</Button>
				</ModalFooter>
			</Modal>

			{/* Dynamic Resource Verticals Manager Modal */}
			<AdminCatalogGroupsModal
				isOpen={groupsModalOpen}
				setIsOpen={setGroupsModalOpen}
				scope='resource'
				onChanged={() => {
					loadAll();
					refreshSiteConfig();
				}}
			/>
		</PageWrapper>
	);
};

export default AdminResourcesPage;
