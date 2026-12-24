---
name: deploy-fitforge
description: Deploy FitForge to production - builds client, checks env vars, verifies database connection, runs health checks
trigger: /deploy
---

# /deploy - FitForge Production Deployment

Safely deploy FitForge to production with pre-flight checks, build verification, and health monitoring.

## Usage

```bash
/deploy                    # Full deployment with all checks
/deploy --skip-tests       # Skip client tests (use cautiously)
/deploy --dry-run          # Show what would happen without deploying
```

---

## What This Skill Does

1. **Pre-flight checks** - Verify environment and dependencies
2. **Run tests** - Execute client test suite
3. **Build client** - Production bundle with optimizations
4. **Verify build** - Check bundle size and critical files
5. **Environment validation** - Ensure all required env vars present
6. **Database check** - Verify MongoDB connection
7. **Deploy** - Start production server
8. **Health check** - Verify app is responding
9. **Rollback plan** - Instructions if something goes wrong

---

## Step 1: Pre-Flight Checks

Run these checks BEFORE starting deployment:

```powershell
# Check git status - no uncommitted changes
git status

# Check current branch
$branch = git rev-parse --abbrev-ref HEAD
if ($branch -ne "main" -and $branch -ne "master") {
    Write-Host "⚠️  WARNING: Deploying from branch '$branch' (not main/master)" -ForegroundColor Yellow
    Write-Host "Press Ctrl+C to cancel, or wait 5 seconds to continue..."
    Start-Sleep -Seconds 5
}

# Check for unmerged changes
$unmerged = git log origin/main..HEAD --oneline 2>$null
if ($unmerged) {
    Write-Host "⚠️  WARNING: Local commits not pushed to origin/main" -ForegroundColor Yellow
    Write-Host $unmerged
}

# Verify package.json versions
Write-Host "`n📦 Package versions:" -ForegroundColor Cyan
Write-Host "  Root:   $(jq -r .version package.json)"
Write-Host "  Client: $(jq -r .version client/package.json)"
Write-Host "  Server: $(jq -r .version server/package.json)"
```

**Expected output:**
- Git status clean (or only deployment-related changes)
- On main/master branch (or acknowledged warning)
- Package versions consistent

---

## Step 2: Run Tests (unless --skip-tests)

```powershell
Write-Host "`n🧪 Running client tests..." -ForegroundColor Cyan
cd client
npm test

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Tests failed! Aborting deployment." -ForegroundColor Red
    exit 1
}

cd ..
Write-Host "✅ All tests passed" -ForegroundColor Green
```

**What to check:**
- All tests pass (exit code 0)
- No warnings about deprecated APIs
- Coverage still above threshold (if configured)

**If tests fail:**
- Fix the failing tests FIRST
- Do NOT deploy with failing tests
- Document why tests are skipped if using --skip-tests

---

## Step 3: Build Client

```powershell
Write-Host "`n🏗️  Building client for production..." -ForegroundColor Cyan

# Clean previous build
Remove-Item -Recurse -Force client/dist -ErrorAction SilentlyContinue

# Build (TypeScript compile + Vite bundle)
cd client
npm run build

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Build failed! Check TypeScript errors above." -ForegroundColor Red
    cd ..
    exit 1
}

cd ..
Write-Host "✅ Build complete" -ForegroundColor Green
```

**Expected output:**
```
vite v7.3.1 building for production...
✓ 1234 modules transformed.
dist/index.html                   0.45 kB │ gzip:  0.30 kB
dist/assets/index-a1b2c3d4.css   45.21 kB │ gzip: 10.34 kB
dist/assets/index-e5f6g7h8.js   312.45 kB │ gzip: 98.76 kB
✓ built in 12.34s
```

---

## Step 4: Verify Build

```powershell
Write-Host "`n🔍 Verifying build artifacts..." -ForegroundColor Cyan

