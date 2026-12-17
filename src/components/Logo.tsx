import React, { FC } from 'react';
import PropTypes from 'prop-types';

interface ILogoProps {
	width?: number;
	height?: number;
}

const Logo: FC<ILogoProps> = ({ width, height }) => {
	const iconSize = height || (width ? Math.round(width * 0.28) : 38);
	const titleSize = Math.max(16, Math.round(iconSize * 0.56));
	const subSize = Math.max(9, Math.round(iconSize * 0.24));

	return (
		<span
			className='d-inline-flex align-items-center gap-2 text-reset user-select-none'
			style={{ lineHeight: 1 }}
			aria-label='S88 Social Media'>
			<span
				className='d-inline-flex align-items-center justify-content-center rounded-3 overflow-hidden flex-shrink-0 shadow-sm'
				style={{
					width: iconSize,
					height: iconSize,
					backgroundColor: '#f4f5f7',
					border: '1px solid rgba(255, 255, 255, 0.28)',
				}}>
				<img
					src={`${process.env.PUBLIC_URL || ''}/assets/s88/s88-logo.png`}
					alt='S88 Social Media Logo'
					style={{
						width: '100%',
						height: '100%',
						objectFit: 'cover',
						display: 'block',
					}}
				/>
			</span>
			<span className='d-inline-flex flex-column justify-content-center'>
				<span className='d-inline-flex align-items-center gap-1'>
					<span
						style={{
							fontFamily: "'Be Vietnam Pro', system-ui, -apple-system, sans-serif",
							fontSize: `${titleSize}px`,
							fontWeight: 800,
							letterSpacing: '-0.03em',
							lineHeight: 1.05,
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
							background: 'rgba(30, 124, 140, 0.16)',
							color: '#46bcaa',
							fontSize: `${Math.max(9, subSize)}px`,
							fontWeight: 700,
							letterSpacing: '0.04em',
						}}>
						24/7
					</span>
				</span>
				<span
					style={{
						fontFamily: "'Be Vietnam Pro', system-ui, -apple-system, sans-serif",
						fontSize: `${subSize}px`,
						fontWeight: 700,
						letterSpacing: '0.11em',
						opacity: 0.7,
						marginTop: 2,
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
