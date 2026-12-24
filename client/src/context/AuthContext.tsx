import { createContext, useContext, useState, useEffect, useCallback, useRef, type ReactNode } from 'react';
import API from '../api/axios';
import {
    AI_CHAT_KEY, activateGuest, clearDemoScratch, clearGuestStorage, deactivateGuest,
    hasStoredGuestSession, sessionRemove, writeTourState,
} from '../demo/guestSession';

export type UserRole = 'user' | 'admin' | 'super_admin';
export type UserStatus = 'pending' | 'active' | 'suspended';

interface User {
    _id: string;
    username: string;
    email: string;
    displayName: string;
    currentWeight: number;
    goalWeight: number;
    weightGoalType: 'lose' | 'gain' | 'maintain';
    targetWeeklyChange: number;
    activityLevel: 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
    gender: 'male' | 'female' | 'other';
    height: number;
    age: number;
    dailyCalorieGoal: number;
    role: UserRole;
    status: UserStatus;
    gymName: string;
    adminId: string | null;
    token: string;
}

interface AuthContextType {
    user: User | null;
    loading: boolean;
    login: (email: string, password: string) => Promise<{ displayName: string }>;
    /** Step 1 of OTP sign-up: validates input, sends OTP to email. Does NOT create the user. */
    initiateRegister: (username: string, email: string, password: string) => Promise<{ email: string; ttlMinutes: number }>;
    /** Step 2 of OTP sign-up: confirms OTP and finalises account creation. */
    verifyRegisterOtp: (email: string, code: string) => Promise<{ pending: boolean; autoApproved?: boolean; credentials?: { email: string; username: string } }>;
    /** Resend the sign-up OTP for an in-flight registration. */
    resendRegisterOtp: (email: string) => Promise<{ ttlMinutes: number }>;
    /** Manual-approval sign-up: creates account with pending status (no OTP). */
    directRegister: (username: string, email: string, password: string) => Promise<{ pending: boolean; message: string }>;
    /** Forgot password step 1: emails a reset code (same response whether or not the account exists). */
    forgotPassword: (email: string) => Promise<{ message: string; ttlMinutes: number }>;
    /** Forgot password step 2: verify the emailed code and set the new password. */
    resetPassword: (email: string, code: string, newPassword: string, confirmPassword: string) => Promise<{ message: string }>;
    logout: () => void;
    updateProfile: (data: Partial<User>) => Promise<void>;
    /** Refresh the locally-cached user (e.g. after a username change). */
    setLocalUser: (data: Partial<User>) => void;

    // ── Guest (demo) mode ──────────────────────────────────────────────────
    /** True while exploring the in-browser demo; `user` is then the demo member. */
    isGuest: boolean;
    /** Starts a fresh demo session. `withTour` opens the guided tour straight away. */
    startGuest: (options?: { withTour?: boolean }) => Promise<void>;
    /** Ends the demo and wipes everything it stored. */
    endGuest: () => void;
    /** Regenerates the demo data; ProtectedLayout remounts pages via `guestResetNonce`. */
    resetGuest: () => Promise<void>;
    guestResetNonce: number;
}

type DemoModule = typeof import('../demo');

// The demo backend is only downloaded when someone actually starts a demo.
const loadDemo = (): Promise<DemoModule> => import('../demo');

