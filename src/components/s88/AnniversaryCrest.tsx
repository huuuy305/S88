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

interface IOrbitalNumeralProps {
	num: string;
	size: number;
	uid: string;
}

/**
 * Architectural metallic-gold orbital emblem inspired by luxury institutional crests.
 * Renders a brushed champagne-gold sculpted numeral cradled inside an open circular arc.
 */
const OrbitalGoldNumeral: FC<IOrbitalNumeralProps> = ({ num, size, uid }) => {
	const goldId = `s88-og-${uid}`;
	const arcId = `s88-oa-${uid}`;
	const glowId = `s88-ow-${uid}`;
	const isLong = num.length >= 3;
	const fontSize = isLong ? 22 : 28;

	return (
		<svg
			width={size}
			height={size}
			viewBox='0 0 64 64'
			fill='none'
			aria-hidden='true'
			className='s88-crest-orbital-svg'>
			<defs>
				<linearGradient
					id={goldId}
					x1='8'
					y1='6'
					x2='54'
					y2='58'
					gradientUnits='userSpaceOnUse'>
					<stop offset='0%' stopColor='#FFF6CC' />
					<stop offset='28%' stopColor='#EED078' />
					<stop offset='64%' stopColor='#C6922E' />
					<stop offset='100%' stopColor='#8E5F16' />
				</linearGradient>
				<linearGradient
					id={arcId}
					x1='4'
					y1='10'
					x2='60'
					y2='54'
					gradientUnits='userSpaceOnUse'>
					<stop offset='0%' stopColor='#FFEFA8' stopOpacity='0.95' />
					<stop offset='50%' stopColor='#C99636' stopOpacity='0.82' />
					<stop offset='100%' stopColor='#946319' stopOpacity='0.35' />
				</linearGradient>
				<filter id={glowId} x='-20%' y='-20%' width='140%' height='140%'>
					<feDropShadow
						dx='0'
						dy='2'
						stdDeviation='1.5'
						floodColor='#5C3B08'
						floodOpacity='0.38'
					/>
				</filter>
			</defs>

			{/* Outer thin partial orbital arc (signature open-ring silhouette) */}
			<circle
				cx='32'
				cy='32'
				r='27.5'
				stroke={`url(#${arcId})`}
				strokeWidth='1.75'
				strokeDasharray='126 48'
				strokeDashoffset='18'
				strokeLinecap='round'
			/>
			{/* Subtle inner hairline counter-arc */}
			<circle
				cx='32'
				cy='32'
				r='22.5'
				stroke={`url(#${arcId})`}
				strokeWidth='0.85'
				strokeOpacity='0.5'
				strokeDasharray='74 70'
				strokeDashoffset='-38'
				strokeLinecap='round'
			/>
			{/* Orbital glint star dot */}
			<circle cx='51.8' cy='12.8' r='2.1' fill='#FFF3B0' />

			{/* Sculpted metallic-gold display numeral */}
			<text
				x='32'
				y='33.5'
				textAnchor='middle'
				dominantBaseline='central'
				fill={`url(#${goldId})`}
				filter={`url(#${glowId})`}
				style={{
					fontFamily: "'Unbounded', 'Plus Jakarta Sans', system-ui, sans-serif",
					fontSize: `${fontSize}px`,
					fontWeight: 900,
					letterSpacing: '-0.06em',
				}}>
				{num}
			</text>
		</svg>
	);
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
				<OrbitalGoldNumeral num={num} size={34} uid={`nav-${uid}`} />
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
				<OrbitalGoldNumeral num={num} size={82} uid={`hero-${uid}`} />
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
			<OrbitalGoldNumeral num={num} size={48} uid={`medal-${uid}`} />
			<div className='s88-crest-copy'>
				<span className='s88-crest-copy-top'>Năm</span>
				<span className='s88-crest-copy-main'>Đồng Hành</span>
				<span className='s88-crest-copy-sub'>&amp; Phát Triển</span>
			</div>
		</div>
	);
};

export default AnniversaryCrest;
