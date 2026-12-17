import React, { useContext } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import classNames from 'classnames';
import Icon from '../icon/Icon';
import SiteConfigContext from '../../contexts/siteConfigContext';

/**
 * Unified S88 Signature Segmented Hub Bar uniting SMM Single Order, Smart Combos & 0đ Trial,
 * Monthly VIP Subscriptions, and Service Status Updates under 1 clean sidebar destination.
 */
export const SmmHubTabs = () => {
	const { modules } = useContext(SiteConfigContext);
	const location = useLocation();
	const navigate = useNavigate();

	const isSingle = location.pathname === '/new-order';
	const isCombo = location.pathname === '/combos';
	const isVip = location.pathname === '/vip';
	const isUpdates = location.pathname === '/updates';

	return (
		<div className='mb-4'>
			<div className='s88-hub-bar' role='tablist' aria-label='Phân hệ dịch vụ MXH'>
				<button
					type='button'
					role='tab'
					aria-selected={isSingle}
					className={classNames('s88-hub-tab', { active: isSingle })}
					onClick={() => navigate('/new-order')}>
					<Icon icon='AddShoppingCart' size='md' />
					<span>Đặt đơn lẻ</span>
				</button>
				{modules.combos && (
					<button
						type='button'
						role='tab'
						aria-selected={isCombo}
						className={classNames('s88-hub-tab', { active: isCombo })}
						onClick={() => navigate('/combos')}>
						<Icon icon='AutoAwesome' size='md' />
						<span>Combo 1 chạm &amp; 0đ</span>
					</button>
				)}
				{modules.vip && (
					<button
						type='button'
						role='tab'
						aria-selected={isVip}
						className={classNames('s88-hub-tab', { active: isVip })}
						onClick={() => navigate('/vip')}>
						<Icon icon='WorkspacePremium' size='md' />
						<span>Gói VIP tháng</span>
					</button>
				)}
				{modules.updates && (
					<button
						type='button'
						role='tab'
						aria-selected={isUpdates}
						className={classNames('s88-hub-tab', { active: isUpdates })}
						onClick={() => navigate('/updates')}>
						<Icon icon='Timeline' size='md' />
						<span>Trạng thái Server</span>
					</button>
				)}
			</div>
		</div>
	);
};

/**
 * Unified S88 Signature Segmented Hub Bar uniting SMM Order History & Purchased Digital Resources
 * under 1 clean sidebar destination ("Lịch sử đơn hàng").
 */
export const OrderHistoryHubTabs = () => {
	const { modules } = useContext(SiteConfigContext);
	const location = useLocation();
	const navigate = useNavigate();

	if (!modules.resources) return null;

	const isSmm = location.pathname === '/orders';
	const isRes = location.pathname === '/my-resources';

	return (
		<div className='mb-4'>
			<div className='s88-hub-bar' role='tablist' aria-label='Lịch sử đơn hàng'>
				<button
					type='button'
					role='tab'
					aria-selected={isSmm}
					className={classNames('s88-hub-tab', { active: isSmm })}
					onClick={() => navigate('/orders')}>
					<Icon icon='ReceiptLong' size='md' />
					<span>Lịch sử đơn MXH</span>
				</button>
				<button
					type='button'
					role='tab'
					aria-selected={isRes}
					className={classNames('s88-hub-tab', { active: isRes })}
					onClick={() => navigate('/my-resources')}>
					<Icon icon='Storefront' size='md' />
					<span>Tài nguyên đã mua &amp; Bảo hành</span>
				</button>
			</div>
		</div>
	);
};
