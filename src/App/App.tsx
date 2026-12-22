import React, { useContext, useEffect, useLayoutEffect, useRef } from 'react';
import { ThemeProvider } from 'react-jss';
import { ReactNotifications } from 'react-notifications-component';
import { useFullscreen } from 'react-use';
import { ToastProvider } from 'react-toast-notifications';
import { TourProvider } from '@reactour/tour';
import ThemeContext from '../contexts/themeContext';
import { SiteConfigProvider } from '../contexts/siteConfigContext';
import { AppearanceProvider } from '../contexts/appearanceContext';
import { LanguageProvider } from '../contexts/languageContext';
import Wrapper from '../layout/Wrapper/Wrapper';
import Portal from '../layout/Portal/Portal';
import { Toast, ToastContainer } from '../components/bootstrap/Toasts';
import useDarkMode from '../hooks/useDarkMode';
import COLORS from '../common/data/enumColors';
import { getOS } from '../helpers/helpers';
import steps, { notifyTourClosed, styles, TOUR_SEEN_KEY } from '../steps';
import AsideRoutes from '../layout/Aside/AsideRoutes';
import FloatingSupportWidget from '../components/s88/FloatingSupportWidget';
import MobileBottomNav from '../components/s88/MobileBottomNav';
import TourController from '../components/s88/TourController';
import SeasonalEffectsOverlay from '../components/s88/SeasonalEffectsOverlay';
import AppearanceSettingsModal from '../components/s88/AppearanceSettingsModal';
import LanguageAutoTranslator from '../components/s88/LanguageAutoTranslator';

const App = () => {
	getOS();

	/**
	 * Dark Mode
	 */
	const { themeStatus, darkModeStatus } = useDarkMode();
	const theme = {
		theme: themeStatus,
		primary: COLORS.PRIMARY.code,
		secondary: COLORS.SECONDARY.code,
		success: COLORS.SUCCESS.code,
		info: COLORS.INFO.code,
		warning: COLORS.WARNING.code,
		danger: COLORS.DANGER.code,
		dark: COLORS.DARK.code,
		light: COLORS.LIGHT.code,
	};
	useEffect(() => {
		if (darkModeStatus) {
			document.documentElement.setAttribute('theme', 'dark');
		}
		return () => {
			document.documentElement.removeAttribute('theme');
		};
	}, [darkModeStatus]);

	/**
	 * Full Screen
	 */
	// @ts-ignore
	const { fullScreenStatus, setFullScreenStatus } = useContext(ThemeContext);
	const ref = useRef(null);
	useFullscreen(ref, fullScreenStatus, {
		onClose: () => setFullScreenStatus(false),
	});

	/**
	 * Modern Design
	 */
	useLayoutEffect(() => {
		if (process.env.REACT_APP_MODERN_DESGIN === 'true') {
			document.body.classList.add('modern-design');
		} else {
			document.body.classList.remove('modern-design');
		}
	});

	return (
		<LanguageProvider>
			<SiteConfigProvider>
				<AppearanceProvider>
					<ThemeProvider theme={theme}>
						<ToastProvider components={{ ToastContainer, Toast }}>
							<TourProvider
								steps={steps}
								styles={styles}
								showNavigation={false}
								showBadge={false}
								showCloseButton={false}
								onClickMask={({ setIsOpen }) => {
									localStorage.setItem(TOUR_SEEN_KEY, '1');
									setIsOpen(false);
									notifyTourClosed();
								}}>
								<LanguageAutoTranslator />
								<TourController />
								<div
									ref={ref}
									className='app'
									style={{
										backgroundColor: fullScreenStatus
											? 'var(--bs-body-bg)'
											: undefined,
										zIndex: fullScreenStatus ? 1 : undefined,
										overflow: fullScreenStatus ? 'scroll' : undefined,
									}}>
									<AsideRoutes />
									<Wrapper />
								</div>
								<SeasonalEffectsOverlay />
								<AppearanceSettingsModal />
								<MobileBottomNav />
								<FloatingSupportWidget />
								<Portal id='portal-notification'>
									<ReactNotifications />
								</Portal>
							</TourProvider>
						</ToastProvider>
					</ThemeProvider>
				</AppearanceProvider>
			</SiteConfigProvider>
		</LanguageProvider>
	);
};

export default App;
