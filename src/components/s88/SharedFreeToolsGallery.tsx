import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import classNames from 'classnames';
import Card, { CardBody } from '../bootstrap/Card';
import Button from '../bootstrap/Button';
import Icon from '../icon/Icon';
import Input from '../bootstrap/forms/Input';
import Spinner from '../bootstrap/Spinner';
import Modal, { ModalBody, ModalFooter, ModalHeader, ModalTitle } from '../bootstrap/Modal';
import showNotification from '../extras/showNotification';
import AuthContext from '../../contexts/authContext';
import { apiRequest, formatNumber, ISharedFreeTool } from '../../services/api';

const TOOL_CATEGORIES = [
	'Tool & Extension',
	'Template & Sheet',
	'Tài liệu & Kịch bản',
	'Script / Utility',
];

const TOOL_ICON_OPTIONS = [
	{ value: 'Extension', label: 'Extension / Tiện ích' },
	{ value: 'TableChart', label: 'Bảng tính / Sheet' },
	{ value: 'Description', label: 'Tài liệu / Kịch bản' },
	{ value: 'Code', label: 'Script / Mã nguồn' },
	{ value: 'Brush', label: 'Thiết kế / Canva' },
	{ value: 'MenuBook', label: 'Cẩm nang / Hướng dẫn' },
	{ value: 'Bolt', label: 'Tự động hóa / Nhanh' },
	{ value: 'Download', label: 'Tệp tải về' },
];

interface ISharedToolForm {
	id?: number;
	title: string;
	category: string;
	version: string;
	platform: string;
	description: string;
	download_url: string;
	guide_note: string;
	badge: string;
	icon: string;
	is_featured: boolean;
	is_active: boolean;
	sort_order: number;
}

const EMPTY_FORM: ISharedToolForm = {
	title: '',
	category: 'Tool & Extension',
	version: 'v1.0',
	platform: 'Chrome / Web',
	description: '',
	download_url: '',
	guide_note: '',
	badge: 'Miễn phí',
	icon: 'Extension',
	is_featured: false,
	is_active: true,
	sort_order: 0,
};

const getCategoryTone = (cat: string): string => {
	const k = cat.toLowerCase();
	if (k.includes('extension') || k.includes('tool')) return 'is-crimson';
	if (k.includes('sheet') || k.includes('template')) return 'is-emerald';
	if (k.includes('script') || k.includes('utility')) return 'is-cyan';
	return 'is-amber';
};

