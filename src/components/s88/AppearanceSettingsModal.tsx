import React, { useContext, useEffect } from 'react';
import ReactDOM from 'react-dom';
import classNames from 'classnames';
import AppearanceContext, {
	TEffectIntensity,
	TSeasonalEffect,
} from '../../contexts/appearanceContext';
import LanguageContext from '../../contexts/languageContext';
import CountryFlag from './CountryFlag';
import Icon from '../icon/Icon';
import Button from '../bootstrap/Button';

interface IEffectOption {
	id: TSeasonalEffect;
	title: string;
	subtitle: string;
	badge: string;
	icon: string;
	previewClass: string;
}

const EFFECT_OPTIONS: IEffectOption[] = [
	{
		id: 'default',
		title: 'Mặc định S88',
		subtitle: 'Giao diện tiêu chuẩn gọn gàng, tối ưu tốc độ thao tác',
		badge: 'Tiêu chuẩn',
		icon: 'Tune',
		previewClass: 'is-default',
	},
	{
		id: 'tet',
		title: 'Tết Nguyên Đán',
		subtitle: 'Hoa mai vàng & hoa đào hồng rơi nhẹ kèm ánh sắc xuân ấm áp',
		badge: 'Lễ hội',
		icon: 'LocalFlorist',
		previewClass: 'is-tet',
	},
	{
		id: 'noel',
		title: 'Giáng Sinh (Noel)',
		subtitle: 'Bông tuyết rơi mềm mại cùng ánh sáng mùa đông dịu mắt',
		badge: 'Mùa đông',
		icon: 'AcUnit',
		previewClass: 'is-noel',
	},
	{
		id: 'trungthu',
		title: 'Đêm Trung Thu',
		subtitle: 'Đèn lồng ánh vàng và đom đóm bay nhẹ tạo không khí ấm cúng',
		badge: 'Trăng rằm',
		icon: 'Celebration',
		previewClass: 'is-trungthu',
	},
];

const INTENSITY_OPTIONS: { id: TEffectIntensity; label: string }[] = [
	{ id: 'light', label: 'Nhẹ nhàng' },
	{ id: 'medium', label: 'Vừa phải' },
	{ id: 'vivid', label: 'Rực rỡ' },
];

