import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useTour } from '@reactour/tour';
import Button from '../bootstrap/Button';
import Icon from '../icon/Icon';
import showNotification from '../extras/showNotification';
import AuthContext from '../../contexts/authContext';
import { TOUR_CLOSED_EVENT, TOUR_SEEN_KEY } from '../../steps';
import { formatDateTime, IAnnouncement, IDepositBonusPromo } from '../../services/api';

const DISMISS_FOREVER_KEY = 's88_promo_dismissed_forever_sig';
const CLOSED_SESSION_KEY = 's88_promo_closed_session_sig';
const AUTO_ADVANCE_MS = 5000;
const HOLD_STOP_THRESHOLD_MS = 320;
const SWIPE_THRESHOLD_PX = 38;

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

interface ISlideItem {
	key: string;
	badge: string;
	badgeCls: string;
	icon: 'Campaign' | 'LocalOffer' | 'AutoAwesome' | 'NotificationsActive';
	title: string;
	content: string;
	dateText?: string;
	promoCode?: string;
	ctaLabel?: string;
	ctaUrl?: string;
}

interface IHomePromoModalProps {
	announcements: IAnnouncement[];
	bonusPromo?: IDepositBonusPromo | null;
	manualOpen: boolean;
	setManualOpen: (open: boolean) => void;
}

