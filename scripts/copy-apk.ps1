# PowerShell script to copy the latest APK build to the server downloads folder

Write-Host "FitForge APK Copy Script" -ForegroundColor Yellow
Write-Host "================================"

# Read version from config
$versionLine = Select-String -Path "client/src/config/version.ts" -Pattern "versionName:"
if ($versionLine) {
    $version = ($versionLine -replace ".*versionName: '([^']*)'.*", '$1').Trim()
} else {
    Write-Host "Error: Could not read version from client/src/config/version.ts" -ForegroundColor Red
    exit 1
}

Write-Host "Version: $version" -ForegroundColor Green

# Source and destination paths
$apkSource = "client/android/app/build/outputs/apk/release/app-release.apk"
$apkDest = "server/public/downloads/fitforge-v$version.apk"

# Check if source APK exists
if (-not (Test-Path $apkSource)) {
    Write-Host "Error: APK file not found at $apkSource" -ForegroundColor Red
    Write-Host "Please build the release APK first:"
    Write-Host "  cd client/android"
    Write-Host "  ./gradlew assembleRelease"
    exit 1
}

# Create downloads directory if it doesn't exist
$downloadsDir = "server/public/downloads"
if (-not (Test-Path $downloadsDir)) {
    New-Item -ItemType Directory -Path $downloadsDir | Out-Null
}

# Copy APK
Write-Host "Copying APK..."
Copy-Item -Path $apkSource -Destination $apkDest -Force

# Get file size
$size = (Get-Item $apkDest).Length
$sizeInMB = [math]::Round($size / 1MB, 2)

Write-Host "✓ APK copied successfully!" -ForegroundColor Green
Write-Host "  Source: $apkSource"
Write-Host "  Destination: $apkDest"
Write-Host "  Size: $sizeInMB MB"
Write-Host ""
Write-Host "Remember to:" -ForegroundColor Yellow
Write-Host "  1. Update server/routes/version.js with the new version and apkSize"
Write-Host "  2. Test the download link before deploying"
Write-Host "  3. Commit the updated version.js file (but NOT the APK)"
