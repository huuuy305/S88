import React, {
	createContext,
	FC,
	ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useState,
} from 'react';

export type TAppLanguage = 'vi' | 'en' | 'zh-CN' | 'ko' | 'ja' | 'th';

export interface ILanguageOption {
	code: TAppLanguage;
	short: string;
	label: string;
	flag: string;
}

export const SUPPORTED_LANGUAGES: ILanguageOption[] = [
	{ code: 'vi', short: 'VI', label: 'Tiếng Việt', flag: 'VN' },
	{ code: 'en', short: 'EN', label: 'English', flag: 'US' },
	{ code: 'zh-CN', short: 'ZH', label: '中文 (简体)', flag: 'GLOBAL' },
	{ code: 'ko', short: 'KO', label: '한국어', flag: 'KR' },
	{ code: 'ja', short: 'JA', label: '日本語', flag: 'JP' },
	{ code: 'th', short: 'TH', label: 'ภาษาไทย', flag: 'TH' },
];

const VALID_LANG_CODES = new Set<string>(SUPPORTED_LANGUAGES.map((l) => l.code));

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
		if (saved && VALID_LANG_CODES.has(saved)) return saved as TAppLanguage;
		// Also detect existing Google Translate cookie if user arrived with one
		const match = document.cookie.match(/(?:^|;\s*)googtrans=\/vi\/([^;]+)/);
		if (match && VALID_LANG_CODES.has(match[1])) {
			return match[1] as TAppLanguage;
		}
	} catch {
		// ignore storage/cookie errors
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
		if (VALID_LANG_CODES.has(lang)) {
			setLanguageState(lang);
		}
	}, []);

	const toggleLanguage = useCallback(() => {
		setLanguageState((prev) => (prev === 'vi' ? 'en' : 'vi'));
	}, []);

	const t = useCallback((vi: string, en: string) => (language === 'en' ? en : vi), [language]);

	const value = useMemo(
		() => ({ language, setLanguage, toggleLanguage, t }),
		[language, setLanguage, toggleLanguage, t],
	);

	return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export default LanguageContext;
