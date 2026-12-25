import React from 'react';
import { useNavigate } from 'react-router-dom';
import Header, { HeaderLeft, HeaderRight } from '../../../layout/Header/Header';
import Button from '../../../components/bootstrap/Button';
import Icon from '../../../components/icon/Icon';
import LanguageToggleButton from '../../../components/s88/LanguageToggleButton';

const AdminHeader = () => {
	const navigate = useNavigate();

	return (
		<Header>
			<HeaderLeft>
				<div className='d-flex align-items-center gap-2 flex-wrap'>
					<span
						className='badge px-3 py-2 rounded-pill fw-bold d-inline-flex align-items-center text-white'
						style={{ backgroundColor: '#0f172a', letterSpacing: '0.04em' }}>
						<Icon
							icon='AdminPanelSettings'
							size='sm'
							color='warning'
							className='me-1'
						/>
						S88 ADMIN STUDIO
					</span>
					<Button
						color='light'
						isLight
						size='sm'
						icon='Edit'
						className='d-none d-md-inline-flex border'
						onClick={() => navigate('/admin/cms')}>
						Nội dung &amp; Bật/Tắt Web
					</Button>
					<Button
						color='light'
						isLight
						size='sm'
						icon='SyncAlt'
						className='d-none d-md-inline-flex border'
						onClick={() => navigate('/admin/provider')}>
						Đa Nguồn API &amp; VietQR
					</Button>
				</div>
			</HeaderLeft>

			<HeaderRight>
				<div className='row g-2 align-items-center'>
					<div className='col-auto'>
						<Button
							color='primary'
							isLight
							size='sm'
							icon='OpenInNew'
							onClick={() => navigate('/landing')}>
							Xem Web công khai
						</Button>
					</div>
					<div className='col-auto'>
						<LanguageToggleButton variant='compact' />
					</div>
				</div>
			</HeaderRight>
		</Header>
	);
};

export default AdminHeader;
