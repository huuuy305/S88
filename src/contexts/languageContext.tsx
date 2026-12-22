import React, { createContext, FC, ReactNode, useCallback, useEffect, useMemo, useState } from 'react';

export type TAppLanguage = 'vi' | 'en';

export const LANGUAGE_STORAGE_KEY = 's88_lang';

export interface ILanguageContextProps {
	language: TAppLanguage;
	setLanguage: (lang: TAppLanguage) => void;
	toggleLanguage: () => void;
	t: (vi: string, en: string) => string;
}

const getInitialLanguage = (): TAppLanguage => {
	try {
		const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
		if (saved === 'en' || saved === 'vi') return saved;
	} catch {
		// ignore storage errors
	}
	return 'vi';
};

const LanguageContext = createContext<ILanguageContextProps>({
	language: 'vi',
	setLanguage: () => {},
	toggleLanguage: () => {},
	t: (vi) => vi,
});

export const LanguageProvider: FC<{ children: ReactNode }> = ({ children }) => {
	const [language, setLanguageState] = useState<TAppLanguage>(getInitialLanguage);

	useEffect(() => {
		document.documentElement.setAttribute('lang', language);
		document.documentElement.setAttribute('data-lang', language);
		try {
			localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
		} catch {
			// ignore storage errors
		}
	}, [language]);

	const setLanguage = useCallback((lang: TAppLanguage) => {
		setLanguageState(lang);
	}, []);

	const toggleLanguage = useCallback(() => {
		setLanguageState((prev) => (prev === 'vi' ? 'en' : 'vi'));
	}, []);

	const t = useCallback(
		(vi: string, en: string) => (language === 'en' ? en : vi),
		[language],
	);

	const value = useMemo(
		() => ({ language, setLanguage, toggleLanguage, t }),
		[language, setLanguage, toggleLanguage, t],
	);

	return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export default LanguageContext;