const SharedFreeToolsGallery: React.FC<{ onCountChange?: (count: number) => void }> = ({
	onCountChange,
}) => {
	const { isAdmin } = useContext(AuthContext);
	const [tools, setTools] = useState<ISharedFreeTool[]>([]);
	const [loading, setLoading] = useState<boolean>(true);
	const [selectedCat, setSelectedCat] = useState<string>('all');
	const [search, setSearch] = useState<string>('');

	// Guide / Preview Modal
	const [guideTool, setGuideTool] = useState<ISharedFreeTool | null>(null);

	// Admin Add/Edit Modal
	const [editModalOpen, setEditModalOpen] = useState<boolean>(false);
	const [form, setForm] = useState<ISharedToolForm>(EMPTY_FORM);
	const [saving, setSaving] = useState<boolean>(false);

	const loadTools = useCallback(async () => {
		setLoading(true);
		try {
			const res = await apiRequest<{ tools: ISharedFreeTool[] }>(
				`/api/growth/shared-tools${isAdmin ? '?include_inactive=1' : ''}`,
			);
			const list = res.tools || [];
			setTools(list);
			if (onCountChange) {
				onCountChange(list.filter((t) => Boolean(t.is_active)).length);
			}
		} catch (err: any) {
			showNotification('Không tải được kho chia sẻ', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, [isAdmin, onCountChange]);

	useEffect(() => {
		loadTools();
	}, [loadTools]);

	const categories = useMemo(() => {
		const map = new Map<string, number>();
		tools.forEach((t) => {
			map.set(t.category, (map.get(t.category) || 0) + 1);
		});
		return Array.from(map.entries()).map(([cat, count]) => ({ cat, count }));
	}, [tools]);

	const filtered = useMemo(() => {
		const q = search.trim().toLowerCase();
		return tools.filter((t) => {
			if (selectedCat !== 'all' && t.category !== selectedCat) return false;
			if (
				q &&
				!t.title.toLowerCase().includes(q) &&
				!t.description.toLowerCase().includes(q) &&
				!t.platform.toLowerCase().includes(q) &&
				!t.category.toLowerCase().includes(q)
			) {
				return false;
			}
			return true;
		});
	}, [tools, selectedCat, search]);

	const handleDownload = async (tool: ISharedFreeTool) => {
		try {
			const res = await apiRequest<{ tool: ISharedFreeTool }>(
				`/api/growth/shared-tools/${tool.id}/download`,
				{ method: 'POST' },
			);
			if (res.tool) {
				setTools((prev) => prev.map((x) => (x.id === tool.id ? res.tool : x)));
			}
		} catch {
			// non-blocking counter update
		}
		window.open(tool.download_url, '_blank', 'noopener,noreferrer');
	};

	const openCreate = () => {
		setForm(EMPTY_FORM);
		setEditModalOpen(true);
	};

	const openEdit = (tool: ISharedFreeTool) => {
		setForm({
			id: tool.id,
			title: tool.title,
			category: tool.category,
			version: tool.version || 'v1.0',
			platform: tool.platform || 'Chrome / Web',
			description: tool.description || '',
			download_url: tool.download_url || '',
			guide_note: tool.guide_note || '',
			badge: tool.badge || 'Miễn phí',
			icon: tool.icon || 'Extension',
			is_featured: Boolean(tool.is_featured),
			is_active: Boolean(tool.is_active),
			sort_order: Number(tool.sort_order || 0),
		});
		setEditModalOpen(true);
	};

	const handleSaveTool = async (e: React.FormEvent) => {
		e.preventDefault();
		setSaving(true);
		try {
			if (form.id) {
				await apiRequest(`/api/growth/shared-tools/${form.id}`, {
					method: 'PUT',
					body: form,
				});
				showNotification('Đã cập nhật công cụ', form.title, 'success');
			} else {
				await apiRequest('/api/growth/shared-tools', {
					method: 'POST',
					body: form,
				});
				showNotification('Đã đăng công cụ miễn phí mới', form.title, 'success');
			}
			setEditModalOpen(false);
			await loadTools();
		} catch (err: any) {
			showNotification('Lưu thất bại', err.message, 'danger');
		} finally {
			setSaving(false);
		}
	};

	const handleDeleteTool = async (tool: ISharedFreeTool) => {
		if (!window.confirm(`Xóa "${tool.title}" khỏi Kho Chia Sẻ Tool Miễn Phí?`)) return;
		try {
			await apiRequest(`/api/growth/shared-tools/${tool.id}`, { method: 'DELETE' });
			showNotification('Đã xóa công cụ', tool.title, 'info');
			await loadTools();
		} catch (err: any) {
			showNotification('Xóa thất bại', err.message, 'danger');
		}
	};

	return (
		<div>
			{/* Compact Filter & Admin Action Bar */}
			<Card className='border-0 shadow-sm mb-4'>
				<CardBody className='py-3'>
					<div className='row g-3 align-items-center'>
						<div className='col-lg-7 s88-scroll-x'>
							<Button
								size='sm'
								color={selectedCat === 'all' ? 'dark' : 'light'}
								className={classNames('rounded-pill px-3', {
									border: selectedCat !== 'all',
									'text-white': selectedCat === 'all',
								})}
								onClick={() => setSelectedCat('all')}>
								Tất cả ({tools.length})
							</Button>
							{categories.map((c) => (
								<Button
									key={c.cat}
									size='sm'
									color={selectedCat === c.cat ? 'dark' : 'light'}
									className={classNames('rounded-pill px-3', {
										border: selectedCat !== c.cat,
										'text-white': selectedCat === c.cat,
									})}
									onClick={() => setSelectedCat(c.cat)}>
									{c.cat} ({c.count})
								</Button>
							))}
						</div>
						<div className='col-lg-5 d-flex align-items-center gap-2'>
							<Input
								placeholder='Tìm extension, kịch bản, sheet, script...'
								value={search}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setSearch(e.target.value)
								}
							/>
							{isAdmin && (
								<Button
									color='primary'
									icon='Add'
									className='flex-shrink-0 fw-semibold'
									onClick={openCreate}>
									Đăng Tool
								</Button>
							)}
						</div>
					</div>
				</CardBody>
			</Card>

			{loading ? (
				<div className='text-center py-5'>
					<Spinner color='primary' />
				</div>
			) : filtered.length === 0 ? (
				<Card className='border-0 shadow-sm'>
					<CardBody className='text-center py-5 text-muted'>
						Chưa có công cụ chia sẻ nào khớp từ khóa tìm kiếm.
					</CardBody>
				</Card>
			) : (
				<div className='row g-4'>
					{filtered.map((tool) => {
						const tone = getCategoryTone(tool.category);
						const inactive = !tool.is_active;
						return (
							<div className='col-md-6 col-xl-4' key={tool.id}>
								<div
									className={classNames('s88-shared-tool-card h-100', {
										'is-featured': Boolean(tool.is_featured),
										'opacity-50': inactive,
									})}>
									<div className='d-flex align-items-start justify-content-between gap-2 mb-3'>
										<div className='d-flex align-items-center gap-3 min-w-0'>
											<span className={`s88-shared-tool-ico ${tone}`}>
												<Icon icon={(tool.icon || 'Extension') as any} />
											</span>
											<div className='min-w-0'>
												<div className='d-flex align-items-center gap-1 flex-wrap'>
													<span className='s88-shared-cat'>
														{tool.category}
													</span>
													<span className='s88-shared-ver s88-num'>
														{tool.version}
													</span>
												</div>
												<div
													className='text-muted mt-1'
													style={{ fontSize: '0.73rem' }}>
													{tool.platform}
												</div>
											</div>
										</div>
										<div className='d-flex align-items-center gap-1 flex-shrink-0'>
											{tool.badge && (
												<span className='s88-shared-badge'>
													{tool.badge}
												</span>
											)}
											{inactive && (
												<span className='badge bg-secondary'>Đã ẩn</span>
											)}
										</div>
									</div>

									<h6 className='fw-bold mb-2 s88-shared-title'>{tool.title}</h6>
									<p className='small text-muted mb-3 s88-line-clamp-2'>
										{tool.description}
									</p>

									<div className='s88-shared-foot mt-auto'>
										<div className='d-flex align-items-center justify-content-between gap-2 mb-2'>
											<span className='small text-muted d-inline-flex align-items-center gap-1 s88-num'>
												<Icon icon='Download' size='sm' />
												<span>
													{formatNumber(tool.downloads_count)} lượt tải
												</span>
											</span>
											{tool.guide_note && (
												<button
													type='button'
													className='btn btn-link btn-sm p-0 text-decoration-none fw-semibold'
													onClick={() => setGuideTool(tool)}>
													Hướng dẫn
												</button>
											)}
										</div>
										<div className='d-flex align-items-center gap-2'>
											<Button
												color='primary'
												isLight={!tool.is_featured}
												icon='OpenInNew'
												size='sm'
												className='rounded-pill flex-grow-1 fw-semibold'
												onClick={() => handleDownload(tool)}>
												Tải / Mở Miễn Phí
											</Button>
											{isAdmin && (
												<>
													<Button
														size='sm'
														color='light'
														icon='Edit'
														className='border'
														title='Sửa'
														onClick={() => openEdit(tool)}
													/>
													<Button
														size='sm'
														color='danger'
														isLight
														icon='Delete'
														title='Xóa'
														onClick={() => handleDeleteTool(tool)}
													/>
												</>
											)}
										</div>
									</div>
								</div>
							</div>
						);
					})}
				</div>
			)}

			{/* Quick Usage Guide Modal */}
			<Modal
				isOpen={Boolean(guideTool)}
				setIsOpen={(open) => {
					if (!open) setGuideTool(null);
				}}
				isCentered
				titleId='guide-tool-modal'>
				<ModalHeader setIsOpen={() => setGuideTool(null)}>
					<ModalTitle id='guide-tool-modal'>
						{guideTool?.title || 'Hướng dẫn sử dụng'}
					</ModalTitle>
				</ModalHeader>
				<ModalBody>
					{guideTool && (
						<>
							<div className='small text-muted mb-3'>{guideTool.description}</div>
							<div className='p-3 rounded-3 bg-light border small'>
								<div className='fw-bold mb-1'>Ghi chú &amp; Cách dùng:</div>
								<div style={{ whiteSpace: 'pre-line' }}>{guideTool.guide_note}</div>
							</div>
						</>
					)}
				</ModalBody>
				<ModalFooter>
					<Button color='light' onClick={() => setGuideTool(null)}>
						Đóng
					</Button>
					{guideTool && (
						<Button
							color='primary'
							icon='OpenInNew'
							onClick={() => {
								const t = guideTool;
								setGuideTool(null);
								handleDownload(t);
							}}>
							Tải / Mở ngay
						</Button>
					)}
				</ModalFooter>
			</Modal>

			{/* Admin Add / Edit Shared Free Tool Modal */}
			{isAdmin && (
				<Modal
					isOpen={editModalOpen}
					setIsOpen={setEditModalOpen}
					size='lg'
					isCentered
					titleId='admin-shared-tool-modal'>
					<ModalHeader setIsOpen={setEditModalOpen}>
						<ModalTitle id='admin-shared-tool-modal'>
							{form.id
								? 'Chỉnh sửa Tool MMO chia sẻ'
								: 'Đăng chia sẻ Tool / Tài liệu MMO miễn phí'}
						</ModalTitle>
					</ModalHeader>
					<form onSubmit={handleSaveTool}>
						<ModalBody>
							<div className='row g-3'>
								<div className='col-md-8'>
									<label htmlFor='st-title' className='form-label small fw-bold'>
										Tên công cụ / tài liệu
									</label>
									<Input
										id='st-title'
										value={form.title}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setForm({ ...form, title: e.target.value })
										}
										placeholder='VD: Extension Lấy Cookie & 2FA Nhanh'
										required
									/>
								</div>
								<div className='col-md-4'>
									<label htmlFor='st-ver' className='form-label small fw-bold'>
										Phiên bản
									</label>
									<Input
										id='st-ver'
										value={form.version}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setForm({ ...form, version: e.target.value })
										}
										placeholder='v1.0 / v2027'
									/>
								</div>
								<div className='col-md-4'>
									<label htmlFor='st-cat' className='form-label small fw-bold'>
										Phân loại
									</label>
									<select
										id='st-cat'
										className='form-select'
										value={form.category}
										onChange={(e) =>
											setForm({ ...form, category: e.target.value })
										}>
										{TOOL_CATEGORIES.map((c) => (
											<option key={c} value={c}>
												{c}
											</option>
										))}
									</select>
								</div>
								<div className='col-md-4'>
									<label htmlFor='st-plat' className='form-label small fw-bold'>
										Nền tảng hỗ trợ
									</label>
									<Input
										id='st-plat'
										value={form.platform}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setForm({ ...form, platform: e.target.value })
										}
										placeholder='Chrome / Windows / Google Sheet'
									/>
								</div>
								<div className='col-md-4'>
									<label htmlFor='st-icon' className='form-label small fw-bold'>
										Biểu tượng
									</label>
									<select
										id='st-icon'
										className='form-select'
										value={form.icon}
										onChange={(e) => setForm({ ...form, icon: e.target.value })}>
										{TOOL_ICON_OPTIONS.map((o) => (
											<option key={o.value} value={o.value}>
												{o.label}
											</option>
										))}
									</select>
								</div>
								<div className='col-md-8'>
									<label htmlFor='st-url' className='form-label small fw-bold'>
										Link tải về / Drive / GitHub / Web Store
									</label>
									<Input
										id='st-url'
										type='url'
										value={form.download_url}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setForm({ ...form, download_url: e.target.value })
										}
										placeholder='https://drive.google.com/...'
										required
									/>
								</div>
								<div className='col-md-4'>
									<label htmlFor='st-badge' className='form-label small fw-bold'>
										Nhãn nổi bật
									</label>
									<Input
										id='st-badge'
										value={form.badge}
										onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
											setForm({ ...form, badge: e.target.value })
										}
										placeholder='Miễn phí / Mới / Nổi bật'
									/>
								</div>
								<div className='col-12'>
									<label htmlFor='st-desc' className='form-label small fw-bold'>
										Mô tả ngắn gọn
									</label>
									<textarea
										id='st-desc'
										className='form-control'
										rows={2}
										value={form.description}
										onChange={(e) =>
											setForm({ ...form, description: e.target.value })
										}
										placeholder='Nêu rõ công dụng chính của công cụ hoặc tài liệu...'
									/>
								</div>
								<div className='col-12'>
									<label htmlFor='st-guide' className='form-label small fw-bold'>
										Hướng dẫn cài đặt / sử dụng nhanh
									</label>
									<textarea
										id='st-guide'
										className='form-control'
										rows={2}
										value={form.guide_note}
										onChange={(e) =>
											setForm({ ...form, guide_note: e.target.value })
										}
										placeholder='Các bước ngắn gọn để thành viên dùng ngay...'
									/>
								</div>
								<div className='col-12 d-flex flex-wrap gap-4'>
									<label className='form-check d-inline-flex align-items-center gap-2 mb-0'>
										<input
											type='checkbox'
											className='form-check-input'
											checked={form.is_featured}
											onChange={(e) =>
												setForm({ ...form, is_featured: e.target.checked })
											}
										/>
										<span className='small fw-semibold'>Ghim nổi bật đầu trang</span>
									</label>
									<label className='form-check d-inline-flex align-items-center gap-2 mb-0'>
										<input
											type='checkbox'
											className='form-check-input'
											checked={form.is_active}
											onChange={(e) =>
												setForm({ ...form, is_active: e.target.checked })
											}
										/>
										<span className='small fw-semibold'>Hiển thị công khai</span>
									</label>
								</div>
							</div>
						</ModalBody>
						<ModalFooter>
							<Button
								type='button'
								color='light'
								onClick={() => setEditModalOpen(false)}>
								Hủy
							</Button>
							<Button type='submit' color='primary' icon='Save' isDisable={saving}>
								{saving ? 'Đang lưu...' : form.id ? 'Lưu thay đổi' : 'Đăng chia sẻ'}
							</Button>
						</ModalFooter>
					</form>
				</Modal>
			)}
		</div>
	);
};

export default SharedFreeToolsGallery;
