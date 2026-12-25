import React, { FC, useId } from 'react';
import classNames from 'classnames';

interface IAnniversaryCrestProps {
	yearsText?: string;
	variant?: 'pill' | 'medal' | 'hero';
	className?: string;
}

const extractNum = (raw?: string): string => {
	const match = (raw || '6+').match(/\d+\+?/);
	return match ? match[0] : '6+';
};

/**
 * Dynamic brushed champagne-gold open-arc SVG emblem for ANY future year (7+, 8+, 9+, 10+, 15+...).
 * Visually matched to the static sculpted ribbon-folded `crest-6plus.png` artwork.
 */
const DynamicGoldRibbonBadge: FC<{ num: string; size: number; uid: string }> = ({
	num,
	size,
	uid,
}) => {
	const hasPlus = num.endsWith('+');
	const digits = num.replace('+', '');
	const isMulti = digits.length >= 2;
	const digitSize = isMulti ? 32 : 42;
	const digitX = hasPlus ? (isMulti ? 29 : 28) : 36;
	const plusX = isMulti ? 57 : 49;
	const goldId = `s88-drg-${uid}`;
	const shineId = `s88-drs-${uid}`;
	const depthId = `s88-drd-${uid}`;

	return (
		<svg
			width={size}
			height={size}
			viewBox='0 0 72 72'
			fill='none'
			aria-hidden='true'
			className='s88-crest-art'>
			<defs>
				<linearGradient
					id={goldId}
					x1='10'
					y1='8'
					x2='62'
					y2='66'
					gradientUnits='userSpaceOnUse'>
					<stop offset='0%' stopColor='#FFF7CF' />
					<stop offset='26%' stopColor='#E9C46A' />
					<stop offset='54%' stopColor='#C8963E' />
					<stop offset='82%' stopColor='#F3D999' />
					<stop offset='100%' stopColor='#9C6B21' />
				</linearGradient>
				<linearGradient
					id={shineId}
					x1='8'
					y1='10'
					x2='64'
					y2='62'
					gradientUnits='userSpaceOnUse'>
					<stop offset='0%' stopColor='#FFFFFF' stopOpacity='0.85' />
					<stop offset='45%' stopColor='#FDE68A' stopOpacity='0.35' />
					<stop offset='100%' stopColor='#B45309' stopOpacity='0.15' />
				</linearGradient>
				<linearGradient
					id={depthId}
					x1='0'
					y1='0'
					x2='72'
					y2='72'
					gradientUnits='userSpaceOnUse'>
					<stop offset='0%' stopColor='#7C4E12' />
					<stop offset='100%' stopColor='#523208' />
				</linearGradient>
			</defs>

			{/* Left open thin gold orbital arc */}
			<path
				d='M26 10.5A27 27 0 0 0 15.5 52'
				stroke={`url(#${goldId})`}
				strokeWidth='1.75'
				strokeLinecap='round'
			/>
			{/* Right open thin gold orbital arc */}
			<path
				d='M45 10.2A27 27 0 0 1 56.5 52'
				stroke={`url(#${goldId})`}
				strokeWidth='1.75'
				strokeLinecap='round'
			/>

			{/* Subtle bronze bevel depth shadow */}
			<text
				x={digitX + 1.2}
				y='40.5'
				textAnchor='middle'
				dominantBaseline='central'
				fill={`url(#${depthId})`}
				opacity='0.45'
				style={{
					fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
					fontSize: `${digitSize}px`,
					fontWeight: 900,
					letterSpacing: '-0.06em',
				}}>
				{digits}
			</text>

			{/* Brushed champagne-gold foreground numeral */}
			<text
				x={digitX}
				y='39'
				textAnchor='middle'
				dominantBaseline='central'
				fill={`url(#${goldId})`}
				stroke={`url(#${shineId})`}
				strokeWidth='0.65'
				style={{
					fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
					fontSize: `${digitSize}px`,
					fontWeight: 900,
					letterSpacing: '-0.06em',
				}}>
				{digits}
			</text>

			{/* Delicate brushed-gold "+" symbol */}
			{hasPlus && (
				<g transform={`translate(${plusX} 21)`}>
					<rect
						x='-1.8'
						y='-6.8'
						width='3.6'
						height='13.6'
						rx='1'
						fill={`url(#${goldId})`}
					/>
					<rect
						x='-6.8'
						y='-1.8'
						width='13.6'
						height='3.6'
						rx='1'
						fill={`url(#${goldId})`}
					/>
				</g>
			)}
		</svg>
	);
};

const CrestVisual: FC<{ num: string; size: number; uid: string }> = ({ num, size, uid }) => {
	const publicBase = process.env.PUBLIC_URL || '';
	const useSculptedArt = num === '6+' || num === '6';

	if (useSculptedArt) {
		return (
			<img
				src={`${publicBase}/assets/s88/crest-6plus.png?v=1`}
				alt={`${num} Năm đồng hành`}
				width={size}
				height={size}
				className='s88-crest-art'
				style={{ width: size, height: size }}
			/>
		);
	}

	return <DynamicGoldRibbonBadge num={num} size={size} uid={uid} />;
};

const AnniversaryCrest: FC<IAnniversaryCrestProps> = ({
	yearsText = '6+ Năm',
	variant = 'medal',
	className,
}) => {
	const uid = useId().replace(/:/g, '');
	const num = extractNum(yearsText);

	if (variant === 'pill') {
		return (
			<span
				className={classNames('s88-crest-orbital is-nav', className)}
				title={`${num} Năm đồng hành cùng S88 Social Media`}>
				<span className='s88-crest-vbar' aria-hidden='true' />
				<CrestVisual num={num} size={38} uid={`nav-${uid}`} />
				<span className='s88-crest-copy'>
					<span className='s88-crest-copy-top'>Năm</span>
					<span className='s88-crest-copy-main'>Đồng Hành</span>
				</span>
			</span>
		);
	}

	if (variant === 'hero') {
		return (
			<div
				className={classNames('s88-crest-orbital is-hero', className)}
				aria-label={`${num} Năm phát triển của S88 Social Media`}>
				<span className='s88-crest-sheen' aria-hidden='true' />
				<CrestVisual num={num} size={88} uid={`hero-${uid}`} />
				<div className='s88-crest-copy'>
					<span className='s88-crest-copy-top'>Năm</span>
					<span className='s88-crest-copy-main'>Phát Triển</span>
					<span className='s88-crest-copy-sub'>S88 SOCIAL MEDIA</span>
				</div>
			</div>
		);
	}

	return (
		<div
			className={classNames('s88-crest-orbital is-medal', className)}
			aria-label={`${num} Năm đồng hành & phát triển`}>
			<span className='s88-crest-sheen' aria-hidden='true' />
			<CrestVisual num={num} size={52} uid={`medal-${uid}`} />
			<div className='s88-crest-copy'>
				<span className='s88-crest-copy-top'>Năm</span>
				<span className='s88-crest-copy-main'>Đồng Hành</span>
				<span className='s88-crest-copy-sub'>&amp; Phát Triển</span>
			</div>
		</div>
	);
};

export default AnniversaryCrest;
