import React, { FC } from 'react';
import PropTypes from 'prop-types';

interface ILogoProps {
	width?: number;
	height?: number;
}

const Logo: FC<ILogoProps> = ({ width, height }) => {
	const base = height || (width ? Math.round(width * 0.28) : 38);
	const markSize = Math.round(base * 1.08);
	const titleSize = Math.max(17, Math.round(base * 0.54));
	const subSize = Math.max(9, Math.round(base * 0.23));
	const badgeSize = Math.max(8, subSize);

	return (
		<span
			className='d-inline-flex align-items-center text-reset user-select-none notranslate'
			style={{ gap: Math.max(8, Math.round(base * 0.24)), lineHeight: 1 }}
			aria-label='S88 Social Media'>
			{/* Authentic Transparent 3D S88 Brand Emblem - No Box, No Border */}
			<img
				src={`${process.env.PUBLIC_URL || ''}/assets/s88/s88-logo.png?v=3`}
				alt='S88 Social Media'
				width={markSize}
				height={markSize}
				className='flex-shrink-0'
				style={{
					width: markSize,
					height: markSize,
					objectFit: 'contain',
					display: 'block',
				}}
			/>

			<span className='d-inline-flex flex-column justify-content-center'>
				<span className='d-inline-flex align-items-center gap-1'>
					<span
						style={{
							fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
							fontSize: `${titleSize}px`,
							fontWeight: 900,
							letterSpacing: '-0.04em',
							lineHeight: 1,
						}}>
						S88
					</span>
					<span
						style={{
							display: 'inline-flex',
							alignItems: 'center',
							gap: 3,
							padding: '2px 7px',
							borderRadius: 999,
							background:
								'linear-gradient(135deg, #e11d2e 0%, #ea580c 58%, #f59e0b 100%)',
							color: '#ffffff',
							fontSize: `${badgeSize}px`,
							fontWeight: 800,
							letterSpacing: '0.07em',
							lineHeight: 1.15,
							boxShadow:
								'0 2px 8px -2px rgba(225, 29, 46, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.3)',
						}}>
						<svg
							width={badgeSize}
							height={badgeSize}
							viewBox='0 0 16 16'
							fill='currentColor'
							aria-hidden='true'>
							<path d='M8 0.8L9.9 6.1L15.2 8L9.9 9.9L8 15.2L6.1 9.9L0.8 8L6.1 6.1L8 0.8Z' />
						</svg>
						PRO
					</span>
				</span>
				<span
					style={{
						fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
						fontSize: `${subSize}px`,
						fontWeight: 700,
						letterSpacing: '0.13em',
						opacity: 0.72,
						marginTop: 3,
					}}>
					SOCIAL MEDIA
				</span>
			</span>
		</span>
	);
};

Logo.propTypes = {
	width: PropTypes.number,
	height: PropTypes.number,
};
Logo.defaultProps = {
	width: undefined,
	height: 38,
};

export default Logo;