# Check critical files exist
$criticalFiles = @(
    "client/dist/index.html",
    "client/dist/assets/index-*.js",
    "client/dist/assets/index-*.css"
)

foreach ($pattern in $criticalFiles) {
    $files = Get-ChildItem $pattern -ErrorAction SilentlyContinue
    if (-not $files) {
        Write-Host "❌ Missing critical file: $pattern" -ForegroundColor Red
        exit 1
    }
}

# Check bundle size (warn if > 500KB)
$jsFiles = Get-ChildItem "client/dist/assets/*.js"
$totalSize = ($jsFiles | Measure-Object -Property Length -Sum).Sum / 1KB
Write-Host "  Total JS bundle size: $([math]::Round($totalSize, 2)) KB"

if ($totalSize -gt 500) {
    Write-Host "⚠️  WARNING: Bundle size exceeds 500KB (may affect mobile performance)" -ForegroundColor Yellow
}

# Check for source maps (should NOT be in production)
$sourceMaps = Get-ChildItem "client/dist/**/*.map" -Recurse -ErrorAction SilentlyContinue
if ($sourceMaps) {
    Write-Host "⚠️  WARNING: Source maps found in dist/ (consider disabling in vite.config.ts)" -ForegroundColor Yellow
}

Write-Host "✅ Build verification passed" -ForegroundColor Green
```

---

## Step 5: Environment Validation

```powershell
Write-Host "`n🔐 Validating environment variables..." -ForegroundColor Cyan

# Load .env
if (-not (Test-Path ".env")) {
    Write-Host "❌ .env file not found!" -ForegroundColor Red
    exit 1
}

# Required env vars
$requiredVars = @(
    "MONGO_URI",
    "JWT_SECRET",
    "GROQ_API_KEY",
    "RESEND_API_KEY",
    "SUPER_ADMIN_EMAIL",
    "SUPER_ADMIN_PASSWORD",
    "SUPER_ADMIN_USERNAME",
    "NODE_ENV",
    "PORT",
    "ALLOWED_ORIGINS"
)

$missing = @()
foreach ($var in $requiredVars) {
    # Check if var exists in .env
    $value = Select-String -Path ".env" -Pattern "^$var=" -Quiet
    if (-not $value) {
        $missing += $var
    }
}

if ($missing.Count -gt 0) {
    Write-Host "❌ Missing required environment variables:" -ForegroundColor Red
    $missing | ForEach-Object { Write-Host "  - $_" }
    exit 1
}

# Verify NODE_ENV is 'production'
$nodeEnv = Select-String -Path ".env" -Pattern "^NODE_ENV=(.+)$" | ForEach-Object { $_.Matches.Groups[1].Value }
if ($nodeEnv -ne "production") {
    Write-Host "⚠️  WARNING: NODE_ENV is '$nodeEnv' (should be 'production')" -ForegroundColor Yellow
    Write-Host "Press Ctrl+C to cancel, or wait 5 seconds to continue..."
    Start-Sleep -Seconds 5
}

# Warn if JWT_SECRET is too short
$jwtSecret = Select-String -Path ".env" -Pattern "^JWT_SECRET=(.+)$" | ForEach-Object { $_.Matches.Groups[1].Value }
if ($jwtSecret.Length -lt 32) {
    Write-Host "⚠️  WARNING: JWT_SECRET is too short ($($jwtSecret.Length) chars, recommend 64+)" -ForegroundColor Yellow
}

Write-Host "✅ Environment validated" -ForegroundColor Green
```

---

## Step 6: Database Connection Check

```powershell
Write-Host "`n🗄️  Checking database connection..." -ForegroundColor Cyan

# Quick connection test (Node.js one-liner)
$dbCheck = node -e "
const mongoose = require('mongoose');
require('dotenv').config({ path: './.env' });
mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 })
  .then(() => { console.log('OK'); mongoose.connection.close(); })
  .catch(err => { console.error('FAIL:', err.message); process.exit(1); });
"