/** The demo profile shaped like a logged-in member. No token: it never reaches the API. */
const toGuestUser = (profile: Omit<User, 'token'>): User => ({ ...profile, token: '' });

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
    const [user, setUser] = useState<User | null>(null);
    const [guestUser, setGuestUser] = useState<User | null>(null);
    const [guestResetNonce, setGuestResetNonce] = useState(0);
    const [loading, setLoading] = useState(true);
    const demoRef = useRef<DemoModule | null>(null);

    useEffect(() => {
        const stored = localStorage.getItem('fitforge_user');
        if (stored) {
            setUser(JSON.parse(stored));
            setLoading(false);
            return;
        }
        if (!hasStoredGuestSession()) {
            setLoading(false);
            return;
        }
        // Page refreshed during a demo: restore it before any guarded route renders.
        let cancelled = false;
        loadDemo()
            .then(demo => {
                if (cancelled) return;
                const profile = demo.resumeDemo();
                if (profile) {
                    demoRef.current = demo;
                    activateGuest(demo.guestAdapter);
                    setGuestUser(toGuestUser(profile));
                } else {
                    clearGuestStorage();
                }
            })
            .catch(() => clearGuestStorage())
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, []);

    // ── Heartbeat: detect suspension/deletion even when the user is idle ──────
    // Polls GET /auth/me every 10 s while logged in. The protect middleware on
    // the server returns 403 "Account is not active" for suspended accounts
    // (including users whose gym admin was suspended). The axios interceptor
    // picks up that 403 and fires the fitforge_force_logout custom event,
    // which ForceLogoutOverlay handles — no extra logic needed here.
    //
    // NOTE: We fire an immediate check on mount so that a freshly-suspended
    // user is caught right away instead of waiting for the first interval tick.
    // `user` is only ever a real account (the demo member lives in guestUser),
    // so guests never poll.
    useEffect(() => {
        if (!user) return;
        const poll = () => {
            API.get('/auth/me').catch(() => {
                // Intentionally empty — axios interceptor handles 403 / 401.
            });
        };
        // Only poll while visible: a backgrounded tab or Android app shouldn't
        // burn battery/data, and resuming re-checks immediately.
        let id: ReturnType<typeof setInterval> | undefined;
        const start = () => {
            if (id !== undefined) return;
            poll();
            id = setInterval(poll, 10_000);
        };
        const stop = () => {
            clearInterval(id);
            id = undefined;
        };
        const onVisibility = () => (document.visibilityState === 'visible' ? start() : stop());
        if (document.visibilityState === 'visible') start();
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            stop();
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [user]);

    const endGuest = useCallback(() => {
        deactivateGuest();
        demoRef.current?.endDemo();
        demoRef.current = null;
        clearGuestStorage();
        setGuestUser(null);
    }, []);

    const startGuest = useCallback(async ({ withTour = true }: { withTour?: boolean } = {}) => {
        if (localStorage.getItem('fitforge_user')) {
            throw new Error('Sign out before exploring the demo.');
        }
        const demo = await loadDemo();
        clearGuestStorage();
        const profile = demo.startDemo();
        writeTourState({ status: withTour ? 'running' : 'idle', stepId: null, completed: [] });
        demoRef.current = demo;
        activateGuest(demo.guestAdapter);
        setGuestUser(toGuestUser(profile));
    }, []);

    const resetGuest = useCallback(async () => {
        const demo = demoRef.current ?? await loadDemo();
        clearDemoScratch();
        const profile = demo.startDemo();
        demoRef.current = demo;
        activateGuest(demo.guestAdapter);
        setGuestUser(toGuestUser(profile));
        setGuestResetNonce(n => n + 1);
    }, []);

    const logout = useCallback(() => {
        if (guestUser) {
            endGuest();
            return;
        }
        setUser(null);
        localStorage.removeItem('fitforge_user');
        // Chat history is tab-scoped but not per-user; don't show it to whoever signs in next.
        sessionRemove(AI_CHAT_KEY);
    }, [guestUser, endGuest]);

    // Expired/invalid token: sign out quietly; AuthPage shows the reason banner.
    useEffect(() => {
        const onExpired = () => {
            localStorage.setItem('fitforge_suspended_msg', 'Your session has expired. Please sign in again.');
            logout();
        };
        window.addEventListener('fitforge_session_expired', onExpired);
        return () => window.removeEventListener('fitforge_session_expired', onExpired);
    }, [logout]);

    const login = async (email: string, password: string): Promise<{ displayName: string }> => {
        if (guestUser) endGuest();
        const { data } = await API.post('/auth/login', { email, password });
        setUser(data);
        localStorage.setItem('fitforge_user', JSON.stringify(data));
        return { displayName: data.displayName || data.username };
    };

    const initiateRegister = async (username: string, email: string, password: string) => {
        const { data } = await API.post('/auth/register/initiate', { username, email, password });
        return { email: data.email as string, ttlMinutes: data.ttlMinutes as number };
    };

    const verifyRegisterOtp = async (email: string, code: string) => {
        const { data } = await API.post('/auth/register/verify', { email, code });
        if (data.pending) return { pending: true };
        if (data.autoApproved) {
            return { pending: false, autoApproved: true, credentials: data.credentials };
        }
        return { pending: false };
    };

    const resendRegisterOtp = async (email: string) => {
        const { data } = await API.post('/auth/register/resend', { email });
        return { ttlMinutes: data.ttlMinutes as number };
    };

    const directRegister = async (username: string, email: string, password: string) => {
        const { data } = await API.post('/auth/register/direct', { username, email, password });
        return { pending: data.pending as boolean, message: data.message as string };
    };

    const forgotPassword = async (email: string) => {
        const { data } = await API.post('/auth/forgot-password', { email });
        return { message: data.message as string, ttlMinutes: data.ttlMinutes as number };
    };

    const resetPassword = async (email: string, code: string, newPassword: string, confirmPassword: string) => {
        const { data } = await API.post('/auth/reset-password', { email, code, newPassword, confirmPassword });
        return { message: data.message as string };
    };

    const updateProfile = async (updates: Partial<User>) => {
        const { data } = await API.put('/auth/me', updates);
        if (guestUser) {
            // Demo: the demo backend already stored it; never write fitforge_user.
            setGuestUser(prev => (prev ? { ...prev, ...data, token: '' } : prev));
            return;
        }
        const updated = { ...user!, ...data };
        setUser(updated);
        localStorage.setItem('fitforge_user', JSON.stringify(updated));
    };

    const setLocalUser = (updates: Partial<User>) => {
        if (guestUser) {
            setGuestUser(prev => (prev ? { ...prev, ...updates } : prev));
            return;
        }
        if (!user) return;
        const updated = { ...user, ...updates } as User;
        setUser(updated);
        localStorage.setItem('fitforge_user', JSON.stringify(updated));
    };

    return (
        <AuthContext.Provider value={{
            // In demo mode the demo member stands in for the signed-in user everywhere.
            user: guestUser ?? user,
            loading, login, initiateRegister, verifyRegisterOtp, resendRegisterOtp, directRegister,
            forgotPassword, resetPassword, logout, updateProfile, setLocalUser,
            isGuest: guestUser !== null, startGuest, endGuest, resetGuest, guestResetNonce,
        }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth must be used within AuthProvider');
    return ctx;
};

/** Returns the home route for the given role */
export const getRoleHome = (role: UserRole): string => {
    if (role === 'super_admin') return '/super-admin/dashboard';
    if (role === 'admin') return '/admin/dashboard';
    return '/dashboard';
};
