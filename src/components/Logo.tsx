import React, { FC } from 'react';
import PropTypes from 'prop-types';

interface ILogoProps {
	width?: number;
	height?: number;
}

const Logo: FC<ILogoProps> = ({ width, height }) => {
	const computedHeight = height || (width ? Math.round(width * 0.36) : 34);
	const computedWidth = width || Math.round(computedHeight * 3.1);

	return (
		<svg
			width={computedWidth}
			height={computedHeight}
			viewBox='0 0 220 72'
			fill='none'
			xmlns='http://www.w3.org/2000/svg'
			aria-label='S88 SMM Panel Logo'>
			{/* Modern Facit-inspired geometric badge */}
			<rect x='2' y='8' width='56' height='56' rx='18' fill='#6C5DD3' />
			<rect x='34' y='8' width='24' height='24' rx='10' fill='#46BCAA' />
			<circle cx='18' cy='50' r='9' fill='#FFCF52' />
			<path
				d='M18 30C18 24.5 22.8 20.5 29.2 20.5C34.2 20.5 38 22.7 39.8 26.2L34.3 29.2C33.3 27.3 31.6 26.2 29.1 26.2C26.4 26.2 24.8 27.4 24.8 29.1C24.8 31 26.5 31.8 30.8 32.8C36.6 34.1 40.9 36.2 40.9 42.2C40.9 48.2 36 52.3 28.9 52.3C23.1 52.3 18.6 49.7 16.6 45.6L22.3 42.3C23.5 44.7 25.8 46.2 29 46.2C32 46.2 33.9 44.9 33.9 42.9C33.9 40.9 32.2 39.9 27.7 38.9C22.2 37.6 18 35.6 18 30Z'
				fill='#FFFFFF'
			/>
			{/* Wordmark S88 */}
			<text
				x='72'
				y='44'
				fill='currentColor'
				fontFamily='Poppins, system-ui, -apple-system, sans-serif'
				fontSize='34'
				fontWeight='800'
				letterSpacing='-0.5'>
				S88
			</text>
			<rect x='144' y='19' width='66' height='22' rx='11' fill='#46BCAA' fillOpacity='0.18' />
			<text
				x='155'
				y='34'
				fill='#46BCAA'
				fontFamily='Poppins, system-ui, -apple-system, sans-serif'
				fontSize='12'
				fontWeight='700'
				letterSpacing='0.8'>
				SMM V2
			</text>
			<text
				x='73'
				y='61'
				fill='currentColor'
				fillOpacity='0.55'
				fontFamily='Poppins, system-ui, -apple-system, sans-serif'
				fontSize='11'
				fontWeight='600'
				letterSpacing='0.6'>
				SOCIAL GROWTH HUB
			</text>
		</svg>
	);
};

Logo.propTypes = {
	width: PropTypes.number,
	height: PropTypes.number,
};

Logo.defaultProps = {
	width: undefined,
	height: 36,
};

export default Logo;
