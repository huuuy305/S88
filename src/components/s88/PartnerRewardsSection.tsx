import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import classNames from 'classnames';
import Card, { CardBody, CardHeader, CardLabel, CardTitle } from '../bootstrap/Card';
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
	IAffiliateRewardsSummary,
	IRewardGift,
} from '../../services/api';

interface IPartnerRewardsSectionProps {
	rewards: IAffiliateRewardsSummary;
	activeRefs: number;
	totalF1Deposited: number;
	totalF1Spent: number;
	currentLevelLabel: string;
	onRedeemed: () => Promise<void> | void;
}

const getCountdown = (targetIso: string) => {
	const targetMs = new Date(targetIso).getTime();
	if (!Number.isFinite(targetMs)) {
		return { days: 0, hours: 0, mins: 0, secs: 0, ended: false };
	}
	const diff = Math.max(0, targetMs - Date.now());
	const totalSec = Math.floor(diff / 1000);
	const days = Math.floor(totalSec / 86400);
	const hours = Math.floor((totalSec % 86400) / 3600);
	const mins = Math.floor((totalSec % 3600) / 60);
	const secs = totalSec % 60;
	return { days, hours, mins, secs, ended: diff === 0 };
};

const pad2 = (n: number) => String(n).padStart(2, '0');

const REDEMPTION_STATUS_MAP: Record<string, { label: string; color: string }> = {
	pending: { label: 'Đã tiếp nhận', color: 'warning' },
	shipping: { label: 'Đang vận chuyển', color: 'info' },
	delivered: { label: 'Đã bàn giao', color: 'success' },
	rejected: { label: 'Đã hoàn điểm', color: 'danger' },
};

