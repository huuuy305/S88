import React, { FC } from 'react';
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

const CrestVisual: FC<{ num: string; size: number }> = ({ num, size }) => {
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

	return (
		<span
			className='s88-crest-fallback-num'
			style={{ fontSize: Math.max(16, Math.round(size * 0.48)) }}>
			{num}
		</span>
	);
};

const AnniversaryCrest: FC<IAnniversaryCrestProps> = ({
	yearsText = '6+ Năm',
	variant = 'medal',
	className,
}) => {
	const num = extractNum(yearsText);

	if (variant === 'pill') {
		return (
			<span
				className={classNames('s88-crest-orbital is-nav', className)}
				title={`${num} Năm đồng hành cùng S88 Social Media`}>
				<span className='s88-crest-vbar' aria-hidden='true' />
				<CrestVisual num={num} size={38} />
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
				<CrestVisual num={num} size={88} />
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
			<CrestVisual num={num} size={52} />
			<div className='s88-crest-copy'>
				<span className='s88-crest-copy-top'>Năm</span>
				<span className='s88-crest-copy-main'>Đồng Hành</span>
				<span className='s88-crest-copy-sub'>&amp; Phát Triển</span>
			</div>
		</div>
	);
};

export default AnniversaryCrest;