const AppearanceSettingsModal: React.FC = () => {
	const {
		settings,
		setEffect,
		setIntensity,
		setCompactMode,
		setReducedMotion,
		resetAppearance,
		isModalOpen,
		closeSettingsModal,
	} = useContext(AppearanceContext);
	const { language, setLanguage } = useContext(LanguageContext);

	useEffect(() => {
		if (!isModalOpen) return undefined;
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === 'Escape') closeSettingsModal();
		};
		document.addEventListener('keydown', onKeyDown);
		const prevOverflow = document.body.style.overflow;
		document.body.style.overflow = 'hidden';
		return () => {
			document.removeEventListener('keydown', onKeyDown);
			document.body.style.overflow = prevOverflow;
		};
	}, [isModalOpen, closeSettingsModal]);

	if (!isModalOpen) return null;

	const modalNode = (
		<div
			className='s88-appearance-overlay'
			role='dialog'
			aria-modal='true'
			aria-labelledby='s88-appearance-modal-title'
			onClick={(e) => {
				if (e.target === e.currentTarget) closeSettingsModal();
			}}>
			<div className='s88-appearance-dialog'>
				{/* Header */}
				<div className='s88-appearance-header'>
					<div className='d-flex align-items-center gap-3'>
						<div className='s88-appearance-header-ico'>
							<Icon icon='Palette' size='lg' />
						</div>
						<div>
							<h5
								id='s88-appearance-modal-title'
								className='fw-bold mb-0'
								style={{ fontSize: '1.05rem' }}>
								Cài đặt Giao diện &amp; Hiệu ứng
							</h5>
							<div className='small text-muted'>
								Tùy biến hiệu ứng mùa lễ hội và trải nghiệm hiển thị trên S88 Social
								Media
							</div>
						</div>
					</div>
					<button
						type='button'
						className='s88-appearance-close'
						aria-label='Đóng cài đặt giao diện'
						onClick={closeSettingsModal}>
						<Icon icon='Close' size='sm' />
					</button>
				</div>

				{/* Body */}
				<div className='s88-appearance-body'>
					{/* Section 1: Seasonal Theme Effects */}
					<div className='mb-4'>
						<div className='d-flex align-items-center justify-content-between mb-2'>
							<span className='s88-appearance-sec-title'>
								Hiệu ứng không khí theo mùa
							</span>
							<span className='small text-muted'>Xem trước trực tiếp</span>
						</div>
						<div className='row g-2'>
							{EFFECT_OPTIONS.map((opt) => {
								const isSelected = settings.effect === opt.id;
								return (
									<div key={opt.id} className='col-sm-6'>
										<button
											type='button'
											className={classNames(
												's88-effect-card w-100 text-start',
												opt.previewClass,
												{ 'is-selected': isSelected },
											)}
											onClick={() => setEffect(opt.id)}>
											<div className='d-flex align-items-center justify-content-between mb-2'>
												<span className='s88-effect-card-ico'>
													<Icon icon={opt.icon} size='lg' />
												</span>
												<span className='s88-effect-card-badge'>
													{isSelected ? 'Đang bật' : opt.badge}
												</span>
											</div>
											<div className='fw-bold small mb-1'>{opt.title}</div>
											<div
												className='text-muted'
												style={{ fontSize: '0.76rem', lineHeight: 1.45 }}>
												{opt.subtitle}
											</div>
										</button>
									</div>
								);
							})}
						</div>
					</div>

					{/* Section 2: Intensity selector (visible when seasonal effect is active) */}
					{settings.effect !== 'default' && (
						<div className='mb-4'>
							<div className='s88-appearance-sec-title mb-2'>Mật độ hiệu ứng</div>
							<div className='s88-intensity-bar'>
								{INTENSITY_OPTIONS.map((item) => (
									<button
										key={item.id}
										type='button'
										className={classNames('s88-intensity-btn', {
											'is-active': settings.intensity === item.id,
										})}
										onClick={() => setIntensity(item.id)}>
										{item.label}
									</button>
								))}
							</div>
						</div>
					)}

					{/* Section 3: Display Language (Vietnamese / English) */}
					<div className='mb-4'>
						<div className='d-flex align-items-center justify-content-between mb-2'>
							<span className='s88-appearance-sec-title'>Ngôn ngữ hiển thị</span>
							<span className='small text-muted'>Tiếng Việt / English</span>
						</div>
						<div className='s88-intensity-bar' data-no-translate='true'>
							<button
								type='button'
								className={classNames(
									's88-intensity-btn d-inline-flex align-items-center justify-content-center gap-2',
									{ 'is-active': language === 'vi' },
								)}
								onClick={() => setLanguage('vi')}>
								<CountryFlag code='VN' width={18} />
								<span>Tiếng Việt</span>
							</button>
							<button
								type='button'
								className={classNames(
									's88-intensity-btn d-inline-flex align-items-center justify-content-center gap-2',
									{ 'is-active': language === 'en' },
								)}
								onClick={() => setLanguage('en')}>
								<CountryFlag code='US' width={18} />
								<span>English</span>
							</button>
						</div>
					</div>

					{/* Section 4: Display Preferences (extensible settings hub) */}
					<div>
						<div className='s88-appearance-sec-title mb-2'>Tùy chọn hiển thị</div>
						<div className='d-flex flex-column gap-2'>
							<label
								htmlFor='s88-opt-compact'
								className='s88-appearance-toggle-row cursor-pointer'>
								<div>
									<div className='fw-semibold small'>
										Chế độ hiển thị gọn (Compact)
									</div>
									<div className='text-muted' style={{ fontSize: '0.76rem' }}>
										Thu gọn khoảng cách bảng và thẻ để xem được nhiều thông tin
										hơn
									</div>
								</div>
								<input
									id='s88-opt-compact'
									type='checkbox'
									className='form-check-input m-0 cursor-pointer'
									checked={settings.compactMode}
									onChange={(e) => setCompactMode(e.target.checked)}
								/>
							</label>

							<label
								htmlFor='s88-opt-reduced-motion'
								className='s88-appearance-toggle-row cursor-pointer'>
								<div>
									<div className='fw-semibold small'>Tạm dừng chuyển động rơi</div>
									<div className='text-muted' style={{ fontSize: '0.76rem' }}>
										Giữ sắc thái nhẹ nhàng, tắt hạt chuyển động để tiết kiệm pin
									</div>
								</div>
								<input
									id='s88-opt-reduced-motion'
									type='checkbox'
									className='form-check-input m-0 cursor-pointer'
									checked={settings.reducedMotion}
									onChange={(e) => setReducedMotion(e.target.checked)}
								/>
							</label>
						</div>
					</div>
				</div>

				{/* Footer */}
				<div className='s88-appearance-footer'>
					<button
						type='button'
						className='btn btn-link btn-sm text-muted text-decoration-none p-0 fw-semibold'
						onClick={resetAppearance}>
						Khôi phục mặc định
					</button>
					<Button
						size='sm'
						color='primary'
						className='fw-bold px-4 rounded-pill'
						onClick={closeSettingsModal}>
						Xong
					</Button>
				</div>
			</div>
		</div>
	);

	return ReactDOM.createPortal(modalNode, document.body);
};

export default AppearanceSettingsModal;