const PartnerRewardsSection: React.FC<IPartnerRewardsSectionProps> = ({
	rewards,
	activeRefs,
	totalF1Deposited,
	totalF1Spent,
	currentLevelLabel,
	onRedeemed,
}) => {
	const publicBase = process.env.PUBLIC_URL || '';
	const [countdown, setCountdown] = useState(() => getCountdown(rewards.end_date));
	const [selectedGift, setSelectedGift] = useState<IRewardGift | null>(null);
	const [receiverName, setReceiverName] = useState('');
	const [receiverPhone, setReceiverPhone] = useState('');
	const [shippingAddress, setShippingAddress] = useState('');
	const [customerNote, setCustomerNote] = useState('');
	const [submitting, setSubmitting] = useState(false);

	useEffect(() => {
		setCountdown(getCountdown(rewards.end_date));
		const t = window.setInterval(() => setCountdown(getCountdown(rewards.end_date)), 1000);
		return () => window.clearInterval(t);
	}, [rewards.end_date]);

	const resolveGiftImg = (url: string) => {
		if (!url) return `${publicBase}/assets/s88/rewards/s88-tumbler.jpg`;
		return url.startsWith('/assets/') ? `${publicBase}${url}` : url;
	};

	const openRedeemModal = (gift: IRewardGift) => {
		setSelectedGift(gift);
		setCustomerNote('');
	};

	const handleConfirmRedeem = async (e: React.FormEvent) => {
		e.preventDefault();
		if (!selectedGift) return;
		setSubmitting(true);
		try {
			const res = await apiRequest<{ message: string }>('/api/marketing/rewards/redeem', {
				method: 'POST',
				body: {
					gift_id: selectedGift.id,
					receiver_name: receiverName.trim(),
					receiver_phone: receiverPhone.trim(),
					shipping_address: shippingAddress.trim(),
					customer_note: customerNote.trim(),
				},
			});
			showNotification('Đổi quà thành công', res.message, 'success');
			setSelectedGift(null);
			setCustomerNote('');
			await onRedeemed();
		} catch (err: any) {
			showNotification('Không thể đổi quà', err.message, 'danger');
		} finally {
			setSubmitting(false);
		}
	};

	const completedF1Count = useMemo(
		() => rewards.f1_missions.filter((m) => m.completed).length,
		[rewards.f1_missions],
	);
	const completedSpendCount = useMemo(
		() => rewards.spend_missions.filter((m) => m.completed).length,
		[rewards.spend_missions],
	);

	return (
		<div className='s88-quest-wrap'>
			{/* 1. Flagship Obsidian-Crimson-Gold Hero Banner */}
			<div
				className='s88-quest-hero mb-4'
				style={{
					backgroundImage: `linear-gradient(90deg, rgba(10,12,18,0.96) 0%, rgba(10,12,18,0.88) 46%, rgba(10,12,18,0.22) 100%), url(${publicBase}/assets/s88/rewards/quest-hero-banner.jpg)`,
				}}>
				<div className='s88-quest-hero-inner'>
					<span className='s88-quest-eyebrow mb-2'>
						<Icon icon='CardGiftcard' size='sm' />
						<span>S88 PARTNER REWARD QUEST</span>
					</span>
					<h2 className='s88-quest-hero-title mb-2'>{rewards.title}</h2>
					<p className='s88-quest-hero-sub mb-4'>{rewards.subtitle}</p>

					<div className='s88-quest-countdown-label mb-2'>
						{countdown.ended ? 'Chương trình đợt này đã khép lại' : 'Chương trình kết thúc sau:'}
					</div>
					<div className='s88-quest-countdown'>
						{[
							{ v: pad2(countdown.days), l: 'NGÀY' },
							{ v: pad2(countdown.hours), l: 'GIỜ' },
							{ v: pad2(countdown.mins), l: 'PHÚT' },
							{ v: pad2(countdown.secs), l: 'GIÂY' },
						].map((item) => (
							<div key={item.l} className='s88-quest-cd-item'>
								<div className='s88-quest-cd-box s88-num'>{item.v}</div>
								<div className='s88-quest-cd-lbl'>{item.l}</div>
							</div>
						))}
					</div>
				</div>
			</div>

			{/* 2. Two-Column Points & Mission Progress Overview */}
			<div className='row g-4 mb-4'>
				<div className='col-lg-6'>
					<Card stretch className='mb-0'>
						<CardBody className='p-4'>
							<div className='d-flex align-items-center justify-content-between mb-3'>
								<h5 className='fw-bold mb-0'>Điểm thưởng S88</h5>
								<span className='badge bg-l10-warning text-warning fw-bold'>
									{formatVnd(rewards.vnd_per_point)} tiêu thật = +1 Điểm
								</span>
							</div>
							<div className='row g-3'>
								<div className='col-6'>
									<div className='s88-quest-stat-tile'>
										<div className='s88-quest-stat-lbl'>Điểm tích lũy</div>
										<div className='s88-quest-stat-val s88-num'>
											{formatNumber(rewards.points_total)}
										</div>
									</div>
								</div>
								<div className='col-6'>
									<div className='s88-quest-stat-tile'>
										<div className='s88-quest-stat-lbl'>Điểm đã đổi</div>
										<div className='s88-quest-stat-val s88-num'>
											{formatNumber(rewards.points_spent)}
										</div>
									</div>
								</div>
								<div className='col-6'>
									<div className='s88-quest-stat-tile is-highlight'>
										<div className='s88-quest-stat-lbl'>Điểm khả dụng</div>
										<div className='s88-quest-stat-val text-primary s88-num'>
											{formatNumber(rewards.points_available)}
										</div>
									</div>
								</div>
								<div className='col-6'>
									<div className='s88-quest-stat-tile'>
										<div className='s88-quest-stat-lbl'>Từ doanh số F1</div>
										<div className='s88-quest-stat-val text-success s88-num'>
											+{formatNumber(rewards.points_from_spend_continuous)}
										</div>
									</div>
								</div>
							</div>
						</CardBody>
					</Card>
				</div>

				<div className='col-lg-6'>
					<Card stretch className='mb-0'>
						<CardBody className='p-4'>
							<div className='d-flex align-items-center justify-content-between mb-3'>
								<h5 className='fw-bold mb-0'>Tiến độ nhiệm vụ</h5>
								<Link
									to='/terms#dieu-8'
									className='small fw-semibold text-primary text-decoration-none'>
									Điều khoản đổi quà →
								</Link>
							</div>
							<div className='row g-3'>
								<div className='col-6'>
									<div className='s88-quest-stat-tile'>
										<div className='s88-quest-stat-lbl'>F1 đã nạp hợp lệ</div>
										<div className='s88-quest-stat-val s88-num'>
											{formatNumber(activeRefs)}
										</div>
									</div>
								</div>
								<div className='col-6'>
									<div className='s88-quest-stat-tile'>
										<div className='s88-quest-stat-lbl'>Tổng F1 đã nạp</div>
										<div className='s88-quest-stat-val s88-num'>
											{formatVnd(totalF1Deposited)}
										</div>
									</div>
								</div>
								<div className='col-6'>
									<div className='s88-quest-stat-tile'>
										<div className='s88-quest-stat-lbl'>F1 chi tiêu thật</div>
										<div className='s88-quest-stat-val s88-num'>
											{formatVnd(totalF1Spent)}
										</div>
									</div>
								</div>
								<div className='col-6'>
									<div className='s88-quest-stat-tile'>
										<div className='s88-quest-stat-lbl'>Hạng đối tác</div>
										<div className='s88-quest-stat-val text-warning'>
											{currentLevelLabel}
										</div>
									</div>
								</div>
							</div>
						</CardBody>
					</Card>
				</div>
			</div>

			{/* 3. Missions Board (Horizontal Milestone Tiles) */}
			<div className='mb-4'>
				<div className='mb-3'>
					<h4 className='fw-bold mb-1'>Nhiệm vụ tích điểm</h4>
					<div className='small text-muted'>
						Hoàn thành từng mốc mời bạn bè và chi tiêu thật từ F1 để mở khóa Điểm S88
						tự động (tách biệt hoàn toàn khỏi tiền hoa hồng).
					</div>
				</div>

				<div className='d-flex flex-column gap-3'>
					{/* Mission Row 1: F1 Active Referrals */}
					<div className='s88-quest-mission-row'>
						<div className='s88-quest-mission-info'>
							<span className='s88-quest-mission-ico is-crimson'>
								<Icon icon='People' size='lg' />
							</span>
							<div>
								<div className='fw-bold mb-1'>
									Nhiệm vụ mời bạn bè F1 ({completedF1Count}/
									{rewards.f1_missions.length})
								</div>
								<div className='small text-muted'>
									Điểm thưởng cộng dồn khi thành viên F1 đăng ký qua link và phát
									sinh nạp hợp lệ.
								</div>
							</div>
						</div>
						<div className='s88-quest-chips'>
							{rewards.f1_missions.map((m) => (
								<div
									key={m.key}
									className={classNames('s88-quest-chip', {
										'is-done': m.completed,
									})}>
									<div className='s88-quest-chip-top'>{m.label}</div>
									<div className='s88-quest-chip-pts s88-num'>
										+{formatNumber(m.points)}
									</div>
									<div className='s88-quest-chip-sub'>
										{m.completed ? (
											<span className='d-inline-flex align-items-center gap-1 text-success fw-bold'>
												<Icon icon='CheckCircle' size='sm' />
												Đạt mốc
											</span>
										) : (
											'Điểm'
										)}
									</div>
								</div>
							))}
						</div>
					</div>

					{/* Mission Row 2: F1 Real Spend Volume */}
					<div className='s88-quest-mission-row'>
						<div className='s88-quest-mission-info'>
							<span className='s88-quest-mission-ico is-gold'>
								<Icon icon='TrendingUp' size='lg' />
							</span>
							<div>
								<div className='fw-bold mb-1'>
									Nhiệm vụ doanh số F1 chi tiêu ({completedSpendCount}/
									{rewards.spend_missions.length})
								</div>
								<div className='small text-muted'>
									Mỗi {formatVnd(rewards.vnd_per_point)} chi tiêu thật cộng thêm
									+1 Điểm liên tục không giới hạn.
								</div>
							</div>
						</div>
						<div className='s88-quest-chips'>
							{rewards.spend_missions.map((m) => (
								<div
									key={m.key}
									className={classNames('s88-quest-chip', {
										'is-done': m.completed,
									})}>
									<div className='s88-quest-chip-top'>{m.label}</div>
									<div className='s88-quest-chip-pts s88-num'>
										+{formatNumber(m.points)}
									</div>
									<div className='s88-quest-chip-sub'>
										{m.completed ? (
											<span className='d-inline-flex align-items-center gap-1 text-success fw-bold'>
												<Icon icon='CheckCircle' size='sm' />
												Đạt mốc
											</span>
										) : (
											'Điểm'
										)}
									</div>
								</div>
							))}
						</div>
					</div>
				</div>
			</div>

			{/* 4. 8-Gift 3D Pedestal Showcase Grid (4 cols x 2 rows) */}
			<div className='mb-4'>
				<div className='d-flex flex-wrap align-items-end justify-content-between gap-2 mb-3'>
					<div>
						<h4 className='fw-bold mb-1'>Phần thưởng</h4>
						<div className='small text-muted'>
							Sử dụng Điểm S88 khả dụng để đổi quà tặng hiện vật chính hãng. Số lượng
							mỗi đợt có giới hạn.
						</div>
					</div>
					<span className='badge bg-l10-primary text-primary px-3 py-2 rounded-pill fw-bold'>
						Điểm hiện có: {formatNumber(rewards.points_available)} Điểm
					</span>
				</div>

				<div className='row g-3 g-lg-4'>
					{rewards.gifts.map((gift) => {
						const outOfStock = gift.stock_remaining <= 0;
						const canRedeem = !outOfStock && rewards.points_available >= gift.points_cost;
						const missingPts = Math.max(0, gift.points_cost - rewards.points_available);
						return (
							<div className='col-6 col-md-4 col-xl-3' key={gift.id}>
								<div className='s88-gift-card h-100'>
									<div className='s88-gift-media'>
										<img
											src={resolveGiftImg(gift.image_url)}
											alt={gift.name}
											className='s88-gift-img'
											loading='lazy'
										/>
										{gift.badge_text && (
											<span className='s88-gift-float-badge'>
												{gift.badge_text}
											</span>
										)}
										{outOfStock && (
											<div className='s88-gift-soldout-veil'>
												<span>Hết quà</span>
											</div>
										)}
									</div>
									<div className='s88-gift-body'>
										<div className='d-flex align-items-start justify-content-between gap-2 mb-2'>
											<div className='s88-gift-name'>{gift.name}</div>
										</div>
										<div className='d-flex align-items-center justify-content-between gap-2 mb-3'>
											<span className='s88-gift-pts s88-num'>
												{formatNumber(gift.points_cost)} Điểm
											</span>
											<span className='s88-gift-stock'>
												Còn lại: {formatNumber(gift.stock_remaining)}
											</span>
										</div>
										<button
											type='button'
											className={classNames('s88-gift-btn w-100', {
												'is-ready': canRedeem,
												'is-out': outOfStock,
											})}
											disabled={!canRedeem}
											title={
												outOfStock
													? 'Phần quà này đã hết suất đổi'
													: canRedeem
													? 'Bấm để đổi phần quà này'
													: `Cần thêm ${formatNumber(missingPts)} Điểm nữa`
											}
											onClick={() => openRedeemModal(gift)}>
											{outOfStock ? 'Hết quà' : 'Đổi thưởng'}
										</button>
									</div>
								</div>
							</div>
						);
					})}
				</div>
			</div>

			{/* 5. Redemption History Table */}
			<Card className='mb-0'>
				<CardHeader borderSize={1}>
					<CardLabel icon='LocalShipping' iconColor='info'>
						<CardTitle>
							Lịch sử đổi quà của bạn ({rewards.redemptions?.length || 0})
						</CardTitle>
					</CardLabel>
				</CardHeader>
				<CardBody>
					<div className='table-responsive'>
						<table className='table table-modern table-hover align-middle mb-0'>
							<thead>
								<tr>
									<th>Mã đơn quà</th>
									<th>Phần quà</th>
									<th>Điểm đã dùng</th>
									<th>Người nhận &amp; Địa chỉ</th>
									<th>Trạng thái</th>
									<th>Mã vận đơn</th>
									<th>Thời gian</th>
								</tr>
							</thead>
							<tbody>
								{!rewards.redemptions || rewards.redemptions.length === 0 ? (
									<tr>
										<td
											colSpan={7}
											className='text-center py-4 text-muted small'>
											Bạn chưa đổi phần quà nào. Tích điểm ngay để rinh quà
											S88!
										</td>
									</tr>
								) : (
									rewards.redemptions.map((r) => {
										const st = REDEMPTION_STATUS_MAP[r.status] || {
											label: r.status,
											color: 'secondary',
										};
										return (
											<tr key={r.id}>
												<td className='font-monospace small fw-bold'>
													{r.code}
												</td>
												<td className='fw-semibold'>{r.gift_name}</td>
												<td className='fw-bold text-primary s88-num'>
													-{formatNumber(r.points_cost)}
												</td>
												<td className='small'>
													<div className='fw-semibold'>
														{r.receiver_name} • {r.receiver_phone}
													</div>
													<div className='text-muted'>
														{r.shipping_address}
													</div>
												</td>
												<td>
													<span
														className={`badge bg-l10-${st.color} text-${st.color}`}>
														{st.label}
													</span>
												</td>
												<td className='small font-monospace'>
													{r.tracking_code || (
														<span className='text-muted'>
															Đang cập nhật
														</span>
													)}
												</td>
												<td className='small text-muted'>
													{formatDateTime(r.created_at)}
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

			{/* Redeem Shipping Address Modal */}
			<Modal
				isOpen={Boolean(selectedGift)}
				setIsOpen={(open) => {
					if (!open) setSelectedGift(null);
				}}
				isCentered>
				<ModalHeader setIsOpen={() => setSelectedGift(null)}>
					<ModalTitle id='s88-redeem-gift-title'>
						Xác nhận đổi quà: {selectedGift?.name}
					</ModalTitle>
				</ModalHeader>
				<form onSubmit={handleConfirmRedeem}>
					<ModalBody>
						{selectedGift && (
							<div className='d-flex align-items-center gap-3 p-3 rounded-3 border bg-light mb-3'>
								<img
									src={resolveGiftImg(selectedGift.image_url)}
									alt={selectedGift.name}
									width={64}
									height={80}
									className='rounded-2 object-fit-cover flex-shrink-0'
								/>
								<div>
									<div className='fw-bold'>{selectedGift.name}</div>
									<div className='small text-muted mb-1'>
										{selectedGift.description}
									</div>
									<span className='badge bg-l10-primary text-primary fw-bold s88-num'>
										Trừ {formatNumber(selectedGift.points_cost)} Điểm S88
									</span>
								</div>
							</div>
						)}
						<div className='row g-3'>
							<div className='col-sm-6'>
								<label htmlFor='gift-r-name' className='form-label small fw-bold'>
									Họ tên người nhận
								</label>
								<Input
									id='gift-r-name'
									placeholder='VD: Nguyễn Văn A'
									value={receiverName}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setReceiverName(e.target.value)
									}
									required
								/>
							</div>
							<div className='col-sm-6'>
								<label htmlFor='gift-r-phone' className='form-label small fw-bold'>
									Số điện thoại liên hệ
								</label>
								<Input
									id='gift-r-phone'
									placeholder='VD: 0988xxxxxx'
									value={receiverPhone}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setReceiverPhone(e.target.value)
									}
									required
								/>
							</div>
							<div className='col-12'>
								<label htmlFor='gift-r-addr' className='form-label small fw-bold'>
									Địa chỉ giao hàng chi tiết
								</label>
								<textarea
									id='gift-r-addr'
									className='form-control'
									rows={2}
									placeholder='Số nhà, tên đường, phường/xã, quận/huyện, tỉnh/thành phố...'
									value={shippingAddress}
									onChange={(e) => setShippingAddress(e.target.value)}
									required
								/>
							</div>
							<div className='col-12'>
								<label htmlFor='gift-r-note' className='form-label small fw-bold'>
									Ghi chú (size áo, màu sắc nếu có)
								</label>
								<Input
									id='gift-r-note'
									placeholder='Tùy chọn...'
									value={customerNote}
									onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
										setCustomerNote(e.target.value)
									}
								/>
							</div>
						</div>
						<div className='small text-muted mt-3'>
							Bộ phận Quà tặng S88 sẽ xác minh thông tin và cập nhật mã vận đơn trong
							1 - 3 ngày làm việc.
						</div>
					</ModalBody>
					<ModalFooter>
						<Button
							type='button'
							color='light'
							className='border'
							onClick={() => setSelectedGift(null)}>
							Hủy
						</Button>
						<Button
							type='submit'
							color='primary'
							icon='CardGiftcard'
							className='fw-bold'
							isDisable={submitting}>
							{submitting && <Spinner isSmall inButton isGrow />}
							Xác nhận đổi thưởng
						</Button>
					</ModalFooter>
				</form>
			</Modal>
		</div>
	);
};

export default PartnerRewardsSection;
