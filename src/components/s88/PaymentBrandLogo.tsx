import React, { FC } from 'react';

export type TPaymentLogoId =
	| 'vietqr'
	| 'vcb'
	| 'mb'
	| 'tcb'
	| 'bidv'
	| 'acb'
	| 'vpb'
	| 'icb'
	| 'tpb'
	| 'momo'
	| 'zalopay'
	| 'vnpay'
	| 'usdt-trc20'
	| 'usdt-bep20'
	| 'giftcode'
	| '2fa'
	| 'refill';

interface IPaymentBrandLogoProps {
	id: TPaymentLogoId;
	size?: number;
}

const publicBase = process.env.PUBLIC_URL || '';

const BANK_IMG_MAP: Partial<Record<TPaymentLogoId, { src: string; alt: string; pad?: number }>> = {
	vcb: { src: `${publicBase}/assets/s88/banks/vcb-mark.png`, alt: 'Vietcombank', pad: 8 },
	mb: { src: `${publicBase}/assets/s88/banks/mb-mark.png`, alt: 'MB Bank', pad: 8 },
	tcb: { src: `${publicBase}/assets/s88/banks/tcb-mark.png`, alt: 'Techcombank', pad: 8 },
	bidv: { src: `${publicBase}/assets/s88/banks/bidv-mark.png`, alt: 'BIDV', pad: 8 },
	vpb: { src: `${publicBase}/assets/s88/banks/vpb-mark.png`, alt: 'VPBank', pad: 8 },
	icb: { src: `${publicBase}/assets/s88/banks/icb-mark.png`, alt: 'VietinBank', pad: 8 },
	tpb: { src: `${publicBase}/assets/s88/banks/tpb-mark.png`, alt: 'TPBank', pad: 8 },
	acb: { src: `${publicBase}/assets/s88/banks/acb.png`, alt: 'ACB', pad: 6 },
};

/**
 * Official bank emblem marks & crisp brand SVGs for Landing Page payment/security marquee.
 */
