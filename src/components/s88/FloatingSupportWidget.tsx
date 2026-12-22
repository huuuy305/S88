import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import classNames from 'classnames';
import Icon from '../icon/Icon';
import useDarkMode from '../../hooks/useDarkMode';
import { apiRequest } from '../../services/api';

interface ISupportSiteInfo {
	name?: string;
	support_zalo?: string;
	support_telegram?: string;
	support_facebook?: string;
	support_hotline?: string;
	support_hours?: string;
}

const ChatBubbleSvg: React.FC = () => (
	<svg width='18' height='18' viewBox='0 0 24 24' fill='none' aria-hidden='true'>
		<path
			d='M12 3C6.8 3 2.5 6.8 2.5 11.4C2.5 13.8 3.6 16 5.5 17.5L4.6 21L8.5 19.3C9.6 19.6 10.8 19.8 12 19.8C17.2 19.8 21.5 16 21.5 11.4C21.5 6.8 17.2 3 12 3Z'
			stroke='currentColor'
			strokeWidth='2'
			strokeLinecap='round'
			strokeLinejoin='round'
		/>
		<circle cx='8.5' cy='11.5' r='1.15' fill='currentColor' />
		<circle cx='12' cy='11.5' r='1.15' fill='currentColor' />
		<circle cx='15.5' cy='11.5' r='1.15' fill='currentColor' />
	</svg>
);

const ZaloSvg: React.FC = () => (
	<svg width='18' height='18' viewBox='0 0 24 24' fill='none' aria-hidden='true'>
		<rect x='2' y='2' width='20' height='20' rx='6' fill='#0068FF' />
		<text
			x='12'
			y='15.5'
			textAnchor='middle'
			fill='#FFFFFF'
			fontSize='8.5'
			fontWeight='800'
			fontFamily='Inter, system-ui, sans-serif'>
			Zalo
		</text>
	</svg>
);

const TelegramSvg: React.FC = () => (
	<svg width='18' height='18' viewBox='0 0 24 24' fill='none' aria-hidden='true'>
		<circle cx='12' cy='12' r='10' fill='#229ED9' />
		<path
			d='M16.9 7.8L15.1 16.4C14.95 17 14.6 17.15 14.1 16.87L11.4 14.88L10.1 16.13C9.95 16.28 9.83 16.4 9.55 16.4L9.75 13.64L14.78 9.1C15 8.9 14.73 8.8 14.44 8.98L8.22 12.9L5.54 12.06C4.96 11.88 4.95 11.48 5.66 11.2L16.12 7.17C16.6 6.99 17.03 7.28 16.9 7.8Z'
			fill='#FFFFFF'
		/>
	</svg>
);

const FacebookSvg: React.FC = () => (
	<svg width='18' height='18' viewBox='0 0 24 24' fill='none' aria-hidden='true'>
		<circle cx='12' cy='12' r='10' fill='#1877F2' />
		<path
			d='M13.3 18.5V12.6H15.3L15.6 10.3H13.3V8.8C13.3 8.15 13.5 7.7 14.45 7.7H15.7V5.65C15.48 5.62 14.75 5.55 13.9 5.55C12.1 5.55 10.9 6.65 10.9 8.65V10.3H8.9V12.6H10.9V18.5H13.3Z'
			fill='#FFFFFF'
		/>
	</svg>
);

