import React, { useState } from 'react';
import Card, { CardBody, CardHeader, CardLabel, CardTitle } from '../bootstrap/Card';
import Button from '../bootstrap/Button';
import Input from '../bootstrap/forms/Input';
import Spinner from '../bootstrap/Spinner';
import Modal, { ModalBody, ModalFooter, ModalHeader, ModalTitle } from '../bootstrap/Modal';
import showNotification from '../extras/showNotification';
import {
	apiRequest,
	copyTextToClipboard,
	formatDateTime,
	formatNumber,
	formatVnd,
	IResourceApiProvider,
	TResourceApiAdapter,
} from '../../services/api';

interface IRemoteCatalogRow {
	remote_id: string;
	name: string;
	category: string;
	stock: number;
	price_raw: number;
	price_vnd: number;
}

interface IProviderForm {
	id?: number;
	name: string;
	adapter_type: TResourceApiAdapter;
	api_url: string;
	api_key: string;
	username: string;
	currency: string;
	exchange_rate: number;
	balance: number;
	is_active: boolean;
	products_path: string;
	buy_path: string;
	balance_path: string;
	buy_method: 'POST' | 'GET';
	auth_mode: 'query' | 'body' | 'header' | 'bearer';
	auth_key_name: string;
	product_id_field: string;
	qty_field: string;
	items_field: string;
}

const EMPTY_PROVIDER: IProviderForm = {
	name: '',
	adapter_type: 'cmsnt_shopclone',
	api_url: '',
	api_key: '',
	username: '',
	currency: 'VND',
	exchange_rate: 1,
	balance: 5000000,
	is_active: true,
	products_path: '',
	buy_path: '',
	balance_path: '',
	buy_method: 'POST',
	auth_mode: 'query',
	auth_key_name: 'api_key',
	product_id_field: 'product_id',
	qty_field: 'quantity',
	items_field: '',
};

const ADAPTER_LABELS: Record<TResourceApiAdapter, { label: string; color: string }> = {
	cmsnt_shopclone: { label: 'CMSNT / ShopClone VN', color: 'primary' },
	taphoammo: { label: 'TaphoaMMO API', color: 'info' },
	generic_json: { label: 'Custom JSON (Proxy/Shop)', color: 'warning' },
	mock_sandbox: { label: 'Sandbox Test (Nội bộ)', color: 'secondary' },
};

interface IProps {
	providers: IResourceApiProvider[];
	onRefresh: () => Promise<void>;
}