if ($LASTEXITCODE -ne 0) {
    Write-Host "❌ Database connection failed!" -ForegroundColor Red
    Write-Host "Check MONGO_URI in .env and ensure database is accessible" -ForegroundColor Yellow
    exit 1
}

Write-Host "✅ Database connection successful" -ForegroundColor Green
```

---

## Step 7: Deploy (Start Server)

```powershell
Write-Host "`n🚀 Starting production server..." -ForegroundColor Cyan

# Stop any existing server on PORT (if running)
$port = Select-String -Path ".env" -Pattern "^PORT=(.+)$" | ForEach-Object { $_.Matches.Groups[1].Value }
if (-not $port) { $port = "5000" }

$existingProcess = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue
if ($existingProcess) {
    Write-Host "⚠️  Port $port already in use. Stopping existing process..." -ForegroundColor Yellow
    # Find and stop the process (use with caution)
    $processId = (Get-NetTCPConnection -LocalPort $port).OwningProcess
    Stop-Process -Id $processId -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
}

# Start server in background
Write-Host "Starting server on port $port..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd server; npm start" -WindowStyle Minimized

# Wait for server to start
Write-Host "Waiting for server to start..."
Start-Sleep -Seconds 5
```

---

## Step 8: Health Check

```powershell
Write-Host "`n💓 Running health check..." -ForegroundColor Cyan

$healthUrl = "http://localhost:$port/api/health"
$maxRetries = 5
$retryDelay = 2

for ($i = 1; $i -le $maxRetries; $i++) {
    try {
        $response = Invoke-WebRequest -Uri $healthUrl -Method GET -UseBasicParsing -TimeoutSec 5
        if ($response.StatusCode -eq 200) {
            $body = $response.Content | ConvertFrom-Json
            Write-Host "✅ Health check passed" -ForegroundColor Green
            Write-Host "  Status: $($body.status)"
            Write-Host "  Timestamp: $($body.timestamp)"
            break
        }
    } catch {
        Write-Host "⏳ Attempt $i/$maxRetries failed, retrying..." -ForegroundColor Yellow
        Start-Sleep -Seconds $retryDelay
    }
    
    if ($i -eq $maxRetries) {
        Write-Host "❌ Health check failed after $maxRetries attempts" -ForegroundColor Red
        Write-Host "Server may not have started correctly. Check server logs." -ForegroundColor Yellow
        exit 1
    }
}
```

**Expected response:**
```json
{
  "status": "ok",
  "timestamp": "2024-12-24T12:34:56.789Z"
}
```

---

## Step 9: Post-Deployment Verification

```powershell
Write-Host "`n✅ Deployment complete!" -ForegroundColor Green
Write-Host ""
Write-Host "📝 Post-deployment checklist:" -ForegroundColor Cyan
Write-Host "  1. Test login flow (user, admin, super_admin)"
Write-Host "  2. Verify guest mode tour works"
Write-Host "  3. Test workout/meal logging"
Write-Host "  4. Check AI assistant voice input"
Write-Host "  5. Verify analytics charts load"
Write-Host "  6. Test on mobile device (real phone, not DevTools)"
Write-Host ""
Write-Host "🌐 Application URLs:" -ForegroundColor Cyan
Write-Host "  Local: http://localhost:$port"
Write-Host "  Health: http://localhost:$port/api/health"
Write-Host ""
Write-Host "📊 Monitoring:" -ForegroundColor Cyan
Write-Host "  - Check server logs for errors"
Write-Host "  - Monitor MongoDB Atlas dashboard"
Write-Host "  - Watch for Resend email delivery failures"
Write-Host ""
```

---

## Rollback Plan (If Deployment Fails)

### Option 1: Quick Rollback (Previous Git Commit)
```powershell
# Stop current server
Get-NetTCPConnection -LocalPort $port | ForEach-Object {
    Stop-Process -Id $_.OwningProcess -Force
}

# Revert to previous commit
git log --oneline -5  # Show recent commits
git checkout <previous-commit-hash>