const FloatingSupportWidget = () => {
	const { darkModeStatus } = useDarkMode();
	const location = useLocation();
	const navigate = useNavigate();
	const wrapRef = useRef<HTMLDivElement | null>(null);

	const [open, setOpen] = useState<boolean>(false);
	const [copied, setCopied] = useState<boolean>(false);
	const [info, setInfo] = useState<ISupportSiteInfo | null>(null);

	const isHidden =
		location.pathname.startsWith('/admin') ||
		location.pathname.startsWith('/auth-pages') ||
		location.pathname === '/login' ||
		location.pathname === '/register';

	useEffect(() => {
		if (isHidden) return undefined;
		let mounted = true;
		apiRequest<{ site: ISupportSiteInfo }>('/api/public/overview')
			.then((res) => {
				if (mounted) setInfo(res.site || null);
			})
			.catch(() => {});
		return () => {
			mounted = false;
		};
	}, [isHidden]);

	// Close on click outside or ESC key
	useEffect(() => {
		if (!open) return undefined;
		const onMouseDown = (e: MouseEvent) => {
			if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
				setOpen(false);
			}
		};
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape') setOpen(false);
		};
		document.addEventListener('mousedown', onMouseDown);
		document.addEventListener('keydown', onKeyDown);
		return () => {
			document.removeEventListener('mousedown', onMouseDown);
			document.removeEventListener('keydown', onKeyDown);
		};
	}, [open]);

	if (isHidden) {
		return null;
	}

	const brandName = info?.name || 'S88 Social Media';
	const hotline = info?.support_hotline || '';

	const handleCopyHotline = (e: React.MouseEvent) => {
		e.preventDefault();
		e.stopPropagation();
		if (!hotline) return;
		navigator.clipboard?.writeText(hotline).catch(() => {});
		setCopied(true);
		window.setTimeout(() => setCopied(false), 1800);
	};

	return (
		<div
			ref={wrapRef}
			className={classNames('s88-floating-support', { 'is-dark': darkModeStatus })}>
			{open && (
				<div className='s88-support-drawer' role='dialog' aria-label='Trung tâm hỗ trợ'>
					{/* Top Concierge Header */}
					<div className='s88-support-head'>
						<div className='d-flex align-items-center gap-2'>
							<span className='s88-support-avatar'>
								<img
									src={`${
										process.env.PUBLIC_URL || ''
									}/assets/s88/s88-logo.png?v=3`}
									alt='S88'
								/>
								<span className='s88-support-online' />
							</span>
							<div>
								<div className='fw-bold text-white' style={{ fontSize: '0.9rem' }}>
									{brandName}
								</div>
								<div className='s88-support-sub'>Trực tuyến • Phản hồi ~2 phút</div>
							</div>
						</div>
						<button
							type='button'
							className='s88-support-close'
							aria-label='Đóng hộp hỗ trợ'
							onClick={() => setOpen(false)}>
							<Icon icon='Close' size='sm' />
						</button>
					</div>

					{/* Working Hours Pill */}
					<div className='s88-support-body'>
						<div className='s88-support-hours'>
							<Icon icon='Schedule' size='sm' />
							<span>
								Giờ trực:{' '}
								<strong>{info?.support_hours || '08:00 - 24:00 hằng ngày'}</strong>
							</span>
						</div>

						{/* Direct Channels */}
						<div className='d-flex flex-column gap-2 mt-3'>
							{info?.support_zalo && (
								<a
									href={info.support_zalo}
									target='_blank'
									rel='noreferrer'
									className='s88-support-item'>
									<span className='s88-support-ico'>
										<ZaloSvg />
									</span>
									<span className='flex-grow-1 min-w-0'>
										<span className='s88-support-item-title'>
											Chat Zalo CSKH
										</span>
										<span className='s88-support-item-sub'>
											Tư vấn &amp; hỗ trợ nạp tiền nhanh
										</span>
									</span>
									<Icon
										icon='ChevronRight'
										size='sm'
										className='s88-support-chev'
									/>
								</a>
							)}

							{info?.support_telegram && (
								<a
									href={info.support_telegram}
									target='_blank'
									rel='noreferrer'
									className='s88-support-item'>
									<span className='s88-support-ico'>
										<TelegramSvg />
									</span>
									<span className='flex-grow-1 min-w-0'>
										<span className='s88-support-item-title'>
											Telegram Hỗ Trợ
										</span>
										<span className='s88-support-item-sub'>
											Xử lý đơn, bảo hành &amp; API đại lý
										</span>
									</span>
									<Icon
										icon='ChevronRight'
										size='sm'
										className='s88-support-chev'
									/>
								</a>
							)}

							{info?.support_facebook && (
								<a
									href={info.support_facebook}
									target='_blank'
									rel='noreferrer'
									className='s88-support-item'>
									<span className='s88-support-ico'>
										<FacebookSvg />
									</span>
									<span className='flex-grow-1 min-w-0'>
										<span className='s88-support-item-title'>
											Fanpage Facebook
										</span>
										<span className='s88-support-item-sub'>
											Cập nhật ưu đãi &amp; chăm sóc khách
										</span>
									</span>
									<Icon
										icon='ChevronRight'
										size='sm'
										className='s88-support-chev'
									/>
								</a>
							)}

							{hotline && (
								<a
									href={`tel:${hotline.replace(/\s+/g, '')}`}
									className='s88-support-item'>
									<span className='s88-support-ico is-green'>
										<Icon icon='Call' size='sm' />
									</span>
									<span className='flex-grow-1 min-w-0'>
										<span className='s88-support-item-title'>
											Hotline: {hotline}
										</span>
										<span className='s88-support-item-sub'>
											Gọi trực tiếp hoặc sao chép số
										</span>
									</span>
									<button
										type='button'
										className='s88-support-copy'
										onClick={handleCopyHotline}>
										{copied ? 'Đã chép' : 'Chép'}
									</button>
								</a>
							)}
						</div>

						{/* Primary Ticket CTA */}
						<button
							type='button'
							className='s88-support-cta mt-3'
							onClick={() => {
								setOpen(false);
								navigate('/tickets');
							}}>
							<Icon icon='VerifiedUser' size='sm' />
							<span>Gửi yêu cầu bảo hành / Hỗ trợ</span>
							<Icon icon='ArrowForward' size='sm' className='ms-auto' />
						</button>

						<div className='text-center mt-2'>
							<button
								type='button'
								className='s88-support-link'
								onClick={() => {
									setOpen(false);
									navigate('/terms');
								}}>
								Xem chính sách bảo hành &amp; điều khoản →
							</button>
						</div>
					</div>
				</div>
			)}

			{/* Modern 2027 Floating Trigger Capsule */}
			<button
				type='button'
				className={classNames('s88-floating-fab', { 'is-open': open })}
				aria-label={open ? 'Đóng kênh hỗ trợ' : 'Mở kênh hỗ trợ nhanh S88 Social Media'}
				aria-expanded={open}
				onClick={() => setOpen((prev) => !prev)}>
				<span className='s88-fab-icon'>
					{open ? <Icon icon='Close' size='lg' /> : <ChatBubbleSvg />}
					{!open && <span className='s88-fab-dot' />}
				</span>
				{!open && <span className='s88-fab-label d-none d-sm-inline'>Hỗ trợ</span>}
			</button>
		</div>
	);
};

export default FloatingSupportWidget;
