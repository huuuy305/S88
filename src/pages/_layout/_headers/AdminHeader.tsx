import React from 'react';
import { useNavigate } from 'react-router-dom';
import Header, { HeaderLeft, HeaderRight } from '../../../layout/Header/Header';
import Button, { IButtonProps } from '../../../components/bootstrap/Button';
import useDarkMode from '../../../hooks/useDarkMode';
import Icon from '../../../components/icon/Icon';
import Popovers from '../../../components/bootstrap/Popovers';
import LanguageToggleButton from '../../../components/s88/LanguageToggleButton';

const AdminHeader = () => {
	const { darkModeStatus, setDarkModeStatus } = useDarkMode();
	const navigate = useNavigate();

	const styledBtn: IButtonProps = {
		color: darkModeStatus ? 'dark' : 'light',
		hoverShadow: 'default',
		isLight: !darkModeStatus,
		size: 'lg',
	};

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
					<div className='col-auto'>
						<Popovers
							trigger='hover'
							desc={
								darkModeStatus ? 'Chuyển giao diện Sáng' : 'Chuyển giao diện Tối'
							}>
							<Button
								// eslint-disable-next-line react/jsx-props-no-spreading
								{...styledBtn}
								size='sm'
								icon={darkModeStatus ? 'LightMode' : 'DarkMode'}
								onClick={() => setDarkModeStatus(!darkModeStatus)}
								aria-label='Đổi chế độ sáng tối'
							/>
						</Popovers>
					</div>
				</div>
			</HeaderRight>
		</Header>
	);
};

export default AdminHeader;
