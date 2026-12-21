import React, {
	createContext,
	FC,
	ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useState,
} from 'react';
import PropTypes from 'prop-types';
import { apiRequest, ISmmUser, TOKEN_STORAGE_KEY } from '../services/api';

export interface IAuthContextProps {
	user: string;
	setUser?: (username: string) => void;
	userData: Partial<ISmmUser>;
	currentUser: ISmmUser | null;
	token: string | null;
	isAuthenticated: boolean;
	isAdmin: boolean;
	isStaff: boolean;
	isAuthLoading: boolean;
	login: (
		username: string,
		password: string,
		totpCode?: string,
		options?: { resend2faEmail?: boolean },
	) => Promise<ISmmUser>;
	register: (payload: {
		username: string;
		email: string;
		full_name: string;
		password: string;
		phone?: string;
		ref?: string;
	}) => Promise<ISmmUser>;
	logout: () => void;
	refreshUser: () => Promise<ISmmUser | null>;
	setCurrentUser: (user: ISmmUser | null) => void;
}

const AuthContext = createContext<IAuthContextProps>({} as IAuthContextProps);

interface IAuthContextProviderProps {
	children: ReactNode;
}

export const AuthContextProvider: FC<IAuthContextProviderProps> = ({ children }) => {
	const [token, setToken] = useState<string | null>(() =>
		localStorage.getItem(TOKEN_STORAGE_KEY),
	);
	const [currentUser, setCurrentUser] = useState<ISmmUser | null>(null);
	const [isAuthLoading, setIsAuthLoading] = useState<boolean>(() =>
		Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)),
	);

	const logout = useCallback(() => {
		localStorage.removeItem(TOKEN_STORAGE_KEY);
		sessionStorage.removeItem('s88_promo_closed_session_sig');
		setToken(null);
		setCurrentUser(null);
		setIsAuthLoading(false);
	}, []);

	const refreshUser = useCallback(async (): Promise<ISmmUser | null> => {
		const activeToken = localStorage.getItem(TOKEN_STORAGE_KEY);
		if (!activeToken) {
			setCurrentUser(null);
			setIsAuthLoading(false);
			return null;
		}
		try {
			const res = await apiRequest<{ user: ISmmUser }>('/api/auth/me', {
				token: activeToken,
			});
			setCurrentUser(res.user);
			setIsAuthLoading(false);
			return res.user;
		} catch (err) {
			logout();
			return null;
		}
	}, [logout]);

	useEffect(() => {
		if (token) {
			refreshUser();
		} else {
			setCurrentUser(null);
			setIsAuthLoading(false);
		}
	}, [token, refreshUser]);

	const login = useCallback(
		async (
			username: string,
			password: string,
			totpCode?: string,
			options?: { resend2faEmail?: boolean },
		): Promise<ISmmUser> => {
			const res = await apiRequest<{
				token?: string;
				user?: ISmmUser;
				requires_2fa?: boolean;
				twofa_method?: 'totp' | 'email';
				masked_email?: string;
				message?: string;
			}>('/api/auth/login', {
				method: 'POST',
				body: {
					username,
					password,
					totp_code: totpCode ? totpCode.trim() : undefined,
					resend_2fa_email: options?.resend2faEmail || undefined,
				},
				token: null,
			});
			if (res.requires_2fa || !res.token || !res.user) {
				const err = Object.assign(
					new Error(
						res.message || 'Vui lòng nhập mã xác thực 6 số để hoàn tất đăng nhập.',
					),
					{
						requires2fa: true,
						twofaMethod: res.twofa_method || 'totp',
						maskedEmail: res.masked_email || '',
					},
				);
				throw err;
			}
			localStorage.setItem(TOKEN_STORAGE_KEY, res.token);
			sessionStorage.removeItem('s88_promo_closed_session_sig');
			setToken(res.token);
			setCurrentUser(res.user);
			setIsAuthLoading(false);
			return res.user;
		},
		[],
	);

	const register = useCallback(
		async (payload: {
			username: string;
			email: string;
			full_name: string;
			password: string;
			phone?: string;
			ref?: string;
		}): Promise<ISmmUser> => {
			const res = await apiRequest<{ token: string; user: ISmmUser }>('/api/auth/register', {
				method: 'POST',
				body: payload,
				token: null,
			});
			localStorage.setItem(TOKEN_STORAGE_KEY, res.token);
			sessionStorage.removeItem('s88_promo_closed_session_sig');
			setToken(res.token);
			setCurrentUser(res.user);
			setIsAuthLoading(false);
			return res.user;
		},
		[],
	);

	const setUserCompat = useCallback(
		(username: string) => {
			if (!username) logout();
		},
		[logout],
	);

	const value = useMemo<IAuthContextProps>(
		() => ({
			user: currentUser?.username || '',
			setUser: setUserCompat,
			userData: currentUser || {},
			currentUser,
			token,
			isAuthenticated: Boolean(currentUser && token),
			isAdmin: currentUser?.role === 'admin',
			isStaff: currentUser?.role === 'admin' || currentUser?.role === 'support',
			isAuthLoading,
			login,
			register,
			logout,
			refreshUser,
			setCurrentUser,
		}),
		[currentUser, token, isAuthLoading, login, register, logout, refreshUser, setUserCompat],
	);

	return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

AuthContextProvider.propTypes = {
	children: PropTypes.node.isRequired,
};

export default AuthContext;
