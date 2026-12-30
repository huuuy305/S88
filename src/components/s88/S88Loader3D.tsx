import React from 'react';

interface IS88Loader3DProps {
	label?: string;
	fullScreen?: boolean;
}

const publicBase = process.env.PUBLIC_URL || '';

const S88Loader3D: React.FC<IS88Loader3DProps> = ({
	label = 'Đang tải giao diện S88...',
	fullScreen = false,
}) => {
	return (
		<div
			className={`s88-route-loader ${fullScreen ? 'is-fullscreen' : ''}`}
			role='status'
			aria-live='polite'>
			<div className='s88-l3d-stage' aria-hidden='true'>
				<div className='s88-l3d-aura' />

				{/* Tilted 3D Gyro Orbital Rings */}
				<div className='s88-l3d-orbit is-a'>
					<span className='s88-l3d-orbit-ring' />
				</div>
				<div className='s88-l3d-orbit is-b'>
					<span className='s88-l3d-orbit-ring' />
				</div>

				{/* Floating 3D Specular Emblem Medallion */}
				<div className='s88-l3d-coin'>
					<span className='s88-l3d-coin-sheen' />
					<img
						src={`${publicBase}/assets/s88/s88-logo.png`}
						alt='S88 Social Media'
						width={40}
						height={40}
					/>
				</div>

				{/* Breathing Ground Shadow synced to 3D Levitation */}
				<div className='s88-l3d-shadow' />
			</div>

			{label && (
				<div className='s88-route-loader-text'>
					<span>{label}</span>
				</div>
			)}
		</div>
	);
};

export default S88Loader3D;
