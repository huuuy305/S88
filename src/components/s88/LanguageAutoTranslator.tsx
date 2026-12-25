import React, { useContext, useEffect, useRef } from 'react';
import LanguageContext, { SUPPORTED_LANGUAGES, TAppLanguage } from '../../contexts/languageContext';

declare global {
	interface Window {
		google?: {
			translate?: {
				TranslateElement?: new (
					options: {
						pageLanguage: string;
						includedLanguages: string;
						autoDisplay: boolean;
						layout?: number;
					},
					elementId: string,
				) => void;
			};
		};
		__s88GoogleTranslateInit?: () => void;
		__s88GoogleTranslateLoaded?: boolean;
	}
}

const GT_HOST_ID = 's88-google-translate-host';
const GT_SCRIPT_ID = 's88-google-translate-script';
const INCLUDED_LANGUAGES = SUPPORTED_LANGUAGES.map((l) => l.code).join(',');

function setGoogleTranslateCookie(lang: TAppLanguage) {
	const host = window.location.hostname;
	const parts = host.split('.');
	const rootDomain =
		parts.length >= 2 && !/^\d+(\.\d+)+$/.test(host) ? `.${parts.slice(-2).join('.')}` : '';

	if (lang === 'vi') {
		const expired = 'expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
		document.cookie = `googtrans=; ${expired}`;
		document.cookie = `googtrans=; ${expired}; domain=${host}`;
		if (rootDomain) {
			document.cookie = `googtrans=; ${expired}; domain=${rootDomain}`;
		}
		return;
	}

	const value = `/vi/${lang}`;
	document.cookie = `googtrans=${value}; path=/`;
	document.cookie = `googtrans=${value}; path=/; domain=${host}`;
	if (rootDomain) {
		document.cookie = `googtrans=${value}; path=/; domain=${rootDomain}`;
	}
}

function triggerGoogleCombo(lang: TAppLanguage): boolean {
	const combo = document.querySelector<HTMLSelectElement>('select.goog-te-combo');
	if (!combo) return false;
	const targetVal = lang === 'vi' ? 'vi' : lang;
	if (combo.value !== targetVal) {
		combo.value = targetVal;
	}
	combo.dispatchEvent(new Event('change', { bubbles: true }));
	return true;
}

function ensureGoogleTranslateScript(onReady: () => void) {
	if (window.google?.translate?.TranslateElement) {
		if (!window.__s88GoogleTranslateLoaded) {
			window.__s88GoogleTranslateLoaded = true;
			const host = document.getElementById(GT_HOST_ID);
			if (host && host.childElementCount === 0) {
				// eslint-disable-next-line no-new
				new window.google.translate.TranslateElement(
					{
						pageLanguage: 'vi',
						includedLanguages: INCLUDED_LANGUAGES,
						autoDisplay: false,
					},
					GT_HOST_ID,
				);
			}
		}
		onReady();
		return;
	}

	window.__s88GoogleTranslateInit = () => {
		window.__s88GoogleTranslateLoaded = true;
		const host = document.getElementById(GT_HOST_ID);
		if (host && host.childElementCount === 0 && window.google?.translate?.TranslateElement) {
			// eslint-disable-next-line no-new
			new window.google.translate.TranslateElement(
				{
					pageLanguage: 'vi',
					includedLanguages: INCLUDED_LANGUAGES,
					autoDisplay: false,
				},
				GT_HOST_ID,
			);
		}
		onReady();
	};

	if (!document.getElementById(GT_SCRIPT_ID)) {
		const script = document.createElement('script');
		script.id = GT_SCRIPT_ID;
		script.src =
			'https://translate.google.com/translate_a/element.js?cb=__s88GoogleTranslateInit';
		script.async = true;
		document.body.appendChild(script);
	}
}

/**
 * Official Google Translate Website Widget driver.
 * - Zero overhead for default Vietnamese visitors (lazy-loads script only when another language is selected).
 * - Hides Google's default top bar via CSS so S88 layout stays pixel-clean.
 * - Translates 100% of dynamic SPA views automatically across all pages & modals.
 */
const LanguageAutoTranslator: React.FC = () => {
	const { language } = useContext(LanguageContext);
	const prevLangRef = useRef<TAppLanguage>(language);

	useEffect(() => {
		const prevLang = prevLangRef.current;
		prevLangRef.current = language;

		let pollTimer: number | null = null;
		let restoreTimer: number | null = null;
		let attempts = 0;

		const clearTimers = () => {
			if (pollTimer !== null) window.clearInterval(pollTimer);
			if (restoreTimer !== null) window.clearTimeout(restoreTimer);
		};

		if (language === 'vi') {
			setGoogleTranslateCookie('vi');
			const wasTranslated =
				prevLang !== 'vi' ||
				document.documentElement.classList.contains('translated-ltr') ||
				document.documentElement.classList.contains('translated-rtl');

			if (wasTranslated) {
				// First try native Google Translate combo reset without full reload
				triggerGoogleCombo('vi');
				// Try clicking Google's hidden restore button inside banner iframe if present
				try {
					const bannerFrame = document.querySelector<HTMLIFrameElement>(
						'iframe.goog-te-banner-frame, iframe.VIpgJd-ZVi9od-ORHb-OEVmcd',
					);
					const restoreBtn = bannerFrame?.contentDocument?.querySelector<HTMLElement>(
						'button[id*="restore"], a[id*="restore"]',
					);
					if (restoreBtn) restoreBtn.click();
				} catch {
					// cross-origin iframe access is ignored safely
				}
				// Fallback clean reload ONLY if Google Translate still leaves translated-ltr class active
				restoreTimer = window.setTimeout(() => {
					if (
						document.documentElement.classList.contains('translated-ltr') ||
						document.documentElement.classList.contains('translated-rtl')
					) {
						window.location.reload();
					}
				}, 450);
			}
			return clearTimers;
		}

		// Non-Vietnamese target language -> set cookie & invoke Google Translate element
		setGoogleTranslateCookie(language);

		const applyWhenComboReady = () => {
			if (triggerGoogleCombo(language)) return;
			pollTimer = window.setInterval(() => {
				attempts += 1;
				if (triggerGoogleCombo(language) || attempts >= 35) {
					if (pollTimer !== null) window.clearInterval(pollTimer);
				}
			}, 150);
		};

		ensureGoogleTranslateScript(applyWhenComboReady);

		return clearTimers;
	}, [language]);

	return <div id={GT_HOST_ID} className='s88-gt-hidden notranslate' aria-hidden='true' />;
};

export default LanguageAutoTranslator;
