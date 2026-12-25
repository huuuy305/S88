import React, {
	createContext,
	FC,
	ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useState,
} from 'react';
import {
	apiRequest,
	DEFAULT_SITE_MODULES,
	ICatalogGroup,
	ISiteModules,
	TBrandSeason,
} from '../services/api';

const VALID_BRAND_SEASONS: TBrandSeason[] = ['default', 'noel', 'tet', 'trungthu'];

export interface ISiteConfigContextProps {
	modules: ISiteModules;
	siteName: string;
	brandSeason: TBrandSeason;
	smmGroups: ICatalogGroup[];
	resourceGroups: ICatalogGroup[];
	loaded: boolean;
	refreshSiteConfig: () => Promise<void>;
}

const SiteConfigContext = createContext<ISiteConfigContextProps>({
	modules: DEFAULT_SITE_MODULES,
	siteName: 'S88 Social Media',
	brandSeason: 'default',
	smmGroups: [],
	resourceGroups: [],
	loaded: false,
	refreshSiteConfig: async () => {},
});

interface ISiteConfigProviderProps {
	children: ReactNode;
}

export const SiteConfigProvider: FC<ISiteConfigProviderProps> = ({ children }) => {
	const [modules, setModules] = useState<ISiteModules>(DEFAULT_SITE_MODULES);
	const [siteName, setSiteName] = useState<string>('S88 Social Media');
	const [brandSeason, setBrandSeason] = useState<TBrandSeason>('default');
	const [smmGroups, setSmmGroups] = useState<ICatalogGroup[]>([]);
	const [resourceGroups, setResourceGroups] = useState<ICatalogGroup[]>([]);
	const [loaded, setLoaded] = useState<boolean>(false);

	const refreshSiteConfig = useCallback(async () => {
		try {
			const res = await apiRequest<{
				site?: { name?: string; brand_season?: TBrandSeason };
				modules?: Partial<ISiteModules>;
				catalog_groups?: {
					smm?: ICatalogGroup[];
					resource?: ICatalogGroup[];
				};
			}>('/api/public/overview', { token: null });
			if (res?.modules) {
				setModules({ ...DEFAULT_SITE_MODULES, ...res.modules });
			}
			if (res?.site?.name) {
				setSiteName(res.site.name);
			}
			if (res?.site?.brand_season && VALID_BRAND_SEASONS.includes(res.site.brand_season)) {
				setBrandSeason(res.site.brand_season);
			} else {
				setBrandSeason('default');
			}
			if (res?.catalog_groups?.smm) {
				setSmmGroups(res.catalog_groups.smm);
			}
			if (res?.catalog_groups?.resource) {
				setResourceGroups(res.catalog_groups.resource);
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
			brandSeason,
			smmGroups,
			resourceGroups,
			loaded,
			refreshSiteConfig,
		}),
		[modules, siteName, brandSeason, smmGroups, resourceGroups, loaded, refreshSiteConfig],
	);

	return <SiteConfigContext.Provider value={value}>{children}</SiteConfigContext.Provider>;
};

export default SiteConfigContext;
