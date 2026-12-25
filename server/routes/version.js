const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');

// Latest version info (update this on each release)
const LATEST_VERSION = {
  versionName: '1.0.0',
  versionCode: 1,
  releaseDate: '2026-12-25',
  apkUrl: '/downloads/fitforge-v1.0.0.apk',
  apkSize: '12.5 MB', // Update with actual size after build
  changelog: [
    'Initial Android release',
    'Capacitor 9 integration',
    'Offline-ready architecture',
    'Guest mode with interactive tour'
  ],
  minSupportedVersion: 1 // Older versions must update
};

/**
 * GET /api/version/check
 * Returns latest version information
 */
router.get('/check', (req, res) => {
  try {
    // Optionally check if APK file exists
    const apkPath = path.join(__dirname, '..', 'public', 'downloads', 'fitforge-v1.0.0.apk');
    const apkExists = fs.existsSync(apkPath);

    if (!apkExists) {
      console.warn('Warning: APK file not found at', apkPath);
    }

    res.json({
      success: true,
      data: {
        ...LATEST_VERSION,
        available: apkExists
      }
    });
  } catch (error) {
    console.error('Version check error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to check version'
    });
  }
});

/**
 * GET /api/version/current
 * Returns current version info (for debugging)
 */
router.get('/current', (req, res) => {
  res.json({
    success: true,
    data: LATEST_VERSION
  });
});

module.exports = router;