const PaymentBrandLogo: FC<IPaymentBrandLogoProps> = ({ id, size = 44 }) => {
	const bankImg = BANK_IMG_MAP[id];
	if (bankImg) {
		const pad = bankImg.pad ?? 8;
		return (
			<span className='m4y-pay-logo-box is-white' style={{ width: size, height: size }}>
				<img
					src={bankImg.src}
					alt={bankImg.alt}
					width={size - pad}
					height={size - pad}
				/>
			</span>
		);
	}

	if (id === 'momo') {
		return (
			<span
				className='m4y-pay-logo-box'
				style={{
					width: size,
					height: size,
					background: 'linear-gradient(145deg, #c60079 0%, #a50064 100%)',
				}}>
				<svg
					width={size - 8}
					height={size - 8}
					viewBox='0 0 36 36'
					fill='none'
					aria-hidden='true'>
					<text
						x='18'
						y='15.5'
						textAnchor='middle'
						fill='#FFFFFF'
						style={{
							fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
							fontSize: '10.5px',
							fontWeight: 900,
							letterSpacing: '-0.03em',
						}}>
						mo
					</text>
					<text
						x='18'
						y='26.8'
						textAnchor='middle'
						fill='#FFFFFF'
						style={{
							fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
							fontSize: '10.5px',
							fontWeight: 900,
							letterSpacing: '-0.03em',
						}}>
						mo
					</text>
				</svg>
			</span>
		);
	}

	if (id === 'zalopay') {
		return (
			<span
				className='m4y-pay-logo-box'
				style={{
					width: size,
					height: size,
					background: 'linear-gradient(145deg, #008fe5 0%, #0068ff 100%)',
				}}>
				<svg
					width={size - 8}
					height={size - 8}
					viewBox='0 0 36 36'
					fill='none'
					aria-hidden='true'>
					<rect x='3' y='3' width='30' height='30' rx='8' fill='rgba(255,255,255,0.12)' />
					<text
						x='18'
						y='17'
						textAnchor='middle'
						fill='#FFFFFF'
						style={{
							fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
							fontSize: '9.8px',
							fontWeight: 900,
							letterSpacing: '-0.03em',
						}}>
						Zalo
					</text>
					<text
						x='18'
						y='26.5'
						textAnchor='middle'
						fill='#4ADE80'
						style={{
							fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
							fontSize: '8.5px',
							fontWeight: 900,
							letterSpacing: '0.01em',
						}}>
						Pay
					</text>
				</svg>
			</span>
		);
	}

	if (id === 'vnpay') {
		return (
			<span className='m4y-pay-logo-box is-white' style={{ width: size, height: size }}>
				<svg
					width={size - 6}
					height={size - 6}
					viewBox='0 0 38 38'
					fill='none'
					aria-hidden='true'>
					<text
						x='19'
						y='17'
						textAnchor='middle'
						fill='#E11D2E'
						style={{
							fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
							fontSize: '10px',
							fontWeight: 900,
							letterSpacing: '-0.03em',
						}}>
						VN
					</text>
					<text
						x='19'
						y='27'
						textAnchor='middle'
						fill='#005BAA'
						style={{
							fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
							fontSize: '10px',
							fontWeight: 900,
							letterSpacing: '-0.02em',
						}}>
						PAY
					</text>
				</svg>
			</span>
		);
	}

	if (id === 'vietqr') {
		return (
			<span className='m4y-pay-logo-box is-white' style={{ width: size, height: size }}>
				<svg
					width={size - 10}
					height={size - 10}
					viewBox='0 0 36 36'
					fill='none'
					aria-hidden='true'>
					<path
						d='M5 12V7a2 2 0 0 1 2-2h5'
						stroke='#D92D20'
						strokeWidth='2.6'
						strokeLinecap='round'
					/>
					<path
						d='M24 5h5a2 2 0 0 1 2 2v5'
						stroke='#1D4ED8'
						strokeWidth='2.6'
						strokeLinecap='round'
					/>
					<path
						d='M31 24v5a2 2 0 0 1-2 2h-5'
						stroke='#D92D20'
						strokeWidth='2.6'
						strokeLinecap='round'
					/>
					<path
						d='M12 31H7a2 2 0 0 1-2-2v-5'
						stroke='#1D4ED8'
						strokeWidth='2.6'
						strokeLinecap='round'
					/>
					<rect
						x='9.5'
						y='9.5'
						width='6.5'
						height='6.5'
						rx='1.3'
						stroke='#D92D20'
						strokeWidth='2.1'
					/>
					<rect
						x='20'
						y='9.5'
						width='6.5'
						height='6.5'
						rx='1.3'
						stroke='#1E3A8A'
						strokeWidth='2.1'
					/>
					<rect
						x='9.5'
						y='20'
						width='6.5'
						height='6.5'
						rx='1.3'
						stroke='#1E3A8A'
						strokeWidth='2.1'
					/>
					<rect x='20.5' y='20.5' width='2.6' height='2.6' rx='0.6' fill='#D92D20' />
					<rect x='24.5' y='20.5' width='2.6' height='2.6' rx='0.6' fill='#1E3A8A' />
					<rect x='20.5' y='24.5' width='6.6' height='2.6' rx='0.6' fill='#1E3A8A' />
				</svg>
			</span>
		);
	}

	if (id === 'usdt-trc20' || id === 'usdt-bep20') {
		const isBep = id === 'usdt-bep20';
		return (
			<span
				className='m4y-pay-logo-box'
				style={{
					width: size,
					height: size,
					background: 'linear-gradient(145deg, #26a17b 0%, #1b7f60 100%)',
				}}>
				<svg
					width={size - 10}
					height={size - 10}
					viewBox='0 0 36 36'
					fill='none'
					aria-hidden='true'>
					<path
						d='M9.5 10.2h17v3.4h-6.4v3.2c4.4.2 7.7 1.1 7.7 2.2 0 1.2-3.3 2.1-7.7 2.3v6.5h-4.2v-6.5c-4.4-.2-7.7-1.1-7.7-2.3 0-1.1 3.3-2 7.7-2.2v-3.2H9.5v-3.4z'
						fill='#FFFFFF'
					/>
					<ellipse
						cx='18'
						cy='18.9'
						rx='8.5'
						ry='1.75'
						stroke='#26A17B'
						strokeWidth='1.15'
						fill='none'
					/>
				</svg>
				<span
					className='m4y-pay-net-dot'
					style={{ background: isBep ? '#F3BA2F' : '#EF0027' }}
					title={isBep ? 'BNB Smart Chain BEP20' : 'TRON TRC20'}>
					{isBep ? 'B' : 'T'}
				</span>
			</span>
		);
	}

	if (id === 'giftcode') {
		return (
			<span className='m4y-pay-logo-box is-white' style={{ width: size, height: size }}>
				<img
					src={`${publicBase}/assets/s88/s88-logo.png`}
					alt='Giftcode S88'
					width={size - 12}
					height={size - 12}
				/>
				<span className='m4y-pay-net-dot' style={{ background: '#9333EA' }}>
					★
				</span>
			</span>
		);
	}

	if (id === '2fa') {
		return (
			<span
				className='m4y-pay-logo-box'
				style={{
					width: size,
					height: size,
					background: 'linear-gradient(145deg, #0ea5e9 0%, #0369a1 100%)',
				}}>
				<svg
					width={size - 16}
					height={size - 16}
					viewBox='0 0 24 24'
					fill='none'
					stroke='#FFFFFF'
					strokeWidth='2.1'
					strokeLinecap='round'
					strokeLinejoin='round'
					aria-hidden='true'>
					<path d='M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' />
					<rect x='9' y='11' width='6' height='5' rx='1' />
					<path d='M10 11V9a2 2 0 0 1 4 0v2' />
				</svg>
			</span>
		);
	}

	return (
		<span
			className='m4y-pay-logo-box'
			style={{
				width: size,
				height: size,
				background: 'linear-gradient(145deg, #10b981 0%, #047857 100%)',
			}}>
			<svg
				width={size - 16}
				height={size - 16}
				viewBox='0 0 24 24'
				fill='none'
				stroke='#FFFFFF'
				strokeWidth='2.1'
				strokeLinecap='round'
				strokeLinejoin='round'
				aria-hidden='true'>
				<path d='M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' />
				<path d='m9 12 2 2 4-4' />
			</svg>
		</span>
	);
};

export default PaymentBrandLogo;
