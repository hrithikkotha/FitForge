import axios, { AxiosError, type AxiosAdapter } from 'axios';
import { getGuestAdapter, isGuestActive } from '../demo/guestSession';

// Native (Capacitor) builds are served from https://localhost, so they need an
// absolute API URL — supplied by VITE_API_URL in client/.env.android.
const API = axios.create({
    baseURL: import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:3001/api'),
});

// Fail-closed fallback: if guest mode is on but the demo backend isn't
// registered, reject locally rather than ever hitting the network.
const demoUnavailableAdapter: AxiosAdapter = (config) =>
    Promise.reject(new AxiosError('Demo is not available right now.', AxiosError.ERR_NETWORK, config));

// ── Request interceptor: guest sandbox routing, then bearer token ─────────
API.interceptors.request.use((config) => {
    if (isGuestActive()) {
        // Guest (demo) mode: answered in-browser by the demo backend; no token.
        config.adapter = getGuestAdapter() ?? demoUnavailableAdapter;
        config.headers.delete('Authorization');
        return config;
    }

    const userStr = localStorage.getItem('fitforge_user');
    if (userStr) {
        const user = JSON.parse(userStr);
        if (user.token) {
            config.headers.Authorization = `Bearer ${user.token}`;
        }
    }
    return config;
});

// ── Response interceptor: force-logout suspended / deleted accounts ────────
let _forceLogoutFired = false;

API.interceptors.response.use(
    (response) => response,
    (error) => {
        const status = error?.response?.status;
        const message: string = error?.response?.data?.message || '';

        const isSuspended =
            status === 403 &&
            (message.toLowerCase().includes('not active') ||
                message.toLowerCase().includes('suspended'));

        const lower = message.toLowerCase();
        const isDeleted = status === 401 && lower.includes('user not found');
        // Expired JWT or a rotated JWT_SECRET — the account itself is fine.
        const isSessionInvalid = status === 401 && lower.includes('token failed');

        if (isSessionInvalid && localStorage.getItem('fitforge_user')) {
            window.dispatchEvent(new CustomEvent('fitforge_session_expired'));
        } else if (isSuspended && !_forceLogoutFired) {
            _forceLogoutFired = true;
            window.dispatchEvent(
                new CustomEvent('fitforge_force_logout', {
                    detail: 'Your account has been suspended. Please contact your gym admin.',
                })
            );
            // Reset after a short delay so the guard doesn't block future sessions
            setTimeout(() => { _forceLogoutFired = false; }, 10_000);
        } else if (isDeleted && localStorage.getItem('fitforge_user') && !_forceLogoutFired) {
            _forceLogoutFired = true;
            // Only fire if we think we're logged in (avoids triggering on normal 401s)
            window.dispatchEvent(
                new CustomEvent('fitforge_force_logout', {
                    detail: 'Your account no longer exists. Please contact support.',
                })
            );
            setTimeout(() => { _forceLogoutFired = false; }, 10_000);
        }

        return Promise.reject(error);
    }
);

export default API;