export const AdminResourceProvidersTab: React.FC<IProps> = ({ providers, onRefresh }) => {
	const [modalOpen, setModalOpen] = useState(false);
	const [form, setForm] = useState<IProviderForm>(EMPTY_PROVIDER);
	const [saving, setSaving] = useState(false);
	const [syncingId, setSyncingId] = useState<number | null>(null);
	const [catalogModal, setCatalogModal] = useState<{
		providerName: string;
		rows: IRemoteCatalogRow[];
	} | null>(null);

	const openCreate = () => {
		setForm(EMPTY_PROVIDER);
		setModalOpen(true);
	};

	const openEdit = (p: IResourceApiProvider) => {
		const cfg = p.config || {};
		setForm({
			id: p.id,
			name: p.name,
			adapter_type: p.adapter_type || 'cmsnt_shopclone',
			api_url: p.api_url || '',
			api_key: '',
			username: p.username || '',
			currency: p.currency || 'VND',
			exchange_rate: Number(p.exchange_rate || 1),
			balance: Number(p.balance || 0),
			is_active: Boolean(p.is_active),
			products_path: String(cfg.products_path || ''),
			buy_path: String(cfg.buy_path || ''),
			balance_path: String(cfg.balance_path || ''),
			buy_method: cfg.buy_method === 'GET' ? 'GET' : 'POST',
			auth_mode: (cfg.auth_mode as any) || 'query',
			auth_key_name: String(cfg.auth_key_name || 'api_key'),
			product_id_field: String(cfg.product_id_field || 'product_id'),
			qty_field: String(cfg.qty_field || 'quantity'),
			items_field: String(cfg.items_field || ''),
		});
		setModalOpen(true);
	};

	const handleSave = async (e: React.FormEvent) => {
		e.preventDefault();
		setSaving(true);
		try {
			const payload = {
				name: form.name.trim(),
				adapter_type: form.adapter_type,
				api_url: form.api_url.trim(),
				api_key: form.api_key.trim() || undefined,
				username: form.username.trim(),
				currency: form.currency.trim().toUpperCase() || 'VND',
				exchange_rate: Number(form.exchange_rate || 1),
				balance:
					form.adapter_type === 'mock_sandbox' ? Number(form.balance || 0) : undefined,
				is_active: form.is_active,
				config: {
					products_path: form.products_path.trim(),
					buy_path: form.buy_path.trim(),
					balance_path: form.balance_path.trim(),
					buy_method: form.buy_method,
					auth_mode: form.auth_mode,
					auth_key_name: form.auth_key_name.trim() || 'api_key',
					product_id_field: form.product_id_field.trim() || 'product_id',
					qty_field: form.qty_field.trim() || 'quantity',
					items_field: form.items_field.trim(),
				},
			};
			if (form.id) {
				await apiRequest(`/api/admin/resources/providers/${form.id}`, {
					method: 'PUT',
					body: payload,
				});
				showNotification('Đã cập nhật nguồn API', form.name, 'success');
			} else {
				await apiRequest('/api/admin/resources/providers', {
					method: 'POST',
					body: payload,
				});
				showNotification('Đã thêm nguồn API mới', form.name, 'success');
			}
			setModalOpen(false);
			await onRefresh();
		} catch (err: any) {
			showNotification('Lỗi lưu nguồn API', err.message, 'danger');
		} finally {
			setSaving(false);
		}
	};

	const handleSync = async (p: IResourceApiProvider, openCatalog = false) => {
		setSyncingId(p.id);
		try {
			const res = await apiRequest<{
				message: string;
				remote_products?: IRemoteCatalogRow[];
			}>(`/api/admin/resources/providers/${p.id}/sync`, { method: 'POST' });
			showNotification('Đồng bộ nguồn API', res.message, 'success');
			if (openCatalog) {
				setCatalogModal({
					providerName: p.name,
					rows: res.remote_products || [],
				});
			}
			await onRefresh();
		} catch (err: any) {
			showNotification('Lỗi đồng bộ nguồn API', err.message, 'danger');
		} finally {
			setSyncingId(null);
		}
	};

	const handleDelete = async (p: IResourceApiProvider) => {
		if (
			!window.confirm(
				`Xóa nguồn API "${p.name}"? Các sản phẩm đang liên kết sẽ tự động ngắt API và giữ lại kho nhà.`,
			)
		) {
			return;
		}
		try {
			const res = await apiRequest<{ message: string }>(
				`/api/admin/resources/providers/${p.id}`,
				{ method: 'DELETE' },
			);
			showNotification('Đã xóa nguồn API', res.message, 'warning');
			await onRefresh();
		} catch (err: any) {
			showNotification('Lỗi xóa nguồn API', err.message, 'danger');
		}
	};

	return (
		<>
			<Card className='border-0 shadow-sm'>
				<CardHeader borderSize={1}>
					<CardLabel icon='SyncAlt' iconColor='info'>
						<CardTitle>
							Nguồn API Tài Nguyên ngoài ({providers.length}) - Ăn chênh lệch &amp;
							Kho Lai
						</CardTitle>
					</CardLabel>
					<Button size='sm' color='primary' icon='Add' onClick={openCreate}>
						Thêm nguồn API Tài Nguyên
					</Button>
				</CardHeader>
				<CardBody>
					<div className='alert alert-light border small mb-3'>
						<strong>Cách hoạt động Kho Lai (Hybrid):</strong> Gắn nguồn API vào từng sản
						phẩm tại tab <strong>Sản phẩm &amp; Tồn kho</strong> → Khi khách mua, hệ
						thống{' '}
						<strong className='text-success'>ưu tiên xuất kho bạn tự nhập trước</strong>
						, chỉ khi kho nhà hết hoặc không đủ số lượng mới tự động gọi API nguồn mua
						bù phần thiếu để ăn chênh lệch.{' '}
						<strong>Chỉ báo hết hàng khi CẢ kho nhà và API đều hết!</strong>
					</div>

					<div className='table-responsive'>
						<table className='table table-modern table-hover align-middle mb-0'>
							<thead>
								<tr>
									<th>Tên nguồn &amp; Chuẩn API</th>
									<th>URL &amp; API Key</th>
									<th>Số dư nguồn</th>
									<th>SP liên kết</th>
									<th>Trạng thái</th>
									<th className='text-end'>Thao tác</th>
								</tr>
							</thead>
							<tbody>
								{providers.length === 0 ? (
									<tr>
										<td
											colSpan={6}
											className='text-center py-5 text-muted small'>
											Chưa kết nối nguồn API tài nguyên nào. Bấm{' '}
											<strong>“Thêm nguồn API Tài Nguyên”</strong> để gắn
											ShopClone / CMSNT / TaphoaMMO / Proxy API (hoặc tạo
											nguồn Sandbox để test thử cơ chế Kho Lai).
										</td>
									</tr>
								) : (
									providers.map((p) => {
										const badge =
											ADAPTER_LABELS[p.adapter_type] ||
											ADAPTER_LABELS.generic_json;
										return (
											<tr key={p.id}>
												<td>
													<div className='fw-bold'>{p.name}</div>
													<span
														className={`badge bg-l10-${badge.color} text-${badge.color} mt-1`}>
														{badge.label}
													</span>
												</td>
												<td className='small'>
													<div
														className='text-truncate'
														style={{ maxWidth: 240 }}>
														<code>{p.api_url}</code>
													</div>
													<div className='text-muted mt-1'>
														Key:{' '}
														{p.has_key ? (
															<span className='text-success fw-semibold'>
																🔒 {p.api_key_preview}
															</span>
														) : (
															<span className='text-warning'>
																Chưa gắn key
															</span>
														)}
														{p.currency !== 'VND' && (
															<span className='ms-2'>
																• 1 {p.currency} ={' '}
																{formatVnd(p.exchange_rate)}
															</span>
														)}
													</div>
													{p.last_error && (
														<div className='text-danger small mt-1'>
															⚠ {p.last_error}
														</div>
													)}
												</td>
												<td>
													<div className='fw-bold text-primary'>
														{p.currency === 'VND'
															? formatVnd(p.balance)
															: `${formatNumber(p.balance)} ${
																	p.currency
															  }`}
													</div>
													{p.last_synced_at && (
														<div
															className='text-muted'
															style={{ fontSize: '0.72rem' }}>
															Sync: {formatDateTime(p.last_synced_at)}
														</div>
													)}
												</td>
												<td>
													<span className='badge bg-l10-info text-info px-2 py-1'>
														{p.linked_products || 0} sản phẩm
													</span>
												</td>
												<td>
													<span
														className={`badge ${
															p.is_active
																? 'bg-l10-success text-success'
																: 'bg-l10-secondary text-secondary'
														}`}>
														{p.is_active ? 'Đang bật' : 'Tạm tắt'}
													</span>
												</td>
												<td className='text-end'>
													<div className='d-flex justify-content-end gap-1 flex-wrap'>
														<Button
															size='sm'
															color='info'
															isLight
															icon='Sync'
															isDisable={syncingId === p.id}
															onClick={() => handleSync(p, true)}>
															{syncingId === p.id && (
																<Spinner isSmall inButton isGrow />
															)}
															Sync &amp; Xem kho
														</Button>
														<Button
															size='sm'
															color='primary'
															isLight
															icon='Edit'
															onClick={() => openEdit(p)}>
															Sửa
														</Button>
														<Button
															size='sm'
															color='danger'
															isLight
															icon='Delete'
															onClick={() => handleDelete(p)}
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

			{/* Add / Edit Resource API Provider Modal */}
			<Modal
				isOpen={modalOpen}
				setIsOpen={setModalOpen}
				size='lg'
				isCentered
				titleId='res-prov-modal'>
				<ModalHeader setIsOpen={setModalOpen}>
					<ModalTitle id='res-prov-modal'>
						{form.id
							? 'Cập nhật nguồn API Tài Nguyên'
							: 'Thêm nguồn API Tài Nguyên mới'}
					</ModalTitle>
				</ModalHeader>
				<form onSubmit={handleSave}>
					<ModalBody className='row g-3'>
						<div className='col-sm-6'>
							<label htmlFor='rprov-name' className='form-label small fw-bold'>
								Tên gợi nhớ (chỉ Admin thấy)
							</label>
							<Input
								id='rprov-name'
								placeholder='VD: ShopClone Giá Sỉ, ProxyVN API...'
								value={form.name}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setForm((f) => ({ ...f, name: e.target.value }))
								}
								required
							/>
						</div>
						<div className='col-sm-6'>
							<label htmlFor='rprov-adapter' className='form-label small fw-bold'>
								Chuẩn kết nối API
							</label>
							<select
								id='rprov-adapter'
								className='form-select'
								value={form.adapter_type}
								onChange={(e) =>
									setForm((f) => ({
										...f,
										adapter_type: e.target.value as TResourceApiAdapter,
									}))
								}>
								<option value='cmsnt_shopclone'>
									CMSNT / ShopClone VN (Via, Clone, Mail phổ biến)
								</option>
								<option value='taphoammo'>
									TaphoaMMO API (getStock / buyProducts)
								</option>
								<option value='generic_json'>
									Custom JSON REST API (ProxyVN, ZingProxy, Web tùy chỉnh)
								</option>
								<option value='mock_sandbox'>
									Sandbox Test Nội Bộ (Dùng test thử Kho Lai miễn phí)
								</option>
							</select>
						</div>

						{form.adapter_type !== 'mock_sandbox' ? (
							<>
								<div className='col-sm-8'>
									<label htmlFor='rprov-url' className='form-label small fw-bold'>
										Tên miền / Base URL API nguồn
									</label>
									<Input
										id='rprov-url'
										placeholder='https://domain-nguon-via.com'
										value={form.api_url}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setForm((f) => ({ ...f, api_url: e.target.value }))
										}
										required
									/>
								</div>
								<div className='col-sm-4'>
									<label
										htmlFor='rprov-user'
										className='form-label small fw-bold'>
										Username (nếu nguồn yêu cầu)
									</label>
									<Input
										id='rprov-user'
										placeholder='Tùy chọn'
										value={form.username}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setForm((f) => ({ ...f, username: e.target.value }))
										}
									/>
								</div>
								<div className='col-sm-6'>
									<label htmlFor='rprov-key' className='form-label small fw-bold'>
										API Key / UserToken{' '}
										{form.id ? '(để trống nếu giữ nguyên)' : ''}
									</label>
									<Input
										id='rprov-key'
										type='password'
										placeholder='Mã hóa AES-256-GCM an toàn trong DB'
										value={form.api_key}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setForm((f) => ({ ...f, api_key: e.target.value }))
										}
									/>
								</div>
							</>
						) : (
							<div className='col-sm-6'>
								<label htmlFor='rprov-bal' className='form-label small fw-bold'>
									Số dư giả lập Sandbox (VNĐ)
								</label>
								<Input
									id='rprov-bal'
									type='number'
									min={0}
									value={form.balance}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setForm((f) => ({ ...f, balance: Number(e.target.value) }))
									}
								/>
							</div>
						)}

						<div className='col-sm-3'>
							<label htmlFor='rprov-cur' className='form-label small fw-bold'>
								Tiền tệ nguồn
							</label>
							<select
								id='rprov-cur'
								className='form-select'
								value={form.currency}
								onChange={(e) =>
									setForm((f) => ({
										...f,
										currency: e.target.value,
										exchange_rate: e.target.value === 'USD' ? 25500 : 1,
									}))
								}>
								<option value='VND'>VND</option>
								<option value='USD'>USD</option>
							</select>
						</div>
						<div className='col-sm-3'>
							<label htmlFor='rprov-rate' className='form-label small fw-bold'>
								Tỷ giá → VNĐ
							</label>
							<Input
								id='rprov-rate'
								type='number'
								step={0.01}
								value={form.exchange_rate}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setForm((f) => ({
										...f,
										exchange_rate: Number(e.target.value),
									}))
								}
							/>
						</div>

						{form.adapter_type === 'generic_json' && (
							<div className='col-12'>
								<div className='p-3 rounded-3 border bg-light row g-2'>
									<div className='col-12 small fw-bold text-primary'>
										Cấu hình đường dẫn &amp; ánh xạ JSON (dành cho API tùy chỉnh
										/ Proxy)
									</div>
									<div className='col-sm-4'>
										<label htmlFor='cfg-prod' className='form-label small mb-1'>
											Path lấy danh sách SP
										</label>
										<Input
											id='cfg-prod'
											size='sm'
											placeholder='/api/products'
											value={form.products_path}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setForm((f) => ({
													...f,
													products_path: e.target.value,
												}))
											}
										/>
									</div>
									<div className='col-sm-4'>
										<label htmlFor='cfg-buy' className='form-label small mb-1'>
											Path mua hàng
										</label>
										<Input
											id='cfg-buy'
											size='sm'
											placeholder='/api/buy'
											value={form.buy_path}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setForm((f) => ({ ...f, buy_path: e.target.value }))
											}
										/>
									</div>
									<div className='col-sm-4'>
										<label htmlFor='cfg-auth' className='form-label small mb-1'>
											Kiểu gửi Key
										</label>
										<select
											id='cfg-auth'
											className='form-select form-select-sm'
											value={form.auth_mode}
											onChange={(e) =>
												setForm((f) => ({
													...f,
													auth_mode: e.target.value as any,
												}))
											}>
											<option value='query'>Query (?api_key=...)</option>
											<option value='body'>Body JSON</option>
											<option value='bearer'>Header Bearer</option>
											<option value='header'>Custom Header</option>
										</select>
									</div>
									<div className='col-sm-4'>
										<label htmlFor='cfg-id' className='form-label small mb-1'>
											Trường ID sản phẩm
										</label>
										<Input
											id='cfg-id'
											size='sm'
											value={form.product_id_field}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setForm((f) => ({
													...f,
													product_id_field: e.target.value,
												}))
											}
										/>
									</div>
									<div className='col-sm-4'>
										<label htmlFor='cfg-qty' className='form-label small mb-1'>
											Trường số lượng
										</label>
										<Input
											id='cfg-qty'
											size='sm'
											value={form.qty_field}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setForm((f) => ({
													...f,
													qty_field: e.target.value,
												}))
											}
										/>
									</div>
									<div className='col-sm-4'>
										<label
											htmlFor='cfg-items'
											className='form-label small mb-1'>
											Trường trả hàng (vd: data.items)
										</label>
										<Input
											id='cfg-items'
											size='sm'
											placeholder='Tự động nhận diện'
											value={form.items_field}
											onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
												setForm((f) => ({
													...f,
													items_field: e.target.value,
												}))
											}
										/>
									</div>
								</div>
							</div>
						)}

						<div className='col-12'>
							<div className='form-check form-switch'>
								<input
									id='rprov-active'
									type='checkbox'
									className='form-check-input'
									checked={form.is_active}
									onChange={(e) =>
										setForm((f) => ({ ...f, is_active: e.target.checked }))
									}
								/>
								<label
									htmlFor='rprov-active'
									className='form-check-label small fw-semibold'>
									Kích hoạt nguồn API này (cho phép tính tồn kho &amp; tự mua bù
									khi kho nhà hết)
								</label>
							</div>
						</div>
					</ModalBody>
					<ModalFooter>
						<Button color='light' onClick={() => setModalOpen(false)}>
							Đóng
						</Button>
						<Button type='submit' color='primary' isDisable={saving}>
							{saving && <Spinner isSmall inButton isGrow />}
							Lưu nguồn API
						</Button>
					</ModalFooter>
				</form>
			</Modal>

			{/* Remote Catalog Preview Modal */}
			<Modal
				isOpen={Boolean(catalogModal)}
				setIsOpen={(open) => !open && setCatalogModal(null)}
				size='lg'
				isCentered
				titleId='remote-cat-modal'>
				<ModalHeader setIsOpen={() => setCatalogModal(null)}>
					<ModalTitle id='remote-cat-modal'>
						Danh sách hàng từ nguồn: {catalogModal?.providerName} (
						{catalogModal?.rows.length || 0} SP)
					</ModalTitle>
				</ModalHeader>
				<ModalBody>
					{!catalogModal || catalogModal.rows.length === 0 ? (
						<div className='text-center py-4 text-muted small'>
							Không tìm thấy sản phẩm nào từ API nguồn này (hoặc chuẩn TaphoaMMO cần
							gắn Kiosk Token trực tiếp vào từng sản phẩm trước khi đồng bộ).
						</div>
					) : (
						<div
							className='table-responsive s88-slim-scroll'
							style={{ maxHeight: 420 }}>
							<table className='table table-modern table-sm align-middle mb-0 s88-sticky-table'>
								<thead>
									<tr>
										<th>ID nguồn</th>
										<th>Tên sản phẩm</th>
										<th>Giá gốc (VNĐ)</th>
										<th>Tồn kho API</th>
										<th className='text-end'>Copy ID</th>
									</tr>
								</thead>
								<tbody>
									{catalogModal.rows.map((r) => (
										<tr key={r.remote_id}>
											<td>
												<code>{r.remote_id}</code>
											</td>
											<td className='small fw-semibold'>
												{r.name}
												{r.category && (
													<div className='text-muted fw-normal'>
														{r.category}
													</div>
												)}
											</td>
											<td className='small fw-bold text-primary'>
												{formatVnd(r.price_vnd)}
											</td>
											<td>
												<span
													className={`badge ${
														r.stock > 0
															? 'bg-l10-success text-success'
															: 'bg-l10-danger text-danger'
													}`}>
													{formatNumber(r.stock)}
												</span>
											</td>
											<td className='text-end'>
												<Button
													size='sm'
													color='light'
													icon='ContentCopy'
													onClick={async () => {
														await copyTextToClipboard(r.remote_id);
														showNotification(
															'Đã copy ID nguồn',
															`Dán "${r.remote_id}" vào ô ID sản phẩm API khi sửa sản phẩm!`,
															'info',
														);
													}}>
													Copy
												</Button>
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					)}
				</ModalBody>
				<ModalFooter>
					<Button color='light' onClick={() => setCatalogModal(null)}>
						Đóng
					</Button>
				</ModalFooter>
			</Modal>
		</>
	);
};

export default AdminResourceProvidersTab;
