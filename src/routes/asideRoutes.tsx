import React, { useContext } from 'react';
import { RouteProps } from 'react-router-dom';
import { demoPagesMenu } from '../menu';
import DefaultAside from '../pages/_layout/_asides/DefaultAside';
import AdminAside from '../pages/_layout/_asides/AdminAside';
import AuthContext from '../contexts/authContext';

const AuthOnlyAside = () => {
	const { isAuthenticated } = useContext(AuthContext);
	return isAuthenticated ? <DefaultAside /> : null;
};

const asides: RouteProps[] = [
	{ path: '/', element: null },
	{ path: demoPagesMenu.landing.path, element: null },
	{ path: demoPagesMenu.login.path, element: null },
	{ path: 'login', element: null },
	{ path: demoPagesMenu.signUp.path, element: null },
	{ path: 'register', element: null },
	{ path: demoPagesMenu.adminLogin.path, element: null },
	{ path: demoPagesMenu.page404.path, element: null },
	{ path: 'terms', element: <AuthOnlyAside /> },
	{ path: 'admin', element: <AdminAside /> },
	{ path: 'admin/*', element: <AdminAside /> },
	{ path: '*', element: <DefaultAside /> },
];

export default asides;
