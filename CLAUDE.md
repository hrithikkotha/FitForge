# FitForge - AI Development Guide

## Project Overview
Full-stack fitness tracking platform with AI assistant, meal planning, workout tracking, body mapping, analytics, and guest mode with interactive product tour.

**Stack:** React 19 + TypeScript + Vite (client) | Express 5 + MongoDB (server)  
**Deployment:** Monorepo with separate client/server packages  
**Primary Users:** Fitness enthusiasts, gym members, personal trainers

---

## Quick Navigation

### Entry Points
- **Client:** `client/src/main.tsx` → `App.tsx` (router + auth guards)
- **Server:** `server/server.js` → routes in `server/routes/`
- **Auth Flow:** `server/routes/auth.js` → JWT tokens + OTP email verification
- **API Client:** `client/src/api/axios.ts` (preconfigured Axios instance)

### Key Models (MongoDB via Mongoose)
```
server/models/
├── User.js           # Users, admins, super admins (role field)
├── WorkoutSession.js # Exercise sessions with sets/reps
├── MealEntry.js      # Logged meals with nutrition
├── WeightEntry.js    # Daily weight tracking
├── Exercise.js       # Exercise library (superadmin managed)
├── FoodItem.js       # Food database (superadmin managed)
├── Otp.js            # Email verification codes (5min TTL)
└── PlatformSettings.js # Global config (not currently used)
```

### API Routes Pattern
All routes follow `/api/<resource>` structure:
- `/api/auth` - Register, login, OTP verify, password reset, guest mode
- `/api/workouts` - CRUD workout sessions
- `/api/meals` - CRUD meal entries
- `/api/weight` - Weight tracking timeline
- `/api/analytics` - User stats, charts, trends
- `/api/exercises` - Exercise library (superadmin CRUD)
- `/api/foods` - Food database (superadmin CRUD)
- `/api/voice` - Groq AI voice transcription (workout/meal logging)
- `/api/admin` - Admin panel routes (user management)
- `/api/super-admin` - Platform-wide admin operations

---

## Architecture Principles

### 1. **Role-Based Access Control (3 Tiers)**
```typescript
type UserRole = 'user' | 'admin' | 'super_admin';
```

**User** (`/dashboard`, `/workouts`, `/nutrition`, etc.)
- Personal fitness tracking
- AI assistant for guidance
- Mobile-first bottom navigation

**Admin** (`/admin/dashboard`, `/admin/members`)
- Manage users under their organization
- View member analytics
- Cannot modify exercises/foods database

**SuperAdmin** (`/super-admin/overview`, `/super-admin/exercises`)
- Platform-wide control
- Manage admins and all users
- Edit exercise/food libraries
- Seeded on first startup via `SUPER_ADMIN_*` env vars

**Route Guards:**
- `ProtectedLayout` → Regular users only
- `AdminGuard` → Admins only (in `App.tsx`)
- `SuperAdminGuard` → SuperAdmins only

### 2. **Mobile-First Design**
- **Base:** 320px viewport (smallest phones)
- **Breakpoints:** 768px (tablet), 1024px (desktop)
- **Bottom Navigation:** Thumb-zone optimized (48px+ touch targets, 75-125px from bottom)
- **CSS:** Vanilla CSS with custom properties (`--text-primary`, `--bg-primary`, etc.)
- **Theme:** Deep Space Midnight + Amber Gold accents (dark by default, light theme toggle)

### 3. **Authentication & Security**
- **JWT Tokens:** 7-day expiry, stored in localStorage (`AuthContext`)
- **OTP Verification:** Required for new registrations (5-minute expiry)
- **Password Reset:** Secure token-based flow with email
- **Guest Mode:** Temporary accounts with pre-seeded demo data (expires on logout)
- **Rate Limiting:** Applied to auth routes via `express-rate-limit`
- **CORS:** Configurable via `ALLOWED_ORIGINS` env var (comma-separated)

**Security Notes:**
- All protected routes require `auth` middleware (`server/middleware/auth.js`)
- Passwords hashed via bcryptjs (salt rounds: 10)
- JWTs signed with `JWT_SECRET` from env
- Never commit `.env` file (contains secrets)

### 4. **Guest Mode & Product Tour**
- **Purpose:** Try-before-you-signup experience with interactive tutorial
- **Implementation:** Lazy-loaded `GuestExperience` component (saves bundle size)
- **Tour Flow:** Sequential steps with pulsing indicators, auto-advances on interaction
- **Mobile-Optimized:** Repositions tooltips for phone screens, ensures thumb-zone comfort
- **Demo Data:** Pre-populated workouts, meals, weight entries (reset on "Start Fresh")
- **Expiry:** Guest accounts clear on logout, no persistent storage

