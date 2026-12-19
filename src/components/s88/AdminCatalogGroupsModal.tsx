import React, { useCallback, useContext, useEffect, useState } from 'react';
import Modal, { ModalBody, ModalFooter, ModalHeader, ModalTitle } from '../bootstrap/Modal';
import Button from '../bootstrap/Button';
import Icon from '../icon/Icon';
import Input from '../bootstrap/forms/Input';
import Spinner from '../bootstrap/Spinner';
import showNotification from '../extras/showNotification';
import SiteConfigContext from '../../contexts/siteConfigContext';
import { apiRequest, ICatalogGroup } from '../../services/api';

interface IAdminCatalogGroupsModalProps {
	isOpen: boolean;
	setIsOpen: (open: boolean) => void;
	scope: 'smm' | 'resource';
	onChanged?: () => void;
}

const ICON_PRESETS: { value: string; label: string }[] = [
	{ value: 'Campaign', label: 'Marketing / Loa' },
	{ value: 'VpnLock', label: 'Proxy / VPN / Mạng' },
	{ value: 'WorkspacePremium', label: 'Premium / VIP / AI' },
	{ value: 'Key', label: 'Key Bản quyền / Phần mềm' },
	{ value: 'Public', label: 'Mạng xã hội / Toàn cầu' },
	{ value: 'Storefront', label: 'Cửa hàng / TMĐT' },
	{ value: 'SmartDisplay', label: 'Video / Giải trí / Phim' },
	{ value: 'SportsEsports', label: 'Game / Nạp thẻ' },
	{ value: 'Chat', label: 'Nhắn tin / Zalo / Chat' },
	{ value: 'LocationOn', label: 'Bản đồ / Google Maps' },
	{ value: 'Security', label: 'Bảo mật / Tài khoản' },
	{ value: 'Category', label: 'Danh mục chung' },
];

const COLOR_PRESETS: { value: string; label: string; hex: string }[] = [
	{ value: 'primary', label: 'Xanh S88 Teal', hex: '#0e7490' },
	{ value: 'info', label: 'Xanh Dương', hex: '#0284c7' },
	{ value: 'success', label: 'Xanh Lá', hex: '#059669' },
	{ value: 'warning', label: 'Vàng Gold', hex: '#d97706' },
	{ value: 'danger', label: 'Đỏ Crimson', hex: '#d92d20' },
	{ value: 'dark', label: 'Đen Obsidian', hex: '#0f172a' },
	{ value: 'secondary', label: 'Xám Slate', hex: '#475569' },
];

