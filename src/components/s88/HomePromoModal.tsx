import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import { useNavigate } from 'react-router-dom';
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

const getBadgeStyle = (cat?: string) => {
	switch (cat) {
		case 'promo':
			return { label: 'Khuyến mãi', cls: 'bg-l10-warning text-warning' };
		case 'service':
			return { label: 'Dịch vụ mới', cls: 'bg-l10-info text-info' };
		case 'system':
			return { label: 'Lưu ý', cls: 'bg-l10-danger text-danger' };
		default:
			return { label: 'Thông báo', cls: 'bg-l10-primary text-primary' };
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
	const [closing, setClosing] = useState<boolean>(false);
	const [dontShowAgain, setDontShowAgain] = useState<boolean>(false);
	const closeTimerRef = useRef<number | null>(null);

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

	useEffect(() => {
		if (!hasAnyContent || !signature) return;
		const dismissedForever = localStorage.getItem(DISMISS_FOREVER_KEY) === signature;
		const closedSession = sessionStorage.getItem(CLOSED_SESSION_KEY) === signature;
		if (!dismissedForever && !closedSession) {
			// Gentle slight delay after dashboard renders so entrance animation feels buttery smooth
			const t = window.setTimeout(() => setAutoOpen(true), 220);
			return () => window.clearTimeout(t);
		}
		return undefined;
	}, [hasAnyContent, signature]);

	// Sync checkbox state when re-opened manually
	useEffect(() => {
		if (manualOpen && signature) {
			setDontShowAgain(localStorage.getItem(DISMISS_FOREVER_KEY) === signature);
		}
	}, [manualOpen, signature]);

	const visible = manualOpen || autoOpen;

	const triggerClose = useCallback(
		(overrideDontShow?: boolean) => {
			if (closing) return;
			const shouldPersistDismiss =
				overrideDontShow !== undefined ? overrideDontShow : dontShowAgain;

			if (signature) {
				sessionStorage.setItem(CLOSED_SESSION_KEY, signature);
				if (shouldPersistDismiss) {
					localStorage.setItem(DISMISS_FOREVER_KEY, signature);
				} else {
					localStorage.removeItem(DISMISS_FOREVER_KEY);
				}
			}

			setClosing(true);
			if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
			closeTimerRef.current = window.setTimeout(() => {
				setClosing(false);
				setAutoOpen(false);
				setManualOpen(false);
			}, 185);
		},
		[closing, dontShowAgain, setManualOpen, signature],
	);

	// Close on Escape key + lock body scroll cleanly while open
	useEffect(() => {
		if (!visible) return undefined;
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape') triggerClose();
		};
		document.addEventListener('keydown', onKeyDown);
		const prevOverflow = document.body.style.overflow;
		document.body.style.overflow = 'hidden';
		return () => {
			document.removeEventListener('keydown', onKeyDown);
			document.body.style.overflow = prevOverflow;
		};
	}, [visible, triggerClose]);

	useEffect(
		() => () => {
			if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
		},
		[],
	);

	const handleCopyCode = (code: string) => {
		navigator.clipboard?.writeText(code).catch(() => {});
		showNotification('Đã sao chép mã ưu đãi', `Mã ${code} đã sẵn sàng sử dụng!`, 'success');
	};

	const handleGoCta = (url: string) => {
		triggerClose();
		window.setTimeout(() => {
			if (/^https?:\/\//i.test(url)) {
				window.open(url, '_blank', 'noopener,noreferrer');
			} else {
				navigate(url);
			}
		}, 190);
	};

	if (!visible || (!hasAnyContent && !manualOpen)) return null;

	const modalNode = (
		<div
			className={`s88-notice-overlay ${closing ? 'is-closing' : ''}`}
			role='dialog'
			aria-modal='true'
			aria-labelledby='s88-notice-modal-title'
			onClick={(e) => {
				if (e.target === e.currentTarget) triggerClose();
			}}>
			<div className={`s88-notice-dialog ${closing ? 'is-closing' : ''}`}>
				{/* Clean Minimal Header + X button */}
				<div className='px-4 pt-3 pb-3 border-bottom d-flex align-items-center justify-content-between gap-3'>
					<div className='d-flex align-items-center gap-3 min-w-0'>
						<div className='s88-notice-icon-badge'>
							<Icon icon='Campaign' size='lg' color='primary' />
						</div>
						<div className='min-w-0'>
							<h5 id='s88-notice-modal-title' className='fw-bold mb-0 text-truncate'>
								Thông báo Dịch vụ &amp; Khuyến mãi
							</h5>
							<div className='small text-muted'>
								Cập nhật mới nhất từ hệ thống S88 Social Media
							</div>
						</div>
					</div>
					<button
						type='button'
						className='s88-notice-close-btn'
						aria-label='Đóng thông báo'
						onClick={() => triggerClose()}>
						<Icon icon='Close' size='lg' />
					</button>
				</div>

				{/* Clean Bulletin Body */}
				<div className='s88-notice-body'>
					{hasDepositPromo && bonusPromo && (
						<div className='p-3 rounded-3 bg-l10-success border border-success border-opacity-25 d-flex flex-wrap justify-content-between align-items-center gap-2'>
							<div>
								<div className='fw-bold text-success small'>
									🎁{' '}
									{bonusPromo.label ||
										`Khuyến mãi nạp VietQR +${bonusPromo.effective_percent}%`}
								</div>
								<div className='small text-muted'>
									Tự động cộng thêm{' '}
									<strong>+{bonusPromo.effective_percent}%</strong> khi nạp tiền
									{bonusPromo.end_at
										? ` đến ${formatDateTime(bonusPromo.end_at)}`
										: ''}
								</div>
							</div>
							<button
								type='button'
								className='btn btn-sm btn-success fw-semibold'
								onClick={() => handleGoCta('/deposit')}>
								Nạp ngay →
							</button>
						</div>
					)}

					{popupAnnouncements.length > 0
						? popupAnnouncements.map((item) => {
								const bStyle = getBadgeStyle(item.category);
								return (
									<div
										key={item.id}
										className='p-3 rounded-3 border bg-light bg-opacity-50'>
										<div className='d-flex flex-wrap align-items-center justify-content-between gap-2 mb-1'>
											<span className={`badge ${bStyle.cls} fw-bold`}>
												{item.badge_text || bStyle.label}
											</span>
											<span
												className='text-muted'
												style={{ fontSize: '0.75rem' }}>
												{formatDateTime(item.updated_at || item.created_at)}
											</span>
										</div>
										<div className='fw-bold mb-1'>{item.title}</div>
										<div
											className='small text-muted'
											style={{ whiteSpace: 'pre-line', lineHeight: 1.6 }}>
											{item.content}
										</div>

										{(item.promo_code || item.cta_url) && (
											<div className='d-flex flex-wrap align-items-center justify-content-between gap-2 mt-2 pt-2 border-top'>
												{item.promo_code ? (
													<button
														type='button'
														className='s88-voucher-pill'
														onClick={() =>
															handleCopyCode(item.promo_code || '')
														}>
														<span>Mã: {item.promo_code}</span>
														<Icon icon='ContentCopy' size='sm' />
													</button>
												) : (
													<span />
												)}
												{item.cta_url && (
													<button
														type='button'
														className='btn btn-link btn-sm p-0 fw-bold text-primary text-decoration-none'
														onClick={() =>
															handleGoCta(
																item.cta_url || '/new-order',
															)
														}>
														{item.cta_label || 'Xem ngay'} →
													</button>
												)}
											</div>
										)}
									</div>
								);
						  })
						: !hasDepositPromo && (
								<div className='text-center py-4 text-muted small'>
									Hiện chưa có thông báo khuyến mãi mới nào.
								</div>
						  )}
				</div>

				{/* Ultra-Simple Footer: 1 Checkbox + 1 Button */}
				<div className='s88-notice-footer'>
					<label
						htmlFor='s88-notice-skip-forever'
						className='form-check d-flex align-items-center gap-2 mb-0 cursor-pointer select-none'>
						<input
							id='s88-notice-skip-forever'
							type='checkbox'
							className='form-check-input mt-0 cursor-pointer'
							checked={dontShowAgain}
							onChange={(e) => setDontShowAgain(e.target.checked)}
						/>
						<span className='small text-muted fw-medium'>
							Không hiển thị lại thông báo này
						</span>
					</label>

					<Button
						size='sm'
						color='dark'
						className='px-4 fw-semibold'
						onClick={() => triggerClose()}>
						Đóng
					</Button>
				</div>
			</div>
		</div>
	);

	return ReactDOM.createPortal(modalNode, document.body);
};

export default HomePromoModal;
