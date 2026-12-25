import React, { FC } from 'react';
import classNames from 'classnames';

interface ITrustRatingStripProps {
	variant?: 'bar' | 'compact';
	score?: number;
	reviewCount?: string;
	label?: string;
	className?: string;
}

const WhiteStarSvg: FC<{ size: number }> = ({ size }) => (
	<svg width={size} height={size} viewBox='0 0 24 24' fill='#FFFFFF' aria-hidden='true'>
		<path d='M12 2.2l2.92 5.91 6.53.95-4.72 4.6 1.11 6.5L12 17.09l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.2z' />
	</svg>
);

const EmeraldBrandStar: FC<{ size: number }> = ({ size }) => (
	<svg width={size} height={size} viewBox='0 0 24 24' fill='#00B67A' aria-hidden='true'>
		<path d='M12 1.8l3.09 6.26 6.91 1-5 4.87 1.18 6.88L12 17.56l-6.18 3.25L7 13.93 2 9.06l6.91-1L12 1.8z' />
	</svg>
);

/**
 * Trustpilot-inspired verified rating bar using sharp emerald star tiles (#00B67A).
 * Supports both full institutional bar (above Reviews carousel) and compact CTA footer badge.
 */
const TrustRatingStrip: FC<ITrustRatingStripProps> = ({
	variant = 'bar',
	score = 4.9,
	reviewCount = '2.480+',
	label = 'Xuất sắc',
	className,
}) => {
	const isCompact = variant === 'compact';
	const tilePx = isCompact ? 20 : 24;
	const starPx = isCompact ? 13 : 15;
	const brandStarPx = isCompact ? 18 : 22;

	const clamped = Math.max(0, Math.min(5, score));
	const fullCount = Math.floor(clamped);
	const fracPct = Math.round((clamped - fullCount) * 100);

	return (
		<div
			className={classNames('s88-tp-strip', { 'is-compact': isCompact }, className)}
			aria-label={`Đánh giá ${label} ${score}/5 dựa trên ${reviewCount} đánh giá xác thực`}>
			<span className='s88-tp-label'>{label}</span>

			<div className='s88-tp-tiles' aria-hidden='true'>
				{[0, 1, 2, 3, 4].map((idx) => {
					const bg =
						idx < fullCount
							? '#00B67A'
							: idx === fullCount && fracPct > 0
							? `linear-gradient(90deg, #00B67A ${fracPct}%, #cbd5e1 ${fracPct}%)`
							: '#cbd5e1';
					return (
						<span
							key={idx}
							className='s88-tp-tile'
							style={{
								width: tilePx,
								height: tilePx,
								background: bg,
							}}>
							<WhiteStarSvg size={starPx} />
						</span>
					);
				})}
			</div>

			{!isCompact && (
				<span className='s88-tp-meta'>
					<strong>{score.toFixed(1)}</strong> / 5 • Dựa trên{' '}
					<strong>{reviewCount}</strong> đánh giá
				</span>
			)}

			<span className='s88-tp-brand'>
				<EmeraldBrandStar size={brandStarPx} />
				<span className='s88-tp-brand-name'>S88 Verified</span>
			</span>
		</div>
	);
};

export default TrustRatingStrip;
