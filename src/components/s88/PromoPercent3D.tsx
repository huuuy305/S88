import React, { FC, useId } from 'react';
import classNames from 'classnames';

interface IPromoPercent3DProps {
	value: number | string;
	showPlus?: boolean;
	compact?: boolean;
	className?: string;
}

const DEPTH_OFFSETS = [
	{ dx: 11, dy: 9, fill: '#451a03' },
	{ dx: 9.2, dy: 7.4, fill: '#6c2d08' },
	{ dx: 7.4, dy: 5.8, fill: '#8c3f0b' },
	{ dx: 5.6, dy: 4.3, fill: '#ad560e' },
	{ dx: 3.8, dy: 2.8, fill: '#ca7614' },
	{ dx: 2, dy: 1.4, fill: '#e59d22' },
];

/**
 * 100% Dynamic 3D Extruded 24K Liquid-Gold Numeral + Floating Glossy "%" Sculpture.
 * Automatically updates live whenever Admin changes tier discounts or deposit bonus %.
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
	const len = displayText.length;

	const viewW = len >= 4 ? 360 : len === 3 ? 315 : len === 2 ? 268 : 210;
	const fontSize = len >= 4 ? 112 : len === 3 ? 124 : 138;
	const textX = len >= 4 ? 142 : len === 3 ? 122 : len === 2 ? 104 : 84;
	const pctX = len >= 4 ? 255 : len === 3 ? 216 : len === 2 ? 174 : 128;

	const faceGrad = `s88-gface-${uid}`;
	const rimGrad = `s88-grim-${uid}`;
	const pctGrad = `s88-gpct-${uid}`;
	const pctDepth = `s88-gpctd-${uid}`;
	const shadowId = `s88-gshd-${uid}`;

	return (
		<div
			className={classNames('s88-gold3d-stage', { 'is-compact': compact }, className)}
			role='img'
			aria-label={`${displayText}%`}>
			<svg
				viewBox={`0 0 ${viewW} 176`}
				fill='none'
				className='s88-gold3d-svg'
				aria-hidden='true'>
				<defs>
					{/* Radiant 24K molten liquid-gold face */}
					<linearGradient
						id={faceGrad}
						x1='0'
						y1='18'
						x2='10'
						y2='156'
						gradientUnits='userSpaceOnUse'>
						<stop offset='0%' stopColor='#FFFDF2' />
						<stop offset='20%' stopColor='#FEF08A' />
						<stop offset='46%' stopColor='#F5B928' />
						<stop offset='72%' stopColor='#D97706' />
						<stop offset='88%' stopColor='#FCD34D' />
						<stop offset='100%' stopColor='#92400E' />
					</linearGradient>

					{/* Specular champagne rim highlight */}
					<linearGradient
						id={rimGrad}
						x1='0'
						y1='0'
						x2='180'
						y2='170'
						gradientUnits='userSpaceOnUse'>
						<stop offset='0%' stopColor='#FFFFFF' stopOpacity='0.95' />
						<stop offset='42%' stopColor='#FEF08A' stopOpacity='0.65' />
						<stop offset='100%' stopColor='#B45309' stopOpacity='0.35' />
					</linearGradient>

					{/* Floating glossy warm gold-rose "%" sculpture */}
					<linearGradient
						id={pctGrad}
						x1='0'
						y1='0'
						x2='76'
						y2='86'
						gradientUnits='userSpaceOnUse'>
						<stop offset='0%' stopColor='#FFFBEB' />
						<stop offset='28%' stopColor='#FDE047' />
						<stop offset='58%' stopColor='#F59E0B' />
						<stop offset='85%' stopColor='#EA580C' />
						<stop offset='100%' stopColor='#9A3412' />
					</linearGradient>

					<linearGradient
						id={pctDepth}
						x1='0'
						y1='0'
						x2='60'
						y2='70'
						gradientUnits='userSpaceOnUse'>
						<stop offset='0%' stopColor='#7C2D12' />
						<stop offset='100%' stopColor='#451A03' />
					</linearGradient>

					<filter id={shadowId} x='-20%' y='-20%' width='150%' height='160%'>
						<feDropShadow
							dx='0'
							dy='12'
							stdDeviation='10'
							floodColor='#000000'
							floodOpacity='0.52'
						/>
					</filter>
				</defs>

				{/* Tilted 3D Extruded Number Layer */}
				<g transform='skewY(-4) translate(0 16)' filter={`url(#${shadowId})`}>
					{DEPTH_OFFSETS.map((layer) => (
						<text
							key={`${layer.dx}-${layer.dy}`}
							x={textX + layer.dx}
							y={98 + layer.dy}
							textAnchor='middle'
							dominantBaseline='central'
							fill={layer.fill}
							style={{
								fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
								fontSize: `${fontSize}px`,
								fontWeight: 900,
								letterSpacing: '-0.055em',
							}}>
							{displayText}
						</text>
					))}

					{/* Polished 24K liquid-gold face with crisp champagne bevel stroke */}
					<text
						x={textX}
						y='98'
						textAnchor='middle'
						dominantBaseline='central'
						fill={`url(#${faceGrad})`}
						stroke={`url(#${rimGrad})`}
						strokeWidth='2.2'
						paintOrder='stroke'
						style={{
							fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
							fontSize: `${fontSize}px`,
							fontWeight: 900,
							letterSpacing: '-0.055em',
						}}>
						{displayText}
					</text>
				</g>

				{/* Separate Floating 3D Glossy "%" Sculpture overlapping upper-right */}
				<g transform={`translate(${pctX} 16) rotate(8)`} filter={`url(#${shadowId})`}>
					{/* Extruded depth shadow */}
					<g transform='translate(5 5)' opacity='0.88'>
						<circle
							cx='18'
							cy='20'
							r='13'
							stroke={`url(#${pctDepth})`}
							strokeWidth='9.5'
							fill='none'
						/>
						<circle
							cx='58'
							cy='62'
							r='13'
							stroke={`url(#${pctDepth})`}
							strokeWidth='9.5'
							fill='none'
						/>
						<line
							x1='12'
							y1='71'
							x2='65'
							y2='11'
							stroke={`url(#${pctDepth})`}
							strokeWidth='10'
							strokeLinecap='round'
						/>
					</g>
					{/* Glossy 24K gold-amber foreground "%" */}
					<circle
						cx='18'
						cy='20'
						r='13'
						stroke={`url(#${pctGrad})`}
						strokeWidth='9.5'
						fill='none'
					/>
					<circle
						cx='58'
						cy='62'
						r='13'
						stroke={`url(#${pctGrad})`}
						strokeWidth='9.5'
						fill='none'
					/>
					<line
						x1='12'
						y1='71'
						x2='65'
						y2='11'
						stroke={`url(#${pctGrad})`}
						strokeWidth='10'
						strokeLinecap='round'
					/>
					{/* Razor specular glint */}
					<circle
						cx='14'
						cy='14'
						r='4.2'
						stroke='#FFFDF2'
						strokeOpacity='0.85'
						strokeWidth='2'
						fill='none'
						strokeDasharray='12 18'
					/>
					<line
						x1='20'
						y1='61'
						x2='58'
						y2='18'
						stroke='#FFFDF2'
						strokeOpacity='0.65'
						strokeWidth='2'
						strokeLinecap='round'
					/>
				</g>
			</svg>
		</div>
	);
};

export default PromoPercent3D;
