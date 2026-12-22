import React from 'react';
import { useTour } from '@reactour/tour';
import Icon from './components/icon/Icon';
import Button from './components/bootstrap/Button';

export const TOUR_SEEN_KEY = 's88_tour_seen_v2';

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
		maxWidth: 420,
		width: 'calc(100vw - 32px)',
		padding: '20px 22px',
		boxShadow: '0 24px 60px rgba(0, 0, 0, 0.36)',
		backgroundColor: 'var(--bs-body-bg)',
		color: 'var(--bs-body-color)',
		borderRadius: 20,
		border: '1px solid rgba(148, 163, 184, 0.24)',
		zIndex: 1095,
	}),
};

const TOTAL_STEPS = 6;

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
	crimson: { bg: 'rgba(225, 29, 46, 0.12)', color: '#e11d2e', border: 'rgba(225, 29, 46, 0.24)' },
	emerald: {
		bg: 'rgba(16, 185, 129, 0.12)',
		color: '#059669',
		border: 'rgba(16, 185, 129, 0.24)',
	},
	amber: { bg: 'rgba(245, 158, 11, 0.14)', color: '#d97706', border: 'rgba(245, 158, 11, 0.26)' },
	cyan: { bg: 'rgba(14, 165, 233, 0.13)', color: '#0284c7', border: 'rgba(14, 165, 233, 0.24)' },
	slate: {
		bg: 'rgba(100, 116, 139, 0.14)',
		color: '#475569',
		border: 'rgba(100, 116, 139, 0.24)',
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
	};

	return (
		<div>
			{/* Header badge + skip */}
			<div className='d-flex justify-content-between align-items-center mb-3'>
				<span
					className='px-3 py-1 rounded-pill fw-bold'
					style={{
						fontSize: '0.74rem',
						background: t.bg,
						color: t.color,
						border: `1px solid ${t.border}`,
					}}>
					Hướng dẫn • Bước {stepIndex + 1} / {TOTAL_STEPS}
				</span>
				<button
					type='button'
					className='btn btn-sm btn-link text-muted text-decoration-none p-0 fw-semibold'
					onClick={closeTour}>
					Bỏ qua ✕
				</button>
			</div>

			{/* Visual Medallion + Copy */}
			<div className='d-flex align-items-start gap-3'>
				<div className='flex-shrink-0'>
					{isLogo ? (
						<div
							className='d-flex align-items-center justify-content-center rounded-4'
							style={{
								width: 60,
								height: 60,
								background: 'rgba(15, 23, 42, 0.04)',
								border: '1px solid rgba(148, 163, 184, 0.24)',
								padding: 8,
							}}>
							<img
								src={`${process.env.PUBLIC_URL || ''}/assets/s88/s88-logo.png?v=3`}
								alt='S88 Social Media'
								style={{ width: '100%', height: '100%', objectFit: 'contain' }}
							/>
						</div>
					) : (
						<div
							className='d-flex align-items-center justify-content-center rounded-4'
							style={{
								width: 56,
								height: 56,
								background: t.bg,
								color: t.color,
								border: `1px solid ${t.border}`,
							}}>
							<Icon icon={iconName || 'HelpOutline'} size='2x' />
						</div>
					)}
				</div>
				<div className='min-w-0 flex-grow-1'>
					<h6 className='fw-bold mb-1' style={{ fontSize: '1rem' }}>
						{title}
					</h6>
					<p className='small text-muted mb-0' style={{ lineHeight: 1.55 }}>
						{description}
					</p>
					{tip && (
						<div
							className='small fw-semibold mt-2 d-flex align-items-center gap-1'
							style={{ color: t.color, fontSize: '0.78rem' }}>
							<Icon icon='Verified' size='sm' />
							<span>{tip}</span>
						</div>
					)}
				</div>
			</div>

			{/* Progress dots */}
			<div className='d-flex justify-content-center gap-1 mt-3 mb-3'>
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
							Hoàn tất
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
 * S88 Social Media Interactive Walkthrough (Strictly anchored to visible top controls)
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
				description='Chỉ mất 20 giây để làm quen với các nút thao tác chính: tạo đơn tăng tương tác, nạp VietQR / USDT và quản lý số dư ví.'
				tip='Chiết khấu cấp bậc được áp dụng tự động trên mọi đơn hàng'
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
				title='Tạo đơn Tăng Tương Tác MXH'
				description='Bấm vào đây để đặt nhanh các gói Facebook, TikTok, Instagram, YouTube, Telegram, Shopee... Hỗ trợ lọc theo Việt Nam / Quốc tế và chọn gói có bảo hành.'
				tip='Chỉ cần dán link công khai, an toàn cho kênh của bạn'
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
				title='Nạp tiền VietQR & USDT (TRC20)'
				description='Hỗ trợ quét mã VietQR ngân hàng tự điền nội dung và cổng nạp USDT Crypto mạng TRC20 kèm mã QR tiện lợi.'
				tip='Tổng nạp tích lũy tự động nâng hạng CTV / Đại lý / NPP'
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
				title='Theo dõi Ví S88 & Cấp bậc'
				description='Số dư khả dụng và hạng thành viên luôn hiển thị cố định tại đây. Bấm trực tiếp bất cứ lúc nào để mở nhanh trang Nạp tiền và lịch sử dòng tiền.'
			/>
		),
	},
	{
		selector: getTargetName('s88-dark-mode'),
		content: () => (
			<TourStepCard
				stepIndex={4}
				iconName='Contrast'
				tone='cyan'
				title='Chuyển đổi giao diện Sáng / Tối'
				description='Bấm nút này để chuyển nhanh giữa nền Trắng sáng và nền Tối dịu mắt khi thao tác ban đêm.'
			/>
		),
	},
	{
		selector: getTargetName('s88-tour-trigger'),
		content: () => (
			<TourStepCard
				stepIndex={5}
				iconName='HelpOutline'
				tone='slate'
				title='Xem lại hướng dẫn bất cứ lúc nào'
				description='Bạn có thể bấm nút “Hướng dẫn” tại đây để mở lại bảng chỉ dẫn này bất kỳ lúc nào. Kho Tài Nguyên, Đua Top và Hỗ trợ luôn sẵn sàng ở thanh menu bên trái.'
			/>
		),
	},
];

export default steps;
