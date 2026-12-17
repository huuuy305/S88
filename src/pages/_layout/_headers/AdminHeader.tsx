import React from 'react';
import { useNavigate } from 'react-router-dom';
import Header, { HeaderLeft, HeaderRight } from '../../../layout/Header/Header';
import Button, { IButtonProps } from '../../../components/bootstrap/Button';
import useDarkMode from '../../../hooks/useDarkMode';
import Icon from '../../../components/icon/Icon';
import Popovers from '../../../components/bootstrap/Popovers';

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
					<span className='badge bg-warning text-dark px-3 py-2 rounded-pill fw-bold d-inline-flex align-items-center'>
						<Icon icon='AdminPanelSettings' size='sm' className='me-1' />
						KHU VỰC QUẢN TRỊ ADMIN
					</span>
					<Button
						color='primary'
						isLight
						size='sm'
						icon='Edit'
						className='d-none d-md-inline-flex'
						onClick={() => navigate('/admin/cms')}>
						Sửa Giao diện & Nội dung Web
					</Button>
					<Button
						color='success'
						isLight
						size='sm'
						icon='SyncAlt'
						className='d-none d-md-inline-flex'
						onClick={() => navigate('/admin/provider')}>
						Đa Nguồn API & VietQR
					</Button>
				</div>
			</HeaderLeft>

			<HeaderRight>
				<div className='row g-2 align-items-center'>
					<div className='col-auto'>
						<Button
							color='info'
							isLight
							icon='OpenInNew'
							onClick={() => navigate('/landing')}>
							Xem Web công khai
						</Button>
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
								icon={darkModeStatus ? 'DarkMode' : 'LightMode'}
								onClick={() => setDarkModeStatus(!darkModeStatus)}
								aria-label='Toggle dark mode'
							/>
						</Popovers>
					</div>
				</div>
			</HeaderRight>
		</Header>
	);
};

export default AdminHeader;