export const HomePromoModal: React.FC<IHomePromoModalProps> = ({
	announcements,
	bonusPromo,
	manualOpen,
	setManualOpen,
}) => {
	const navigate = useNavigate();
	const { isAdmin } = useContext(AuthContext);
	const { isOpen: isTourOpen } = useTour();
	const [tourFinishedTick, setTourFinishedTick] = useState<number>(0);
	const [autoOpen, setAutoOpen] = useState<boolean>(false);
	const [closing, setClosing] = useState<boolean>(false);
	const [activeSlideIdx, setActiveSlideIdx] = useState<number>(0);
	const [slideDir, setSlideDir] = useState<'next' | 'prev'>('next');
	const [dontShowAgain, setDontShowAgain] = useState<boolean>(false);
	// Auto-advance stops cleanly once the user swipes, taps a pager dot, or holds to read
	const [autoStopped, setAutoStopped] = useState<boolean>(false);
	const [isHolding, setIsHolding] = useState<boolean>(false);

	const closeTimerRef = useRef<number | null>(null);
	const autoTimerRef = useRef<number | null>(null);
	const holdStartTimerRef = useRef<number | null>(null);
	const remainingMsRef = useRef<number>(AUTO_ADVANCE_MS);
	const tickStartRef = useRef<number>(0);
	const dragStartXRef = useRef<number | null>(null);
	const dragStartYRef = useRef<number | null>(null);

	const slides = useMemo<ISlideItem[]>(() => {
		const list: ISlideItem[] = [];
		if (bonusPromo && bonusPromo.effective_percent > 0) {
			list.push({
				key: 'deposit-bonus',
				badge: `THƯỞNG NẠP +${bonusPromo.effective_percent}%`,
				badgeCls: 'bg-l10-success text-success',
				icon: 'LocalOffer',
				title:
					bonusPromo.label ||
					`Khuyến mãi nạp VietQR tặng thêm +${bonusPromo.effective_percent}%`,
				content: `Tự động cộng thêm +${
					bonusPromo.effective_percent
				}% giá trị vào ví khi nạp tiền${
					bonusPromo.end_at ? ` (áp dụng đến ${formatDateTime(bonusPromo.end_at)})` : ''
				}.`,
				ctaLabel: `Nạp nhận +${bonusPromo.effective_percent}%`,
				ctaUrl: '/deposit',
			});
		}

		announcements
			.filter((a) => Number(a.show_popup ?? 1) === 1)
			.forEach((a) => {
				const isPromo = a.category === 'promo';
				const isService = a.category === 'service';
				const isSystem = a.category === 'system' || a.level === 'danger';
				list.push({
					key: `ann-${a.id}`,
					badge:
						a.badge_text ||
						(isPromo
							? 'KHUYẾN MÃI HOT'
							: isService
							? 'DỊCH VỤ MỚI'
							: isSystem
							? 'LƯU Ý HỆ THỐNG'
							: 'THÔNG BÁO S88'),
					badgeCls: isPromo
						? 'bg-l10-warning text-warning'
						: isSystem
						? 'bg-l10-danger text-danger'
						: isService
						? 'bg-l10-info text-info'
						: 'bg-l10-primary text-primary',
					icon: isPromo ? 'LocalOffer' : isService ? 'AutoAwesome' : 'Campaign',
					title: a.title,
					content: a.content,
					dateText: formatDateTime(a.updated_at || a.created_at).split(' ')[0],
					promoCode: a.promo_code || undefined,
					ctaLabel: a.cta_label || undefined,
					ctaUrl: a.cta_url || undefined,
				});
			});

		return list;
	}, [announcements, bonusPromo]);

	const signature = useMemo(
		() => buildPromoSignature(announcements, bonusPromo),
		[announcements, bonusPromo],
	);

	// Listen for tour finish/skip so promo modal opens cleanly right after the tour closes
	useEffect(() => {
		const onTourClosed = () => {
			window.setTimeout(() => {
				setTourFinishedTick((t) => t + 1);
			}, 260);
		};
		window.addEventListener(TOUR_CLOSED_EVENT, onTourClosed);
		return () => window.removeEventListener(TOUR_CLOSED_EVENT, onTourClosed);
	}, []);

	// Pop up upon entering Dashboard ONLY when the onboarding tour is NOT pending or open
	useEffect(() => {
		if (slides.length === 0 || !signature) return;
		const tourPending = !isAdmin && localStorage.getItem(TOUR_SEEN_KEY) !== '1';
		if (isTourOpen || tourPending) return;

		const dismissedForever = localStorage.getItem(DISMISS_FOREVER_KEY) === signature;
		const closedSession = sessionStorage.getItem(CLOSED_SESSION_KEY) === signature;
		if (!dismissedForever && !closedSession) {
			setAutoStopped(false);
			setIsHolding(false);
			setAutoOpen(true);
		}
	}, [slides.length, signature, isAdmin, isTourOpen, tourFinishedTick]);

	useEffect(() => {
		if (manualOpen && signature) {
			setDontShowAgain(localStorage.getItem(DISMISS_FOREVER_KEY) === signature);
			setActiveSlideIdx(0);
			setSlideDir('next');
			setAutoStopped(false);
			setIsHolding(false);
		}
	}, [manualOpen, signature]);

	useEffect(() => {
		if (activeSlideIdx >= slides.length) setActiveSlideIdx(0);
	}, [activeSlideIdx, slides.length]);

	const visible = manualOpen || autoOpen;
	const current = slides[activeSlideIdx] || slides[0] || null;
	const isAutoPlaying = visible && !closing && slides.length > 1 && !autoStopped && !isHolding;

	useEffect(() => {
		remainingMsRef.current = AUTO_ADVANCE_MS;
		tickStartRef.current = 0;
	}, [activeSlideIdx, visible]);

	// Auto-advance to the next notice every 5s unless paused by hold or stopped by user swipe/interaction
	useEffect(() => {
		if (autoTimerRef.current) {
			window.clearTimeout(autoTimerRef.current);
			autoTimerRef.current = null;
		}
		if (!isAutoPlaying) return undefined;

		const delay = Math.max(80, remainingMsRef.current);
		tickStartRef.current = Date.now();
		autoTimerRef.current = window.setTimeout(() => {
			remainingMsRef.current = AUTO_ADVANCE_MS;
			tickStartRef.current = 0;
			setSlideDir('next');
			setActiveSlideIdx((prev) => (prev + 1) % slides.length);
		}, delay);

		return () => {
			if (autoTimerRef.current) {
				window.clearTimeout(autoTimerRef.current);
				autoTimerRef.current = null;
			}
			if (tickStartRef.current > 0) {
				const elapsed = Date.now() - tickStartRef.current;
				remainingMsRef.current = Math.max(80, remainingMsRef.current - elapsed);
				tickStartRef.current = 0;
			}
		};
	}, [isAutoPlaying, activeSlideIdx, slides.length]);

	const triggerClose = useCallback(() => {
		if (closing) return;
		if (signature) {
			sessionStorage.setItem(CLOSED_SESSION_KEY, signature);
			if (dontShowAgain) {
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
		}, 190);
	}, [closing, dontShowAgain, setManualOpen, signature]);

	useEffect(() => {
		if (!visible) return undefined;
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape') triggerClose();
			if (slides.length > 1 && e.key === 'ArrowRight') {
				setAutoStopped(true);
				setSlideDir('next');
				setActiveSlideIdx((prev) => (prev + 1) % slides.length);
			}
			if (slides.length > 1 && e.key === 'ArrowLeft') {
				setAutoStopped(true);
				setSlideDir('prev');
				setActiveSlideIdx((prev) => (prev - 1 + slides.length) % slides.length);
			}
		};
		document.addEventListener('keydown', onKeyDown);
		const prevOverflow = document.body.style.overflow;
		document.body.style.overflow = 'hidden';
		return () => {
			document.removeEventListener('keydown', onKeyDown);
			document.body.style.overflow = prevOverflow;
		};
	}, [visible, triggerClose, slides.length]);

	useEffect(
		() => () => {
			if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
			if (autoTimerRef.current) window.clearTimeout(autoTimerRef.current);
			if (holdStartTimerRef.current) window.clearTimeout(holdStartTimerRef.current);
		},
		[],
	);

	// Unified Pointer Press-Hold (pauses & locks reading) + Swipe Left/Right handler
	const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
		if (slides.length <= 1) return;
		const targetEl = e.target as HTMLElement | null;
		if (targetEl?.closest('button, a, input, label')) return;

		dragStartXRef.current = e.clientX;
		dragStartYRef.current = e.clientY;
		setIsHolding(true);

		if (holdStartTimerRef.current) window.clearTimeout(holdStartTimerRef.current);
		holdStartTimerRef.current = window.setTimeout(() => {
			// User intentionally pressed and held to read -> stop auto-advance cleanly
			setAutoStopped(true);
		}, HOLD_STOP_THRESHOLD_MS);
	};

	const finishPointerGesture = (endX?: number, endY?: number) => {
		if (holdStartTimerRef.current) {
			window.clearTimeout(holdStartTimerRef.current);
			holdStartTimerRef.current = null;
		}
		setIsHolding(false);

		if (
			slides.length > 1 &&
			dragStartXRef.current !== null &&
			dragStartYRef.current !== null &&
			endX !== undefined &&
			endY !== undefined
		) {
			const dx = endX - dragStartXRef.current;
			const dy = endY - dragStartYRef.current;
			if (Math.abs(dx) >= SWIPE_THRESHOLD_PX && Math.abs(dx) > Math.abs(dy)) {
				setAutoStopped(true);
				if (dx < 0) {
					setSlideDir('next');
					setActiveSlideIdx((prev) => (prev + 1) % slides.length);
				} else {
					setSlideDir('prev');
					setActiveSlideIdx((prev) => (prev - 1 + slides.length) % slides.length);
				}
			}
		}

		dragStartXRef.current = null;
		dragStartYRef.current = null;
	};

	const handleSelectDot = (idx: number) => {
		if (idx === activeSlideIdx) return;
		setAutoStopped(true);
		setSlideDir(idx > activeSlideIdx ? 'next' : 'prev');
		setActiveSlideIdx(idx);
	};

	const handleCopyCode = (code: string) => {
		setAutoStopped(true);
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
		}, 195);
	};

	if (!visible || (!current && !manualOpen)) return null;

	const modalNode = (
		<div
			className={`s88-notice-overlay ${closing ? 'is-closing' : ''}`}
			role='dialog'
			aria-modal='true'
			aria-labelledby='s88-notice-modal-title'
			onClick={(e) => {
				if (e.target === e.currentTarget) triggerClose();
			}}>
			<div
				className={`s88-notice-dialog ${closing ? 'is-closing' : ''}`}
				onPointerDown={handlePointerDown}
				onPointerUp={(e) => finishPointerGesture(e.clientX, e.clientY)}
				onPointerCancel={() => finishPointerGesture()}
				onPointerLeave={() => {
					if (isHolding) finishPointerGesture();
				}}>
				{/* Petite Centered Glowing Emblem Header (No corner X button - clean footer Close!) */}
				<div className='s88-notice-top-glow'>
					<div className='s88-notice-emblem-wrap'>
						<div className='s88-notice-icon-badge'>
							<Icon icon={current?.icon || 'Campaign'} size='2x' />
						</div>
					</div>
					{current && (
						<div>
							<span
								className={`badge ${current.badgeCls} rounded-pill px-3 py-1 fw-bold`}
								style={{ fontSize: '0.72rem', letterSpacing: '0.03em' }}>
								{current.badge}
							</span>
						</div>
					)}
				</div>

				{/* Compact Centered Swipeable Content */}
				<div
					className={`s88-notice-body ${
						slideDir === 'prev' ? 'is-slide-prev' : 'is-slide-next'
					}`}
					key={current?.key || 'empty'}>
					{current ? (
						<>
							<h5
								id='s88-notice-modal-title'
								className='fw-bold mb-2 lh-sm'
								style={{ fontSize: '1.08rem' }}>
								{current.title}
							</h5>
							<div
								className='small text-muted mb-3'
								style={{ whiteSpace: 'pre-line', lineHeight: 1.6 }}>
								{current.content}
							</div>

							<div className='d-flex flex-wrap align-items-center justify-content-center gap-2'>
								{current.promoCode && (
									<button
										type='button'
										className='s88-voucher-pill'
										onClick={() => handleCopyCode(current.promoCode || '')}>
										<span>{current.promoCode}</span>
										<Icon icon='ContentCopy' size='sm' />
									</button>
								)}
								{current.ctaUrl && (
									<Button
										size='sm'
										className='s88-hero-btn-primary fw-bold px-3 rounded-pill'
										onClick={() => handleGoCta(current.ctaUrl || '/new-order')}>
										{current.ctaLabel || 'Xem ngay'} →
									</Button>
								)}
							</div>
						</>
					) : (
						<div className='py-3 text-muted small'>
							Hiện chưa có thông báo khuyến mãi mới nào.
						</div>
					)}
				</div>

				{/* Minimal Dot Pager with Subtle 5s Auto-Fill Progress (only when 2+ notices) */}
				{slides.length > 1 && (
					<div className='s88-notice-dots pb-3'>
						{slides.map((s, idx) => {
							const isActive = idx === activeSlideIdx;
							return (
								<button
									key={s.key}
									type='button'
									aria-label={`Tin ${idx + 1}`}
									className={`s88-notice-dot-btn ${isActive ? 'is-active' : ''} ${
										isActive && !autoStopped ? 'is-auto' : ''
									} ${isActive && isHolding ? 'is-paused' : ''}`}
									onClick={() => handleSelectDot(idx)}>
									{isActive && !autoStopped && (
										<span
											key={`${s.key}-prog`}
											className='s88-notice-dot-fill'
										/>
									)}
								</button>
							);
						})}
					</div>
				)}

				{/* Minimal Footer: 1 Checkbox + 1 Close button */}
				<div className='s88-notice-footer'>
					<label
						htmlFor='s88-notice-skip-forever'
						className='form-check d-flex align-items-center gap-2 mb-0 cursor-pointer'>
						<input
							id='s88-notice-skip-forever'
							type='checkbox'
							className='form-check-input mt-0 cursor-pointer'
							checked={dontShowAgain}
							onChange={(e) => setDontShowAgain(e.target.checked)}
						/>
						<span className='text-muted fw-medium' style={{ fontSize: '0.78rem' }}>
							Không hiển thị lại
						</span>
					</label>

					<Button
						size='sm'
						color='dark'
						className='px-3 fw-semibold'
						onClick={triggerClose}>
						Đóng
					</Button>
				</div>
			</div>
		</div>
	);

	return ReactDOM.createPortal(modalNode, document.body);
};

export default HomePromoModal;
