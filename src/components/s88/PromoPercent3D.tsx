import React, { FC } from 'react';
import classNames from 'classnames';

interface IPromoPercent3DProps {
	value: number | string;
	showPlus?: boolean;
	compact?: boolean;
	className?: string;
}

/**
 * Displays a razor-sharp photorealistic 3D 24K Champagne-Gold `10%` sculpture by default.
 * Automatically switches to a crisp brushed-gold metallic typographic lockup whenever Admin
 * changes the max tier discount or deposit bonus to any custom percentage.
 */
const PromoPercent3D: FC<IPromoPercent3DProps> = ({
	value,
	showPlus = false,
	compact = false,
	className,
}) => {
	const publicBase = process.env.PUBLIC_URL || '';
	const cleanNum = String(value ?? 0).replace(/[^0-9]/g, '') || '0';
	const useSculptedGold = cleanNum === '10' && !showPlus && !compact;

	if (useSculptedGold) {
		return (
			<div className={classNames('s88-gold3d-stage', className)} role='img' aria-label='10%'>
				<img
					src={`${publicBase}/assets/s88/promo-10-gold.png?v=1`}
					alt='Ưu đãi tối đa 10%'
					className='s88-gold3d-img'
				/>
			</div>
		);
	}

	const displayText = showPlus ? `+${cleanNum}` : cleanNum;

	return (
		<div
			className={classNames('s88-gold-dyn-wrap', { 'is-compact': compact }, className)}
			role='img'
			aria-label={`${displayText}%`}>
			<span className='s88-gold-dyn-num s88-num'>{displayText}</span>
			<span className='s88-gold-dyn-pct'>%</span>
		</div>
	);
};

export default PromoPercent3D;
