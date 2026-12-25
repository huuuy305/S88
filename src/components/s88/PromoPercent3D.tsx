import React, { FC, useId } from 'react';
import classNames from 'classnames';

interface IPromoPercent3DProps {
	value: number | string;
	showPlus?: boolean;
	compact?: boolean;
	className?: string;
}

/**
 * Razor-sharp luxury Champagne-Gold Orbital Dial & Brushed-Foil Numeral.
 * Pure vector + crisp typography — zero blurry PNGs, zero jagged WordArt stacking.
 * Dynamically updates live for ANY percentage configured in Admin Studio.
 */
const PromoPercent3D: FC<IPromoPercent3DProps> = ({
	value,
	showPlus = false,
	compact = false,
	className,
}) => {
	const uid = useId().replace(/:/g, '');
	const cleanNum = String(value ?? 0).replace(/[^0-9]/g, '') || '0';
	const displayText = showPlus ? `+${cleanNum}` : cleanNum;

	if (compact) {
		return (
			<div
				className={classNames('s88-gold-dyn-wrap is-compact', className)}
				role='img'
				aria-label={`${displayText}%`}>
				<span className='s88-gold-dyn-num s88-num'>{displayText}</span>
				<span className='s88-gold-dyn-pct'>%</span>
			</div>
		);
	}

	const arcGradA = `s88-dial-a-${uid}`;
	const arcGradB = `s88-dial-b-${uid}`;

	return (
		<div
			className={classNames('s88-gold-dial', className)}
			role='img'
			aria-label={`${displayText}%`}>
			<svg
				className='s88-gold-dial-ring'
				viewBox='0 0 240 240'
				fill='none'
				aria-hidden='true'>
				<defs>
					<linearGradient
						id={arcGradA}
						x1='24'
						y1='20'
						x2='216'
						y2='220'
						gradientUnits='userSpaceOnUse'>
						<stop offset='0%' stopColor='#FFF8DC' stopOpacity='0.95' />
						<stop offset='42%' stopColor='#EAB308' stopOpacity='0.8' />
						<stop offset='100%' stopColor='#92400E' stopOpacity='0.18' />
					</linearGradient>
					<linearGradient
						id={arcGradB}
						x1='200'
						y1='30'
						x2='40'
						y2='210'
						gradientUnits='userSpaceOnUse'>
						<stop offset='0%' stopColor='#FEF08A' stopOpacity='0.7' />
						<stop offset='55%' stopColor='#D97706' stopOpacity='0.35' />
						<stop offset='100%' stopColor='#FFFFFF' stopOpacity='0' />
					</linearGradient>
				</defs>
				{/* Outer thin precision hairline arcs */}
				<circle
					cx='120'
					cy='120'
					r='108'
					stroke={`url(#${arcGradA})`}
					strokeWidth='1.75'
					strokeDasharray='230 90 140 218'
					strokeLinecap='round'
				/>
				{/* Inner delicate counter-arc */}
				<circle
					cx='120'
					cy='120'
					r='94'
					stroke={`url(#${arcGradB})`}
					strokeWidth='1'
					strokeDasharray='150 160 120 160'
					strokeLinecap='round'
				/>
				{/* Twin diamond star glints */}
				<path
					d='M196 42l2.4 6.6L205 51l-6.6 2.4L196 60l-2.4-6.6L187 51l6.6-2.4L196 42z'
					fill='#FFF7CD'
				/>
				<circle cx='44' cy='186' r='2.6' fill='#FDE047' opacity='0.9' />
			</svg>

			<div className='s88-gold-dial-core'>
				<span className='s88-gold-dyn-num s88-num'>{displayText}</span>
				<span className='s88-gold-dyn-pct'>%</span>
			</div>
		</div>
	);
};

export default PromoPercent3D;
