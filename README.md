# FitForge

A comprehensive fitness tracking platform with AI-powered assistance, workout logging, nutrition tracking, body mapping, and analytics.

![Project Status](https://img.shields.io/badge/status-active-success)
![License](https://img.shields.io/badge/license-MIT-blue)

## 🚀 Quick Start

### Prerequisites
- **Node.js** 18+ and npm 9+
- **MongoDB** (local install or [Atlas](https://www.mongodb.com/cloud/atlas) account)
- **API Keys:**
  - [Groq](https://groq.com) - AI voice transcription
  - [Resend](https://resend.com) - Email delivery (OTP verification)

### Installation

```bash
# Clone repository
git clone <repository-url>
cd ProjectX

# Install dependencies
npm install
npm install --prefix server
npm install --prefix client

# Configure environment
cp .env.example .env  # Create .env from template
# Edit .env with your API keys and database URI
```

### Environment Setup

Create `.env` in project root:

```env
# Database
MONGO_URI=mongodb://localhost:27017/fitforge

# Auth
JWT_SECRET=your-secret-key-minimum-64-chars
SUPER_ADMIN_EMAIL=admin@example.com
SUPER_ADMIN_PASSWORD=strongpassword123
SUPER_ADMIN_USERNAME=superadmin

# Email (OTP verification)
RESEND_API_KEY=re_xxxxxxxxxxxx

# AI Assistant
GROQ_API_KEY=gsk_xxxxxxxxxxxx

# Server
PORT=5000
NODE_ENV=development
ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3000

# Branding
APP_NAME=FitForge
```

### Run Development Servers

```bash
# Terminal 1: Backend (Express)
cd server
npm start
# Server runs on http://localhost:5000

# Terminal 2: Frontend (Vite + React)
cd client
npm run dev
# Frontend runs on http://localhost:5173
```

### Production Build

```bash
# Build client and start production server
npm run build
npm start

# App serves at http://localhost:5000
```

---

## 📚 Documentation

### For Developers
- **[CLAUDE.md](CLAUDE.md)** - AI-first quick reference (start here!)
- **[Codebase Walkthrough](codebase_walkthrough.md)** - Detailed architecture and component flows
- **[ADRs](docs/adr/)** - Architecture Decision Records (why we chose X over Y)

### For Operations
- **[Credential Rotation Guide](CREDENTIAL_ROTATION_GUIDE.md)** - Security maintenance
- **[Deploy Skill](.claude/skills/deploy-fitforge/SKILL.md)** - Production deployment guide

### Planning & Analysis
- **[Guest Mode Plan](GUEST_MODE_IMPLEMENTATION_PLAN.md)** - Try-before-signup feature
- **[Mobile-First Changes](MOBILE_FIRST_CHANGES.md)** - Responsive design notes
- **[Architecture Audit](docs/ARCHITECTURE_AUDIT_REPORT.md)** - System analysis

### Visual Exploration
- **[Knowledge Graph](graphify-out/graph.html)** - Interactive visualization (open in browser)

---

## 🏗️ Architecture

### Tech Stack
- **Frontend:** React 19 + TypeScript + Vite
- **Backend:** Express 5 + Node.js
- **Database:** MongoDB + Mongoose
- **Auth:** JWT tokens + OTP email verification
- **AI:** Groq (voice transcription)
- **Email:** Resend (transactional)

### Project Structure
```
ProjectX/
├── client/                 # React frontend
│   ├── src/
│   │   ├── components/     # Reusable UI components
│   │   ├── pages/          # Route-level pages
│   │   ├── layouts/        # Layout wrappers
│   │   ├── context/        # React Context (AuthContext)
│   │   ├── api/            # API client config
│   │   └── tour/           # Guest mode + product tour
│   ├── vite.config.ts      # Vite bundler config
│   └── package.json
├── server/                 # Express backend
│   ├── routes/             # API route handlers
│   ├── models/             # Mongoose schemas
│   ├── middleware/         # Auth, error handling
│   ├── config/             # Database connection
│   ├── seed/               # Database seeders
│   └── server.js           # Entry point
├── docs/                   # Documentation
│   └── adr/                # Architecture Decision Records
├── .env                    # Environment variables (not in git)
├── CLAUDE.md               # AI assistant guide
└── package.json            # Monorepo scripts
```

### Key Features
- **3-Tier Role System:** User → Admin → SuperAdmin
- **Mobile-First Design:** Optimized for phones (320px+)
- **Guest Mode:** Try before signup with interactive tour
- **Voice Logging:** AI-powered workout/meal transcription
- **Analytics:** Charts, trends, body mapping
- **Security:** JWT auth, bcrypt passwords, rate limiting

---

## 🧪 Testing

```bash
# Client tests (Vitest)
cd client
npm test

# Server tests (not yet implemented)
cd server
npm test
```

---

## 🚢 Deployment

### Using Claude Code Skill

```bash
/deploy                    # Full deployment with checks
/deploy --skip-tests       # Skip tests (use cautiously)
/deploy --dry-run          # Preview deployment
```

See [Deploy Skill](.claude/skills/deploy-fitforge/SKILL.md) for full details.

### Manual Deployment

```bash
# 1. Build client
cd client
npm run build
cd ..

# 2. Set environment
export NODE_ENV=production  # or edit .env

# 3. Start server
cd server
npm start
```

### Android App (Capacitor)

The same `client/` source is packaged as an Android app with [Capacitor 9](https://capacitorjs.com). The native project lives in `client/android/` (committed); the web build is copied into it by `cap sync`.

**Prerequisites:** Node 24+, **JDK 21** (Capacitor 9 compiles at Java 21), Android SDK Platform 37 (Android Studio, or command-line tools with `ANDROID_HOME` set).

```powershell
cd client
npm run build:android        # tsc + vite build --mode android (.env.android) + cap sync android
cd android
.\gradlew.bat assembleDebug  # -> app\build\outputs\apk\debug\app-debug.apk
adb install -r app\build\outputs\apk\debug\app-debug.apk   # or copy the APK to the phone and tap it
```

- **API URL:** the app runs from `https://localhost` inside the WebView, so it calls the absolute `VITE_API_URL` in `client/.env.android`. The server always allows the `https://localhost` origin in CORS (`server/server.js`), so the backend must be deployed with that change.
- **Release APK / AAB:** create a keystore (`keytool -genkeypair -v -keystore fitforge-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload`), then add `client/android/keystore.properties` (git-ignored) with `storeFile`, `storePassword`, `keyAlias`, `keyPassword`, and run `.\gradlew.bat assembleRelease` or `bundleRelease`. Back up the keystore: updates must be signed with the same key.
- **Icons / splash:** regenerate from `client/assets/logo.png` with `npm run android:assets`.
- **Platform code:** Android-only behaviour (back button, system bar style, splash) is isolated in `client/src/platform/native.ts` and is a no-op in browsers.
- **Versioning:** bump `versionCode` / `versionName` in `client/android/app/build.gradle` for every release.
- **APK Distribution:** See [APK_DEPLOYMENT_GUIDE.md](APK_DEPLOYMENT_GUIDE.md) for the complete release process including in-app update notifications.

#### APK Download Feature

FitForge includes an integrated APK download system with Android-style update notifications:

- **Web users**: See "Get Android App" link in sidebar to download the latest APK
- **Mobile app users**: Automatic update checks on launch, with banner notifications for new versions
- **Manual update check**: Native app users can tap "Check for Updates" in sidebar menu
- **Smart dismissal**: Update banners can be dismissed for 7 days

**Quick Release Process:**
```bash
# 1. Update version in 3 places (keep in sync):
#    - client/src/config/version.ts
#    - client/android/app/build.gradle
#    - server/routes/version.js

# 2. Build release APK
cd client/android
.\gradlew.bat assembleRelease

# 3. Copy to server downloads folder
cd ../..
.\scripts\copy-apk.ps1  # Windows
# or ./scripts/copy-apk.sh on macOS/Linux

# 4. Update apkSize in server/routes/version.js
# 5. Test and deploy
```

See **[APK_DEPLOYMENT_GUIDE.md](APK_DEPLOYMENT_GUIDE.md)** for detailed instructions.

---

## 📊 Database Seeding

### Automatic (Development)
Server auto-seeds on startup when `NODE_ENV !== 'production'`:
- SuperAdmin user (from env vars)
- Sample exercises
- Sample foods

### Manual Seeding
```bash
cd server
node seed/seedData.js       # Seed exercises and foods
node seed/seedSuperAdmin.js # Create SuperAdmin
```

---

## 🔒 Security

- **Passwords:** bcrypt hashed (10 salt rounds)
- **JWTs:** 7-day expiry, cryptographically signed
- **OTP:** 5-minute expiry, single-use
- **Rate Limiting:** Applied to auth endpoints
- **CORS:** Configurable allowed origins
- **HTTPS:** Required in production

**Important:** Never commit `.env` file. Rotate secrets quarterly (see [Credential Rotation Guide](CREDENTIAL_ROTATION_GUIDE.md)).

---

## 🤝 Contributing

### Code Style
- **TypeScript:** Strict mode, no `any` types
- **React:** Functional components, hooks only
- **Formatting:** Prettier (auto-format on save)
- **Linting:** ESLint (run `npm run lint`)

### Git Workflow
1. Create feature branch: `git checkout -b feature/my-feature`
2. Make changes, commit often
3. Run tests: `cd client && npm test`
4. Push and create Pull Request
5. Wait for review and merge

### Before Committing
- [ ] Tests pass (`npm test`)
- [ ] No TypeScript errors (`npm run build`)
- [ ] No console warnings in browser
- [ ] Tested on mobile viewport (320px min)

---

## 🐛 Troubleshooting

### "Cannot connect to database"
- Verify `MONGO_URI` in `.env`
- Check MongoDB is running: `mongosh <MONGO_URI>`
- MongoDB Atlas: Check network access whitelist

### "JWT token invalid"
- Token expired (7-day default)
- Clear localStorage: `localStorage.removeItem('token')`
- Re-login

### "OTP emails not sending"
- Check `RESEND_API_KEY` is valid
- Verify sending domain in Resend dashboard
- Check server logs for Resend API errors

### "CORS policy errors"
- Add frontend URL to `ALLOWED_ORIGINS` in `.env`
- Format: `http://localhost:5173,https://yourapp.com`

### "Build failed: TypeScript errors"
- Run `cd client && npm run build` to see errors
- Fix TypeScript issues before building

---

## 📈 Performance

### Client Bundle Size
- **Target:** <500KB initial load
- **Current:** ~312KB (gzipped: ~98KB)
- Check: `cd client && npm run build`

### Database Indexes
Indexed fields for performance:
- `User.email` (unique)
- `WorkoutSession.user` + `createdAt`
- `MealEntry.user` + `createdAt`
- `WeightEntry.user` + `date`

### Caching
- JWT validation: 0.1ms (no DB query)
- Static assets: Browser cache (1 year)
- API responses: No server-side cache (yet)

---

## 🛣️ Roadmap

### MVP ✅ (Complete)
- [x] User authentication (JWT + OTP)
- [x] Workout logging
- [x] Nutrition tracking
- [x] Weight tracking
- [x] AI voice assistant
- [x] Guest mode + product tour
- [x] Mobile-first responsive design

### Next Features
- [ ] Social login (OAuth - Google, Facebook)
- [ ] Workout templates and programs
- [ ] Progress photos
- [ ] Meal planning
- [ ] Social features (share workouts)
- [ ] Mobile app (React Native)

---

## 📄 License

MIT License - See [LICENSE](LICENSE) file for details

---

## 🙏 Acknowledgments

- **OpenAI Whisper** - Voice transcription model (via Groq)
- **MongoDB Atlas** - Database hosting
- **Vite** - Lightning-fast bundler
- **React** - UI framework
- **Express** - Backend framework

---

## 📞 Support

- **Issues:** [GitHub Issues](https://github.com/yourusername/fitforge/issues)
- **Documentation:** See `CLAUDE.md` and `docs/` folder
- **Email:** support@fitforge.com (if applicable)

---

**Last Updated:** December 2024  
**Version:** 1.0.0  
**Contributors:** See git history
