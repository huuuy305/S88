import React from 'react';
import { RouteProps } from 'react-router-dom';
import { demoPagesMenu } from '../menu';
import DashboardHeader from '../pages/_layout/_headers/DashboardHeader';

const headers: RouteProps[] = [
	{ path: '/', element: null },
	{ path: demoPagesMenu.landing.path, element: null },
	{ path: demoPagesMenu.login.path, element: null },
	{ path: 'login', element: null },
	{ path: demoPagesMenu.signUp.path, element: null },
	{ path: 'register', element: null },
	{ path: demoPagesMenu.page404.path, element: null },
	{ path: '*', element: <DashboardHeader /> },
];

export default headers;
