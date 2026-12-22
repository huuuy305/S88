import React, { createContext, FC, ReactNode, useCallback, useEffect, useMemo, useState } from 'react';

export type TSeasonalEffect = 'default' | 'tet' | 'noel' | 'trungthu';
export type TEffectIntensity = 'light' | 'medium' | 'vivid';

export interface IAppearanceSettings {
	effect: TSeasonalEffect;
	intensity: TEffectIntensity;
	compactMode: boolean;
	reducedMotion: boolean;
}

export interface IAppearanceContextValue {
	settings: IAppearanceSettings;
	setEffect: (effect: TSeasonalEffect) => void;
	setIntensity: (intensity: TEffectIntensity) => void;
	setCompactMode: (compact: boolean) => void;
	setReducedMotion: (reduced: boolean) => void;
	resetAppearance: () => void;
	isModalOpen: boolean;
	openSettingsModal: () => void;
	closeSettingsModal: () => void;
}

const STORAGE_KEY = 's88_appearance_settings_v1';

export const DEFAULT_APPEARANCE: IAppearanceSettings = {
	effect: 'default',
	intensity: 'medium',
	compactMode: false,
	reducedMotion: false,
};

const VALID_EFFECTS: TSeasonalEffect[] = ['default', 'tet', 'noel', 'trungthu'];
const VALID_INTENSITIES: TEffectIntensity[] = ['light', 'medium', 'vivid'];

const loadStoredSettings = (): IAppearanceSettings => {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return DEFAULT_APPEARANCE;
		const parsed = JSON.parse(raw);
		return {
			effect: VALID_EFFECTS.includes(parsed.effect) ? parsed.effect : 'default',
			intensity: VALID_INTENSITIES.includes(parsed.intensity) ? parsed.intensity : 'medium',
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
