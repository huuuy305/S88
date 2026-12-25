import React, {
	createContext,
	FC,
	ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useState,
} from 'react';

export type TSeasonalEffect = 'default' | 'tet' | 'noel' | 'trungthu';
export type TEffectIntensity = 'light' | 'medium' | 'vivid';
export type TThemeAccent = 'crimson' | 'emerald' | 'ocean' | 'royal' | 'amber' | 'rose';
export type TCornerStyle = 'sharp' | 'balanced' | 'rounded';
export type TFontScale = 'normal' | 'large';

export interface IThemeAccentPreset {
	id: TThemeAccent;
	label: string;
	hex: string;
	darkHex: string;
	rgb: string;
}

/**
 * Extensible S88 Theme Accent Registry.
 * Add new themes here to expose them automatically inside the Theme Studio modal.
 */
export const THEME_ACCENT_PRESETS: IThemeAccentPreset[] = [
	{ id: 'crimson', label: 'Đỏ S88', hex: '#d92d20', darkHex: '#b91c1c', rgb: '217, 45, 32' },
	{ id: 'ocean', label: 'Xanh Dương', hex: '#2563eb', darkHex: '#1d4ed8', rgb: '37, 99, 235' },
	{ id: 'emerald', label: 'Xanh Ngọc', hex: '#059669', darkHex: '#047857', rgb: '5, 150, 105' },
	{
		id: 'royal',
		label: 'Tím Hoàng Gia',
		hex: '#7c3aed',
		darkHex: '#6d28d9',
		rgb: '124, 58, 237',
	},
	{ id: 'amber', label: 'Vàng Hổ Phách', hex: '#d97706', darkHex: '#b45309', rgb: '217, 119, 6' },
	{ id: 'rose', label: 'Hồng San Hô', hex: '#e11d48', darkHex: '#be123c', rgb: '225, 29, 72' },
];

export interface IAppearanceSettings {
	effect: TSeasonalEffect;
	intensity: TEffectIntensity;
	accent: TThemeAccent;
	cornerStyle: TCornerStyle;
	fontScale: TFontScale;
	compactMode: boolean;
	reducedMotion: boolean;
}

export interface IAppearanceContextValue {
	settings: IAppearanceSettings;
	setEffect: (effect: TSeasonalEffect) => void;
	setIntensity: (intensity: TEffectIntensity) => void;
	setAccent: (accent: TThemeAccent) => void;
	setCornerStyle: (cornerStyle: TCornerStyle) => void;
	setFontScale: (fontScale: TFontScale) => void;
	setCompactMode: (compact: boolean) => void;
	setReducedMotion: (reduced: boolean) => void;
	resetAppearance: () => void;
	isModalOpen: boolean;
	openSettingsModal: () => void;
	closeSettingsModal: () => void;
}

const STORAGE_KEY = 's88_appearance_settings_v3';

export const DEFAULT_APPEARANCE: IAppearanceSettings = {
	effect: 'default',
	intensity: 'medium',
	accent: 'crimson',
	cornerStyle: 'balanced',
	fontScale: 'normal',
	compactMode: false,
	reducedMotion: false,
};

const VALID_EFFECTS: TSeasonalEffect[] = ['default', 'tet', 'noel', 'trungthu'];
const VALID_INTENSITIES: TEffectIntensity[] = ['light', 'medium', 'vivid'];
const VALID_ACCENTS: TThemeAccent[] = THEME_ACCENT_PRESETS.map((p) => p.id);
const VALID_CORNERS: TCornerStyle[] = ['sharp', 'balanced', 'rounded'];
const VALID_FONTS: TFontScale[] = ['normal', 'large'];

const loadStoredSettings = (): IAppearanceSettings => {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return DEFAULT_APPEARANCE;
		const parsed = JSON.parse(raw);
		return {
			effect: VALID_EFFECTS.includes(parsed.effect) ? parsed.effect : 'default',
			intensity: VALID_INTENSITIES.includes(parsed.intensity) ? parsed.intensity : 'medium',
			accent: VALID_ACCENTS.includes(parsed.accent) ? parsed.accent : 'crimson',
			cornerStyle: VALID_CORNERS.includes(parsed.cornerStyle)
				? parsed.cornerStyle
				: 'balanced',
			fontScale: VALID_FONTS.includes(parsed.fontScale) ? parsed.fontScale : 'normal',
			compactMode: Boolean(parsed.compactMode),
			reducedMotion: Boolean(parsed.reducedMotion),
		};
	} catch (_e) {
		return DEFAULT_APPEARANCE;
	}
};

