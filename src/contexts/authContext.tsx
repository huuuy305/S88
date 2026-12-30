import React, {
	createContext,
	FC,
	ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from 'react';
import PropTypes from 'prop-types';
import showNotification from '../components/extras/showNotification';
import { apiRequest, ISmmUser, TOKEN_STORAGE_KEY } from '../services/api';

const LAST_ACTIVITY_STORAGE_KEY = 's88_last_activity_at';
const IDLE_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes inactivity auto-logout

const isSessionExpiredByIdle = (): boolean => {
	try {
		const raw = localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY);
		if (!raw) return false;
		const lastAt = Number(raw);
		if (!Number.isFinite(lastAt) || lastAt <= 0) return false;
		return Date.now() - lastAt >= IDLE_TIMEOUT_MS;
	} catch (_e) {
		return false;
	}
};

const stampActivityNow = (): void => {
	try {
		localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(Date.now()));
	} catch (_e) {
		// ignore storage quota errors
	}
};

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
	const [token, setToken] = useState<string | null>(() => {
		const stored = localStorage.getItem(TOKEN_STORAGE_KEY);
		if (stored && isSessionExpiredByIdle()) {
			localStorage.removeItem(TOKEN_STORAGE_KEY);
			localStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY);
			return null;
		}
		return stored;
	});
	const [currentUser, setCurrentUser] = useState<ISmmUser | null>(null);
	const [isAuthLoading, setIsAuthLoading] = useState<boolean>(() => Boolean(token));
	const idleLogoutFiredRef = useRef<boolean>(false);

	const logout = useCallback(() => {
		localStorage.removeItem(TOKEN_STORAGE_KEY);
		localStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY);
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
		if (isSessionExpiredByIdle()) {
			logout();
			return null;
		}
		try {
			const res = await apiRequest<{ user: ISmmUser }>('/api/auth/me', {
				token: activeToken,
			});
			stampActivityNow();
			idleLogoutFiredRef.current = false;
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

	// 5-Minute Inactivity Auto-Logout Security Guard (tracks interaction + tab wake + multi-tab sync)
	useEffect(() => {
		if (!token || !currentUser) return undefined;

		idleLogoutFiredRef.current = false;
		if (!localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY)) {
			stampActivityNow();
		}

		let lastThrottleMs = Date.now();

		const triggerIdleLogout = () => {
			if (idleLogoutFiredRef.current) return;
			idleLogoutFiredRef.current = true;

			const path = window.location.pathname || '/';
			const isOnAdminPath = path.startsWith('/admin');
			const isPublicPath =
				path === '/' ||
				path.startsWith('/landing') ||
				path.startsWith('/terms') ||
				path.startsWith('/auth-pages');

			logout();
			showNotification(
				'Phiên đăng nhập đã hết hạn',
				'Bạn không thao tác quá 5 phút. Vui lòng đăng nhập lại để bảo mật tài khoản.',
				'warning',
			);

			if (!isPublicPath) {
				window.setTimeout(() => {
					window.location.replace(isOnAdminPath ? '/admin/login' : '/auth-pages/login');
				}, 250);
			}
		};

		const checkIdle = () => {
			const currentTok = localStorage.getItem(TOKEN_STORAGE_KEY);
			if (!currentTok) {
				logout();
				return;
			}
			if (isSessionExpiredByIdle()) {
				triggerIdleLogout();
			}
		};

		const onUserActivity = () => {
			const now = Date.now();
			// First verify the user wasn't already idle past 5 min (e.g., laptop woke from sleep)
			if (isSessionExpiredByIdle()) {
				triggerIdleLogout();
				return;
			}
			if (now - lastThrottleMs >= 5000) {
				lastThrottleMs = now;
				stampActivityNow();
			}
		};

		const onVisibilityOrFocus = () => {
			if (document.visibilityState === 'visible') {
				checkIdle();
			}
		};

		const onStorageSync = (e: StorageEvent) => {
			if (e.key === TOKEN_STORAGE_KEY && !e.newValue) {
				logout();
			}
		};

		const activityEvents: (keyof WindowEventMap)[] = [
			'mousemove',
			'mousedown',
			'keydown',
			'scroll',
			'touchstart',
			'pointerdown',
			'click',
		];

		activityEvents.forEach((evt) => {
			window.addEventListener(evt, onUserActivity, { passive: true });
		});
		document.addEventListener('visibilitychange', onVisibilityOrFocus);
		window.addEventListener('focus', onVisibilityOrFocus);
		window.addEventListener('storage', onStorageSync);

		const timer = window.setInterval(checkIdle, 5000);

		return () => {
			window.clearInterval(timer);
			activityEvents.forEach((evt) => {
				window.removeEventListener(evt, onUserActivity);
			});
			document.removeEventListener('visibilitychange', onVisibilityOrFocus);
			window.removeEventListener('focus', onVisibilityOrFocus);
			window.removeEventListener('storage', onStorageSync);
		};
	}, [token, currentUser, logout]);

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
			stampActivityNow();
			idleLogoutFiredRef.current = false;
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
			stampActivityNow();
			idleLogoutFiredRef.current = false;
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
