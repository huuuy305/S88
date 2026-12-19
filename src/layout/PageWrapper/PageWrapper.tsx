import React, { useLayoutEffect, forwardRef, ReactElement, useContext, useEffect } from 'react';
import PropTypes from 'prop-types';
import classNames from 'classnames';
import { useNavigate } from 'react-router-dom';
import { ISubHeaderProps } from '../SubHeader/SubHeader';
import { IPageProps } from '../Page/Page';
import AuthContext from '../../contexts/authContext';
import { demoPagesMenu } from '../../menu';
import Spinner from '../../components/bootstrap/Spinner';

interface IPageWrapperProps {
	isProtected?: boolean;
	requireAdmin?: boolean;
	requireStaff?: boolean;
	title?: string;
	description?: string;
	children:
		| ReactElement<ISubHeaderProps>[]
		| ReactElement<IPageProps>
		| ReactElement<IPageProps>[]
		| React.ReactNode;
	className?: string;
}

const PageWrapper = forwardRef<HTMLDivElement, IPageWrapperProps>(
	({ isProtected, requireAdmin, requireStaff, title, description, className, children }, ref) => {
		useLayoutEffect(() => {
			const siteName = process.env.REACT_APP_SITE_NAME || 'S88 Social Media';
			document.title = `${title ? `${title} | ` : ''}${siteName}`;
			const metaDesc = document.querySelector('meta[name="description"]');
			if (metaDesc) {
				metaDesc.setAttribute(
					'content',
					description ||
						process.env.REACT_APP_META_DESC ||
						'S88 Social Media - Hệ sinh thái dịch vụ tăng tương tác Mạng Xã Hội & Kho Tài Nguyên Số tự động 24/7',
				);
			}
		}, [title, description]);

		const { isAuthenticated, isAdmin, isStaff, isAuthLoading } = useContext(AuthContext);
		const navigate = useNavigate();

		useEffect(() => {
			if (isAuthLoading) return;
			if (isProtected && !isAuthenticated) {
				navigate(
					requireAdmin || requireStaff
						? `/${demoPagesMenu.adminLogin.path}`
						: `/${demoPagesMenu.login.path}`,
					{
						replace: true,
					},
				);
			} else if (requireAdmin && isAuthenticated && !isAdmin) {
				navigate(isStaff ? '/admin' : '/dashboard', { replace: true });
			} else if (requireStaff && isAuthenticated && !isStaff) {
				navigate('/dashboard', { replace: true });
			}
		}, [
			isProtected,
			requireAdmin,
			requireStaff,
			isAuthenticated,
			isAdmin,
			isStaff,
			isAuthLoading,
			navigate,
		]);

		if (isProtected && isAuthLoading) {
			return (
				<div
					ref={ref}
					className={classNames(
						'page-wrapper container-fluid d-flex align-items-center justify-content-center',
						className,
					)}
					style={{ minHeight: '60vh' }}>
					<div className='text-center'>
						<Spinner color='primary' size='3rem' />
						<div className='mt-3 text-muted fw-semibold'>
							Đang tải dữ liệu S88 Social Media...
						</div>
					</div>
				</div>
			);
		}

		if (isProtected && !isAuthenticated) {
			return null;
		}
		if (requireAdmin && !isAdmin) {
			return null;
		}
		if (requireStaff && !isStaff) {
			return null;
		}

		return (
			<div ref={ref} className={classNames('page-wrapper', 'container-fluid', className)}>
				{children}
			</div>
		);
	},
);

PageWrapper.displayName = 'PageWrapper';
PageWrapper.propTypes = {
	isProtected: PropTypes.bool,
	requireAdmin: PropTypes.bool,
	requireStaff: PropTypes.bool,
	title: PropTypes.string,
	description: PropTypes.string,
	// @ts-ignore
	children: PropTypes.node.isRequired,
	className: PropTypes.string,
};
PageWrapper.defaultProps = {
	isProtected: true,
	requireAdmin: false,
	requireStaff: false,
	title: undefined,
	description: undefined,
	className: undefined,
};

export default PageWrapper;
