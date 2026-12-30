import React, { Suspense } from 'react';
import ContentRoutes from './ContentRoutes';
import S88Loader3D from '../../components/s88/S88Loader3D';

const LOADING = <S88Loader3D label='Đang tải giao diện S88...' />;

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