# Rebuild and restart
npm run build
cd server
npm start
```

### Option 2: Emergency Stop
```powershell
# Stop server immediately
Get-NetTCPConnection -LocalPort $port | ForEach-Object {
    Stop-Process -Id $_.OwningProcess -Force
}

# Investigate logs
Get-Content server/logs/error.log -Tail 50
```

### Option 3: Restore from Backup
```powershell
# If database corrupted, restore from MongoDB Atlas backup
# 1. Go to MongoDB Atlas dashboard
# 2. Select "Backup" tab
# 3. Choose latest snapshot before deployment
# 4. Restore to cluster
```

---

## Troubleshooting Common Issues

### "Build failed: TypeScript errors"
**Cause:** TypeScript compilation errors  
**Fix:**
```powershell
cd client
npm run build  # See detailed errors
# Fix TypeScript errors in code
```

### "Port already in use"
**Cause:** Previous server instance still running  
**Fix:**
```powershell
# Find process using port
Get-NetTCPConnection -LocalPort $port | Select OwningProcess
# Kill process
Stop-Process -Id <process-id> -Force
```

### "Database connection timeout"
**Cause:** MONGO_URI incorrect or database unreachable  
**Fix:**
- Verify MONGO_URI in .env
- Check MongoDB Atlas: Cluster running? Network access configured?
- Test connection manually: `mongosh <MONGO_URI>`

### "Health check failed"
**Cause:** Server crashed on startup  
**Fix:**
```powershell
# Check server logs
cd server
npm start  # Run in foreground to see errors
# Common causes:
#   - Missing env vars
#   - Database connection failure
#   - Port already in use
```

### "Client bundle too large"
**Cause:** Too many dependencies or unoptimized images  
**Fix:**
```bash
# Analyze bundle
cd client
npm run build -- --sourcemap
npx vite-bundle-visualizer

# Common fixes:
#   - Lazy load heavy pages
#   - Optimize images (WebP, compression)
#   - Remove unused dependencies
```

---

## Deployment Checklist (Print This)

```
Pre-Flight:
[ ] Git status clean (or deployment changes only)
[ ] On main/master branch
[ ] All changes committed and pushed
[ ] Package versions consistent

Testing:
[ ] Client tests pass (or --skip-tests documented)
[ ] Manual smoke test completed

Build:
[ ] Client builds without errors
[ ] TypeScript compilation succeeds
[ ] No critical warnings

Verification:
[ ] All env vars present in .env
[ ] NODE_ENV=production
[ ] JWT_SECRET length >= 32 chars
[ ] Database connection successful

Deployment:
[ ] Previous server stopped (if running)
[ ] New server started successfully
[ ] Health check passes (3/3 attempts)

Post-Deployment:
[ ] Login flow works (all roles)
[ ] Guest mode + tour functional
[ ] Workout/meal logging works
[ ] AI assistant voice input works
[ ] Analytics charts load
[ ] Mobile device tested

Monitoring (First Hour):
[ ] Server logs checked (no errors)
[ ] MongoDB Atlas dashboard (no spikes)
[ ] Resend email dashboard (deliveries working)
[ ] User reports checked (no complaints)
```

---

## Monitoring & Maintenance

**Daily:**
- Check MongoDB Atlas dashboard (storage, connections)
- Review Resend email delivery rate
- Scan server logs for errors

**Weekly:**
- Review Groq API usage (stay within budget)
- Check disk space on server
- Review user feedback for bugs

**Monthly:**
- Rotate credentials (see `CREDENTIAL_ROTATION_GUIDE.md`)
- Review and update dependencies (`npm outdated`)
- Backup database (MongoDB Atlas auto-backup, verify)

---

## References

- Main docs: `CLAUDE.md` (project overview)
- Security: `CREDENTIAL_ROTATION_GUIDE.md`
- Architecture: `docs/adr/` (decision records)
- Build config: `client/vite.config.ts`
