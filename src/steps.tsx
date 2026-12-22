import React from 'react';
import { useTour } from '@reactour/tour';
import Icon from './components/icon/Icon';
import Button from './components/bootstrap/Button';

export const TOUR_SEEN_KEY = 's88_tour_seen_v2';
export const TOUR_CLOSED_EVENT = 's88:tour-closed';

export const notifyTourClosed = () => {
	window.dispatchEvent(new CustomEvent(TOUR_CLOSED_EVENT));
};

/**
 * S88 Social Media Clean Spotlight Tour Styles (Light & Dark Mode compatible)
 */
export const styles = {
	maskWrapper: (base: any) => ({
		...base,
		color: 'rgba(11, 13, 20, 0.72)',
		zIndex: 1090,
	}),
	maskArea: (base: any) => ({
		...base,
		rx: 14,
	}),
	highlightedArea: (base: any) => ({ ...base }),
	badge: (base: any) => ({ ...base }),
	popover: (base: any) => ({
		...base,
		maxWidth: 410,
		width: 'calc(100vw - 32px)',
		padding: '20px 22px',
		boxShadow: '0 24px 60px rgba(0, 0, 0, 0.34)',
		backgroundColor: 'var(--bs-body-bg)',
		color: 'var(--bs-body-color)',
		borderRadius: 20,
		border: '1px solid rgba(148, 163, 184, 0.24)',
		zIndex: 1095,
	}),
};

const TOTAL_STEPS = 5;

interface ITourCardProps {
	stepIndex: number;
	title: string;
	description: string;
	tip?: string;
	iconName?: string;
	tone?: 'crimson' | 'emerald' | 'amber' | 'cyan' | 'slate';
	isLogo?: boolean;
}

const TONE_MAP = {
	crimson: { bg: 'rgba(225, 29, 46, 0.1)', color: '#e11d2e', border: 'rgba(225, 29, 46, 0.22)' },
	emerald: {
		bg: 'rgba(16, 185, 129, 0.1)',
		color: '#059669',
		border: 'rgba(16, 185, 129, 0.22)',
	},
	amber: { bg: 'rgba(245, 158, 11, 0.12)', color: '#d97706', border: 'rgba(245, 158, 11, 0.24)' },
	cyan: { bg: 'rgba(14, 165, 233, 0.11)', color: '#0284c7', border: 'rgba(14, 165, 233, 0.22)' },
	slate: {
		bg: 'rgba(100, 116, 139, 0.12)',
		color: '#475569',
		border: 'rgba(100, 116, 139, 0.22)',
	},
};

const TourStepCard = ({
	stepIndex,
	title,
	description,
	tip,
	iconName,
	tone = 'crimson',
	isLogo,
}: ITourCardProps) => {
	const { currentStep, setCurrentStep, setIsOpen } = useTour();
	const isLast = currentStep >= TOTAL_STEPS - 1;
	const t = TONE_MAP[tone];

	const closeTour = () => {
		localStorage.setItem(TOUR_SEEN_KEY, '1');
		setIsOpen(false);
		notifyTourClosed();
	};

	return (
		<div className='s88-tour-card'>
			{/* Header badge + skip */}
			<div className='d-flex justify-content-between align-items-center mb-3'>
				<span
					className='px-3 py-1 rounded-pill fw-bold'
					style={{
						fontSize: '0.73rem',
						background: t.bg,
						color: t.color,
						border: `1px solid ${t.border}`,
					}}>
					Hướng dẫn • Bước {stepIndex + 1} / {TOTAL_STEPS}
				</span>
				<button
					type='button'
					className='btn btn-sm btn-link text-muted text-decoration-none p-0 fw-semibold d-inline-flex align-items-center gap-1'
					onClick={closeTour}>
					<span>Bỏ qua</span>
					<span aria-hidden='true'>✕</span>
				</button>
			</div>

			{/* Visual Medallion + Concise Copy */}
			<div className='d-flex align-items-start gap-3'>
				<div className='flex-shrink-0'>
					{isLogo ? (
						<div className='s88-tour-medallion is-logo'>
							<img
								src={`${process.env.PUBLIC_URL || ''}/assets/s88/s88-logo.png?v=3`}
								alt='S88 Social Media'
							/>
						</div>
					) : (
						<div
							className='s88-tour-medallion'
							style={{
								background: t.bg,
								color: t.color,
								borderColor: t.border,
							}}>
							<Icon icon={iconName || 'HelpOutline'} size='2x' />
						</div>
					)}
				</div>
				<div className='min-w-0 flex-grow-1'>
					<h6 className='fw-bold mb-1' style={{ fontSize: '0.98rem', lineHeight: 1.35 }}>
						{title}
					</h6>
					<p className='small text-muted mb-0' style={{ lineHeight: 1.55 }}>
						{description}
					</p>
					{tip && (
						<div
							className='s88-tour-tip mt-2'
							style={{ color: t.color }}>
							<span className='s88-tour-tip-ico'>
								<Icon icon='Verified' size='sm' />
							</span>
							<span>{tip}</span>
						</div>
					)}
				</div>
			</div>

			{/* Progress dots */}
			<div className='d-flex justify-content-center align-items-center gap-1 mt-3 mb-3'>
				{Array.from({ length: TOTAL_STEPS }).map((_, idx) => (
					<span
						// eslint-disable-next-line react/no-array-index-key
						key={idx}
						role='presentation'
						onClick={() => setCurrentStep(idx)}
						className='cursor-pointer'
						style={{
							width: idx === currentStep ? 24 : 7,
							height: 7,
							borderRadius: 999,
							transition: 'all 0.22s ease',
							backgroundColor:
								idx === currentStep ? '#e11d2e' : 'rgba(148, 163, 184, 0.35)',
						}}
					/>
				))}
			</div>

			{/* Footer Nav Buttons */}
			<div className='d-flex justify-content-between align-items-center pt-2 border-top'>
				<div>
					{currentStep > 0 && (
						<Button
							size='sm'
							icon='ArrowBack'
							color='light'
							className='border fw-semibold'
							onClick={() => setCurrentStep(currentStep - 1)}>
							Quay lại
						</Button>
					)}
				</div>
				<div>
					{isLast ? (
						<Button
							size='sm'
							color='success'
							icon='CheckCircle'
							className='fw-bold px-3'
							onClick={closeTour}>
							Bắt đầu ngay
						</Button>
					) : (
						<Button
							size='sm'
							color='primary'
							icon='ArrowForward'
							className='fw-bold px-3'
							onClick={() => setCurrentStep(currentStep + 1)}>
							Tiếp theo
						</Button>
					)}
				</div>
			</div>
		</div>
	);
};

