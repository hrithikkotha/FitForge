import { useState, useEffect } from 'react';
import { isNative } from '../platform/native';
import { APP_VERSION } from '../config/version';
import axios from '../api/axios';

export interface VersionInfo {
  versionName: string;
  versionCode: number;
  releaseDate: string;
  apkUrl: string;
  apkSize: string;
  changelog: string[];
  minSupportedVersion: number;
  available?: boolean;
}

export interface UseVersionCheckReturn {
  updateAvailable: boolean;
  latestVersion: VersionInfo | null;
  currentVersion: typeof APP_VERSION;
  loading: boolean;
  error: string | null;
  checkForUpdates: () => Promise<void>;
}

/**
 * Hook to check for app updates
 * - Automatically checks on mount (native apps only)
 * - Re-checks every 24 hours
 * - Provides manual check function
 */
export const useVersionCheck = (): UseVersionCheckReturn => {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [latestVersion, setLatestVersion] = useState<VersionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const checkForUpdates = async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await axios.get('/api/version/check');
      const latest: VersionInfo = response.data.data;
      setLatestVersion(latest);

      // Compare version codes (more reliable than version names)
      if (isNative && latest.versionCode > APP_VERSION.versionCode) {
        setUpdateAvailable(true);
      } else {
        setUpdateAvailable(false);
      }
    } catch (err) {
      console.error('Version check failed:', err);
      setError('Failed to check for updates');
      setUpdateAvailable(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Initial check
    checkForUpdates();

    // Check again every 24 hours
    const interval = setInterval(checkForUpdates, 24 * 60 * 60 * 1000);

    return () => clearInterval(interval);
  }, []);

  return {
    updateAvailable,
    latestVersion,
    currentVersion: APP_VERSION,
    loading,
    error,
    checkForUpdates
  };
};
