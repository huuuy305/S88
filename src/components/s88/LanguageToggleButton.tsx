import React, { useContext } from 'react';
import classNames from 'classnames';
import LanguageContext from '../../contexts/languageContext';
import useDarkMode from '../../hooks/useDarkMode';
import CountryFlag from './CountryFlag';

interface ILanguageToggleButtonProps {
	variant?: 'header' | 'landing' | 'login' | 'compact';
	className?: string;
}

const LanguageToggleButton: React.FC<ILanguageToggleButtonProps> = ({
	variant = 'header',
	className,
}) => {
	const { language, toggleLanguage } = useContext(LanguageContext);
	const { darkModeStatus } = useDarkMode();

	const nextLabel =
		language === 'vi' ? 'Switch to English (EN)' : 'Chuyển sang Tiếng Việt (VI)';

	if (variant === 'landing') {
		return (
			<button
				type='button'
				data-no-translate='true'
				className={classNames('m4y-theme-btn', className)}
				title={nextLabel}
				aria-label={nextLabel}
				onClick={toggleLanguage}>
				<CountryFlag code={language === 'vi' ? 'VN' : 'US'} width={18} />
				<span>{language === 'vi' ? 'VI' : 'EN'}</span>
			</button>
		);
	}

	if (variant === 'login') {
		return (
			<button
				type='button'
				data-no-translate='true'
				className={classNames('s88-lux-top-btn', className)}
				title={nextLabel}
				aria-label={nextLabel}
				onClick={toggleLanguage}>
				<CountryFlag code={language === 'vi' ? 'VN' : 'US'} width={18} />
				<span>{language === 'vi' ? 'VI' : 'EN'}</span>
			</button>
		);
	}

	return (
		<button
			type='button'
			data-no-translate='true'
			className={classNames(
				's88-lang-btn',
				{
					'is-dark': darkModeStatus,
					'is-compact': variant === 'compact',
				},
				className,
			)}
			title={nextLabel}
			aria-label={nextLabel}
			onClick={toggleLanguage}>
			<CountryFlag code={language === 'vi' ? 'VN' : 'US'} width={18} />
			<span>{language === 'vi' ? 'VI' : 'EN'}</span>
		</button>
	);
};

export default LanguageToggleButton;
