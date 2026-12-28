import React, { FC } from 'react';
import classNames from 'classnames';

interface IPromoPercent3DProps {
	value: number | string;
	showPlus?: boolean;
	compact?: boolean;
	className?: string;
}

/**
 * Displays the studio-rendered 3D brushed champagne-gold folded-ribbon `10%` sculpture
 * (matching the visual DNA of `crest-6plus.png`).
 * Falls back to clean, zero-overlap pure-CSS brushed champagne-gold typography for any
 * custom percentage configured in Admin CMS or compact previews.
 */
const PromoPercent3D: FC<IPromoPercent3DProps> = ({
	value,
	showPlus = false,
	compact = false,
	className,
}) => {
	const publicBase = process.env.PUBLIC_URL || '';
	const cleanNum = String(value ?? 0).replace(/[^0-9]/g, '') || '0';
	const useSculptedRibbon = cleanNum === '10' && !showPlus && !compact;

	if (useSculptedRibbon) {
		return (
			<div
				className={classNames('s88-promo-ribbon-stage', className)}
				role='img'
				aria-label='10%'>
				<img
					src={`${publicBase}/assets/s88/promo-10-ribbon.png?v=1`}
					alt='Ưu đãi tối đa 10%'
					className='s88-promo-ribbon-img'
				/>
			</div>
		);
	}

	const numText = showPlus ? `+${cleanNum}` : cleanNum;

	return (
		<div
			className={classNames('s88-promo-metric', { 'is-compact': compact }, className)}
			role='img'
			aria-label={`${numText}%`}>
			<span className='s88-promo-metric-num s88-num'>{numText}</span>
			<span className='s88-promo-metric-pct'>%</span>
		</div>
	);
};

export default PromoPercent3D;
