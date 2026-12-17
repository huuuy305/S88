import React, {
	createContext,
	FC,
	ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useState,
} from 'react';
import { apiRequest, DEFAULT_SITE_MODULES, ISiteModules } from '../services/api';

export interface ISiteConfigContextProps {
	modules: ISiteModules;
	siteName: string;
	loaded: boolean;
	refreshSiteConfig: () => Promise<void>;
}

const SiteConfigContext = createContext<ISiteConfigContextProps>({
	modules: DEFAULT_SITE_MODULES,
	siteName: 'S88 Social Media',
	loaded: false,
	refreshSiteConfig: async () => {},
});

interface ISiteConfigProviderProps {
	children: ReactNode;
}

export const SiteConfigProvider: FC<ISiteConfigProviderProps> = ({ children }) => {
	const [modules, setModules] = useState<ISiteModules>(DEFAULT_SITE_MODULES);
	const [siteName, setSiteName] = useState<string>('S88 Social Media');
	const [loaded, setLoaded] = useState<boolean>(false);

	const refreshSiteConfig = useCallback(async () => {
		try {
			const res = await apiRequest<{
				site?: { name?: string };
				modules?: Partial<ISiteModules>;
			}>('/api/public/overview', { token: null });
			if (res?.modules) {
				setModules({ ...DEFAULT_SITE_MODULES, ...res.modules });
			}
			if (res?.site?.name) {
				setSiteName(res.site.name);
			}
		} catch (_err) {
			// keep safe defaults if offline
		} finally {
			setLoaded(true);
		}
	}, []);

	useEffect(() => {
		refreshSiteConfig();
	}, [refreshSiteConfig]);

	const value = useMemo<ISiteConfigContextProps>(
		() => ({
			modules,
			siteName,
			loaded,
			refreshSiteConfig,
		}),
		[modules, siteName, loaded, refreshSiteConfig],
	);

	return <SiteConfigContext.Provider value={value}>{children}</SiteConfigContext.Provider>;
};

export default SiteConfigContext;