export const AdminCatalogGroupsModal: React.FC<IAdminCatalogGroupsModalProps> = ({
	isOpen,
	setIsOpen,
	scope,
	onChanged,
}) => {
	const { refreshSiteConfig } = useContext(SiteConfigContext);
	const [groups, setGroups] = useState<ICatalogGroup[]>([]);
	const [loading, setLoading] = useState<boolean>(false);
	const [saving, setSaving] = useState<boolean>(false);

	// New group form
	const [name, setName] = useState<string>('');
	const [slug, setSlug] = useState<string>('');
	const [icon, setIcon] = useState<string>(scope === 'smm' ? 'Public' : 'Category');
	const [color, setColor] = useState<string>('primary');
	const [description, setDescription] = useState<string>('');
	const [sortOrder, setSortOrder] = useState<number>(20);

	const loadGroups = useCallback(async () => {
		setLoading(true);
		try {
			const res = await apiRequest<{ groups: ICatalogGroup[] }>(
				`/api/admin/catalog-groups?scope=${scope}`,
			);
			setGroups(res.groups || []);
		} catch (err: any) {
			showNotification('Lỗi tải danh sách nhóm', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, [scope]);

	useEffect(() => {
		if (isOpen) {
			loadGroups();
		}
	}, [isOpen, loadGroups]);

	const handleAdd = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!name.trim()) return;
		setSaving(true);
		try {
			const colMeta = COLOR_PRESETS.find((c) => c.value === color) || COLOR_PRESETS[0];
			const res = await apiRequest<{ message: string }>('/api/admin/catalog-groups', {
				method: 'POST',
				body: {
					scope,
					name: name.trim(),
					slug: slug.trim() || undefined,
					icon,
					color,
					accent_hex: colMeta.hex,
					description: description.trim(),
					sort_order: sortOrder,
				},
			});
			showNotification('Đã thêm thành công', res.message, 'success');
			setName('');
			setSlug('');
			setDescription('');
			await loadGroups();
			await refreshSiteConfig();
			if (onChanged) onChanged();
		} catch (err: any) {
			showNotification('Lỗi thêm nhóm mới', err.message, 'danger');
		} finally {
			setSaving(false);
		}
	};

	const handleToggleActive = async (g: ICatalogGroup) => {
		try {
			await apiRequest(`/api/admin/catalog-groups/${g.id}`, {
				method: 'PUT',
				body: { is_active: !g.is_active },
			});
			await loadGroups();
			await refreshSiteConfig();
			if (onChanged) onChanged();
		} catch (err: any) {
			showNotification('Lỗi cập nhật', err.message, 'danger');
		}
	};

	const handleDelete = async (g: ICatalogGroup) => {
		try {
			const res = await apiRequest<{ message: string }>(`/api/admin/catalog-groups/${g.id}`, {
				method: 'DELETE',
			});
			showNotification('Cập nhật nhóm', res.message, 'info');
			await loadGroups();
			await refreshSiteConfig();
			if (onChanged) onChanged();
		} catch (err: any) {
			showNotification('Lỗi xóa nhóm', err.message, 'danger');
		}
	};

	const title =
		scope === 'smm'
			? 'Quản lý Nền tảng Mạng Xã Hội (100% động — không fix cứng)'
			: 'Quản lý Nhóm ngành Cửa hàng Số (Proxy, Netflix, Marketing, Key...)';

	return (
		<Modal
			isOpen={isOpen}
			setIsOpen={setIsOpen}
			size='lg'
			isCentered
			titleId='catalog-grp-modal'>
			<ModalHeader setIsOpen={setIsOpen}>
				<ModalTitle id='catalog-grp-modal'>{title}</ModalTitle>
			</ModalHeader>
			<ModalBody>
				<form onSubmit={handleAdd} className='p-3 rounded-3 bg-light border mb-3'>
					<div className='fw-bold small mb-2 d-flex align-items-center gap-1'>
						<Icon icon='AddCircle' size='sm' color='primary' />
						{scope === 'smm'
							? 'Thêm nền tảng MXH mới (VD: Zalo, Google Maps, Lazada, Kick...)'
							: 'Thêm nhóm ngành sản phẩm số mới (VD: Proxy & VPN, Tài khoản AI, Key Game...)'}
					</div>
					<div className='row g-2'>
						<div className='col-sm-5'>
							<label htmlFor='cg-name' className='form-label small fw-bold mb-1'>
								Tên hiển thị
							</label>
							<Input
								id='cg-name'
								size='sm'
								placeholder={
									scope === 'smm'
										? 'VD: Zalo / Google Maps'
										: 'VD: Tài khoản AI & Học tập'
								}
								value={name}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setName(e.target.value)
								}
								required
							/>
						</div>
						<div className='col-sm-3'>
							<label htmlFor='cg-slug' className='form-label small fw-bold mb-1'>
								Mã slug (tự tạo)
							</label>
							<Input
								id='cg-slug'
								size='sm'
								placeholder='vd: zalo'
								value={slug}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setSlug(e.target.value)
								}
							/>
						</div>
						<div className='col-sm-2'>
							<label htmlFor='cg-icon' className='form-label small fw-bold mb-1'>
								Icon
							</label>
							<select
								id='cg-icon'
								className='form-select form-select-sm'
								value={icon}
								onChange={(e) => setIcon(e.target.value)}>
								{ICON_PRESETS.map((it) => (
									<option key={it.value} value={it.value}>
										{it.label}
									</option>
								))}
							</select>
						</div>
						<div className='col-sm-2'>
							<label htmlFor='cg-color' className='form-label small fw-bold mb-1'>
								Màu
							</label>
							<select
								id='cg-color'
								className='form-select form-select-sm'
								value={color}
								onChange={(e) => setColor(e.target.value)}>
								{COLOR_PRESETS.map((c) => (
									<option key={c.value} value={c.value}>
										{c.label}
									</option>
								))}
							</select>
						</div>
						<div className='col-sm-8'>
							<label htmlFor='cg-desc' className='form-label small fw-bold mb-1'>
								Mô tả ngắn (tùy chọn)
							</label>
							<Input
								id='cg-desc'
								size='sm'
								placeholder='VD: Netflix 4K, ChatGPT Plus, Canva Pro, YouTube Premium...'
								value={description}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setDescription(e.target.value)
								}
							/>
						</div>
						<div className='col-sm-2'>
							<label htmlFor='cg-sort' className='form-label small fw-bold mb-1'>
								Thứ tự
							</label>
							<Input
								id='cg-sort'
								size='sm'
								type='number'
								value={sortOrder}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setSortOrder(Number(e.target.value))
								}
							/>
						</div>
						<div className='col-sm-2 d-flex align-items-end'>
							<Button
								type='submit'
								size='sm'
								color='primary'
								icon='Add'
								className='w-100 fw-bold'
								isDisable={saving}>
								{saving ? <Spinner isSmall inButton isGrow /> : 'Thêm'}
							</Button>
						</div>
					</div>
				</form>

				{loading ? (
					<div className='text-center py-4'>
						<Spinner color='primary' />
					</div>
				) : (
					<div className='table-responsive' style={{ maxHeight: 340, overflowY: 'auto' }}>
						<table className='table table-modern table-sm align-middle mb-0'>
							<thead>
								<tr>
									<th>Thứ tự</th>
									<th>Tên &amp; Mã</th>
									<th>Mô tả</th>
									<th>Trạng thái</th>
									<th className='text-end'>Thao tác</th>
								</tr>
							</thead>
							<tbody>
								{groups.map((g) => (
									<tr key={g.id}>
										<td className='small text-muted'>#{g.sort_order}</td>
										<td>
											<div className='fw-bold d-flex align-items-center gap-2'>
												<Icon
													icon={(g.icon || 'Category') as any}
													size='sm'
													color={(g.color || 'primary') as any}
												/>
												<span>{g.name}</span>
											</div>
											<code className='small text-muted'>{g.slug}</code>
										</td>
										<td className='small text-muted'>{g.description || '—'}</td>
										<td>
											<Button
												size='sm'
												color={g.is_active ? 'success' : 'secondary'}
												isLight
												onClick={() => handleToggleActive(g)}>
												{g.is_active ? 'Đang bật' : 'Tạm ẩn'}
											</Button>
										</td>
										<td className='text-end'>
											<Button
												size='sm'
												color='danger'
												isLight
												icon='Delete'
												onClick={() => handleDelete(g)}
											/>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}
				<div className='small text-muted mt-2'>
					* Các nhóm chưa có sản phẩm/dịch vụ nào đang bật sẽ <strong>tự động ẩn</strong>{' '}
					bên giao diện khách hàng để giữ web luôn gọn gàng.
				</div>
			</ModalBody>
			<ModalFooter>
				<Button color='light' onClick={() => setIsOpen(false)}>
					Đóng
				</Button>
			</ModalFooter>
		</Modal>
	);
};

export default AdminCatalogGroupsModal;
