import React, { useContext, useEffect, useRef, useState } from 'react';
import classNames from 'classnames';
import LanguageContext, { SUPPORTED_LANGUAGES, TAppLanguage } from '../../contexts/languageContext';
import AppearanceContext from '../../contexts/appearanceContext';
import useDarkMode from '../../hooks/useDarkMode';
import { CountryFlag } from './CountryFlag';
import Icon from '../icon/Icon';

interface ILanguageToggleButtonProps {
	variant?: 'header' | 'landing' | 'login' | 'compact';
	includeAppearance?: boolean;
	className?: string;
}

const LanguageToggleButton: React.FC<ILanguageToggleButtonProps> = ({
	variant = 'header',
	includeAppearance = true,
	className,
}) => {
	const { language, setLanguage } = useContext(LanguageContext);
	const { settings: appearance, openSettingsModal } = useContext(AppearanceContext);
	const { darkModeStatus } = useDarkMode();
	const [open, setOpen] = useState(false);
	const wrapRef = useRef<HTMLDivElement | null>(null);

	const activeMeta =
		SUPPORTED_LANGUAGES.find((l) => l.code === language) || SUPPORTED_LANGUAGES[0];

	const hasCustomAppearance = appearance.effect !== 'default' || appearance.accent !== 'crimson';

	useEffect(() => {
		if (!open) return undefined;
		const onDocClick = (e: MouseEvent) => {
			if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
				setOpen(false);
			}
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') setOpen(false);
		};
		document.addEventListener('mousedown', onDocClick);
		document.addEventListener('keydown', onKey);
		return () => {
			document.removeEventListener('mousedown', onDocClick);
			document.removeEventListener('keydown', onKey);
		};
	}, [open]);

	const handleSelect = (code: TAppLanguage) => {
		setLanguage(code);
		setOpen(false);
	};

	const handleOpenAppearance = () => {
		setOpen(false);
		openSettingsModal();
	};

	const triggerClass =
		variant === 'landing'
			? classNames('m4y-theme-btn position-relative', className)
			: variant === 'login'
			? classNames('s88-lux-top-btn position-relative', className)
			: classNames(
					's88-lang-btn position-relative',
					{
						'is-dark': darkModeStatus,
						'is-compact': variant === 'compact',
					},
					className,
			  );

	return (
		<div ref={wrapRef} className='s88-lang-wrap notranslate' data-no-translate='true'>
			<button
				type='button'
				className={triggerClass}
				title={
					includeAppearance ? 'Ngôn ngữ hiển thị & Giao diện' : 'Chọn ngôn ngữ hiển thị'
				}
				aria-label='Chọn ngôn ngữ và giao diện'
				aria-expanded={open}
				aria-haspopup='listbox'
				onClick={() => setOpen((v) => !v)}>
				<CountryFlag code={activeMeta.flag} width={18} />
				<span>{activeMeta.short}</span>
				<Icon icon='ExpandMore' size='sm' className='opacity-75' />
				{includeAppearance && hasCustomAppearance && (
					<span className='s88-hdr-effect-dot' aria-hidden='true' />
				)}
			</button>

			{open && (
				<div
					role='listbox'
					aria-label='Chọn ngôn ngữ và giao diện'
					className={classNames('s88-lang-menu', { 'is-dark': darkModeStatus })}>
					<div className='s88-lang-menu-head'>
						<Icon icon='Language' size='sm' />
						<span>Ngôn ngữ hiển thị</span>
					</div>
					{SUPPORTED_LANGUAGES.map((opt) => {
						const isActive = opt.code === language;
						return (
							<button
								key={opt.code}
								type='button'
								role='option'
								aria-selected={isActive}
								className={classNames('s88-lang-option', {
									'is-active': isActive,
								})}
								onClick={() => handleSelect(opt.code)}>
								<CountryFlag code={opt.flag} width={18} />
								<span className='flex-grow-1 text-start'>{opt.label}</span>
								{isActive && <Icon icon='Check' size='sm' />}
							</button>
						);
					})}

					{includeAppearance && (
						<>
							<div className='s88-lang-menu-divider' />
							<button
								type='button'
								className='s88-lang-option s88-lang-theme-btn'
								onClick={handleOpenAppearance}>
								<Icon icon='Palette' size='sm' />
								<span className='flex-grow-1 text-start'>Giao diện</span>
								<span className='s88-lang-theme-tag'>
									{darkModeStatus ? 'Tối' : 'Sáng'}
								</span>
							</button>
						</>
					)}
				</div>
			)}
		</div>
	);
};

export default LanguageToggleButton;
