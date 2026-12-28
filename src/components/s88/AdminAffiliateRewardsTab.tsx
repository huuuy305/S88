import React, { useCallback, useEffect, useState } from 'react';
import Card, { CardBody, CardHeader, CardLabel, CardSubTitle, CardTitle } from '../bootstrap/Card';
import Button from '../bootstrap/Button';
import Icon from '../icon/Icon';
import Input from '../bootstrap/forms/Input';
import Spinner from '../bootstrap/Spinner';
import Modal, { ModalBody, ModalFooter, ModalHeader, ModalTitle } from '../bootstrap/Modal';
import showNotification from '../extras/showNotification';
import {
	apiRequest,
	formatDateTime,
	formatNumber,
	formatVnd,
	IAffiliateWithdrawal,
	IRewardGift,
	IRewardRedemption,
} from '../../services/api';

interface IAdminRewardConfig {
	withdraw_enabled: boolean;
	withdraw_min: number;
	withdraw_fee_percent: number;
	withdraw_min_f1: number;
	wallet_transfer_min: number;
	wallet_bonus_percent: number;
	rewards_enabled: boolean;
	quest_title: string;
	quest_subtitle: string;
	quest_end_date: string;
	vnd_per_point: number;
}

const compressGiftImage = (file: File): Promise<string> =>
	new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onerror = () => reject(new Error('Không thể đọc file ảnh.'));
		reader.onload = () => {
			const img = new Image();
			img.onerror = () => reject(new Error('File ảnh không hợp lệ.'));
			img.onload = () => {
				const maxW = 720;
				const scale = Math.min(1, maxW / img.width);
				const canvas = document.createElement('canvas');
				canvas.width = Math.round(img.width * scale);
				canvas.height = Math.round(img.height * scale);
				const ctx = canvas.getContext('2d');
				if (!ctx) {
					reject(new Error('Trình duyệt không hỗ trợ xử lý ảnh.'));
					return;
				}
				ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
				resolve(canvas.toDataURL('image/jpeg', 0.84));
			};
			img.src = String(reader.result || '');
		};
		reader.readAsDataURL(file);
	});

