import React, { Component, ErrorInfo, ReactNode } from 'react';
import { TOKEN_STORAGE_KEY } from '../../services/api';

interface IProps {
	children: ReactNode;
}

interface IState {
	hasError: boolean;
	errorMessage: string;
	showDetails: boolean;
	copied: boolean;
}

class AppErrorBoundary extends Component<IProps, IState> {
	constructor(props: IProps) {
		super(props);
		this.state = {
			hasError: false,
			errorMessage: '',
			showDetails: false,
			copied: false,
		};
	}

	static getDerivedStateFromError(error: Error): Partial<IState> {
		return {
			hasError: true,
			errorMessage: error?.message || 'Đã xảy ra gián đoạn hiển thị tạm thời.',
		};
	}

	componentDidCatch(error: Error, info: ErrorInfo) {
		// eslint-disable-next-line no-console
		console.error('[S88 UI ErrorBoundary]', error, info.componentStack);
	}

	handleReload = () => {
		window.location.reload();
	};

	handleGoHome = () => {
		this.setState({ hasError: false, errorMessage: '', showDetails: false });
		const hasToken = Boolean(localStorage.getItem(TOKEN_STORAGE_KEY));
		window.location.href = hasToken ? '/' : '/landing';
	};

	handleCopyError = () => {
		const { errorMessage } = this.state;
		if (!errorMessage || !navigator.clipboard) return;
		navigator.clipboard
			.writeText(`[S88 UI] ${window.location.pathname} — ${errorMessage}`)
			.then(() => {
				this.setState({ copied: true });
				window.setTimeout(() => this.setState({ copied: false }), 2000);
			})
			.catch(() => {});
	};

	render() {
		const { hasError, errorMessage, showDetails, copied } = this.state;
		const { children } = this.props;

		if (!hasError) return children;

		const isDark =
			document.documentElement.getAttribute('theme') === 'dark' ||
			localStorage.getItem('facit_darkModeStatus') === 'true';
		const publicBase = process.env.PUBLIC_URL || '';

		return (
			<div className={`s88-err-screen ${isDark ? 'is-dark' : 'is-light'}`}>
				<div className='s88-err-card'>
					<div className='s88-err-logo-box'>
						<img
							src={`${publicBase}/assets/s88/s88-logo.png`}
							alt='S88 Social Media'
							width={36}
							height={36}
						/>
					</div>

					<h2 className='s88-err-title'>Cần tải lại trang</h2>
					<p className='s88-err-desc'>
						Hệ thống vừa cập nhật giao diện mới. Số dư và đơn hàng của bạn vẫn an toàn.
					</p>

					<div className='s88-err-actions'>
						<button
							type='button'
							className='s88-err-btn-primary'
							onClick={this.handleReload}>
							<svg
								width='16'
								height='16'
								viewBox='0 0 24 24'
								fill='none'
								stroke='currentColor'
								strokeWidth='2.2'
								strokeLinecap='round'
								strokeLinejoin='round'
								aria-hidden='true'>
								<path d='M21 12a9 9 0 1 1-2.64-6.36' />
								<polyline points='21 3 21 9 15 9' />
							</svg>
							<span>Tải lại trang</span>
						</button>

						<button
							type='button'
							className='s88-err-btn-secondary'
							onClick={this.handleGoHome}>
							<svg
								width='16'
								height='16'
								viewBox='0 0 24 24'
								fill='none'
								stroke='currentColor'
								strokeWidth='2.1'
								strokeLinecap='round'
								strokeLinejoin='round'
								aria-hidden='true'>
								<path d='M3 10.5L12 3l9 7.5' />
								<path d='M5 9.5V20a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1V9.5' />
							</svg>
							<span>Về Trang chủ</span>
						</button>
					</div>

					{errorMessage && (
						<div className='s88-err-tech'>
							<button
								type='button'
								className='s88-err-tech-toggle'
								onClick={() =>
									this.setState((prev) => ({ showDetails: !prev.showDetails }))
								}>
								<span>
									{showDetails ? 'Ẩn chi tiết kỹ thuật' : 'Xem chi tiết kỹ thuật'}
								</span>
								<svg
									width='14'
									height='14'
									viewBox='0 0 24 24'
									fill='none'
									stroke='currentColor'
									strokeWidth='2.2'
									strokeLinecap='round'
									strokeLinejoin='round'
									style={{
										transform: showDetails ? 'rotate(180deg)' : 'rotate(0deg)',
										transition: 'transform 0.18s ease',
									}}
									aria-hidden='true'>
									<polyline points='6 9 12 15 18 9' />
								</svg>
							</button>

							{showDetails && (
								<div className='s88-err-tech-box'>
									<code>{errorMessage}</code>
									<button
										type='button'
										className='s88-err-copy-btn'
										onClick={this.handleCopyError}>
										{copied ? 'Đã copy' : 'Copy'}
									</button>
								</div>
							)}
						</div>
					)}
				</div>
			</div>
		);
	}
}

export default AppErrorBoundary;