**Tour Architecture:**
```typescript
// client/src/tour/GuestExperience.tsx
<GuestBanner /> // Top banner with "Try Guest Mode" CTA
<GuidedTour />  // Step-by-step tutorial with pulsing indicators
<ResetButton /> // "Start Fresh" - reseeds demo data
```

### 5. **AI Assistant Integration**
- **Provider:** Groq SDK (`groq-sdk` npm package)
- **Voice Input:** Browser Speech Recognition API → Groq transcription
- **Endpoints:** `/api/voice/transcribe-workout`, `/api/voice/transcribe-meal`
- **Model:** Uses Groq's fastest available model (check `server/routes/voice.js`)
- **Fallback:** Text input always available if voice fails

---

## Development Norms

### Code Style
1. **TypeScript:** Strict mode enabled, no `any` types (use `unknown` + type guards)
2. **React:** Functional components only, hooks for state/effects
3. **State Management:** React Context API (`AuthContext`) - no Redux/Zustand
4. **Error Handling:** All server routes wrapped in try-catch, return consistent JSON:
   ```javascript
   res.status(200).json({ success: true, data: {...} });
   res.status(400).json({ success: false, message: "Error description" });
   ```
5. **Database Queries:** Always use Mongoose methods, avoid raw MongoDB queries
6. **Async/Await:** Prefer over `.then()` chains

### File Organization
```
client/src/
├── components/     # Reusable UI components (Sidebar, BottomNav, etc.)
├── pages/          # Route-level pages (DashboardPage, WorkoutsPage, etc.)
├── layouts/        # Layout wrappers (AdminLayout, SuperAdminLayout)
├── context/        # React Context providers (AuthContext)
├── api/            # API client config (axios.ts)
├── tour/           # Guest mode + product tour (lazy-loaded)
├── App.tsx         # Router + route guards
└── main.tsx        # React entry point

server/
├── routes/         # Express route handlers
├── models/         # Mongoose schemas
├── middleware/     # Auth, error handling, rate limiting
├── config/         # Database connection
├── seed/           # Database seeders (dev + superadmin)
└── server.js       # Express app entry
```

### Common Patterns

**Adding a New Feature:**
1. Backend: Define model in `server/models/`, create routes in `server/routes/`
2. Register route in `server/server.js` (`app.use('/api/resource', require('./routes/resource'))`)
3. Frontend: Create page in `client/src/pages/`, add route in `App.tsx`
4. API calls: Use axios instance from `client/src/api/axios.ts`
5. Protected: Add auth middleware if route requires authentication

**Database Indexing:**
- Always index fields used in queries (e.g., `user`, `createdAt`)
- Use compound indexes for multi-field queries
- Check `server/models/*.js` for existing index patterns

**Performance:**
- Lazy load heavy pages (`React.lazy()`)
- Use `React.memo()` for expensive re-renders
- Virtualize long lists (not currently implemented)
- Paginate API responses for large datasets

---

## Environment Variables

Required `.env` at project root (never commit this file):

```env
# Database
MONGO_URI=mongodb://localhost:27017/fitforge  # or MongoDB Atlas connection string

# Auth
JWT_SECRET=your-secret-key-here-use-crypto-random-bytes  # 64+ chars recommended
SUPER_ADMIN_EMAIL=admin@example.com
SUPER_ADMIN_PASSWORD=strongpassword123
SUPER_ADMIN_USERNAME=superadmin

# Email (for OTP verification)
RESEND_API_KEY=re_xxxxxxxxxxxx  # Get from resend.com

# AI Assistant
GROQ_API_KEY=gsk_xxxxxxxxxxxx  # Get from groq.com

# Server
PORT=5000
NODE_ENV=development  # or 'production'
ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3000  # Comma-separated CORS origins

# App Branding
APP_NAME=FitForge
```

