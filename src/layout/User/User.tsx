import React, { useState, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import classNames from 'classnames';
import { demoPagesMenu } from '../../menu';
import useDarkMode from '../../hooks/useDarkMode';
import Collapse from '../../components/bootstrap/Collapse';
import { NavigationLine } from '../Navigation/Navigation';
import Icon from '../../components/icon/Icon';
import useNavigationItemHandle from '../../hooks/useNavigationItemHandle';
import AuthContext from '../../contexts/authContext';

const User = () => {
	const { currentUser, logout } = useContext(AuthContext);
	const navigate = useNavigate();
	const handleItem = useNavigationItemHandle();
	const { darkModeStatus, setDarkModeStatus } = useDarkMode();
	const [collapseStatus, setCollapseStatus] = useState<boolean>(false);

	if (!currentUser) return null;

	const initials = (currentUser.full_name || currentUser.username || 'S8')
		.split(' ')
		.filter(Boolean)
		.slice(-2)
		.map((part) => part[0]?.toUpperCase())
		.join('');

	return (
		<>
			<div
				className={classNames('user', { open: collapseStatus })}
				role='presentation'
				onClick={() => setCollapseStatus(!collapseStatus)}>
				<div className='user-avatar'>
					<div
						className='d-flex align-items-center justify-content-center rounded-circle fw-bold text-white'
						style={{
							width: 42,
							height: 42,
							background: 'linear-gradient(135deg, #6c5dd3 0%, #4d69fa 100%)',
							fontSize: '0.95rem',
						}}>
						{initials}
					</div>
				</div>
				<div className='user-info'>
					<div className='user-name'>{currentUser.full_name || currentUser.username}</div>
					<div className='user-sub-title'>
						@{currentUser.username} •{' '}
						{currentUser.role === 'admin' ? 'Admin' : currentUser.tier_label}
					</div>
				</div>
			</div>

			<Collapse isOpen={collapseStatus} className='user-menu'>
				<nav aria-label='aside-bottom-user-menu'>
					<div className='navigation'>
						<div
							role='presentation'
							className='navigation-item cursor-pointer'
							onClick={() => {
								navigate('/profile');
								handleItem();
							}}>
							<span className='navigation-link navigation-link-pill'>
								<span className='navigation-link-info'>
									<Icon icon='ManageAccounts' className='navigation-icon' />
									<span className='navigation-text'>Tài khoản & Cấp bậc</span>
								</span>
							</span>
						</div>
						<div
							role='presentation'
							className='navigation-item cursor-pointer'
							onClick={() => {
								setDarkModeStatus(!darkModeStatus);
								handleItem();
							}}>
							<span className='navigation-link navigation-link-pill'>
								<span className='navigation-link-info'>
									<Icon
										icon={darkModeStatus ? 'DarkMode' : 'LightMode'}
										color={darkModeStatus ? 'info' : 'warning'}
										className='navigation-icon'
									/>
									<span className='navigation-text'>
										{darkModeStatus
											? 'Chế độ tối (Dark)'
											: 'Chế độ sáng (Light)'}
									</span>
								</span>
							</span>
						</div>
					</div>
				</nav>
				<NavigationLine />
				<nav aria-label='aside-bottom-user-menu-2'>
					<div className='navigation'>
						<div
							role='presentation'
							className='navigation-item cursor-pointer'
							onClick={() => {
								logout();
								navigate(`/${demoPagesMenu.login.path}`);
							}}>
							<span className='navigation-link navigation-link-pill'>
								<span className='navigation-link-info'>
									<Icon
										icon='Logout'
										color='danger'
										className='navigation-icon'
									/>
									<span className='navigation-text'>Đăng xuất</span>
								</span>
							</span>
						</div>
					</div>
				</nav>
			</Collapse>
		</>
	);
};

export default User;
