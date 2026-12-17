import React from 'react';
import { useTour } from '@reactour/tour';
import { createUseStyles } from 'react-jss';
import SusyDarkMode from './assets/img/wanna/susy/susy-dark-mode.png';
import Susy2 from './assets/img/wanna/susy/susy2.png';
import Wanna1 from './assets/img/wanna/wanna1.png';
import Wanna3 from './assets/img/wanna/wanna3.png';
import Wanna5 from './assets/img/wanna/wanna5.png';
import Wanna7 from './assets/img/wanna/wanna7.png';
import Button from './components/bootstrap/Button';

export const TOUR_SEEN_KEY = 's88_tour_seen_v1';

/**
 * Facit-inspired Spotlight Tour Styles (Light & Dark Mode compatible)
 */
export const styles = {
	maskWrapper: (base: any) => ({
		...base,
		color: 'rgba(15, 20, 36, 0.72)',
		zIndex: 1090,
	}),
	maskArea: (base: any) => ({
		...base,
		rx: 18,
	}),
	highlightedArea: (base: any) => ({ ...base }),
	badge: (base: any) => ({ ...base }),
	popover: (base: any) => ({
		...base,
		maxWidth: 440,
		width: 'calc(100vw - 32px)',
		padding: '20px 22px',
		boxShadow: '0 24px 60px rgba(0, 0, 0, 0.42)',
		backgroundColor: 'var(--bs-body-bg)',
		color: 'var(--bs-body-color)',
		borderRadius: 20,
		border: '1px solid rgba(108, 93, 211, 0.25)',
		zIndex: 1095,
	}),
};

const useStyles = createUseStyles({
	image: {
		maxHeight: '132px',
		width: '100%',
		objectFit: 'contain',
	},
	logoBox: {
		width: '108px',
		height: '108px',
		borderRadius: '22px',
		overflow: 'hidden',
		margin: '0 auto',
		backgroundColor: '#f5f6f8',
		border: '1px solid rgba(108, 93, 211, 0.2)',
		boxShadow: '0 10px 26px rgba(15, 23, 42, 0.16)',
	},
});

const TOTAL_STEPS = 7;

interface ITourCardProps {
	stepIndex: number;
	title: string;
	description: string;
	tip?: string;
	imageSrc?: string;
	isLogo?: boolean;
}

