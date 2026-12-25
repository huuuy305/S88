import React, { Component, ErrorInfo, ReactNode } from 'react';

interface IProps {
	children: ReactNode;
}

interface IState {
	hasError: boolean;
	errorMessage: string;
}

class AppErrorBoundary extends Component<IProps, IState> {
	constructor(props: IProps) {
		super(props);
		this.state = { hasError: false, errorMessage: '' };
	}

	static getDerivedStateFromError(error: Error): IState {
		return {
			hasError: true,
			errorMessage: error?.message || 'Đã xảy ra lỗi hiển thị tạm thời.',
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
		this.setState({ hasError: false, errorMessage: '' });
		window.location.href = '/landing';
	};

	render() {
		const { hasError, errorMessage } = this.state;
		const { children } = this.props;

		if (!hasError) return children;

		return (
			<div
				style={{
					minHeight: '100vh',
					display: 'flex',
					alignItems: 'center',
					justifyContent: 'center',
					padding: '24px',
					background:
						'radial-gradient(circle at 20% 20%, rgba(225,29,46,0.12), transparent 45%), #0f172a',
					color: '#f8fafc',
					fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
				}}>
				<div
					style={{
						maxWidth: 460,
						width: '100%',
						padding: '32px',
						borderRadius: 20,
						background: 'rgba(15, 23, 42, 0.92)',
						border: '1px solid rgba(148, 163, 184, 0.22)',
						boxShadow: '0 24px 64px -20px rgba(0,0,0,0.65)',
						textAlign: 'center',
					}}>
					<div
						style={{
							display: 'inline-flex',
							alignItems: 'center',
							justifyContent: 'center',
							width: 56,
							height: 56,
							borderRadius: 16,
							background: 'rgba(225, 29, 46, 0.16)',
							color: '#fb7185',
							fontSize: 26,
							fontWeight: 900,
							marginBottom: 16,
						}}>
						S88
					</div>
					<h3 style={{ fontWeight: 800, marginBottom: 8, fontSize: '1.25rem' }}>
						Giao diện đang tải lại phiên bản mới
					</h3>
					<p
						style={{
							color: '#94a3b8',
							fontSize: '0.9rem',
							lineHeight: 1.55,
							marginBottom: 20,
						}}>
						Trình duyệt vừa gặp xung đột hiển thị tạm thời. Bấm tải lại để tiếp tục sử
						dụng S88 Social Media ổn định.
					</p>
					{errorMessage && (
						<div
							style={{
								fontSize: '0.75rem',
								color: '#cbd5e1',
								background: 'rgba(255,255,255,0.06)',
								padding: '8px 12px',
								borderRadius: 10,
								marginBottom: 20,
								wordBreak: 'break-word',
							}}>
							{errorMessage}
						</div>
					)}
					<div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
						<button
							type='button'
							onClick={this.handleReload}
							style={{
								padding: '10px 22px',
								borderRadius: 999,
								border: 'none',
								background: 'linear-gradient(135deg, #e11d2e 0%, #f97316 100%)',
								color: '#fff',
								fontWeight: 700,
								cursor: 'pointer',
							}}>
							Tải lại trang
						</button>
						<button
							type='button'
							onClick={this.handleGoHome}
							style={{
								padding: '10px 20px',
								borderRadius: 999,
								border: '1px solid rgba(148,163,184,0.3)',
								background: 'transparent',
								color: '#e2e8f0',
								fontWeight: 600,
								cursor: 'pointer',
							}}>
							Về Trang chủ
						</button>
					</div>
				</div>
			</div>
		);
	}
}

export default AppErrorBoundary;
