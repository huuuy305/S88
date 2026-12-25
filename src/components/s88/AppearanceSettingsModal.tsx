import React, { useContext, useEffect, useState } from 'react';
import ReactDOM from 'react-dom';
import classNames from 'classnames';
import AppearanceContext, {
	TCornerStyle,
	TEffectIntensity,
	THEME_ACCENT_PRESETS,
	TSeasonalEffect,
} from '../../contexts/appearanceContext';
import LanguageContext, { SUPPORTED_LANGUAGES } from '../../contexts/languageContext';
import useDarkMode from '../../hooks/useDarkMode';
import { CountryFlag } from './CountryFlag';
import Icon from '../icon/Icon';
import Button from '../bootstrap/Button';

type TStudioTab = 'theme' | 'effects' | 'preferences';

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

const CORNER_OPTIONS: { id: TCornerStyle; label: string; preview: string }[] = [
	{ id: 'sharp', label: 'Vuông gọn', preview: '6px' },
	{ id: 'balanced', label: 'Cân đối', preview: '14px' },
	{ id: 'rounded', label: 'Bo mềm', preview: '22px' },
];

const AppearanceSettingsModal: React.FC = () => {
	const {
		settings,
		setEffect,
		setIntensity,
		setAccent,
		setCornerStyle,
		setFontScale,
		setCompactMode,
		setReducedMotion,
		resetAppearance,
		isModalOpen,
		closeSettingsModal,
	} = useContext(AppearanceContext);
	const { darkModeStatus, setDarkModeStatus } = useDarkMode();
	const { language, setLanguage } = useContext(LanguageContext);
	const [activeTab, setActiveTab] = useState<TStudioTab>('theme');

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

	const handleResetAll = () => {
		resetAppearance();
		setDarkModeStatus(false);
	};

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
								Trung tâm Giao diện &amp; Hiệu ứng
							</h5>
							<div className='small text-muted'>
								Tùy biến chế độ Sáng/Tối, tông màu chủ đạo, hiệu ứng mùa và ngôn ngữ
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

				{/* Modular Studio Tabs (Ready for future themes/skins) */}
				<div className='s88-studio-tabs' role='tablist'>
					<button
						type='button'
						role='tab'
						aria-selected={activeTab === 'theme'}
						className={classNames('s88-studio-tab', {
							'is-active': activeTab === 'theme',
						})}
						onClick={() => setActiveTab('theme')}>
						<Icon icon='Palette' size='sm' />
						<span>Giao diện &amp; Màu sắc</span>
					</button>
					<button
						type='button'
						role='tab'
						aria-selected={activeTab === 'effects'}
						className={classNames('s88-studio-tab', {
							'is-active': activeTab === 'effects',
						})}
						onClick={() => setActiveTab('effects')}>
						<Icon icon='AutoAwesome' size='sm' />
						<span>Hiệu ứng mùa</span>
					</button>
					<button
						type='button'
						role='tab'
						aria-selected={activeTab === 'preferences'}
						className={classNames('s88-studio-tab', {
							'is-active': activeTab === 'preferences',
						})}
						onClick={() => setActiveTab('preferences')}>
						<Icon icon='Translate' size='sm' />
						<span>Ngôn ngữ &amp; Khác</span>
					</button>
				</div>

				{/* Body */}
				<div className='s88-appearance-body'>
					{activeTab === 'theme' && (
						<>
							{/* 1. Light / Dark Mode Switch */}
							<div className='mb-4'>
								<div className='d-flex align-items-center justify-content-between mb-2'>
									<span className='s88-appearance-sec-title'>
										Chế độ nền hiển thị
									</span>
									<span className='small text-muted'>
										{darkModeStatus
											? 'Đang dùng Nền tối'
											: 'Đang dùng Nền sáng'}
									</span>
								</div>
								<div className='row g-2'>
									<div className='col-6'>
										<button
											type='button'
											className={classNames(
												's88-mode-card is-light w-100 text-start',
												{ 'is-selected': !darkModeStatus },
											)}
											onClick={() => setDarkModeStatus(false)}>
											<div
												className='s88-mode-preview is-light'
												aria-hidden='true'>
												<span className='s88-mode-bar' />
												<span className='s88-mode-line w-75' />
												<span className='s88-mode-line w-50' />
											</div>
											<div className='d-flex align-items-center justify-content-between mt-2'>
												<span className='d-inline-flex align-items-center gap-1 fw-bold small'>
													<Icon icon='LightMode' size='sm' />
													<span>Nền Sáng</span>
												</span>
												{!darkModeStatus && (
													<Icon
														icon='CheckCircle'
														size='sm'
														color='primary'
													/>
												)}
											</div>
										</button>
									</div>
									<div className='col-6'>
										<button
											type='button'
											className={classNames(
												's88-mode-card is-dark w-100 text-start',
												{ 'is-selected': darkModeStatus },
											)}
											onClick={() => setDarkModeStatus(true)}>
											<div
												className='s88-mode-preview is-dark'
												aria-hidden='true'>
												<span className='s88-mode-bar' />
												<span className='s88-mode-line w-75' />
												<span className='s88-mode-line w-50' />
											</div>
											<div className='d-flex align-items-center justify-content-between mt-2'>
												<span className='d-inline-flex align-items-center gap-1 fw-bold small'>
													<Icon icon='DarkMode' size='sm' />
													<span>Nền Tối</span>
												</span>
												{darkModeStatus && (
													<Icon
														icon='CheckCircle'
														size='sm'
														color='primary'
													/>
												)}
											</div>
										</button>
									</div>
								</div>
							</div>

							{/* 2. Brand Accent Color Presets */}
							<div className='mb-4'>
								<div className='d-flex align-items-center justify-content-between mb-2'>
									<span className='s88-appearance-sec-title'>
										Tông màu chủ đạo
									</span>
									<span className='small text-muted'>Áp dụng tức thì</span>
								</div>
								<div className='s88-accent-grid'>
									{THEME_ACCENT_PRESETS.map((preset) => {
										const isActive = settings.accent === preset.id;
										return (
											<button
												key={preset.id}
												type='button'
												className={classNames('s88-accent-chip', {
													'is-active': isActive,
												})}
												onClick={() => setAccent(preset.id)}>
												<span
													className='s88-accent-dot'
													style={{ backgroundColor: preset.hex }}>
													{isActive && (
														<Icon
															icon='Check'
															size='sm'
															color='light'
														/>
													)}
												</span>
												<span className='s88-accent-label'>
													{preset.label}
												</span>
											</button>
										);
									})}
								</div>
							</div>

							{/* 3. Corner Radius Style */}
							<div>
								<div className='s88-appearance-sec-title mb-2'>
									Phong cách bo góc thẻ &amp; nút
								</div>
								<div className='s88-intensity-bar'>
									{CORNER_OPTIONS.map((item) => (
										<button
											key={item.id}
											type='button'
											className={classNames(
												's88-intensity-btn d-inline-flex align-items-center justify-content-center gap-2',
												{ 'is-active': settings.cornerStyle === item.id },
											)}
											onClick={() => setCornerStyle(item.id)}>
											<span
												className='s88-corner-swatch'
												style={{ borderRadius: item.preview }}
											/>
											<span>{item.label}</span>
										</button>
									))}
								</div>
							</div>
						</>
					)}

					{activeTab === 'effects' && (
						<>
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
													<div className='fw-bold small mb-1'>
														{opt.title}
													</div>
													<div
														className='text-muted'
														style={{
															fontSize: '0.76rem',
															lineHeight: 1.45,
														}}>
														{opt.subtitle}
													</div>
												</button>
											</div>
										);
									})}
								</div>
							</div>

							{settings.effect !== 'default' && (
								<div className='mb-4'>
									<div className='s88-appearance-sec-title mb-2'>
										Mật độ hiệu ứng
									</div>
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

							<label
								htmlFor='s88-opt-reduced-motion'
								className='s88-appearance-toggle-row cursor-pointer'>
								<div>
									<div className='fw-semibold small'>
										Tạm dừng chuyển động rơi
									</div>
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
						</>
					)}

					{activeTab === 'preferences' && (
						<>
							{/* Google Translate Multi-Language Grid */}
							<div className='mb-4'>
								<div className='d-flex align-items-center justify-content-between mb-2'>
									<span className='s88-appearance-sec-title'>
										Ngôn ngữ trang web
									</span>
									<span className='small text-muted'>Đa ngôn ngữ S88</span>
								</div>
								<div className='s88-lang-grid notranslate' data-no-translate='true'>
									{SUPPORTED_LANGUAGES.map((opt) => {
										const isActive = language === opt.code;
										return (
											<button
												key={opt.code}
												type='button'
												className={classNames('s88-lang-card', {
													'is-active': isActive,
												})}
												onClick={() => setLanguage(opt.code)}>
												<CountryFlag code={opt.flag} width={20} />
												<span className='flex-grow-1 text-start fw-semibold small'>
													{opt.label}
												</span>
												{isActive && (
													<Icon
														icon='CheckCircle'
														size='sm'
														color='primary'
													/>
												)}
											</button>
										);
									})}
								</div>
							</div>

							{/* Display Preferences */}
							<div>
								<div className='s88-appearance-sec-title mb-2'>
									Tùy chọn trải nghiệm
								</div>
								<div className='d-flex flex-column gap-2'>
									<label
										htmlFor='s88-opt-compact'
										className='s88-appearance-toggle-row cursor-pointer'>
										<div>
											<div className='fw-semibold small'>
												Chế độ hiển thị gọn (Compact)
											</div>
											<div
												className='text-muted'
												style={{ fontSize: '0.76rem' }}>
												Thu gọn khoảng cách bảng và thẻ để xem được nhiều dữ
												liệu hơn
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
										htmlFor='s88-opt-large-font'
										className='s88-appearance-toggle-row cursor-pointer'>
										<div>
											<div className='fw-semibold small'>
												Tăng cỡ chữ dễ đọc
											</div>
											<div
												className='text-muted'
												style={{ fontSize: '0.76rem' }}>
												Phóng nhẹ chữ nội dung cho màn hình lớn hoặc đọc lâu
												dễ chịu hơn
											</div>
										</div>
										<input
											id='s88-opt-large-font'
											type='checkbox'
											className='form-check-input m-0 cursor-pointer'
											checked={settings.fontScale === 'large'}
											onChange={(e) =>
												setFontScale(e.target.checked ? 'large' : 'normal')
											}
										/>
									</label>
								</div>
							</div>
						</>
					)}
				</div>

				{/* Footer */}
				<div className='s88-appearance-footer'>
					<button
						type='button'
						className='btn btn-link btn-sm text-muted text-decoration-none p-0 fw-semibold'
						onClick={handleResetAll}>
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
