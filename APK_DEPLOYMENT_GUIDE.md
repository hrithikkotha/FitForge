# APK Download & Update System - Deployment Guide

## Overview

This guide explains how to build, deploy, and update the FitForge Android APK with the integrated update notification system.

## Architecture

### Components

1. **Version Configuration** (`client/src/config/version.ts`)
   - Centralized version tracking
   - Must match `android/app/build.gradle`

2. **Version API** (`server/routes/version.js`)
   - Returns latest version info
   - Includes changelog and download URL

3. **Version Check Hook** (`client/src/hooks/useVersionCheck.ts`)
   - Checks for updates on app launch
   - Re-checks every 24 hours

4. **Update Banner** (`client/src/components/UpdateBanner.tsx`)
   - Shows in-app update notification
   - Dismissible for 7 days

5. **Sidebar Integration** (`client/src/components/Sidebar.tsx`)
   - Web users: Download APK link
   - Native users: Check for updates button

## Release Process

### Step 1: Update Version Numbers

Update in **THREE** places (keep them in sync):

1. **client/src/config/version.ts**
```typescript
export const APP_VERSION = {
  versionName: '1.1.0',  // ← Update this
  versionCode: 2,         // ← Increment this
  buildDate: '2026-12-25',
  changelog: [
    'New feature X',
    'Bug fix Y',
    'Performance improvements'
  ]
};
```

2. **client/android/app/build.gradle**
```gradle
defaultConfig {
    versionCode 2        // ← Increment (must match above)
    versionName "1.1.0"  // ← Update (must match above)
}
```

3. **server/routes/version.js**
```javascript
const LATEST_VERSION = {
  versionName: '1.1.0',  // ← Update
  versionCode: 2,         // ← Increment
  releaseDate: '2026-12-25',
  apkUrl: '/downloads/fitforge-v1.1.0.apk',  // ← Update filename
  apkSize: '12.5 MB',    // ← Update after build
  changelog: [/* ... */]
};
```

### Step 2: Build Release APK

#### Prerequisites
- JDK 21 installed
- Android SDK 37 installed
- Keystore file configured (for signed builds)

#### Build Commands

**Debug Build** (for testing):
```bash
cd client/android
./gradlew assembleDebug
```
Output: `client/android/app/build/outputs/apk/debug/app-debug.apk`

**Release Build** (for production):
```bash
cd client/android
./gradlew assembleRelease
```
Output: `client/android/app/build/outputs/apk/release/app-release.apk`

> **Note**: Release builds require keystore configuration. See main README for keystore setup.

### Step 3: Copy APK to Server

#### Using the Script (Recommended)

**On Windows (PowerShell):**
```powershell
.\scripts\copy-apk.ps1
```

**On macOS/Linux (Bash):**
```bash
chmod +x scripts/copy-apk.sh
./scripts/copy-apk.sh
```

The script will:
- Read version from config
- Copy APK to `server/public/downloads/fitforge-v{version}.apk`
- Display file size
- Remind you to update `version.js`

#### Manual Copy

```bash
cp client/android/app/build/outputs/apk/release/app-release.apk \
   server/public/downloads/fitforge-v1.1.0.apk
```

### Step 4: Update APK Size

After copying, get the file size:

```bash
# Windows (PowerShell)
(Get-Item server/public/downloads/fitforge-v1.1.0.apk).Length / 1MB

# macOS/Linux
du -h server/public/downloads/fitforge-v1.1.0.apk
```

Update `apkSize` in `server/routes/version.js`:
```javascript
apkSize: '12.5 MB'  // ← Use actual size
```

### Step 5: Test Locally

1. **Start the server:**
```bash
cd server && npm start
```

2. **Test version API:**
```bash
curl http://localhost:5000/api/version/check
```

Expected response:
```json
{
  "success": true,
  "data": {
    "versionName": "1.1.0",
    "versionCode": 2,
    "apkUrl": "/downloads/fitforge-v1.1.0.apk",
    "available": true
  }
}
```

3. **Test download link:**
   - Open: `http://localhost:5000/downloads/fitforge-v1.1.0.apk`
   - Should download the APK file

4. **Test in-app (if you have v1.0.0 installed):**
   - Open the app
   - Should see update banner automatically
   - Or tap "Check for Updates" in sidebar

### Step 6: Deploy

1. **Commit version changes:**
```bash
git add client/src/config/version.ts
git add client/android/app/build.gradle
git add server/routes/version.js
git commit -m "chore: bump version to 1.1.0"
```

2. **Deploy server:**
   - Push to your hosting provider
   - Ensure APK file is included in deployment
   - Verify `server/public/downloads/` is served correctly

3. **Verify production:**
   - Test version API: `https://yourapp.com/api/version/check`
   - Test download: `https://yourapp.com/downloads/fitforge-v1.1.0.apk`

## User Experience

### For Web Users

1. User visits website on mobile browser
2. Sees "Get Android App" in sidebar menu
3. Taps to download APK
4. Browser downloads APK file
5. User needs to enable "Install from unknown sources"
6. Installs and opens app

