import React, { useContext, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import classNames from 'classnames';
import Icon from '../icon/Icon';
import Input from '../bootstrap/forms/Input';
import Button from '../bootstrap/Button';
import Spinner from '../bootstrap/Spinner';
import Modal, { ModalBody, ModalFooter, ModalHeader, ModalTitle } from '../bootstrap/Modal';
import showNotification from '../extras/showNotification';
import AuthContext from '../../contexts/authContext';
import {
	apiRequest,
	formatDateTime,
	formatNumber,
	formatVnd,
	IAffiliateRewardsSummary,
	IRewardGift,
	ISmmUser,
} from '../../services/api';

interface IPartnerRewardsSectionProps {
	rewards: IAffiliateRewardsSummary;
	activeRefs: number;
	totalF1Deposited: number;
	totalF1Spent: number;
	currentLevelLabel: string;
	onRedeemed: () => Promise<void> | void;
}

const REDEMPTION_STATUS_MAP: Record<string, { label: string; color: string }> = {
	pending: { label: 'Đã tiếp nhận', color: 'warning' },
	shipping: { label: 'Đang vận chuyển', color: 'info' },
	delivered: { label: 'Đã bàn giao', color: 'success' },
	rejected: { label: 'Đã hoàn điểm', color: 'danger' },
};

const formatEndDateShort = (iso: string) => {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return '';
	return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(
		2,
		'0',
	)}/${d.getFullYear()}`;
};

const PartnerRewardsSection: React.FC<IPartnerRewardsSectionProps> = ({
	rewards,
	activeRefs,
	totalF1Deposited,
	totalF1Spent,
	currentLevelLabel,
	onRedeemed,
}) => {
	const { setCurrentUser } = useContext(AuthContext);
	const publicBase = process.env.PUBLIC_URL || '';
	const [bottomTab, setBottomTab] = useState<'missions' | 'history'>('missions');
	const [giftFilter, setGiftFilter] = useState<'all' | 'credit' | 'physical'>('all');
	const [selectedGift, setSelectedGift] = useState<IRewardGift | null>(null);
	const [instantGift, setInstantGift] = useState<IRewardGift | null>(null);
	const [redeemingInstantId, setRedeemingInstantId] = useState<number | null>(null);
	const [receiverName, setReceiverName] = useState('');
	const [receiverPhone, setReceiverPhone] = useState('');
	const [shippingAddress, setShippingAddress] = useState('');
	const [customerNote, setCustomerNote] = useState('');
	const [submitting, setSubmitting] = useState(false);

	const hasDeadline = Boolean(rewards.end_date && rewards.end_date.trim() !== '');
	const eventEnded = Boolean(hasDeadline && rewards.is_ended);
	const deadlineLabel = hasDeadline ? formatEndDateShort(rewards.end_date) : '';

	const resolveGiftImg = (url: string) => {
		if (!url) return `${publicBase}/assets/s88/rewards/s88-tumbler.jpg?v=5`;
		const base = url.startsWith('/assets/') ? `${publicBase}${url}` : url;
		return base.includes('/assets/s88/rewards/') && !base.includes('?') ? `${base}?v=5` : base;
	};

	const bannerImg = (() => {
		const raw = String(rewards.banner_url || '').trim();
		if (!raw) return `${publicBase}/assets/s88/rewards/quest-hero-banner.jpg`;
		return raw.startsWith('/assets/') ? `${publicBase}${raw}` : raw;
	})();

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

	const handleConfirmInstantRedeem = async () => {
		if (!instantGift) return;
		setRedeemingInstantId(instantGift.id);
		try {
			const res = await apiRequest<{ message: string; user?: ISmmUser }>(
				'/api/marketing/rewards/redeem',
				{ method: 'POST', body: { gift_id: instantGift.id } },
			);
			if (res.user) setCurrentUser(res.user);
			showNotification('Đổi thưởng thành công', res.message, 'success');
			setInstantGift(null);
			await onRedeemed();
		} catch (err: any) {
			showNotification('Không thể đổi quà', err.message, 'danger');
		} finally {
			setRedeemingInstantId(null);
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
	const nextF1Index = useMemo(
		() => rewards.f1_missions.findIndex((m) => !m.completed),
		[rewards.f1_missions],
	);
	const nextSpendIndex = useMemo(
		() => rewards.spend_missions.findIndex((m) => !m.completed),
		[rewards.spend_missions],
	);
	const f1TrackPct = useMemo(() => {
		if (!rewards.f1_missions.length) return 0;
		return Math.round((completedF1Count / rewards.f1_missions.length) * 100);
	}, [completedF1Count, rewards.f1_missions.length]);
	const spendTrackPct = useMemo(() => {
		if (!rewards.spend_missions.length) return 0;
		return Math.round((completedSpendCount / rewards.spend_missions.length) * 100);
	}, [completedSpendCount, rewards.spend_missions.length]);

	const creditGiftCount = useMemo(
		() => rewards.gifts.filter((g) => g.gift_type === 'wallet_credit').length,
		[rewards.gifts],
	);
	const physicalGiftCount = useMemo(
		() => rewards.gifts.filter((g) => g.gift_type !== 'wallet_credit').length,
		[rewards.gifts],
	);
	const filteredGifts = useMemo(() => {
		if (giftFilter === 'credit') {
			return rewards.gifts.filter((g) => g.gift_type === 'wallet_credit');
		}
		if (giftFilter === 'physical') {
			return rewards.gifts.filter((g) => g.gift_type !== 'wallet_credit');
		}
		return rewards.gifts;
	}, [rewards.gifts, giftFilter]);

	return (
		<div className='s88-rw-wrap'>
			{/* Block 1: Streamlined Luxury Photo Showroom Hero (100% Admin-editable) */}
			<div
				className='s88-rw-hero-lux mb-4'
				style={{
					backgroundImage: `linear-gradient(96deg, rgba(7,9,15,0.97) 0%, rgba(7,9,15,0.9) 48%, rgba(7,9,15,0.34) 78%, rgba(7,9,15,0.14) 100%), url(${bannerImg})`,
				}}>
				<div className='s88-rw-hero-lux-inner'>
					<div className='d-flex flex-wrap align-items-center gap-2 mb-2'>
						<span className='s88-rw-eyebrow'>
							<Icon icon='CardGiftcard' size='lg' />
							<span>S88 PARTNER REWARDS</span>
						</span>
						{hasDeadline && (
							<span
								className={classNames('s88-rw-status-pill', {
									'is-ended': eventEnded,
								})}>
								{eventEnded ? 'Đã kết thúc đợt' : `Đến ${deadlineLabel}`}
							</span>
						)}
					</div>
					<h3 className='s88-rw-hero-title mb-2'>{rewards.title}</h3>
					<p className='s88-rw-hero-sub mb-4'>
						{rewards.subtitle ||
							`Mỗi ${formatVnd(rewards.vnd_per_point)} F1 chi tiêu = +1 Điểm · Đổi quà không trừ Hoa hồng.`}
					</p>

					<div className='s88-rw-hero-hud'>
						<div className='s88-rw-hero-hud-cell'>
							<span className='s88-rw-hud-lbl'>Điểm khả dụng</span>
							<span className='s88-rw-hud-val is-gold s88-num'>
								{formatNumber(rewards.points_available)}
							</span>
						</div>
						<div className='s88-rw-hero-hud-cell'>
							<span className='s88-rw-hud-lbl'>F1 hợp lệ</span>
							<span className='s88-rw-hud-val s88-num'>
								{formatNumber(activeRefs)}
							</span>
						</div>
						<div className='s88-rw-hero-hud-cell'>
							<span className='s88-rw-hud-lbl'>Doanh số F1</span>
							<span className='s88-rw-hud-val s88-num'>
								{formatVnd(totalF1Spent)}
							</span>
						</div>
					</div>
				</div>
			</div>

			{/* Block 2: Clean Filter Bar + Luxury Gift Gallery */}
			{creditGiftCount > 0 && physicalGiftCount > 0 && (
				<div className='d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3'>
					<div className='fw-bold fs-6'>Danh mục quà đổi thưởng</div>
					<div className='s88-pill-switch'>
						<button
							type='button'
							className={classNames('s88-pill-switch-btn', {
								'is-active': giftFilter === 'all',
							})}
							onClick={() => setGiftFilter('all')}>
							Tất cả ({rewards.gifts.length})
						</button>
						<button
							type='button'
							className={classNames('s88-pill-switch-btn', {
								'is-active': giftFilter === 'credit',
							})}
							onClick={() => setGiftFilter('credit')}>
							Thẻ số dư ({creditGiftCount})
						</button>
						<button
							type='button'
							className={classNames('s88-pill-switch-btn', {
								'is-active': giftFilter === 'physical',
							})}
							onClick={() => setGiftFilter('physical')}>
							Quà hiện vật ({physicalGiftCount})
						</button>
					</div>
				</div>
			)}

			<div className='row g-3 g-lg-4 mb-4'>
				{filteredGifts.map((gift) => {
					const isInstant = gift.gift_type === 'wallet_credit';
					const isVip = gift.badge_text?.trim().toUpperCase() === 'VIP';
					const outOfStock = gift.stock_remaining <= 0;
					const canRedeem =
						!outOfStock && !eventEnded && rewards.points_available >= gift.points_cost;
					const missingPts = Math.max(0, gift.points_cost - rewards.points_available);
					const progressPct = Math.min(
						100,
						Math.max(
							0,
							Math.round(
								(rewards.points_available / Math.max(1, gift.points_cost)) * 100,
							),
						),
					);
					const creditGiftCount = useMemo(
		() => rewards.gifts.filter((g) => g.gift_type === 'wallet_credit').length,
		[rewards.gifts],
	);
	const physicalGiftCount = useMemo(
		() => rewards.gifts.filter((g) => g.gift_type !== 'wallet_credit').length,
		[rewards.gifts],
	);
	const filteredGifts = useMemo(() => {
		if (giftFilter === 'credit') {
			return rewards.gifts.filter((g) => g.gift_type === 'wallet_credit');
		}
		if (giftFilter === 'physical') {
			return rewards.gifts.filter((g) => g.gift_type !== 'wallet_credit');
		}
		return rewards.gifts;
	}, [rewards.gifts, giftFilter]);

	return (
						<div className='col-6 col-md-4 col-xl-3' key={gift.id}>
							<div
								className={classNames('s88-gift-card h-100', {
									'is-vip': isVip,
								})}>
								<div className='s88-gift-media'>
									<img
										src={resolveGiftImg(gift.image_url)}
										alt={gift.name}
										className='s88-gift-img'
										loading='lazy'
									/>
									{gift.badge_text && (
										<span
											className={classNames('s88-gift-float-badge', {
												'is-vip': isVip,
												'is-auto': !isVip && isInstant,
											})}>
											{isVip ? 'VIP' : gift.badge_text}
										</span>
									)}
									{outOfStock && (
										<div className='s88-gift-soldout-veil'>
											<span>Hết quà</span>
										</div>
									)}
								</div>
								<div className='s88-gift-body'>
									<div className='s88-gift-name mb-2'>{gift.name}</div>
									<div className='d-flex align-items-center justify-content-between gap-2 mb-2'>
										<span className='s88-gift-pts s88-num'>
											{formatNumber(gift.points_cost)} Điểm
										</span>
										<span className='s88-gift-stock'>
											Còn {formatNumber(gift.stock_remaining)}
										</span>
									</div>
									{!outOfStock && !canRedeem && !eventEnded && (
										<div className='s88-gift-progress mb-2'>
											<div
												className='s88-gift-progress-fill'
												style={{ width: `${progressPct}%` }}
											/>
										</div>
									)}
									<button
										type='button'
										className={classNames('s88-gift-btn w-100', {
											'is-ready': canRedeem,
											'is-out': outOfStock || eventEnded,
										})}
										disabled={
											!canRedeem ||
											(isInstant && redeemingInstantId === gift.id)
										}
										onClick={() =>
											isInstant
												? setInstantGift(gift)
												: openRedeemModal(gift)
										}>
										{isInstant && redeemingInstantId === gift.id
											? 'Đang cộng số dư...'
											: outOfStock
											? 'Hết suất'
											: eventEnded
											? 'Đã kết thúc'
											: canRedeem
											? isInstant
												? 'Đổi cộng số dư'
												: 'Đổi quà'
											: `Thiếu ${formatNumber(missingPts)} điểm`}
									</button>
								</div>
							</div>
						</div>
					);
				})}
			</div>

			{/* Block 3: Elevated Gamified Missions & Redemption History Hub */}
			<div className='s88-vault-hub is-elevated'>
				<div className='s88-vault-hub-head'>
					<div className='s88-pill-switch'>
						<button
							type='button'
							className={classNames('s88-pill-switch-btn', {
								'is-active': bottomTab === 'missions',
							})}
							onClick={() => setBottomTab('missions')}>
							Nhiệm vụ tích điểm
						</button>
						<button
							type='button'
							className={classNames('s88-pill-switch-btn', {
								'is-active': bottomTab === 'history',
							})}
							onClick={() => setBottomTab('history')}>
							Lịch sử đổi quà ({rewards.redemptions?.length || 0})
						</button>
					</div>
					<div className='d-flex align-items-center gap-3 small'>
						<span className='text-muted d-none d-sm-inline'>
							Hạng: <strong className='text-body'>{currentLevelLabel}</strong> · Tổng
							F1 nạp:{' '}
							<strong className='text-body'>{formatVnd(totalF1Deposited)}</strong>
						</span>
						<Link
							to='/terms#dieu-8'
							className='fw-semibold text-muted text-decoration-none'>
							Điều khoản →
						</Link>
					</div>
				</div>

				{bottomTab === 'missions' ? (
					<div className='p-3 p-lg-4'>
						<div className='row g-4'>
							{/* Track 1: F1 Count Milestones */}
							<div className='col-lg-6'>
								<div className='s88-mission-panel is-crimson h-100'>
									<div className='d-flex align-items-start justify-content-between gap-3 mb-3'>
										<div className='d-flex align-items-center gap-3 min-w-0'>
											<div className='s88-hub-icon-chip is-crimson'>
												<Icon icon='Stars' size='2x' />
											</div>
											<div className='min-w-0'>
												<div className='fw-bold fs-6'>Mời bạn bè F1</div>
												<div className='small text-muted'>
													Hiện tại:{' '}
													<strong className='text-body s88-num'>
														{formatNumber(activeRefs)}
													</strong>{' '}
													F1 hợp lệ
												</div>
											</div>
										</div>
										<span className='s88-vault-tag is-emerald flex-shrink-0'>
											{completedF1Count}/{rewards.f1_missions.length} mốc
										</span>
									</div>

									<div className='s88-mission-track-bar mb-3'>
										<div
											className='s88-mission-track-fill is-crimson'
											style={{ width: `${Math.max(4, f1TrackPct)}%` }}
										/>
									</div>

									<div className='s88-mission-grid'>
										{rewards.f1_missions.map((m, idx) => {
											const isNext = !m.completed && idx === nextF1Index;
											const nodePct = Math.min(
												100,
												Math.round(
													(activeRefs / Math.max(1, m.target)) * 100,
												),
											);
											const creditGiftCount = useMemo(
		() => rewards.gifts.filter((g) => g.gift_type === 'wallet_credit').length,
		[rewards.gifts],
	);
	const physicalGiftCount = useMemo(
		() => rewards.gifts.filter((g) => g.gift_type !== 'wallet_credit').length,
		[rewards.gifts],
	);
	const filteredGifts = useMemo(() => {
		if (giftFilter === 'credit') {
			return rewards.gifts.filter((g) => g.gift_type === 'wallet_credit');
		}
		if (giftFilter === 'physical') {
			return rewards.gifts.filter((g) => g.gift_type !== 'wallet_credit');
		}
		return rewards.gifts;
	}, [rewards.gifts, giftFilter]);

	return (
												<div
													key={m.key}
													className={classNames('s88-mission-node', {
														'is-done': m.completed,
														'is-next': isNext,
													})}>
													{m.completed && (
														<span className='s88-mission-badge is-done'>
															<Icon icon='CheckCircle' size='sm' />
															<span>Đạt</span>
														</span>
													)}
													{isNext && (
														<span className='s88-mission-badge is-next'>
															Kế tiếp
														</span>
													)}
													<div className='s88-mission-pts s88-num'>
														+{formatNumber(m.points)}
													</div>
													<div className='s88-mission-unit'>điểm</div>
													<div className='s88-mission-label'>
														{m.label}
													</div>
													{isNext && (
														<div className='s88-mission-mini-bar mt-2'>
															<div
																className='s88-mission-mini-fill'
																style={{
																	width: `${Math.max(
																		6,
																		nodePct,
																	)}%`,
																}}
															/>
														</div>
													)}
												</div>
											);
										})}
									</div>
								</div>
							</div>

							{/* Track 2: F1 Spend Milestones */}
							<div className='col-lg-6'>
								<div className='s88-mission-panel is-gold h-100'>
									<div className='d-flex align-items-start justify-content-between gap-3 mb-3'>
										<div className='d-flex align-items-center gap-3 min-w-0'>
											<div className='s88-hub-icon-chip is-gold'>
												<Icon icon='EmojiEvents' size='2x' />
											</div>
											<div className='min-w-0'>
												<div className='fw-bold fs-6'>
													Doanh số F1 chi tiêu
												</div>
												<div className='small text-muted'>
													<strong className='text-body s88-num'>
														{formatVnd(totalF1Spent)}
													</strong>{' '}
													·{' '}
													<span className='s88-accent-text fw-semibold s88-num'>
														+
														{formatNumber(
															rewards.points_from_spend_continuous,
														)}{' '}
														điểm tự động
													</span>
												</div>
											</div>
										</div>
										<span className='s88-vault-tag is-gold flex-shrink-0'>
											{completedSpendCount}/{rewards.spend_missions.length}{' '}
											mốc
										</span>
									</div>

									<div className='s88-mission-track-bar mb-3'>
										<div
											className='s88-mission-track-fill is-gold'
											style={{ width: `${Math.max(4, spendTrackPct)}%` }}
										/>
									</div>

									<div
										className={classNames('s88-mission-grid', {
											'is-five': rewards.spend_missions.length >= 5,
										})}>
										{rewards.spend_missions.map((m, idx) => {
											const isNext = !m.completed && idx === nextSpendIndex;
											const nodePct = Math.min(
												100,
												Math.round(
													(totalF1Spent / Math.max(1, m.target)) * 100,
												),
											);
											const creditGiftCount = useMemo(
		() => rewards.gifts.filter((g) => g.gift_type === 'wallet_credit').length,
		[rewards.gifts],
	);
	const physicalGiftCount = useMemo(
		() => rewards.gifts.filter((g) => g.gift_type !== 'wallet_credit').length,
		[rewards.gifts],
	);
	const filteredGifts = useMemo(() => {
		if (giftFilter === 'credit') {
			return rewards.gifts.filter((g) => g.gift_type === 'wallet_credit');
		}
		if (giftFilter === 'physical') {
			return rewards.gifts.filter((g) => g.gift_type !== 'wallet_credit');
		}
		return rewards.gifts;
	}, [rewards.gifts, giftFilter]);

	return (
												<div
													key={m.key}
													className={classNames('s88-mission-node', {
														'is-done': m.completed,
														'is-next': isNext,
													})}>
													{m.completed && (
														<span className='s88-mission-badge is-done'>
															<Icon icon='CheckCircle' size='sm' />
															<span>Đạt</span>
														</span>
													)}
													{isNext && (
														<span className='s88-mission-badge is-next'>
															Kế tiếp
														</span>
													)}
													<div className='s88-mission-pts s88-num'>
														+{formatNumber(m.points)}
													</div>
													<div className='s88-mission-unit'>điểm</div>
													<div className='s88-mission-label'>
														{m.label}
													</div>
													{isNext && (
														<div className='s88-mission-mini-bar mt-2'>
															<div
																className='s88-mission-mini-fill is-gold'
																style={{
																	width: `${Math.max(
																		6,
																		nodePct,
																	)}%`,
																}}
															/>
														</div>
													)}
												</div>
											);
										})}
									</div>
								</div>
							</div>
						</div>
					</div>
				) : (
					<div className='p-3 p-lg-4'>
						<div className='table-responsive'>
							<table className='table table-modern table-hover align-middle mb-0'>
								<thead>
									<tr>
										<th>Mã đơn</th>
										<th>Phần quà</th>
										<th>Điểm</th>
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
												Bạn chưa đổi phần quà nào.
											</td>
										</tr>
									) : (
										rewards.redemptions.map((r) => {
											const st = REDEMPTION_STATUS_MAP[r.status] || {
												label: r.status,
												color: 'secondary',
											};
											const creditGiftCount = useMemo(
		() => rewards.gifts.filter((g) => g.gift_type === 'wallet_credit').length,
		[rewards.gifts],
	);
	const physicalGiftCount = useMemo(
		() => rewards.gifts.filter((g) => g.gift_type !== 'wallet_credit').length,
		[rewards.gifts],
	);
	const filteredGifts = useMemo(() => {
		if (giftFilter === 'credit') {
			return rewards.gifts.filter((g) => g.gift_type === 'wallet_credit');
		}
		if (giftFilter === 'physical') {
			return rewards.gifts.filter((g) => g.gift_type !== 'wallet_credit');
		}
		return rewards.gifts;
	}, [rewards.gifts, giftFilter]);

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
														{r.receiver_name === 'Ví S88' ||
														r.receiver_name === 'Tài khoản chính' ||
														r.shipping_address ===
															'Cộng tự động vào Ví S88' ||
														r.shipping_address ===
															'Cộng tự động vào Tài khoản chính' ||
														(!r.receiver_name &&
															!r.shipping_address) ? (
															<span className='text-success fw-semibold'>
																Cộng tự động vào Tài khoản chính
															</span>
														) : (
															<>
																<div className='fw-semibold'>
																	{r.receiver_name} •{' '}
																	{r.receiver_phone}
																</div>
																<div className='text-muted'>
																	{r.shipping_address}
																</div>
															</>
														)}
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
					</div>
				)}
			</div>

			{/* Instant Wallet Credit Confirmation Modal */}
			<Modal
				isOpen={Boolean(instantGift)}
				setIsOpen={(open) => {
					if (!open && redeemingInstantId === null) setInstantGift(null);
				}}
				isCentered>
				<ModalHeader setIsOpen={() => setInstantGift(null)}>
					<ModalTitle id='s88-instant-gift-title'>
						Xác nhận đổi Thẻ Số dư chính
					</ModalTitle>
				</ModalHeader>
				<ModalBody>
					{instantGift && (
						<>
							<div className='s88-quest-stat-tile d-flex align-items-center gap-3 mb-3'>
								<img
									src={resolveGiftImg(instantGift.image_url)}
									alt={instantGift.name}
									width={68}
									height={90}
									className='rounded-2 object-fit-cover flex-shrink-0'
								/>
								<div>
									<div className='fw-bold fs-6'>{instantGift.name}</div>
									<div className='small text-muted mb-2'>
										{instantGift.description}
									</div>
									<span className='badge bg-l10-primary text-primary fw-bold s88-num'>
										Trừ {formatNumber(instantGift.points_cost)} Điểm S88
									</span>
								</div>
							</div>
							<div className='s88-perk-callout is-emerald'>
								<Icon icon='Bolt' size='lg' />
								<span>
									Cộng ngay{' '}
									<strong>
										+{formatVnd(instantGift.wallet_credit_amount || 0)}
									</strong>{' '}
									vào Tài khoản chính - không cần điền địa chỉ nhận hàng.
								</span>
							</div>
						</>
					)}
				</ModalBody>
				<ModalFooter>
					<Button
						type='button'
						color='light'
						className='border'
						isDisable={redeemingInstantId !== null}
						onClick={() => setInstantGift(null)}>
						Hủy
					</Button>
					<Button
						type='button'
						color='success'
						icon='CheckCircle'
						className='fw-bold'
						isDisable={redeemingInstantId !== null}
						onClick={handleConfirmInstantRedeem}>
						{redeemingInstantId !== null && <Spinner isSmall inButton isGrow />}
						Xác nhận cộng số dư ngay
					</Button>
				</ModalFooter>
			</Modal>

			{/* Redeem Shipping Address Modal */}
			<Modal
				isOpen={Boolean(selectedGift)}
				setIsOpen={(open) => {
					if (!open) setSelectedGift(null);
				}}
				isCentered>
				<ModalHeader setIsOpen={() => setSelectedGift(null)}>
					<ModalTitle id='s88-redeem-gift-title'>Thông tin nhận quà</ModalTitle>
				</ModalHeader>
				<form onSubmit={handleConfirmRedeem}>
					<ModalBody>
						{selectedGift && (
							<div className='s88-quest-stat-tile d-flex align-items-center gap-3 mb-3'>
								<img
									src={resolveGiftImg(selectedGift.image_url)}
									alt={selectedGift.name}
									width={68}
									height={90}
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
									Số điện thoại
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
									Địa chỉ giao hàng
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
									Ghi chú (size, màu sắc)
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
							Quà hiện vật được xác minh trong 24h và giao tận nơi miễn phí (có mã vận
							đơn theo dõi).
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
