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
	loginSlogan: string;
	brandSeason: TBrandSeason;
	smmGroups: ICatalogGroup[];
	resourceGroups: ICatalogGroup[];
	loaded: boolean;
	refreshSiteConfig: () => Promise<void>;
}

const DEFAULT_LOGIN_SLOGAN =
	'Giải pháp xây dựng uy tín MXH - Đồng hành nâng tầm thương hiệu số bền vững';

const SiteConfigContext = createContext<ISiteConfigContextProps>({
	modules: DEFAULT_SITE_MODULES,
	siteName: 'S88 Social Media',
	loginSlogan: DEFAULT_LOGIN_SLOGAN,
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
	const [loginSlogan, setLoginSlogan] = useState<string>(DEFAULT_LOGIN_SLOGAN);
	const [brandSeason, setBrandSeason] = useState<TBrandSeason>('default');
	const [smmGroups, setSmmGroups] = useState<ICatalogGroup[]>([]);
	const [resourceGroups, setResourceGroups] = useState<ICatalogGroup[]>([]);
	const [loaded, setLoaded] = useState<boolean>(false);

	const refreshSiteConfig = useCallback(async () => {
		try {
			const res = await apiRequest<{
				site?: { name?: string; login_slogan?: string; brand_season?: TBrandSeason };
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
			if (res?.site?.login_slogan && String(res.site.login_slogan).trim()) {
				setLoginSlogan(String(res.site.login_slogan).trim());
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
			loginSlogan,
			brandSeason,
			smmGroups,
			resourceGroups,
			loaded,
			refreshSiteConfig,
		}),
		[
			modules,
			siteName,
			loginSlogan,
			brandSeason,
			smmGroups,
			resourceGroups,
			loaded,
			refreshSiteConfig,
		],
	);

	return <SiteConfigContext.Provider value={value}>{children}</SiteConfigContext.Provider>;
};

export default SiteConfigContext;
