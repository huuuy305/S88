import React, { lazy, useDeferredValue } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import contents from '../../routes/contentRoutes';

const PAGE_404 = lazy(() => import('../../pages/presentation/auth/Page404'));

const ContentRoutes = () => {
	const location = useLocation();
	const deferredLocation = useDeferredValue(location);

	return (
		<Routes location={deferredLocation}>
			{contents.map((page) => (
				// eslint-disable-next-line react/jsx-props-no-spreading
				<Route key={page.path} {...page} />
			))}
			<Route path='*' element={<PAGE_404 />} />
		</Routes>
	);
};

export default ContentRoutes;