const TourStepCard = ({ stepIndex, title, description, tip, imageSrc, isLogo }: ITourCardProps) => {
	const classes = useStyles();
	const { currentStep, setCurrentStep, setIsOpen } = useTour();
	const isLast = currentStep >= TOTAL_STEPS - 1;

	const closeTour = () => {
		localStorage.setItem(TOUR_SEEN_KEY, '1');
		setIsOpen(false);
	};

	return (
		<div>
			{/* Header badge + skip */}
			<div className='d-flex justify-content-between align-items-center mb-3'>
				<span className='badge bg-l10-primary text-primary px-3 py-2 rounded-pill fw-bold'>
					Hướng dẫn • Bước {stepIndex + 1} / {TOTAL_STEPS}
				</span>
				<button
					type='button'
					className='btn btn-sm btn-link text-muted text-decoration-none p-0 fw-semibold'
					onClick={closeTour}>
					Bỏ qua ✕
				</button>
			</div>

			{/* Visual + Copy */}
			<div className='row g-3 align-items-center'>
				<div className='col-4 text-center'>
					{isLogo ? (
						<div className={classes.logoBox}>
							<img
								src={`${process.env.PUBLIC_URL || ''}/assets/s88/s88-logo.png`}
								alt='S88 Social Media'
								style={{ width: '100%', height: '100%', objectFit: 'cover' }}
							/>
						</div>
					) : (
						<img src={imageSrc} className={classes.image} alt={title} />
					)}
				</div>
				<div className='col-8'>
					<h5 className='fw-bold mb-2'>{title}</h5>
					<p className='small text-muted mb-0'>{description}</p>
					{tip && <div className='small text-primary fw-semibold mt-2'>💡 {tip}</div>}
				</div>
			</div>

			{/* Progress dots */}
			<div className='d-flex justify-content-center gap-1 mt-3 mb-2'>
				{Array.from({ length: TOTAL_STEPS }).map((_, idx) => (
					<span
						// eslint-disable-next-line react/no-array-index-key
						key={idx}
						role='presentation'
						onClick={() => setCurrentStep(idx)}
						className='cursor-pointer'
						style={{
							width: idx === currentStep ? 22 : 7,
							height: 7,
							borderRadius: 999,
							transition: 'all 0.2s ease',
							backgroundColor:
								idx === currentStep ? '#6c5dd3' : 'rgba(108, 93, 211, 0.25)',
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
							icon='ArrowBackIos'
							color='light'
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
							Hoàn tất & Bắt đầu!
						</Button>
					) : (
						<Button
							size='sm'
							color='primary'
							icon='ArrowForwardIos'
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
 * S88 Social Media Interactive Walkthrough Tour Steps (Desktop & Mobile safe)
 */
const steps = [
	{
		selector: getTargetName('s88-welcome'),
		content: () => (
			<TourStepCard
				stepIndex={0}
				isLogo
				title='Chào mừng đến S88 Social Media!'
				description='Chỉ mất 30 giây để nắm trọn cách đặt đơn tăng tương tác MXH, mua Kho Tài Nguyên Số & nạp VietQR tự động 24/7.'
				tip='Chiết khấu cấp bậc tự động trừ ngay trên mọi đơn hàng.'
			/>
		),
	},
	{
		selector: getTargetName('s88-tile-order'),
		content: () => (
			<TourStepCard
				stepIndex={1}
				imageSrc={Wanna1}
				title='1. Tạo đơn Tăng Tương Tác MXH'
				description='Hỗ trợ Facebook, TikTok, Instagram, YouTube, Telegram, Shopee... Gõ từ khóa tìm nhanh server, xem rõ giá từng lượt và đặt đơn trong 30 giây.'
				tip='Không bao giờ yêu cầu mật khẩu tài khoản MXH.'
			/>
		),
	},
	{
		selector: getTargetName('s88-tile-resources'),
		content: () => (
			<TourStepCard
				stepIndex={2}
				imageSrc={Wanna3}
				title='2. Kho Tài Nguyên Số Giao Tức Thì'
				description='Mua tài khoản Facebook cổ, Fanpage, Kênh TikTok bật Live, Proxy IPv4/IPv6, Canva/CapCut Pro... thanh toán xong nhận dữ liệu ngay.'
				tip='Hỗ trợ Sao chép 1 chạm & Tải file .TXT lưu vĩnh viễn.'
			/>
		),
	},
	{
		selector: getTargetName('s88-wallet-pill'),
		content: () => (
			<TourStepCard
				stepIndex={3}
				imageSrc={Wanna5}
				title='3. Ví tiền & Nạp VietQR tự động'
				description='Số dư khả dụng luôn hiển thị ở góc trên màn hình. Bấm trực tiếp vào đây để mở mã VietQR tự điền sẵn số tiền & nội dung nạp.'
				tip='Tổng nạp tích lũy tự động nâng hạng CTV / Đại lý / NPP.'
			/>
		),
	},
	{
		selector: getTargetName('s88-tile-support'),
		content: () => (
			<TourStepCard
				stepIndex={4}
				imageSrc={Wanna7}
				title='4. Hỗ trợ & Bảo hành 1 chạm (Refill)'
				description='Gặp vấn đề cần bảo hành hoặc kiểm tra tốc độ đơn? Bấm nút Hỗ trợ ngay trên từng đơn hàng hoặc dùng nút CSKH nổi ở góc dưới phải.'
				tip='Trực tuyến Zalo / Telegram / Hotline 08:00 – 24:00.'
			/>
		),
	},
	{
		selector: getTargetName('s88-dark-mode'),
		content: () => (
			<TourStepCard
				stepIndex={5}
				imageSrc={SusyDarkMode}
				title='5. Chuyển chế độ Sáng / Tối'
				description='Bấm nút này để chuyển linh hoạt giữa giao diện Sáng (Light) và Tối (Dark) dịu mắt khi thao tác ban đêm.'
			/>
		),
	},
	{
		selector: getTargetName('s88-tour-trigger'),
		content: () => (
			<TourStepCard
				stepIndex={6}
				imageSrc={Susy2}
				title='6. Xem lại hướng dẫn bất cứ lúc nào'
				description='Bạn luôn có thể bấm nút “Hướng dẫn” tại đây để mở lại bảng chỉ dẫn tương tác này mọi lúc cần thiết. Chúc bạn bứt phá tương tác cùng S88 Social Media!'
			/>
		),
	},
];

export default steps;
