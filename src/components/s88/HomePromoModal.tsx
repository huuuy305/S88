import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Modal, { ModalBody, ModalFooter } from '../bootstrap/Modal';
import Button from '../bootstrap/Button';
import Icon from '../icon/Icon';
import showNotification from '../extras/showNotification';
import { formatDateTime, IAnnouncement, IDepositBonusPromo } from '../../services/api';

const DISMISS_FOREVER_KEY = 's88_promo_dismissed_forever_sig';
const CLOSED_SESSION_KEY = 's88_promo_closed_session_sig';

export const buildPromoSignature = (
	announcements: IAnnouncement[],
	bonusPromo?: IDepositBonusPromo | null,
): string => {
	const popupItems = announcements.filter((a) => Number(a.show_popup ?? 1) === 1);
	const annPart = popupItems.map((a) => `${a.id}:${a.updated_at || a.created_at}`).join('|');
	const bonusPart =
		bonusPromo && bonusPromo.effective_percent > 0
			? `bonus:${bonusPromo.effective_percent}:${bonusPromo.label || ''}:${
					bonusPromo.end_at || ''
			  }`
			: '';
	return [annPart, bonusPart].filter(Boolean).join('||');
};

interface IHomePromoModalProps {
	announcements: IAnnouncement[];
	bonusPromo?: IDepositBonusPromo | null;
	manualOpen: boolean;
	setManualOpen: (open: boolean) => void;
}

const getCategoryMeta = (cat?: string) => {
	switch (cat) {
		case 'promo':
			return {
				label: 'Khuyến mãi',
				icon: 'LocalOffer' as const,
				badgeClass: 'bg-warning text-dark',
			};
		case 'service':
			return {
				label: 'Dịch vụ mới',
				icon: 'AutoAwesome' as const,
				badgeClass: 'bg-info text-white',
			};
		case 'system':
			return {
				label: 'Hệ thống',
				icon: 'Campaign' as const,
				badgeClass: 'bg-danger text-white',
			};
		default:
			return {
				label: 'Thông báo',
				icon: 'Notifications' as const,
				badgeClass: 'bg-primary text-white',
			};
	}
};