**Setup:**
1. Copy `.env.example` (if exists) or create `.env` manually
2. Get API keys: [Resend](https://resend.com) for email, [Groq](https://groq.com) for AI
3. MongoDB: Local install or [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) free tier

---

## Running the App

### Development
```bash
# Install dependencies
npm install          # Root (deployment scripts)
npm install --prefix server
npm install --prefix client

# Start development servers (run in separate terminals)
cd server && npm start          # Backend on :5000
cd client && npm run dev        # Frontend on :5173 (Vite HMR)
```

### Production Build
```bash
npm run build        # Builds client, installs all deps
npm start            # Runs server, serves client/dist at :5000
```

### Android App (Capacitor 9)
```bash
cd client && npm run build:android   # vite build --mode android + cap sync
cd android && ./gradlew assembleDebug  # needs JDK 21 + Android SDK 37
```
- Native project: `client/android/` (committed; keystore files git-ignored)
- Absolute API URL for the app: `client/.env.android` (`VITE_API_URL`); server CORS always allows `https://localhost`
- Platform-specific code goes in `client/src/platform/native.ts` (guard with `isNative`); never sprinkle `Capacitor` checks through pages
- See README "Android App" for release signing

### Testing
```bash
cd client && npm test            # Vitest unit tests
# Server tests: Not yet implemented (TODO)
```

### Database Seeding
- **Auto-seed:** Runs in development mode on server start
- **SuperAdmin:** Always created if none exists (from `SUPER_ADMIN_*` env vars)
- **Demo Data:** Exercises, foods pre-populated via `server/seed/seedData.js`
- **Disable:** Set `NODE_ENV=production` and omit `SEED_DB=true`

---

## Recent Changes & Current State

### Latest Features (Dec 2024)
- ✅ Guest mode with interactive product tour (mobile-optimized)
- ✅ Tour phone rework: tooltip repositioning, pulsing indicators, thumb-zone comfort
- ✅ Secure password reset flow with email tokens
- ✅ Weight tracking with analytics charts
- ✅ Profile goals persistence (now saved correctly)

### Known Issues & TODOs
- `client/src/components/BodySVG.tsx:3` - TODO: Replace with new FrontBodySvg when user provides it
- Server tests not implemented (only client has Vitest setup)
- No pagination on analytics endpoints (could be slow with large datasets)
- OTP email delivery depends on Resend API (no fallback provider)

### Architecture Decisions (see `docs/adr/` for full context)
- **MongoDB over PostgreSQL:** Flexible schema for evolving fitness data models
- **JWT over sessions:** Stateless auth, easier horizontal scaling
- **Mobile-first:** 80% of fitness app usage is on phones
- **Groq over OpenAI:** 10x faster transcription, better cost/performance
- **Monorepo:** Simpler deployment, shared types (future: shared validation schemas)

---

## Common Troubleshooting

### "Cannot read property 'role' of null"
- JWT token expired (7-day default) or invalid
- User logged out but frontend still has stale token
- **Fix:** Clear localStorage, re-login

### OTP emails not sending
- Check `RESEND_API_KEY` is valid
- Verify sending domain configured in Resend dashboard
- Check server logs for Resend API errors
- OTP expires after 5 minutes (check timing)

### "CORS policy" errors
- `ALLOWED_ORIGINS` env var doesn't include your frontend URL
- **Dev:** Should have `http://localhost:5173`
- **Prod:** Add your deployed frontend domain

### Guest mode not showing tour
- Tour is lazy-loaded, check browser console for load errors
- `isGuest` flag might be false (check `AuthContext`)
- Tour steps might be completed (localStorage persists state)

### Bottom nav overlaps content on some phones
- Check viewport height calculations in `mobile-first.css`
- Ensure page content has `padding-bottom: 80px` for nav clearance
- Test on actual device, not just browser DevTools

---

## Documentation Map

**You are here:** `CLAUDE.md` - Quick AI reference  
**Deep dive:** `codebase_walkthrough.md` - Full architecture diagrams, component flows  
**Decisions:** `docs/adr/` - Architecture Decision Records (why we chose X over Y)  
**Audits:** `docs/ARCHITECTURE_AUDIT_REPORT.md`, `docs/CODEBASE_AUDIT_REPORT.md`  
**Planning:** `GUEST_MODE_IMPLEMENTATION_PLAN.md`, `MOBILE_FIRST_CHANGES.md`  
**Security:** `CREDENTIAL_ROTATION_GUIDE.md` - How to rotate secrets safely  
**Graph:** `graphify-out/graph.html` - Interactive knowledge graph (open in browser)

---

## Working with AI Assistants (Meta-Guidance)

**When implementing new features:**
1. Check existing patterns in similar files first
2. Reuse UI components from `client/src/components/`
3. Follow error handling patterns in existing routes
4. Test on mobile viewport (320px min-width)
5. Update this CLAUDE.md if you change core architecture

**When fixing bugs:**
1. Check git blame for context on why code exists
2. Review related ADRs in `docs/adr/` for decision rationale
3. Test auth flows in all three roles (user/admin/superadmin)
4. Verify mobile responsiveness after fixes

**When refactoring:**
1. Run client tests: `cd client && npm test`
2. Check no breaking changes to API contracts
3. Update type definitions if changing data models
4. Preserve existing security patterns (auth checks, input validation)

---

## Support & Contact

**Issues:** Check `docs/` folder for audit reports and known issues  
**Questions:** Review `codebase_walkthrough.md` for detailed flows  
**Changes:** See git history with `git log --oneline --graph --all`  
**Graph Exploration:** Open `graphify-out/graph.html` to visualize connections

This project is actively developed. Last major update: December 2024 (Guest Mode + Tour).