const AdminAffiliateRewardsTab: React.FC = () => {
	const publicBase = process.env.PUBLIC_URL || '';
	const [loading, setLoading] = useState(true);
	const [savingCfg, setSavingCfg] = useState(false);
	const [config, setConfig] = useState<IAdminRewardConfig | null>(null);
	const [withdrawals, setWithdrawals] = useState<IAffiliateWithdrawal[]>([]);
	const [gifts, setGifts] = useState<IRewardGift[]>([]);
	const [redemptions, setRedemptions] = useState<IRewardRedemption[]>([]);

	// Gift editor modal
	const [editingGift, setEditingGift] = useState<Partial<IRewardGift> | null>(null);
	const [savingGift, setSavingGift] = useState(false);

	// Tracking input map for redemptions
	const [trackingInputs, setTrackingInputs] = useState<Record<number, string>>({});

	const loadData = useCallback(async () => {
		setLoading(true);
		try {
			const res = await apiRequest<{
				config: IAdminRewardConfig;
				withdrawals: IAffiliateWithdrawal[];
				gifts: IRewardGift[];
				redemptions: IRewardRedemption[];
			}>('/api/admin/affiliate-rewards');
			setConfig(res.config);
			setWithdrawals(res.withdrawals || []);
			setGifts(res.gifts || []);
			setRedemptions(res.redemptions || []);
			const tMap: Record<number, string> = {};
			(res.redemptions || []).forEach((r) => {
				tMap[r.id] = r.tracking_code || '';
			});
			setTrackingInputs(tMap);
		} catch (err: any) {
			showNotification('Lỗi tải dữ liệu HH & Quà', err.message, 'danger');
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadData();
	}, [loadData]);

	const handleSaveConfig = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!config) return;
		setSavingCfg(true);
		try {
			const res = await apiRequest<{ message: string }>('/api/admin/affiliate-rewards/config', {
				method: 'PUT',
				body: config,
			});
			showNotification('Đã lưu cấu hình', res.message, 'success');
		} catch (err: any) {
			showNotification('Lỗi lưu cấu hình', err.message, 'danger');
		} finally {
			setSavingCfg(false);
		}
	};

	const handleResolveWithdrawal = async (id: number, action: 'approve' | 'reject') => {
		const note =
			action === 'reject'
				? window.prompt('Lý do từ chối (tùy chọn):', 'Chưa đủ điều kiện đối soát') || ''
				: 'Đã chuyển khoản';
		try {
			const res = await apiRequest<{ message: string }>(
				`/api/admin/affiliate-rewards/withdrawals/${id}/resolve`,
				{ method: 'POST', body: { action, admin_note: note } },
			);
			showNotification('Xử lý thành công', res.message, 'success');
			await loadData();
		} catch (err: any) {
			showNotification('Lỗi xử lý lệnh rút', err.message, 'danger');
		}
	};

	const handleSaveGift = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!editingGift) return;
		setSavingGift(true);
		try {
			const isNew = !editingGift.id;
			const res = await apiRequest<{ message: string }>(
				isNew
					? '/api/admin/affiliate-rewards/gifts'
					: `/api/admin/affiliate-rewards/gifts/${editingGift.id}`,
				{
					method: isNew ? 'POST' : 'PUT',
					body: editingGift,
				},
			);
			showNotification('Thành công', res.message, 'success');
			setEditingGift(null);
			await loadData();
		} catch (err: any) {
			showNotification('Lỗi lưu quà', err.message, 'danger');
		} finally {
			setSavingGift(false);
		}
	};

	const handleDeleteGift = async (gift: IRewardGift) => {
		if (!window.confirm(`Xóa phần quà "${gift.name}"?`)) return;
		try {
			const res = await apiRequest<{ message: string }>(
				`/api/admin/affiliate-rewards/gifts/${gift.id}`,
				{ method: 'DELETE' },
			);
			showNotification('Đã xóa', res.message, 'info');
			await loadData();
		} catch (err: any) {
			showNotification('Lỗi xóa quà', err.message, 'danger');
		}
	};

	const handleUpdateRedemption = async (
		id: number,
		status: 'pending' | 'shipping' | 'delivered' | 'rejected',
	) => {
		try {
			const res = await apiRequest<{ message: string }>(
				`/api/admin/affiliate-rewards/redemptions/${id}/status`,
				{
					method: 'POST',
					body: {
						status,
						tracking_code: trackingInputs[id] || '',
					},
				},
			);
			showNotification('Đã cập nhật', res.message, 'success');
			await loadData();
		} catch (err: any) {
			showNotification('Lỗi cập nhật đơn quà', err.message, 'danger');
		}
	};

	if (loading || !config) {
		return (
			<div className='text-center py-5'>
				<Spinner color='primary' size='3rem' />
			</div>
		);
	}

	const bankWithdrawals = withdrawals.filter((w) => w.type === 'bank_withdraw');

	return (
		<div className='d-flex flex-column gap-4'>
			{/* 1. Settings Card */}
			<Card className='mb-0'>
				<CardHeader borderSize={1}>
					<CardLabel icon='Tune' iconColor='warning'>
						<CardTitle>Cấu hình Ví Hoa hồng, Rút tiền &amp; Chương trình Đổi quà</CardTitle>
						<CardSubTitle>
							Toàn bộ thông số, phí rút, thưởng chuyển ví và công tắc bật/tắt chỉnh
							trực tiếp tại đây
						</CardSubTitle>
					</CardLabel>
				</CardHeader>
				<CardBody>
					<form onSubmit={handleSaveConfig} className='row g-3'>
						<div className='col-md-6'>
							<div className='form-check form-switch p-3 rounded-3 border bg-light'>
								<input
									id='adm-aff-wd-on'
									type='checkbox'
									className='form-check-input ms-0 me-2'
									checked={config.withdraw_enabled}
									onChange={(e) =>
										setConfig({ ...config, withdraw_enabled: e.target.checked })
									}
								/>
								<label htmlFor='adm-aff-wd-on' className='form-check-label fw-bold'>
									Bật cổng Rút hoa hồng về Ngân hàng
								</label>
							</div>
						</div>
						<div className='col-md-6'>
							<div className='form-check form-switch p-3 rounded-3 border bg-light'>
								<input
									id='adm-aff-rw-on'
									type='checkbox'
									className='form-check-input ms-0 me-2'
									checked={config.rewards_enabled}
									onChange={(e) =>
										setConfig({ ...config, rewards_enabled: e.target.checked })
									}
								/>
								<label htmlFor='adm-aff-rw-on' className='form-check-label fw-bold'>
									Bật trang Tích điểm &amp; Đổi quà S88
								</label>
							</div>
						</div>

						<div className='col-sm-6 col-lg-2'>
							<label htmlFor='adm-wd-min' className='form-label small fw-bold'>
								Rút tối thiểu (đ)
							</label>
							<Input
								id='adm-wd-min'
								type='number'
								value={config.withdraw_min}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setConfig({ ...config, withdraw_min: Number(e.target.value) })
								}
							/>
						</div>
						<div className='col-sm-6 col-lg-2'>
							<label htmlFor='adm-wd-fee' className='form-label small fw-bold'>
								Phí rút (%)
							</label>
							<Input
								id='adm-wd-fee'
								type='number'
								min={0}
								max={50}
								value={config.withdraw_fee_percent}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setConfig({
										...config,
										withdraw_fee_percent: Number(e.target.value),
									})
								}
							/>
						</div>
						<div className='col-sm-6 col-lg-2'>
							<label htmlFor='adm-wd-f1' className='form-label small fw-bold'>
								Số F1 tối thiểu
							</label>
							<Input
								id='adm-wd-f1'
								type='number'
								min={0}
								value={config.withdraw_min_f1}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setConfig({
										...config,
										withdraw_min_f1: Number(e.target.value),
									})
								}
							/>
						</div>
						<div className='col-sm-6 col-lg-2'>
							<label htmlFor='adm-tr-min' className='form-label small fw-bold'>
								Chuyển ví từ (đ)
							</label>
							<Input
								id='adm-tr-min'
								type='number'
								value={config.wallet_transfer_min}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setConfig({
										...config,
										wallet_transfer_min: Number(e.target.value),
									})
								}
							/>
						</div>
						<div className='col-sm-6 col-lg-2'>
							<label htmlFor='adm-tr-bonus' className='form-label small fw-bold'>
								Thưởng chuyển ví (%)
							</label>
							<Input
								id='adm-tr-bonus'
								type='number'
								min={0}
								max={30}
								value={config.wallet_bonus_percent}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setConfig({
										...config,
										wallet_bonus_percent: Number(e.target.value),
									})
								}
							/>
						</div>
						<div className='col-sm-6 col-lg-2'>
							<label htmlFor='adm-vnd-pt' className='form-label small fw-bold'>
								VNĐ / 1 Điểm
							</label>
							<Input
								id='adm-vnd-pt'
								type='number'
								step={10000}
								value={config.vnd_per_point}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setConfig({
										...config,
										vnd_per_point: Number(e.target.value),
									})
								}
							/>
						</div>

						<div className='col-md-5'>
							<label htmlFor='adm-q-title' className='form-label small fw-bold'>
								Tiêu đề sự kiện đổi quà
							</label>
							<Input
								id='adm-q-title'
								value={config.quest_title}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setConfig({ ...config, quest_title: e.target.value })
								}
							/>
						</div>
						<div className='col-md-4'>
							<label htmlFor='adm-q-sub' className='form-label small fw-bold'>
								Mô tả ngắn
							</label>
							<Input
								id='adm-q-sub'
								value={config.quest_subtitle}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setConfig({ ...config, quest_subtitle: e.target.value })
								}
							/>
						</div>
						<div className='col-md-3'>
							<label htmlFor='adm-q-end' className='form-label small fw-bold'>
								Ngày kết thúc (ISO)
							</label>
							<Input
								id='adm-q-end'
								value={config.quest_end_date}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setConfig({ ...config, quest_end_date: e.target.value })
								}
							/>
						</div>

						<div className='col-12 d-flex justify-content-end'>
							<Button
								type='submit'
								color='primary'
								icon='CheckCircle'
								className='fw-bold px-4'
								isDisable={savingCfg}>
								{savingCfg && <Spinner isSmall inButton isGrow />}
								Lưu cấu hình
							</Button>
						</div>
					</form>
				</CardBody>
			</Card>

			{/* 2. Bank Withdrawals Approval Table */}
			<Card className='mb-0'>
				<CardHeader borderSize={1}>
					<CardLabel icon='Payments' iconColor='success'>
						<CardTitle>
							Duyệt lệnh Rút tiền Hoa hồng ({bankWithdrawals.length})
						</CardTitle>
						<CardSubTitle>
							Kiểm tra chỉ số F1 tiêu thật &amp; cảnh báo trùng IP trước khi bấm Duyệt
							đã CK
						</CardSubTitle>
					</CardLabel>
				</CardHeader>
				<CardBody>
					<div className='table-responsive'>
						<table className='table table-modern table-hover align-middle mb-0'>
							<thead>
								<tr>
									<th>Mã lệnh / Đối tác</th>
									<th>Ngân hàng nhận</th>
									<th>Số tiền (Thực chuyển)</th>
									<th>Chỉ số F1 &amp; Anti-Fraud</th>
									<th>Trạng thái</th>
									<th className='text-end'>Thao tác</th>
								</tr>
							</thead>
							<tbody>
								{bankWithdrawals.length === 0 ? (
									<tr>
										<td colSpan={6} className='text-center py-4 text-muted small'>
											Chưa có lệnh rút hoa hồng nào.
										</td>
									</tr>
								) : (
									bankWithdrawals.map((w) => (
										<tr key={w.id}>
											<td>
												<div className='font-monospace small fw-bold'>
													{w.code}
												</div>
												<div className='small'>
													<strong>@{w.username}</strong> •{' '}
													{formatDateTime(w.created_at)}
												</div>
											</td>
											<td className='small'>
												<div className='fw-semibold'>{w.bank_name}</div>
												<div className='font-monospace text-primary'>
													{w.bank_account_no}
												</div>
												<div className='text-muted'>
													{w.bank_account_name}
												</div>
											</td>
											<td className='small'>
												<div className='fw-bold text-success fs-6 s88-num'>
													{formatVnd(w.net_amount)}
												</div>
												<div className='text-muted s88-num'>
													Gốc: {formatVnd(w.gross_amount)} (-
													{w.fee_percent}%)
												</div>
											</td>
											<td className='small'>
												<div>
													F1 nạp: <strong>{w.active_f1 || 0}</strong> •
													Nạp: {formatVnd(w.total_f1_deposited || 0)}
												</div>
												<div className='text-muted'>
													Tiêu thật: {formatVnd(w.total_f1_spent || 0)}
												</div>
												{w.fraud_flags && (
													<span className='badge bg-l10-danger text-danger mt-1'>
														⚠ {w.fraud_flags}
													</span>
												)}
											</td>
											<td>
												<span
													className={`badge bg-l10-${
														w.status === 'approved'
															? 'success'
															: w.status === 'rejected'
															? 'danger'
															: 'warning'
													} text-${
														w.status === 'approved'
															? 'success'
															: w.status === 'rejected'
															? 'danger'
															: 'warning'
													}`}>
													{w.status === 'approved'
														? 'Đã chuyển khoản'
														: w.status === 'rejected'
														? 'Đã hoàn ví HH'
														: 'Chờ duyệt'}
												</span>
											</td>
											<td className='text-end'>
												{w.status === 'pending' && (
													<div className='d-inline-flex gap-2'>
														<Button
															size='sm'
															color='success'
															className='fw-bold'
															onClick={() =>
																handleResolveWithdrawal(
																	w.id,
																	'approve',
																)
															}>
															Duyệt đã CK
														</Button>
														<Button
															size='sm'
															color='danger'
															isLight
															onClick={() =>
																handleResolveWithdrawal(
																	w.id,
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

			{/* 3. Gift Inventory CRUD */}
			<Card className='mb-0'>
				<CardHeader borderSize={1}>
					<CardLabel icon='CardGiftcard' iconColor='primary'>
						<CardTitle>Quản lý Kho Quà 3D ({gifts.length} món)</CardTitle>
						<CardSubTitle>
							Tùy chỉnh tên, ảnh, điểm đổi, tồn kho và bật/tắt hiển thị
						</CardSubTitle>
					</CardLabel>
					<Button
						size='sm'
						color='primary'
						icon='Add'
						className='fw-bold'
						onClick={() =>
							setEditingGift({
								name: '',
								description: '',
								badge_text: '',
								points_cost: 500,
								stock_remaining: 10,
								image_url: '/assets/s88/rewards/s88-tumbler.jpg',
								sort_order: gifts.length + 1,
								is_active: true,
							})
						}>
						Thêm quà mới
					</Button>
				</CardHeader>
				<CardBody>
					<div className='row g-3'>
						{gifts.map((g) => {
							const imgSrc = g.image_url?.startsWith('/assets/')
								? `${publicBase}${g.image_url}`
								: g.image_url;
							return (
								<div className='col-sm-6 col-lg-3' key={g.id}>
									<div
										className={`p-3 rounded-3 border h-100 d-flex flex-column ${
											g.is_active ? '' : 'opacity-50'
										}`}>
										<img
											src={imgSrc}
											alt={g.name}
											className='rounded-2 mb-2 w-100 object-fit-cover'
											style={{ aspectRatio: '3 / 4', maxHeight: 170 }}
										/>
										<div className='fw-bold small'>{g.name}</div>
										<div className='small text-muted mb-2'>
											<strong className='text-primary s88-num'>
												{formatNumber(g.points_cost)} Điểm
											</strong>{' '}
											• Còn: <strong>{g.stock_remaining}</strong>
										</div>
										<div className='mt-auto d-flex gap-2'>
											<Button
												size='sm'
												color='light'
												className='border flex-grow-1 fw-semibold'
												onClick={() => setEditingGift({ ...g })}>
												Sửa
											</Button>
											<Button
												size='sm'
												color='danger'
												isLight
												icon='DeleteOutline'
												onClick={() => handleDeleteGift(g)}
											/>
										</div>
									</div>
								</div>
							);
						})}
					</div>
				</CardBody>
			</Card>

			{/* 4. Reward Redemptions Shipping Table */}
			<Card className='mb-0'>
				<CardHeader borderSize={1}>
					<CardLabel icon='LocalShipping' iconColor='info'>
						<CardTitle>Đơn giao quà Đối tác ({redemptions.length})</CardTitle>
					</CardLabel>
				</CardHeader>
				<CardBody>
					<div className='table-responsive'>
						<table className='table table-modern table-hover align-middle mb-0'>
							<thead>
								<tr>
									<th>Mã / Đối tác</th>
									<th>Phần quà</th>
									<th>Địa chỉ nhận</th>
									<th>Mã vận đơn</th>
									<th>Trạng thái</th>
									<th className='text-end'>Cập nhật</th>
								</tr>
							</thead>
							<tbody>
								{redemptions.length === 0 ? (
									<tr>
										<td colSpan={6} className='text-center py-4 text-muted small'>
											Chưa có đơn đổi quà nào.
										</td>
									</tr>
								) : (
									redemptions.map((r) => (
										<tr key={r.id}>
											<td className='small'>
												<div className='font-monospace fw-bold'>
													{r.code}
												</div>
												<div>
													@{r.username} • F1 tiêu:{' '}
													{formatVnd(r.total_f1_spent || 0)}
												</div>
											</td>
											<td className='small'>
												<div className='fw-semibold'>{r.gift_name}</div>
												<div className='text-primary s88-num'>
													-{formatNumber(r.points_cost)} Điểm
												</div>
											</td>
											<td className='small'>
												<div className='fw-semibold'>
													{r.receiver_name} ({r.receiver_phone})
												</div>
												<div className='text-muted'>
													{r.shipping_address}
												</div>
											</td>
											<td style={{ minWidth: 160 }}>
												<Input
													size='sm'
													placeholder='Nhập mã vận đơn...'
													value={trackingInputs[r.id] || ''}
													onChange={(
														e: React.ChangeEvent<HTMLInputElement>,
													) =>
														setTrackingInputs((prev) => ({
															...prev,
															[r.id]: e.target.value,
														}))
													}
												/>
											</td>
											<td>
												<span
													className={`badge bg-l10-${
														r.status === 'delivered'
															? 'success'
															: r.status === 'shipping'
															? 'info'
															: r.status === 'rejected'
															? 'danger'
															: 'warning'
													} text-${
														r.status === 'delivered'
															? 'success'
															: r.status === 'shipping'
															? 'info'
															: r.status === 'rejected'
															? 'danger'
															: 'warning'
													}`}>
													{r.status}
												</span>
											</td>
											<td className='text-end'>
												<div className='d-inline-flex gap-1 flex-wrap justify-content-end'>
													<Button
														size='sm'
														color='info'
														isLight
														onClick={() =>
															handleUpdateRedemption(r.id, 'shipping')
														}>
														Đang giao
													</Button>
													<Button
														size='sm'
														color='success'
														isLight
														onClick={() =>
															handleUpdateRedemption(
																r.id,
																'delivered',
															)
														}>
														Đã giao
													</Button>
													{r.status !== 'rejected' && (
														<Button
															size='sm'
															color='danger'
															isLight
															onClick={() =>
																handleUpdateRedemption(
																	r.id,
																	'rejected',
																)
															}>
															Hoàn điểm
														</Button>
													)}
												</div>
											</td>
										</tr>
									))
								)}
							</tbody>
						</table>
					</div>
				</CardBody>
			</Card>

			{/* Gift Create/Edit Modal */}
			<Modal
				isOpen={Boolean(editingGift)}
				setIsOpen={(open) => {
					if (!open) setEditingGift(null);
				}}
				isCentered>
				<ModalHeader setIsOpen={() => setEditingGift(null)}>
					<ModalTitle id='adm-gift-modal-title'>
						{editingGift?.id ? 'Sửa phần quà' : 'Thêm phần quà mới'}
					</ModalTitle>
				</ModalHeader>
				<form onSubmit={handleSaveGift}>
					<ModalBody className='row g-3'>
						<div className='col-sm-8'>
							<label htmlFor='gf-name' className='form-label small fw-bold'>
								Tên phần quà
							</label>
							<Input
								id='gf-name'
								value={editingGift?.name || ''}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setEditingGift((p) => (p ? { ...p, name: e.target.value } : p))
								}
								required
							/>
						</div>
						<div className='col-sm-4'>
							<label htmlFor='gf-badge' className='form-label small fw-bold'>
								Nhãn (vd: Cao cấp)
							</label>
							<Input
								id='gf-badge'
								value={editingGift?.badge_text || ''}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setEditingGift((p) =>
										p ? { ...p, badge_text: e.target.value } : p,
									)
								}
							/>
						</div>
						<div className='col-12'>
							<label htmlFor='gf-desc' className='form-label small fw-bold'>
								Mô tả ngắn
							</label>
							<Input
								id='gf-desc'
								value={editingGift?.description || ''}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setEditingGift((p) =>
										p ? { ...p, description: e.target.value } : p,
									)
								}
							/>
						</div>
						<div className='col-sm-4'>
							<label htmlFor='gf-pts' className='form-label small fw-bold'>
								Điểm đổi
							</label>
							<Input
								id='gf-pts'
								type='number'
								min={10}
								value={editingGift?.points_cost ?? 500}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setEditingGift((p) =>
										p ? { ...p, points_cost: Number(e.target.value) } : p,
									)
								}
							/>
						</div>
						<div className='col-sm-4'>
							<label htmlFor='gf-stock' className='form-label small fw-bold'>
								Số lượng còn
							</label>
							<Input
								id='gf-stock'
								type='number'
								min={0}
								value={editingGift?.stock_remaining ?? 10}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setEditingGift((p) =>
										p ? { ...p, stock_remaining: Number(e.target.value) } : p,
									)
								}
							/>
						</div>
						<div className='col-sm-4'>
							<label htmlFor='gf-order' className='form-label small fw-bold'>
								Thứ tự hiển thị
							</label>
							<Input
								id='gf-order'
								type='number'
								value={editingGift?.sort_order ?? 1}
								onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
									setEditingGift((p) =>
										p ? { ...p, sort_order: Number(e.target.value) } : p,
									)
								}
							/>
						</div>
						<div className='col-12'>
							<label htmlFor='gf-img' className='form-label small fw-bold'>
								Link ảnh quà hoặc tải ảnh lên
							</label>
							<div className='d-flex gap-2'>
								<Input
									id='gf-img'
									className='flex-grow-1'
									value={editingGift?.image_url || ''}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setEditingGift((p) =>
											p ? { ...p, image_url: e.target.value } : p,
										)
									}
								/>
								<label className='btn btn-dark btn-sm mb-0 d-inline-flex align-items-center cursor-pointer'>
									Tải ảnh
									<input
										type='file'
										accept='image/png,image/jpeg,image/webp'
										className='d-none'
										onChange={async (e) => {
											const f = e.target.files?.[0];
											e.target.value = '';
											if (!f) return;
											try {
												const dataUrl = await compressGiftImage(f);
												setEditingGift((p) =>
													p ? { ...p, image_url: dataUrl } : p,
												);
											} catch (err: any) {
												showNotification('Lỗi ảnh', err.message, 'danger');
											}
										}}
									/>
								</label>
							</div>
						</div>
						<div className='col-12'>
							<div className='form-check form-switch'>
								<input
									id='gf-active'
									type='checkbox'
									className='form-check-input'
									checked={Boolean(editingGift?.is_active ?? true)}
									onChange={(e) =>
										setEditingGift((p) =>
											p ? { ...p, is_active: e.target.checked } : p,
										)
									}
								/>
								<label htmlFor='gf-active' className='form-check-label small fw-bold'>
									Hiển thị với khách hàng
								</label>
							</div>
						</div>
					</ModalBody>
					<ModalFooter>
						<Button
							type='button'
							color='light'
							className='border'
							onClick={() => setEditingGift(null)}>
							Hủy
						</Button>
						<Button type='submit' color='primary' className='fw-bold' isDisable={savingGift}>
							{savingGift && <Spinner isSmall inButton isGrow />}
							Lưu phần quà
						</Button>
					</ModalFooter>
				</form>
			</Modal>
		</div>
	);
};

export default AdminAffiliateRewardsTab;