const getTargetName = (name: string): `[data-tour='${string}']` => `[data-tour='${name}']`;

/**
 * S88 Social Media Interactive Walkthrough (Short, clear, core actions only)
 */
const steps = [
	{
		selector: 'body',
		position: 'center' as const,
		content: () => (
			<TourStepCard
				stepIndex={0}
				isLogo
				tone='crimson'
				title='Chào mừng đến với S88 Social Media'
				description='Chỉ mất 15 giây để nắm 4 thao tác chính: tạo đơn tương tác, nạp tiền, xem ví và tùy chỉnh giao diện.'
				tip='Chiết khấu cấp bậc tự động áp dụng trên mọi đơn hàng'
			/>
		),
	},
	{
		selector: getTargetName('s88-btn-new-order'),
		content: () => (
			<TourStepCard
				stepIndex={1}
				iconName='AddShoppingCart'
				tone='crimson'
				title='Tạo đơn tương tác MXH'
				description='Chọn nền tảng Facebook, TikTok, Instagram, YouTube..., dán link công khai và đặt đơn nhanh chóng.'
				tip='Không yêu cầu mật khẩu, an toàn cho kênh của bạn'
			/>
		),
	},
	{
		selector: getTargetName('s88-btn-deposit'),
		content: () => (
			<TourStepCard
				stepIndex={2}
				iconName='QrCode2'
				tone='emerald'
				title='Nạp tiền VietQR & USDT'
				description='Quét mã VietQR tự điền nội dung hoặc nạp USDT (TRC20) để cộng số dư vào ví.'
				tip='Tổng nạp tích lũy tự động nâng hạng nhận chiết khấu'
			/>
		),
	},
	{
		selector: getTargetName('s88-wallet-pill'),
		content: () => (
			<TourStepCard
				stepIndex={3}
				iconName='AccountBalanceWallet'
				tone='amber'
				title='Ví S88 & Hạng thành viên'
				description='Số dư khả dụng và cấp bậc luôn hiển thị ở đây. Bấm trực tiếp khi cần nạp thêm hoặc xem lịch sử.'
			/>
		),
	},
	{
		selector: getTargetName('s88-dark-mode'),
		content: () => (
			<TourStepCard
				stepIndex={4}
				iconName='DarkMode'
				tone='cyan'
				title='Đổi nền Sáng / Tối & Hiệu ứng'
				description='Bấm nút này để chuyển nhanh giao diện Sáng / Tối, hoặc bấm nút Hiệu ứng ngay bên cạnh để bật không khí Tết, Noel, Trung Thu.'
			/>
		),
	},
];

export default steps;
