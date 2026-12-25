import { useState, useEffect } from 'react';
import { X, Download } from 'lucide-react';
import { useVersionCheck } from '../hooks/useVersionCheck';
import { isNative } from '../platform/native';
import './UpdateBanner.css';

/**
 * Update notification banner for mobile app users
 * - Shows when newer version is available
 * - Dismissible for 7 days
 * - Opens download link in browser
 */
const UpdateBanner = () => {
  const { updateAvailable, latestVersion } = useVersionCheck();
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    // Check localStorage for dismissal (expires after 7 days)
    try {
      const dismissedUntil = localStorage.getItem('update-dismissed-until');
      if (dismissedUntil && Date.now() < parseInt(dismissedUntil)) {
        setDismissed(true);
      }
    } catch (error) {
      console.error('Failed to check dismissal status:', error);
    }
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      // Dismiss for 7 days
      const sevenDays = 7 * 24 * 60 * 60 * 1000;
      localStorage.setItem('update-dismissed-until',
        (Date.now() + sevenDays).toString());
    } catch (error) {
      console.error('Failed to save dismissal:', error);
    }
  };

  const handleUpdate = () => {
    if (!latestVersion) return;

    // Open external download link
    // User will need to allow "Install from unknown sources"
    const downloadUrl = `${window.location.origin}${latestVersion.apkUrl}`;
    window.open(downloadUrl, '_blank');
  };

  // Only show for native apps with available updates and not dismissed
  if (!isNative || !updateAvailable || dismissed) {
    return null;
  }

  return (
    <div className="update-banner" role="banner" aria-live="polite">
      <button
        className="update-banner-close"
        onClick={handleDismiss}
        aria-label="Dismiss update notification"
      >
        <X size={20} />
      </button>

      <div className="update-banner-content">
        <div className="update-banner-icon">
          <Download size={24} />
        </div>

        <div className="update-banner-text">
          <h3>Update Available</h3>
          <p>Version {latestVersion?.versionName} is ready</p>
          {latestVersion?.changelog.slice(0, 2).map((item, idx) => (
            <p key={idx} className="changelog-item">• {item}</p>
          ))}
        </div>
      </div>

      <div className="update-banner-actions">
        <button
          className="btn btn-primary"
          onClick={handleUpdate}
          aria-label="Download update"
        >
          Update Now
        </button>
        <button
          className="btn btn-secondary"
          onClick={handleDismiss}
          aria-label="Remind me later"
        >
          Later
        </button>
      </div>
    </div>
  );
};

export default UpdateBanner;
