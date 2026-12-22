import React, { useState, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import classNames from 'classnames';
import { demoPagesMenu } from '../../menu';
import Collapse from '../../components/bootstrap/Collapse';
import { NavigationLine } from '../Navigation/Navigation';
import Icon from '../../components/icon/Icon';
import useNavigationItemHandle from '../../hooks/useNavigationItemHandle';
import AuthContext from '../../contexts/authContext';
import AppearanceContext from '../../contexts/appearanceContext';
import UserAvatar from '../../components/s88/UserAvatar';

const EFFECT_BADGE_MAP: Record<string, string> = {
	tet: 'Tết',
	noel: 'Noel',
	trungthu: 'Trung Thu',
};

const User = () => {
	const { currentUser, logout } = useContext(AuthContext);
	const { settings: appearance, openSettingsModal } = useContext(AppearanceContext);
	const navigate = useNavigate();
	const handleItem = useNavigationItemHandle();
	const [collapseStatus, setCollapseStatus] = useState<boolean>(false);

	if (!currentUser) return null;

	return (
		<>
			<div
				className={classNames('user', { open: collapseStatus })}
				role='presentation'
				onClick={() => setCollapseStatus(!collapseStatus)}>
				<div className='user-avatar'>
					<UserAvatar user={currentUser} size={42} />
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
								navigate('/terms');
								handleItem();
							}}>
							<span className='navigation-link navigation-link-pill'>
								<span className='navigation-link-info'>
									<Icon icon='Gavel' className='navigation-icon' />
									<span className='navigation-text'>Điều khoản sử dụng</span>
								</span>
							</span>
						</div>
						<div
							role='presentation'
							className='navigation-item cursor-pointer'
							onClick={() => {
								openSettingsModal();
								handleItem();
							}}>
							<span className='navigation-link navigation-link-pill'>
								<span className='navigation-link-info'>
									<Icon
										icon='AutoAwesome'
										color='warning'
										className='navigation-icon'
									/>
									<span className='navigation-text'>
										Giao diện &amp; Hiệu ứng
									</span>
								</span>
								{appearance.effect !== 'default' && (
									<span className='navigation-link-extra'>
										<span className='badge bg-warning text-dark rounded-pill'>
											{EFFECT_BADGE_MAP[appearance.effect] || 'Mới'}
										</span>
									</span>
								)}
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