const AppearanceContext = createContext<IAppearanceContextValue>({
	settings: DEFAULT_APPEARANCE,
	setEffect: () => {},
	setIntensity: () => {},
	setAccent: () => {},
	setCornerStyle: () => {},
	setFontScale: () => {},
	setCompactMode: () => {},
	setReducedMotion: () => {},
	resetAppearance: () => {},
	isModalOpen: false,
	openSettingsModal: () => {},
	closeSettingsModal: () => {},
});

export const AppearanceProvider: FC<{ children: ReactNode }> = ({ children }) => {
	const [settings, setSettings] = useState<IAppearanceSettings>(() => loadStoredSettings());
	const [isModalOpen, setIsModalOpen] = useState<boolean>(false);

	useEffect(() => {
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
		} catch (_e) {
			// ignore storage quota errors
		}

		const root = document.documentElement;
		root.setAttribute('data-s88-effect', settings.effect);
		root.setAttribute('data-s88-accent', settings.accent);
		root.setAttribute('data-s88-radius', settings.cornerStyle);
		root.setAttribute('data-s88-font-scale', settings.fontScale);

		const preset =
			THEME_ACCENT_PRESETS.find((p) => p.id === settings.accent) || THEME_ACCENT_PRESETS[0];
		root.style.setProperty('--s88-accent', preset.hex);
		root.style.setProperty('--s88-accent-dark', preset.darkHex);
		root.style.setProperty('--s88-accent-rgb', preset.rgb);
		if (settings.accent === 'crimson') {
			root.style.removeProperty('--bs-primary');
			root.style.removeProperty('--bs-primary-rgb');
		} else {
			root.style.setProperty('--bs-primary', preset.hex);
			root.style.setProperty('--bs-primary-rgb', preset.rgb);
		}

		if (settings.compactMode) {
			root.classList.add('s88-compact-ui');
		} else {
			root.classList.remove('s88-compact-ui');
		}
		if (settings.reducedMotion) {
			root.classList.add('s88-reduced-motion');
		} else {
			root.classList.remove('s88-reduced-motion');
		}
	}, [settings]);

	const setEffect = useCallback((effect: TSeasonalEffect) => {
		setSettings((prev) => ({ ...prev, effect }));
	}, []);

	const setIntensity = useCallback((intensity: TEffectIntensity) => {
		setSettings((prev) => ({ ...prev, intensity }));
	}, []);

	const setAccent = useCallback((accent: TThemeAccent) => {
		setSettings((prev) => ({ ...prev, accent }));
	}, []);

	const setCornerStyle = useCallback((cornerStyle: TCornerStyle) => {
		setSettings((prev) => ({ ...prev, cornerStyle }));
	}, []);

	const setFontScale = useCallback((fontScale: TFontScale) => {
		setSettings((prev) => ({ ...prev, fontScale }));
	}, []);

	const setCompactMode = useCallback((compactMode: boolean) => {
		setSettings((prev) => ({ ...prev, compactMode }));
	}, []);

	const setReducedMotion = useCallback((reducedMotion: boolean) => {
		setSettings((prev) => ({ ...prev, reducedMotion }));
	}, []);

	const resetAppearance = useCallback(() => {
		setSettings(DEFAULT_APPEARANCE);
	}, []);

	const openSettingsModal = useCallback(() => setIsModalOpen(true), []);
	const closeSettingsModal = useCallback(() => setIsModalOpen(false), []);

	const value = useMemo<IAppearanceContextValue>(
		() => ({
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
			openSettingsModal,
			closeSettingsModal,
		}),
		[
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
			openSettingsModal,
			closeSettingsModal,
		],
	);

	return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
};

export default AppearanceContext;
