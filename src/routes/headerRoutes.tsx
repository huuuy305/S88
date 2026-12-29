import React, { useContext } from 'react';
import { RouteProps } from 'react-router-dom';
import { demoPagesMenu } from '../menu';
import DashboardHeader from '../pages/_layout/_headers/DashboardHeader';
import AdminHeader from '../pages/_layout/_headers/AdminHeader';
import AuthContext from '../contexts/authContext';

const AuthOnlyHeader = () => {
	const { isAuthenticated } = useContext(AuthContext);
	return isAuthenticated ? <DashboardHeader /> : null;
};

const headers: RouteProps[] = [
	{ path: '/', element: null },
	{ path: demoPagesMenu.landing.path, element: null },
	{ path: demoPagesMenu.login.path, element: null },
	{ path: 'login', element: null },
	{ path: demoPagesMenu.signUp.path, element: null },
	{ path: 'register', element: null },
	{ path: demoPagesMenu.adminLogin.path, element: null },
	{ path: demoPagesMenu.page404.path, element: null },
	{ path: 'terms', element: <AuthOnlyHeader /> },
	{ path: 'admin', element: <AdminHeader /> },
	{ path: 'admin/*', element: <AdminHeader /> },
	{ path: '*', element: <DashboardHeader /> },
];

export default headers;
