import React from 'react';
import { RouteProps } from 'react-router-dom';
import { demoPagesMenu } from '../menu';
import DefaultFooter from '../pages/_layout/_footers/DefaultFooter';

const footers: RouteProps[] = [
	{ path: '/', element: null },
	{ path: demoPagesMenu.landing.path, element: null },
	{ path: demoPagesMenu.login.path, element: null },
	{ path: 'login', element: null },
	{ path: demoPagesMenu.signUp.path, element: null },
	{ path: 'register', element: null },
	{ path: demoPagesMenu.adminLogin.path, element: null },
	{ path: demoPagesMenu.page404.path, element: null },
	{ path: '*', element: <DefaultFooter /> },
];

export default footers;
