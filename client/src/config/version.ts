/**
 * Centralized version configuration for FitForge
 * IMPORTANT: Keep this in sync with client/android/app/build.gradle
 */

export const APP_VERSION = {
  versionName: '1.0.0',
  versionCode: 1,
  buildDate: '2026-12-25',
  changelog: [
    'Initial Android release',
    'Capacitor 9 integration',
    'Offline-ready architecture',
    'Guest mode with interactive tour'
  ]
};

export const APK_DOWNLOAD_URL = '/downloads/fitforge-v1.0.0.apk';
