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

const LaurelBranch: FC<{ size?: number; flip?: boolean; gradId: string }> = ({
	size = 26,
	flip = false,
	gradId,
}) => (
	<svg
		width={Math.round(size * 0.58)}
		height={size}
		viewBox='0 0 22 40'
		fill='none'
		aria-hidden='true'
		className='s88-crest-laurel'
		style={flip ? { transform: 'scaleX(-1)' } : undefined}>
		<path
			d='M17 36C8.5 31.5 4.5 23.8 5.2 14.2C5.6 9.5 7.7 5.5 11.4 3'
			stroke={`url(#${gradId})`}
			strokeWidth='1.75'
			strokeLinecap='round'
		/>
		<ellipse
			cx='7.2'
			cy='28.5'
			rx='4.4'
			ry='2.05'
			transform='rotate(-38 7.2 28.5)'
			fill={`url(#${gradId})`}
		/>
		<ellipse
			cx='4.7'
			cy='21.5'
			rx='4.4'
			ry='2'
			transform='rotate(-16 4.7 21.5)'
			fill={`url(#${gradId})`}
		/>
		<ellipse
			cx='5.2'
			cy='14.2'
			rx='4.2'
			ry='1.9'
			transform='rotate(12 5.2 14.2)'
			fill={`url(#${gradId})`}
		/>
		<ellipse
			cx='8.4'
			cy='7.8'
			rx='3.9'
			ry='1.8'
			transform='rotate(34 8.4 7.8)'
			fill={`url(#${gradId})`}
		/>
		<ellipse
			cx='12.8'
			cy='33.2'
			rx='4'
			ry='1.9'
			transform='rotate(-58 12.8 33.2)'
			fill={`url(#${gradId})`}
		/>
		<defs>
			<linearGradient
				id={gradId}
				x1='0'
				y1='0'
				x2='22'
				y2='40'
				gradientUnits='userSpaceOnUse'>
				<stop stopColor='#FFF7CC' />
				<stop offset='0.45' stopColor='#FBBF24' />
				<stop offset='0.82' stopColor='#D97706' />
				<stop offset='1' stopColor='#92400E' />
			</linearGradient>
		</defs>
	</svg>
);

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
				className={classNames('s88-crest-pill', className)}
				title={`${num} Năm kinh nghiệm cùng S88 Social Media`}>
				<LaurelBranch size={19} gradId={`g-l-${uid}`} />
				<span className='s88-crest-pill-num'>{num}</span>
				<span className='s88-crest-pill-lbl'>NĂM KINH NGHIỆM</span>
				<LaurelBranch size={19} flip gradId={`g-r-${uid}`} />
			</span>
		);
	}

	if (variant === 'hero') {
		return (
			<div
				className={classNames('s88-crest-hero', className)}
				aria-label={`${num} Năm phát triển của S88 Social Media`}>
				<span className='s88-crest-sheen' aria-hidden='true' />
				<LaurelBranch size={54} gradId={`g-hl-${uid}`} />
				<div className='s88-crest-hero-core'>
					<div className='s88-crest-hero-num'>{num}</div>
					<div className='s88-crest-hero-lbl'>NĂM PHÁT TRIỂN</div>
					<div className='s88-crest-hero-sub'>S88 SOCIAL MEDIA</div>
				</div>
				<LaurelBranch size={54} flip gradId={`g-hr-${uid}`} />
			</div>
		);
	}

	return (
		<div
			className={classNames('s88-crest-medal', className)}
			aria-label={`${num} Năm kinh nghiệm`}>
			<span className='s88-crest-sheen' aria-hidden='true' />
			<LaurelBranch size={38} gradId={`g-ml-${uid}`} />
			<div className='s88-crest-medal-core'>
				<div className='s88-crest-medal-num'>{num}</div>
				<div className='s88-crest-medal-lbl'>NĂM KINH NGHIỆM</div>
			</div>
			<LaurelBranch size={38} flip gradId={`g-mr-${uid}`} />
		</div>
	);
};

export default AnniversaryCrest;
