#!/bin/bash
# Script to copy the latest APK build to the server downloads folder

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${YELLOW}FitForge APK Copy Script${NC}"
echo "================================"

# Read version from config
VERSION=$(grep "versionName:" client/src/config/version.ts | sed -n "s/.*versionName: '\([^']*\)'.*/\1/p")

if [ -z "$VERSION" ]; then
    echo -e "${RED}Error: Could not read version from client/src/config/version.ts${NC}"
    exit 1
fi

echo -e "Version: ${GREEN}${VERSION}${NC}"

# Source and destination paths
APK_SOURCE="client/android/app/build/outputs/apk/release/app-release.apk"
APK_DEST="server/public/downloads/fitforge-v${VERSION}.apk"

# Check if source APK exists
if [ ! -f "$APK_SOURCE" ]; then
    echo -e "${RED}Error: APK file not found at ${APK_SOURCE}${NC}"
    echo "Please build the release APK first:"
    echo "  cd client/android"
    echo "  ./gradlew assembleRelease"
    exit 1
fi

# Create downloads directory if it doesn't exist
mkdir -p server/public/downloads

# Copy APK
echo "Copying APK..."
cp "$APK_SOURCE" "$APK_DEST"

# Get file size
if [[ "$OSTYPE" == "darwin"* ]]; then
    # macOS
    SIZE=$(ls -lh "$APK_DEST" | awk '{print $5}')
else
    # Linux
    SIZE=$(du -h "$APK_DEST" | cut -f1)
fi

echo -e "${GREEN}✓ APK copied successfully!${NC}"
echo "  Source: $APK_SOURCE"
echo "  Destination: $APK_DEST"
echo "  Size: $SIZE"
echo ""
echo -e "${YELLOW}Remember to:${NC}"
echo "  1. Update server/routes/version.js with the new version and apkSize"
echo "  2. Test the download link before deploying"
echo "  3. Commit the updated version.js file (but NOT the APK)"
