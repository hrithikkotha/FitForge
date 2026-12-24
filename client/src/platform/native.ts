import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';

/** True inside the Android (Capacitor) app; false in any browser. */
export const isNative = Capacitor.isNativePlatform();

/**
 * Cancelable window event fired when the Android back button/gesture is used.
 * UI that is "on top" (drawer, sheet) should call preventDefault() and close itself.
 */
export const NATIVE_BACK_EVENT = 'fitforge_native_back';

/** Match status/navigation bar icon colour to the app theme. No-op on web. */
export const syncSystemBars = (mode: 'dark' | 'light') => {
    if (!isNative) return;
    SystemBars.setStyle({ style: mode === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
};

/**
 * Wires the hardware back button: overlays first, then router history,
 * then minimise at the root screen (never a blank page / abrupt exit).
 * Returns a cleanup function.
 */
export const registerBackButton = (goBack: () => void): (() => void) => {
    if (!isNative) return () => {};
    let removed = false;
    let remove: (() => void) | undefined;

    import('@capacitor/app').then(({ App }) =>
        App.addListener('backButton', () => {
            const evt = new Event(NATIVE_BACK_EVENT, { cancelable: true });
            if (!window.dispatchEvent(evt)) return;
            // React Router stores the history index in history.state.idx.
            const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
            if (idx > 0) goBack();
            else App.minimizeApp();
        })
    ).then(handle => {
        if (removed) handle.remove();
        else remove = () => handle.remove();
    }).catch(() => {});

    return () => {
        removed = true;
        remove?.();
    };
};

/** Hide the launch splash once React has painted the first frame. */
export const hideSplash = () => {
    if (!isNative) return;
    import('@capacitor/splash-screen')
        .then(({ SplashScreen }) => SplashScreen.hide())
        .catch(() => {});
};
