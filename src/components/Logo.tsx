import React, { FC, useContext, useId } from 'react';
import PropTypes from 'prop-types';
import SiteConfigContext from '../contexts/siteConfigContext';
import AppearanceContext from '../contexts/appearanceContext';
import { TBrandSeason } from '../services/api';

interface ILogoProps {
	width?: number;
	height?: number;
	seasonOverride?: TBrandSeason;
}

const SeasonalLogoOrnament: FC<{ season: TBrandSeason; markSize: number }> = ({
	season,
	markSize,
}) => {
	const uid = useId().replace(/:/g, '');
	if (season === 'default') return null;

	if (season === 'noel') {
		const w = Math.round(markSize * 0.68);
		const h = Math.round(w * 0.8);
		return (
			<svg
				width={w}
				height={h}
				viewBox='0 0 68 54'
				fill='none'
				aria-hidden='true'
				className='s88-logo-ornament is-noel'
				style={{
					width: w,
					height: h,
					top: -Math.round(h * 0.42),
					left: -Math.round(w * 0.2),
				}}>
				<defs>
					<linearGradient
						id={`hat-${uid}`}
						x1='10'
						y1='8'
						x2='52'
						y2='44'
						gradientUnits='userSpaceOnUse'>
						<stop offset='0%' stopColor='#FF4B5C' />
						<stop offset='45%' stopColor='#DC2626' />
						<stop offset='100%' stopColor='#881337' />
					</linearGradient>
					<linearGradient
						id={`fur-${uid}`}
						x1='0'
						y1='32'
						x2='58'
						y2='50'
						gradientUnits='userSpaceOnUse'>
						<stop offset='0%' stopColor='#FFFFFF' />
						<stop offset='60%' stopColor='#F1F5F9' />
						<stop offset='100%' stopColor='#CBD5E1' />
					</linearGradient>
				</defs>
				{/* Velvet folded Santa hat body */}
				<path
					d='M11 36C13 18 27 8 44 12C50 13.5 55 18 56 26C52 21 47 19 42 20C38 21 38 29 44 37L11 36Z'
					fill={`url(#hat-${uid})`}
				/>
				{/* Soft highlight ridge */}
				<path
					d='M16 32C19 20 29 13 41 15'
					stroke='rgba(255,255,255,0.42)'
					strokeWidth='2.2'
					strokeLinecap='round'
				/>
				{/* Curved fluffy white fur brim */}
				<path
					d='M7 38C7 33.5 11.5 31 18 32C26 33 36 33 45 34.5C50 35.4 51 39.5 48 42.5C45 45.5 14 45 9 42.2C7.4 41.2 7 39.7 7 38Z'
					fill={`url(#fur-${uid})`}
				/>
				{/* Fluffy white pom-pom */}
				<circle cx='56.5' cy='27.5' r='6.2' fill={`url(#fur-${uid})`} />
				<circle cx='54.5' cy='25.5' r='1.8' fill='#FFFFFF' fillOpacity='0.9' />
			</svg>
		);
	}

	if (season === 'tet') {
		const size = Math.round(markSize * 0.56);
		return (
			<svg
				width={size}
				height={size}
				viewBox='0 0 44 44'
				fill='none'
				aria-hidden='true'
				className='s88-logo-ornament is-tet'
				style={{
					width: size,
					height: size,
					top: -Math.round(size * 0.34),
					right: -Math.round(size * 0.3),
				}}>
				<defs>
					<radialGradient id={`mai-${uid}`} cx='0.5' cy='0.35' r='0.65'>
						<stop offset='0%' stopColor='#FFFBEB' />
						<stop offset='48%' stopColor='#FDE047' />
						<stop offset='100%' stopColor='#D97706' />
					</radialGradient>
				</defs>
				{[0, 72, 144, 216, 288].map((deg) => (
					<ellipse
						key={deg}
						cx='22'
						cy='11.5'
						rx='5.8'
						ry='8.2'
						fill={`url(#mai-${uid})`}
						transform={`rotate(${deg} 22 22)`}
					/>
				))}
				<circle cx='22' cy='22' r='4.2' fill='#DC2626' />
				<circle cx='20.8' cy='20.8' r='1.4' fill='#FEF08A' />
				<circle cx='23.5' cy='21' r='1' fill='#FEF08A' />
				<circle cx='22' cy='23.5' r='1' fill='#FEF08A' />
			</svg>
		);
	}

	// Trung Thu: glowing golden crescent moon + mini crimson lantern spark
	const size = Math.round(markSize * 0.58);
	return (
		<svg
			width={size}
			height={size}
			viewBox='0 0 44 44'
			fill='none'
			aria-hidden='true'
			className='s88-logo-ornament is-trungthu'
			style={{
				width: size,
				height: size,
				top: -Math.round(size * 0.32),
				right: -Math.round(size * 0.32),
			}}>
			<defs>
				<radialGradient id={`moon-${uid}`} cx='0.4' cy='0.4' r='0.7'>
					<stop offset='0%' stopColor='#FFFDF0' />
					<stop offset='55%' stopColor='#FDE047' />
					<stop offset='100%' stopColor='#EA580C' />
				</radialGradient>
			</defs>
			<circle cx='22' cy='21' r='12' fill={`url(#moon-${uid})`} fillOpacity='0.28' />
			<path
				d='M26.5 11.5C21.2 12.6 17.5 17.2 18.2 22.6C18.9 28 23.8 31.6 29.2 30.8C26.4 33 22.7 33.8 18.9 32.6C12.7 30.6 9.3 24 11.3 17.8C13.2 11.9 19.3 8.6 25.1 10.2C25.6 10.3 26.1 10.9 26.5 11.5Z'
				fill={`url(#moon-${uid})`}
			/>
			<circle cx='30' cy='18' r='2.1' fill='#FEF08A' />
			<line x1='30' y1='20' x2='30' y2='24' stroke='#D97706' strokeWidth='1.1' />
			<rect x='26.8' y='24' width='6.4' height='7.2' rx='3' fill='#DC2626' />
			<line
				x1='30'
				y1='31.2'
				x2='30'
				y2='35'
				stroke='#F59E0B'
				strokeWidth='1.2'
				strokeLinecap='round'
			/>
		</svg>
	);
};

const Logo: FC<ILogoProps> = ({ width, height, seasonOverride }) => {
	const { brandSeason } = useContext(SiteConfigContext);
	const { settings: appearance } = useContext(AppearanceContext);

	const activeSeason: TBrandSeason =
		seasonOverride ?? (appearance.effect !== 'default' ? appearance.effect : brandSeason);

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
			{/* Authentic Transparent 3D S88 Brand Emblem with Admin-Controlled Seasonal Ornament */}
			<span
				className='s88-logo-mark-wrap flex-shrink-0'
				style={{ width: markSize, height: markSize }}>
				<img
					src={`${process.env.PUBLIC_URL || ''}/assets/s88/s88-logo.png?v=3`}
					alt='S88 Social Media'
					width={markSize}
					height={markSize}
					style={{
						width: markSize,
						height: markSize,
						objectFit: 'contain',
						display: 'block',
					}}
				/>
				<SeasonalLogoOrnament season={activeSeason} markSize={markSize} />
			</span>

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
	seasonOverride: PropTypes.oneOf(['default', 'noel', 'tet', 'trungthu']),
};
Logo.defaultProps = {
	width: undefined,
	height: 38,
	seasonOverride: undefined,
};

export default Logo;
