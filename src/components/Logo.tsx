import React, { FC, useContext } from 'react';
import PropTypes from 'prop-types';
import SiteConfigContext from '../contexts/siteConfigContext';
import AppearanceContext from '../contexts/appearanceContext';
import { TBrandSeason } from '../services/api';

interface ILogoProps {
	width?: number;
	height?: number;
	seasonOverride?: TBrandSeason;
}

/**
 * Studio-rendered 3D luxury seasonal ornament perched delicately on the crown of the PRO pill.
 * Keeps the primary 3D S88 titanium emblem completely unobstructed and crisp at all sizes.
 */
const SeasonalProOrnament: FC<{ season: TBrandSeason; badgeSize: number }> = ({
	season,
	badgeSize,
}) => {
	if (season === 'default') return null;

	const publicBase = process.env.PUBLIC_URL || '';
	const scale = Math.max(0.9, Math.min(1.55, badgeSize / 9));

	if (season === 'noel') {
		const size = Math.round(25 * scale);
		return (
			<img
				src={`${publicBase}/assets/s88/seasons/noel-hat.png?v=1`}
				alt=''
				aria-hidden='true'
				className='s88-logo-ornament is-noel'
				style={{
					width: size,
					height: 'auto',
					top: -Math.round(size * 0.5),
					right: -Math.round(size * 0.3),
				}}
			/>
		);
	}

	if (season === 'tet') {
		const size = Math.round(22 * scale);
		return (
			<img
				src={`${publicBase}/assets/s88/seasons/tet-mai.png?v=1`}
				alt=''
				aria-hidden='true'
				className='s88-logo-ornament is-tet'
				style={{
					width: size,
					height: 'auto',
					top: -Math.round(size * 0.5),
					right: -Math.round(size * 0.38),
				}}
			/>
		);
	}

	const size = Math.round(23 * scale);
	return (
		<img
			src={`${publicBase}/assets/s88/seasons/trungthu-lantern.png?v=1`}
			alt=''
			aria-hidden='true'
			className='s88-logo-ornament is-trungthu'
			style={{
				width: size,
				height: 'auto',
				top: -Math.round(size * 0.5),
				right: -Math.round(size * 0.38),
			}}
		/>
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
			className='d-inline-flex align-items-center text-reset user-select-none notranslate s88-logo-root'
			style={{ gap: Math.max(8, Math.round(base * 0.24)), lineHeight: 1 }}
			aria-label='S88 Social Media'>
			{/* Clean Unobstructed 3D S88 Brand Emblem */}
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
					<span className='s88-logo-pro-wrap'>
						<span
							className={`s88-logo-pro-pill is-${activeSeason}`}
							style={{ fontSize: `${badgeSize}px` }}>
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
						<SeasonalProOrnament season={activeSeason} badgeSize={badgeSize} />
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
