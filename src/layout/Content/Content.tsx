import React, { Suspense } from 'react';
import ContentRoutes from './ContentRoutes';

const publicBase = process.env.PUBLIC_URL || '';

const LOADING = (
	<div className='s88-route-loader' role='status' aria-live='polite'>
		<div className='s88-route-loader-emblem'>
			<span className='s88-route-loader-ring' aria-hidden='true' />
			<img
				src={`${publicBase}/assets/s88/s88-logo.png`}
				alt='S88 Social Media'
				width={34}
				height={34}
			/>
		</div>
		<div className='s88-route-loader-text'>Đang tải giao diện S88...</div>
	</div>
);

const Content = () => {
	return (
		<main className='content'>
			<Suspense fallback={LOADING}>
				<ContentRoutes />
			</Suspense>
		</main>
	);
};

export default Content;