### For Existing App Users (Update Flow)

1. User opens app (v1.0.0 installed)
2. App checks version API automatically
3. Detects v1.1.0 is available
4. Shows update banner at top of screen
5. User can:
   - Tap "Update Now" → Downloads APK in browser
   - Tap "Later" → Dismisses for 7 days
   - Ignore and check manually in sidebar

6. After download:
   - System prompts to install update
   - Install overwrites old version (data preserved)
   - User reopens app → Running v1.1.0, banner gone

## Troubleshooting

### "APK file not found" in version API

**Problem**: `available: false` in API response

**Solution**:
```bash
# Check if file exists
ls -l server/public/downloads/

# Verify path matches version.js
# File should be: fitforge-v{versionName}.apk
```

### Update banner doesn't show

**Possible causes**:

1. **Version codes match**: User already has latest version
   - Check: `currentVersion.versionCode < latestVersion.versionCode`

2. **Banner was dismissed**: User tapped "Later"
   - Check localStorage: `update-dismissed-until`
   - Wait 7 days or clear app data

3. **Not on native app**: Banner only shows in native app
   - Check: `isNative` must be `true`

4. **Version API failing**: Network or server error
   - Check browser console for errors
   - Verify API endpoint is reachable

### Download link doesn't work

**Problem**: 404 error when downloading APK

**Solutions**:

1. **Check static file serving**:
   - Verify `server/server.js` has:
   ```javascript
   app.use('/downloads', express.static(path.join(__dirname, 'public', 'downloads')));
   ```

2. **Check file path**:
   ```bash
   # Should exist:
   server/public/downloads/fitforge-v1.1.0.apk
   ```

3. **Check CORS**: Ensure download URL is on same domain as API

### "Install from unknown sources" required

**Problem**: Users can't install APK

**Solution**: This is expected for non-Play Store apps.

Add help text to your app:
1. Settings → Security
2. Enable "Install unknown apps" for your browser
3. Return to download and install

Consider adding a help modal with screenshots.

## Version History Tracking

Keep a log of all released versions:

```markdown
## Version History

### v1.1.0 (2026-12-25)
- Added workout templates
- Fixed meal logging bug
- Performance improvements
- APK Size: 12.8 MB

### v1.0.0 (2026-12-20)
- Initial release
- Core workout tracking
- Meal logging
- Body mapping
- APK Size: 12.5 MB
```

## Security Considerations

### APK Signing

Always sign release APKs:
- Prevents tampering
- Enables updates (same signature required)
- Required for production

See main README for keystore setup.

### APK Integrity

Optional: Add SHA-256 hash verification

```javascript
// In server/routes/version.js
const crypto = require('crypto');
const fs = require('fs');

const calculateApkHash = (filePath) => {
  const fileBuffer = fs.readFileSync(filePath);
  const hashSum = crypto.createHash('sha256');
  hashSum.update(fileBuffer);
  return hashSum.digest('hex');
};

// Add to response:
apkSha256: calculateApkHash('path/to/apk')
```

### HTTPS Required

APK downloads should only be served over HTTPS:
- Prevents man-in-the-middle attacks
- Ensures file integrity
- Required by modern browsers

## Automation

### GitHub Actions Example

```yaml
name: Build and Release APK

on:
  push:
    tags:
      - 'v*'

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      
      - name: Set up JDK 21
        uses: actions/setup-java@v2
        with:
          java-version: '21'
      
      - name: Build Release APK
        run: |
          cd client/android
          ./gradlew assembleRelease
      
      - name: Copy APK
        run: |
          chmod +x scripts/copy-apk.sh
          ./scripts/copy-apk.sh
      
      - name: Create Release
        uses: actions/create-release@v1
        with:
          tag_name: ${{ github.ref }}
          release_name: Release ${{ github.ref }}
          body: See CHANGELOG.md
```

## Best Practices

1. **Version Synchronization**
   - Always update all three version locations together
   - Use semantic versioning (major.minor.patch)
   - Increment versionCode on every release

2. **Testing**
   - Test APK installation before deploying
   - Verify update flow from previous version
   - Check both web download and in-app update

3. **Communication**
   - Write clear changelogs (user-facing language)
   - Keep changelog to 2-3 key points in banner
   - Full changelog can be shown in a modal

4. **File Management**
   - Don't commit APK files to git (too large)
   - Add `*.apk` to `.gitignore`
   - Keep APKs on CDN or server storage

5. **Update Frequency**
   - Don't force updates unless critical
   - Allow users to defer updates
   - Consider update fatigue

## Support

If you encounter issues:

1. Check browser/app console for errors
2. Verify all version numbers match
3. Test API endpoints directly
4. Check server logs for download errors
5. Refer to main README for Android build issues

## Related Documentation

- Main README: Android app setup and keystore configuration
- CLAUDE.md: Architecture and development guidelines
- client/android/README.md: Android-specific build instructions