export const HomePromoModal: React.FC<IHomePromoModalProps> = ({
	announcements,
	bonusPromo,
	manualOpen,
	setManualOpen,
}) => {
	const navigate = useNavigate();
	const [autoOpen, setAutoOpen] = useState<boolean>(false);
	const [selectedIdx, setSelectedIdx] = useState<number>(0);
	const [dontShowAgain, setDontShowAgain] = useState<boolean>(false);

	const popupAnnouncements = useMemo(
		() => announcements.filter((a) => Number(a.show_popup ?? 1) === 1),
		[announcements],
	);
	const hasDepositPromo = Boolean(bonusPromo && bonusPromo.effective_percent > 0);
	const hasAnyContent = popupAnnouncements.length > 0 || hasDepositPromo;
	const signature = useMemo(
		() => buildPromoSignature(announcements, bonusPromo),
		[announcements, bonusPromo],
	);

	const isDismissedForever =
		Boolean(signature) && localStorage.getItem(DISMISS_FOREVER_KEY) === signature;

	useEffect(() => {
		if (!hasAnyContent || !signature) return;
		const dismissedForever = localStorage.getItem(DISMISS_FOREVER_KEY) === signature;
		const closedSession = sessionStorage.getItem(CLOSED_SESSION_KEY) === signature;
		if (!dismissedForever && !closedSession) {
			setAutoOpen(true);
		}
	}, [hasAnyContent, signature]);

	useEffect(() => {
		if (selectedIdx >= popupAnnouncements.length) {
			setSelectedIdx(0);
		}
	}, [popupAnnouncements.length, selectedIdx]);

	const isOpen = manualOpen || autoOpen;
	const activeItem = popupAnnouncements[selectedIdx] || popupAnnouncements[0] || null;

	const handleClose = (forceDismissForever = false) => {
		if (signature) {
			sessionStorage.setItem(CLOSED_SESSION_KEY, signature);
			if (forceDismissForever || dontShowAgain) {
				localStorage.setItem(DISMISS_FOREVER_KEY, signature);
				showNotification(
					'Đã tắt thông báo này',
					'Bạn sẽ không thấy lại thông báo này nữa cho đến khi có ưu đãi mới (vẫn xem lại được tại nút Thông báo trên Trang chủ).',
					'info',
				);
			}
		}
		setAutoOpen(false);
		setManualOpen(false);
	};

	const handleReEnableAutoPopup = () => {
		localStorage.removeItem(DISMISS_FOREVER_KEY);
		sessionStorage.removeItem(CLOSED_SESSION_KEY);
		setDontShowAgain(false);
		showNotification(
			'Đã bật lại thông báo tự động',
			'Hệ thống sẽ tự hiển thị thông báo khuyến mãi khi bạn đăng nhập.',
			'success',
		);
	};

	const handleCopyCode = (code: string) => {
		navigator.clipboard?.writeText(code).catch(() => {});
		showNotification(
			'Đã sao chép mã ưu đãi',
			`Mã ${code} đã sẵn sàng để dán khi đặt đơn / nạp ví!`,
			'success',
		);
	};

	const handleNavigateCta = (url: string) => {
		handleClose(false);
		if (/^https?:\/\//i.test(url)) {
			window.open(url, '_blank', 'noopener,noreferrer');
		} else {
			navigate(url);
		}
	};

	if (!hasAnyContent && !manualOpen) return null;

	return (
		<Modal
			isOpen={isOpen}
			setIsOpen={(open) => {
				if (!open) handleClose(false);
			}}
			size='lg'
			isCentered
			titleId='s88-login-promo-modal'>
			<div className='s88-promo-modal-hero p-3 p-sm-4 rounded-top'>
				<div className='d-flex justify-content-between align-items-start gap-3'>
					<div className='d-flex align-items-center gap-3'>
						<div
							className='rounded-3 d-flex align-items-center justify-content-center flex-shrink-0'
							style={{
								width: 44,
								height: 44,
								background: 'rgba(245, 158, 11, 0.2)',
								border: '1px solid rgba(251, 191, 36, 0.45)',
							}}>
							<Icon icon='Campaign' size='2x' color='warning' />
						</div>
						<div>
							<div className='d-flex align-items-center gap-2 flex-wrap'>
								<span className='badge bg-warning text-dark fw-bold'>
									THÔNG BÁO &amp; KHUYẾN MÃI S88
								</span>
								{popupAnnouncements.length > 1 && (
									<span className='badge bg-white bg-opacity-25 text-white'>
										{popupAnnouncements.length} tin mới
									</span>
								)}
							</div>
							<h5 id='s88-login-promo-modal' className='fw-bold text-white mb-0 mt-1'>
								{activeItem?.title ||
									bonusPromo?.label ||
									'Ưu đãi dịch vụ mới nhất tại S88 Social Media'}
							</h5>
						</div>
					</div>
					<button
						type='button'
						className='btn-close btn-close-white'
						aria-label='Đóng thông báo'
						onClick={() => handleClose(false)}
					/>
				</div>
			</div>

			<ModalBody className='p-3 p-sm-4'>
				{/* Active Timed Deposit Bonus Banner */}
				{hasDepositPromo && bonusPromo && (
					<div className='p-3 rounded-3 bg-l10-success border border-success border-opacity-50 d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3'>
						<div className='d-flex align-items-center gap-2'>
							<Icon icon='LocalOffer' color='success' size='lg' />
							<div>
								<div className='fw-bold text-success small'>
									🎁{' '}
									{bonusPromo.label ||
										`Khuyến mãi nạp tiền +${bonusPromo.effective_percent}%`}
								</div>
								<div className='small text-muted'>
									Cộng thêm ngay <strong>+{bonusPromo.effective_percent}%</strong>{' '}
									giá trị khi nạp VietQR
									{bonusPromo.end_at
										? ` • Đến ${formatDateTime(bonusPromo.end_at)}`
										: ''}
								</div>
							</div>
						</div>
						<Button
							size='sm'
							color='success'
							icon='QrCode2'
							onClick={() => handleNavigateCta('/deposit')}>
							Nạp nhận +{bonusPromo.effective_percent}%
						</Button>
					</div>
				)}

				{/* Multiple Announcement Switcher */}
				{popupAnnouncements.length > 1 && (
					<div className='d-flex flex-wrap gap-2 mb-3'>
						{popupAnnouncements.map((item, idx) => {
							const cm = getCategoryMeta(item.category);
							const active = idx === selectedIdx;
							return (
								<button
									key={item.id}
									type='button'
									onClick={() => setSelectedIdx(idx)}
									className={`btn btn-sm d-inline-flex align-items-center gap-1 ${
										active ? 'btn-dark fw-bold' : 'btn-light border text-muted'
									}`}>
									<Icon icon={cm.icon} size='sm' />
									<span className='text-truncate' style={{ maxWidth: 190 }}>
										{item.badge_text || item.title}
									</span>
								</button>
							);
						})}
					</div>
				)}

				{/* Active Announcement Detail Card */}
				{activeItem ? (
					<div className='p-3 rounded-3 border bg-light bg-opacity-50'>
						<div className='d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2'>
							<div className='d-flex align-items-center gap-2 flex-wrap'>
								<span
									className={`badge ${
										getCategoryMeta(activeItem.category).badgeClass
									}`}>
									{activeItem.badge_text ||
										getCategoryMeta(activeItem.category).label}
								</span>
								{Boolean(activeItem.is_pinned) && (
									<span className='badge bg-l10-danger text-danger'>
										Ghim nổi bật
									</span>
								)}
							</div>
							<span className='small text-muted'>
								Cập nhật:{' '}
								{formatDateTime(activeItem.updated_at || activeItem.created_at)}
							</span>
						</div>

						<div className='fw-bold fs-6 mb-2'>{activeItem.title}</div>
						<div
							className='small text-body'
							style={{ whiteSpace: 'pre-line', lineHeight: 1.65 }}>
							{activeItem.content}
						</div>

						{/* Optional Voucher Code & CTA inside Card */}
						{(activeItem.promo_code || activeItem.cta_url) && (
							<div className='d-flex flex-wrap align-items-center justify-content-between gap-2 mt-3 pt-3 border-top'>
								{activeItem.promo_code ? (
									<div className='d-flex align-items-center gap-2 flex-wrap'>
										<span className='small text-muted fw-semibold'>
											Mã ưu đãi:
										</span>
										<button
											type='button'
											className='btn btn-sm btn-warning fw-bold font-monospace d-inline-flex align-items-center gap-1'
											onClick={() =>
												handleCopyCode(activeItem.promo_code || '')
											}>
											<span>{activeItem.promo_code}</span>
											<Icon icon='ContentCopy' size='sm' />
										</button>
									</div>
								) : (
									<span />
								)}

								{activeItem.cta_url && (
									<Button
										size='sm'
										color='primary'
										icon='ArrowForward'
										className='fw-bold'
										onClick={() =>
											handleNavigateCta(activeItem.cta_url || '/new-order')
										}>
										{activeItem.cta_label || 'Xem ngay'}
									</Button>
								)}
							</div>
						)}
					</div>
				) : (
					!hasDepositPromo && (
						<div className='text-center py-4 text-muted small'>
							Hiện chưa có thông báo khuyến mãi mới nào.
						</div>
					)
				)}
			</ModalBody>

			<ModalFooter className='d-flex flex-wrap justify-content-between align-items-center gap-2 border-top'>
				<div className='d-flex align-items-center gap-2'>
					{isDismissedForever ? (
						<Button
							size='sm'
							color='info'
							isLight
							icon='NotificationsActive'
							onClick={handleReEnableAutoPopup}>
							Bật lại tự động hiện khi đăng nhập
						</Button>
					) : (
						<div className='form-check mb-0'>
							<input
								id='s88-promo-dont-show'
								type='checkbox'
								className='form-check-input'
								checked={dontShowAgain}
								onChange={(e) => setDontShowAgain(e.target.checked)}
							/>
							<label
								htmlFor='s88-promo-dont-show'
								className='form-check-label small text-muted fw-semibold cursor-pointer'>
								Không hiển thị lại thông báo này
							</label>
						</div>
					)}
				</div>

				<div className='d-flex align-items-center gap-2'>
					{!isDismissedForever && (
						<Button
							size='sm'
							color='light'
							className='border text-muted'
							onClick={() => handleClose(true)}>
							Tắt luôn
						</Button>
					)}
					<Button size='sm' color='dark' icon='Check' onClick={() => handleClose(false)}>
						Đã hiểu &amp; Đóng
					</Button>
				</div>
			</ModalFooter>
		</Modal>
	);
};

export default HomePromoModal;
