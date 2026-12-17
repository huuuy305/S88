import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import classNames from 'classnames';
import Icon from '../icon/Icon';
import Button from '../bootstrap/Button';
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

const FloatingSupportWidget = () => {
	const { darkModeStatus } = useDarkMode();
	const location = useLocation();
	const navigate = useNavigate();

	const [open, setOpen] = useState<boolean>(false);
	const [info, setInfo] = useState<ISupportSiteInfo | null>(null);

	const isHidden =
		location.pathname.startsWith('/admin') ||
		location.pathname.startsWith('/auth-pages') ||
		location.pathname === '/login' ||
		location.pathname === '/register';

	useEffect(() => {
		if (isHidden) return;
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

	if (isHidden) {
		return null;
	}

	return (
		<div className='s88-floating-support'>
			{open && (
				<div
					className={classNames('s88-floating-panel border', {
						'bg-white text-dark': !darkModeStatus,
						'bg-dark text-light border-secondary': darkModeStatus,
					})}>
					<div className='d-flex justify-content-between align-items-center mb-2'>
						<div className='fw-bold small d-flex align-items-center gap-2'>
							<span className='s88-pulse-dot' />
							<span>Hỗ trợ {info?.name || 'S88 Social Media'}</span>
						</div>
						<button
							type='button'
							className='btn btn-sm p-0 text-muted'
							aria-label='Đóng hộp hỗ trợ'
							onClick={() => setOpen(false)}>
							<Icon icon='Cancel' size='lg' />
						</button>
					</div>
					<div className='small text-muted mb-3'>
						Giờ trực:{' '}
						<strong>{info?.support_hours || '08:00 - 24:00 hằng ngày'}</strong>
					</div>
					<div className='d-flex flex-column gap-2'>
						{info?.support_zalo && (
							<a
								href={info.support_zalo}
								target='_blank'
								rel='noreferrer'
								className='btn btn-sm btn-light-info fw-semibold d-flex align-items-center justify-content-between'>
								<span>Chat Zalo CSKH</span>
								<Icon icon='OpenInNew' size='sm' />
							</a>
						)}
						{info?.support_telegram && (
							<a
								href={info.support_telegram}
								target='_blank'
								rel='noreferrer'
								className='btn btn-sm btn-light-primary fw-semibold d-flex align-items-center justify-content-between'>
								<span>Nhắn Telegram 24/7</span>
								<Icon icon='Send' size='sm' />
							</a>
						)}
						{info?.support_facebook && (
							<a
								href={info.support_facebook}
								target='_blank'
								rel='noreferrer'
								className='btn btn-sm btn-light-secondary fw-semibold d-flex align-items-center justify-content-between'>
								<span>Fanpage Facebook</span>
								<Icon icon='CustomFacebook' size='sm' />
							</a>
						)}
						{info?.support_hotline && (
							<a
								href={`tel:${info.support_hotline.replace(/\s+/g, '')}`}
								className='btn btn-sm btn-light-success fw-semibold d-flex align-items-center justify-content-between'>
								<span>Hotline: {info.support_hotline}</span>
								<Icon icon='SupportAgent' size='sm' />
							</a>
						)}
						<Button
							size='sm'
							color='primary'
							icon='Forum'
							className='w-100 mt-1'
							onClick={() => {
								setOpen(false);
								navigate('/tickets');
							}}>
							Gửi phiếu bảo hành / hỗ trợ
						</Button>
					</div>
				</div>
			)}

			<button
				type='button'
				className='s88-floating-fab'
				aria-label='Mở kênh hỗ trợ nhanh S88 Social Media'
				onClick={() => setOpen((prev) => !prev)}>
				<Icon icon={open ? 'Cancel' : 'SupportAgent'} size='2x' />
			</button>
		</div>
	);
};

export default FloatingSupportWidget;
