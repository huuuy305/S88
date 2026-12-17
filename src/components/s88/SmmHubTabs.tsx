import React, { useContext } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Button from '../bootstrap/Button';
import SiteConfigContext from '../../contexts/siteConfigContext';

/**
 * Reusable 1-click Hub Tab Switcher uniting SMM Single Order, Smart Combos & 0đ Trial,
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
		<div className='d-flex flex-wrap gap-2 mb-4'>
			<Button
				size='sm'
				color={isSingle ? 'primary' : 'light'}
				isLight={!isSingle}
				icon='AddShoppingCart'
				onClick={() => navigate('/new-order')}>
				Đặt đơn lẻ
			</Button>
			{modules.combos && (
				<Button
					size='sm'
					color={isCombo ? 'warning' : 'light'}
					isLight={!isCombo}
					icon='AutoAwesome'
					onClick={() => navigate('/combos')}>
					Combo 1 chạm &amp; 0đ
				</Button>
			)}
			{modules.vip && (
				<Button
					size='sm'
					color={isVip ? 'info' : 'light'}
					isLight={!isVip}
					icon='WorkspacePremium'
					onClick={() => navigate('/vip')}>
					Gói VIP Tự động tháng
				</Button>
			)}
			{modules.updates && (
				<Button
					size='sm'
					color={isUpdates ? 'success' : 'light'}
					isLight={!isUpdates}
					icon='Timeline'
					onClick={() => navigate('/updates')}>
					Nhật ký &amp; Sức khỏe Server
				</Button>
			)}
		</div>
	);
};

/**
 * Reusable 1-click Hub Tab Switcher uniting SMM Order History & Purchased Digital Resources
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
		<div className='d-flex flex-wrap gap-2 mb-4'>
			<Button
				size='sm'
				color={isSmm ? 'primary' : 'light'}
				isLight={!isSmm}
				icon='ReceiptLong'
				onClick={() => navigate('/orders')}>
				Lịch sử đơn MXH (SMM)
			</Button>
			<Button
				size='sm'
				color={isRes ? 'info' : 'light'}
				isLight={!isRes}
				icon='Storefront'
				onClick={() => navigate('/my-resources')}>
				Tài nguyên đã mua &amp; Bảo hành
			</Button>
		</div>
	);
};
