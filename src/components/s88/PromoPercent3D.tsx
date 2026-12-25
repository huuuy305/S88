import React, { FC } from 'react';
import classNames from 'classnames';

interface IPromoPercent3DProps {
	value: number | string;
	showPlus?: boolean;
	compact?: boolean;
	className?: string;
}

/**
 * Clean, calm, high-contrast champagne-gold numeral display.
 * Dynamically renders ANY percentage configured in Admin Studio without visual clutter.
 */
const PromoPercent3D: FC<IPromoPercent3DProps> = ({
	value,
	showPlus = false,
	compact = false,
	className,
}) => {
	const cleanNum = String(value ?? 0).replace(/[^0-9]/g, '') || '0';
	const displayText = showPlus ? `+${cleanNum}` : cleanNum;

	return (
		<div
			className={classNames('s88-promo-metric', { 'is-compact': compact }, className)}
			role='img'
			aria-label={`${displayText}%`}>
			<span className='s88-promo-metric-num s88-num'>{displayText}</span>
			<span className='s88-promo-metric-pct'>%</span>
		</div>
	);
};

export default PromoPercent3D;
