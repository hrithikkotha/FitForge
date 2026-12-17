# FitForge — Guest Mode / Interactive Product Tour: Implementation Plan

> **Status:** Phase 1 deliverable (analysis + plan). **No application code has been changed.**
> **Branch:** `develop` (pulled, up to date with `origin/develop` at `4fceb6b`).
> **Author's verification method:** full read of the client app shell, auth, API layer, all member-facing pages and shared components, and all server models and member-facing routes. Admin/super-admin code was surveyed at route level only (out of scope for the guest experience).

Legend used throughout:

- **[Verified]**: confirmed by reading source (file paths/line numbers given).
- **[Inferred]**: a reasonable conclusion from the code that I could not exercise at runtime.
- **[Proposed]**: new work recommended by this plan.

---

## 1. Executive Summary

### Objective
Let a visitor who has no account try FitForge's real member experience (logging meals, building workouts, watching the dashboard, body map, statistics and weight tracker react) through a guided, interactive walkthrough launched from the login page. They should leave understanding the product and be nudged to sign up.

### Proposed experience
- A prominent **"Take a product tour"** button (with a secondary "Explore on my own" link) on the existing `AuthPage`.
- The guest lands in **the real application shell and the real pages** (`/dashboard`, `/nutrition`, `/workouts`, …) populated with a believable 30-day history for a fictional member, "Alex".
- A **spotlight + contextual card** tour (Next / Back / Skip section / Exit, "Section 3 of 10" progress) walks through **10 sections and about 35 micro-steps**. The guest does the real interactions: opening the real *Log Meal* modal, searching foods, saving, creating a *Push Day* workout, adding sets. A **"Do it for me"** button on every action step can perform the interaction for them. The resulting UI changes are real: the calorie ring moves, the meal score changes, the body-map chest region changes colour band, a new bench-press PR appears in Statistics.
- After finishing or skipping, the guest stays in a **free-exploration sandbox** with a slim "Demo mode — nothing is saved" banner offering *Create account*, *Restart tour* and *Exit*.

### Recommended architecture (one sentence)
A **client-side sandbox**: when a guest session is active, the shared axios instance routes every request to an **in-memory demo backend** (`client/src/demo/`). It implements the same endpoints, query semantics and response shapes as the Express API, including a faithful port of the analytics calculations. A **custom, dependency-free tour engine** (`client/src/tour/`) drives the existing pages through `data-tour` attributes.

Why this approach:
- **Zero server changes.** The JWT `protect` middleware and every server route stay exactly as they are; no public write endpoint is created.
- **Guest activity is isolated by construction.** Guest mode sends no network requests, so guests cannot read or modify real data.
- **Existing pages are reused almost untouched.** They only gain `data-tour` attributes and a few small `isGuest` branches.
- **Reset is instant.** The demo store is regenerated.
- **Refresh works.** The store snapshot and tour position live in `sessionStorage`.

---

## 2. Existing Application Architecture

### 2.1 Technology stack [Verified]

| Layer | Technology | Source |
|---|---|---|
| Frontend | React 19.2, TypeScript ~5.9, Vite 7, react-router-dom 7, axios 1.x, recharts 3, lucide-react, react-markdown | `client/package.json` |
| Backend | Node + Express 5 (CommonJS), mongoose 9, jsonwebtoken, bcryptjs, express-rate-limit, multer, groq-sdk, nodemailer (+ `RESEND_API_KEY` in env) | `server/package.json`, `.env` key names |
| Database | MongoDB via `MONGO_URI` | `server/config/db.js` |
| AI | Groq: `whisper-large-v3-turbo` (speech-to-text) and `openai/gpt-oss-120b` (chat, JSON mode) | `server/routes/voice.js:377-433, 509-580` |
| Deployment | Root `package.json` builds the client; Express serves `client/dist` when `NODE_ENV=production` | `package.json`, `server/server.js:44-50` |
| Tests | **None.** No test runner in client or server (`server` `test` script is the npm placeholder). | `client/package.json`, `server/package.json` |
| Lint/TS baseline | `npx tsc --noEmit -p tsconfig.app.json` passes with **0 errors**. `npx eslint .` reports **140 pre-existing problems** (131 errors, 9 warnings; mostly `no-explicit-any`). | Run on 2026-12-17 |

### 2.2 Project structure (important modules) [Verified]

```
client/src/
  main.tsx                 React root (StrictMode), loads index.css + styles/mobile-first.css
  App.tsx                  Router, guards (ProtectedLayout/AuthGuard/AdminGuard/SuperAdminGuard), member layout
  api/axios.ts             Shared axios instance: base URL, bearer token, force-logout interceptor
  context/AuthContext.tsx  Auth state (localStorage 'fitforge_user'), login/register/OTP/profile, 10s heartbeat
  pages/                   Dashboard, Workouts, Nutrition, WeightTracker, BodyMap, Statistics,
                           AIAssistant, Profile, Settings, Auth (+ admin/, superadmin/)
  components/              Sidebar, BottomNav, ExercisePicker, DatePicker, BodySVG (+Front/Back SVGs),
                           VoiceAssistant, Toast, PageLoader, ThemeToggle, ForceLogoutOverlay
  hooks/                   useToast, useTheme, useVoiceCommand, useVoiceActions
  utils/voiceCommandParser.ts
  layouts/                 AdminLayout, SuperAdminLayout
  index.css, styles/mobile-first.css
server/
  server.js                Express app, route mounting, seeding on startup (non-production)
  middleware/auth.js       protect (JWT → req.user, suspension checks, lastSeenAt), authorizeRoles
  models/                  User, WorkoutSession, Exercise, MealEntry, FoodItem, WeightEntry, Otp, PlatformSettings
  routes/                  auth, exercises, workouts, foods, meals, weight, analytics, voice, adminPanel, superAdmin
  utils/                   calorieCalculator, otp, mailer
  seed/                    seedData (exercises; foods array is EMPTY — see §11), seedSuperAdmin
```

### 2.3 Routing & navigation [Verified] (`client/src/App.tsx`)

| Path | Element | Guard |
|---|---|---|
| `/` | `AuthGuard` → `AuthPage` | Redirects a logged-in user to `getRoleHome(role)` |
| `/admin/register` | `AdminRegisterPage` | Public |
| `/dashboard`, `/workouts`, `/nutrition`, `/weight-tracker`, `/body-map`, `/stats`, `/ai-assistant`, `/profile`, `/settings` | inside `ProtectedLayout` | `!user` → `/`; `role !== 'user'` → role home |
| `/super-admin/*` | `SuperAdminGuard` → `SuperAdminLayout` | role `super_admin` |
| `/admin/dashboard`, `/admin/members`, `/admin/settings` | `AdminGuard` → `AdminLayout` | role `admin` |
| `*` | `Navigate to="/"` | |

`ProtectedLayout` (App.tsx:35-83) renders:
- a mobile header (hamburger, logo → `/dashboard`, `ThemeToggle`);
- a desktop theme toggle;
- the `Sidebar` drawer and overlay;
- `<main className="app-main"><Outlet/></main>`;
- a mobile `BottomNav` with Home/Workouts/Body Map/Nutrition/AI. The middle item is "hero"-styled.

`Sidebar.tsx` lists all nine member routes. Items also in `BottomNav` get `nav-link--bottom-dup`, which is hidden at ≤768px. The footer user chip opens a logout confirmation modal.

### 2.4 Authentication & authorization [Verified]

**Client** (`AuthContext.tsx`):
- The login response, including the JWT, is stored as JSON in `localStorage['fitforge_user']` and restored on mount. Guards are **client-side only**, based on `user.role`.
- **Heartbeat:** while `user` is set, the client calls `GET /auth/me` immediately and then every 10 s (lines 73-84).
- `logout()` clears state and localStorage. `updateProfile()` calls `PUT /auth/me` and merges the response. `setLocalUser()` patches the local copy.

**axios** (`api/axios.ts`):
- The request interceptor reads the token from `localStorage['fitforge_user']` and sets the `Authorization: Bearer` header.
- The response interceptor dispatches the `fitforge_force_logout` window event on:
  - a 403 whose message contains "not active" or "suspended";
  - a 401/403 whose message contains "not authorized", but only while `fitforge_user` exists.
- `ForceLogoutOverlay` shows a 5 s countdown, writes `fitforge_suspended_msg`, logs out, and returns to `/`.

**Server** (`middleware/auth.js`):
- `protect` verifies the JWT with `JWT_SECRET` (30-day expiry, `routes/auth.js:37`) and loads `req.user`.
- It rejects suspended users and members whose parent gym admin is suspended (403 `"Account is not active"`).
- It updates `lastSeenAt` at most once a minute.
- `authorizeRoles(...roles)` guards admin/super-admin routes. **Every member data route uses `protect`** and scopes queries by `req.user._id`.

**Sign-up modes** (`PlatformSettings.signupMode`):
- `otp`: initiate → emailed 6-digit code → verify → auto-approved.
- `manual`: direct create with status `pending`, or `active` if `autoApproveUsers`.
- Gym owners register at `/admin/register` (status `pending` until the super-admin approves).

### 2.5 State management [Verified]
- **No global data store or query cache.** Each page owns its state with `useState` and **refetches on mount** via `useEffect`. Cross-page consistency therefore comes from refetching after navigation, which is useful for the tour: navigating to the Dashboard after logging a meal shows fresh numbers.
- Global context: `AuthContext` only. The theme lives in `localStorage['theme']` (`useTheme`).
- Per-page persistence:
  - `WorkoutsPage` keeps a **write-behind cache** of set edits in a ref, mirrored to `localStorage['workout_cache_<userId>']`. It is flushed every 30 s, 1 s after mount, and on unmount (`WorkoutsPage.tsx:60-177`). A flush that hits a 404 drops the entry.
  - `AIAssistantPage` keeps chat history in `sessionStorage['fitforge_ai_chat_history']`. **The key is not user-scoped** and is not cleared on logout (`AIAssistantPage.tsx:32-51`).
- Toasts are local per page (`useToast` + `ToastContainer`). There is no global toast bus.

### 2.6 API communication & data flow [Verified]
- Base URL: `/api` in production, `http://localhost:3001/api` in development (`axios.ts:4`). `.env` sets `PORT=3001`.
- **All member-facing network access goes through the single `API` axios instance**: 30+ call sites in pages and hooks, plus `AuthContext`. There are no `fetch` calls. This single instance is the integration point guest mode relies on.

Member endpoints used by the client (method, path, caller):

| Endpoint | Caller(s) | Server behaviour (key points) |
|---|---|---|
| `GET /auth/me`, `PUT /auth/me` | AuthContext heartbeat; ProfilePage via `updateProfile` | PUT only persists `displayName`, `height`, `age`, `dailyCalorieGoal` (+ a non-existent `weight`). See §11 R-3. |
| `POST /auth/me/otp`, `/me/change-username`, `/me/change-password`, `/me/reset-data` | SettingsPage | Emailed OTP. reset-data deletes workouts + meals (not weights or custom foods). |
| `GET/POST /exercises` | WorkoutsPage | Defaults + own custom |
| `GET/POST /workouts`, `GET/PUT/DELETE /workouts/:id` | Workouts, Dashboard, AI page, voice hooks | GET: `from`/`to` filter, **default `limit` 20**, sorted by date desc, `entries.exerciseId` populated; response `{ sessions, page, limit, total, totalPages }` |
| `GET/POST /foods`, `PUT/DELETE /foods/:id` | NutritionPage, AI | Recipe macros computed server-side per 100 g; recipes get `servingUnit:'serving'` and `gramsPerServing = batch weight` |
| `GET/POST /meals`, `PUT/DELETE /meals/:id` | NutritionPage, AI, voice | POST computes calories/macros from food × quantity × gramsPerServing. GET default **limit 50**; populates food + recipe ingredients; `{ meals, … }` |
| `GET/POST /weight` (+`/latest`, `PUT/DELETE /:id`) | WeightTrackerPage (POST only) | POST **upserts one entry per server-local day** and updates `User.currentWeight` |
| `GET /analytics/workout-stats` | Dashboard, Statistics | totals, avg duration, PRs (max weight per exercise), `volumeOverTime` |
| `GET /analytics/nutrition-stats` | Dashboard, Statistics | per-**UTC**-day trend, totals, averages, meal-type breakdown |
| `GET /analytics/body-heatmap` | BodyMap, Statistics | sessions per muscle (counted once per session) |
| `GET /analytics/muscle/:m` | BodyMap | sessions/sets/reps/volume/duration/last trained/top exercises |
| `GET /analytics/weight-stats` | WeightTracker | trend + 7-pt smoothing, consistency, weekly change, BMR/TDEE (Mifflin-St Jeor), calorie balance, efficiency, days-to-goal |
| `POST /voice/chat` | AIAssistantPage, useVoiceActions | Groq LLM, returns `{response, actions[], needsClarification, …}`; **actions are executed client-side** by calling the CRUD endpoints above |
| `POST /voice/transcribe` | useVoiceCommand (VoiceAssistant FAB) | Whisper + LLM action parse |

Analytics cache: in-memory, 5-minute TTL, keyed by `userId + from/to in ms` (`analytics.js:18-35`) [Inferred]. Clients pass `Date.now()`-derived bounds, so keys almost never repeat and the cache is effectively inert. In practice the data is always fresh.

### 2.7 Database models [Verified] (`server/models/`)
- **User**: profile, goal fields (`currentWeight`, `goalWeight`, `weightGoalType`, `targetWeeklyChange`, `activityLevel`, `gender`, `height`, `age`, `dailyCalorieGoal`), `role` (`user`/`admin`/`super_admin`), `status`, `adminId` (gym), activity timestamps.
- **WorkoutSession**: `userId`, `date`, `title`, `duration`, `notes`, `entries[{exerciseId, sets[{reps, weight}], duration, distance, caloriesBurned}]`.
- **Exercise**: `name`, `category` (strength/cardio/bodyweight), `muscleGroups` (15-value enum incl. `upper_back`), `isDefault`, `userId`.
- **FoodItem**: per-100 g macros, `servingUnit`, `gramsPerServing`, `isDefault`, `userId`, `isRecipe`, `recipeIngredients[]`, AI-estimate flags.
- **MealEntry**: `userId`, `date`, `mealType`, `foodItemId`, denormalised `foodName`/`servingUnit`/macros.
- **WeightEntry**: `userId`, `date`, `weight`, `notes`, `timeOfDay`.
- **Otp** (TTL), **PlatformSettings** (singleton).

### 2.8 Reusable UI building blocks [Verified]
- CSS design tokens in `index.css`: dark default plus a light theme on `:root[data-theme="alternate"]`. They cover `--bg-*`, `--accent-primary` (#fca311 orange), `--text-*`, `--radius-*` (16–28 px "claymorphism"), `--clay-shadow*` and `--transition`.
- Shared classes: `.card`, `.btn(-primary|-secondary|-danger|-sm)`, `.btn-icon`, `.modal-overlay`/`.modal`, `.tabs`/`.tab`, `.date-pill`, `.empty-state`, `.fade-in`/`.slide-up`, `.toast-*`.
- `mobile-first.css` makes modals **bottom sheets below 1024 px**, adds safe-area insets and 44 px touch targets, and honours `prefers-reduced-motion`.
- z-index layers in use:

  | Layer | z-index |
  |---|---|
  | mobile header | 80 / 200 |
  | sidebar | 100 / 160 |
  | modals | 1000–1200 |
  | voice FAB / panel | 8000–8001 |
  | logout modal | 9000 |
  | toasts / date-picker | 9999 |
  | force-logout | 99999 |

  The tour layer must sit at about **9500**: above modals and the voice UI, below toasts so "Meal logged" toasts stay visible.
- Components to reuse in the tour: `PageLoader`, `ToastContainer`/`useToast`, `ThemeToggle`, `.modal` styling, and lucide icons.

---

## 3. Existing Feature Inventory [Verified unless noted]

| # | Feature | Location | Components | Dependencies / notes |
|---|---|---|---|---|
| F1 | Sign in / Sign up (OTP or manual approval), forgot/reset password, pending/approved screens | `/` | `AuthPage`, `AuthContext` | `GET /auth/signup-mode` decides the flow |
| F2 | Gym-owner registration | `/admin/register` | `AdminRegisterPage` | Super-admin approval |
| F3 | Dashboard: 30-day stat cards (workouts, volume, avg calories, days tracked), volume and calorie area charts, recent workouts | `/dashboard` | `DashboardPage` | Reads analytics + workouts; reflects F4/F6 |
| F4 | Workout builder: create session (title, date) → add exercises from picker → per-set weight/reps (strength) or duration/distance (cardio), add/remove sets and exercises, delete session, **auto-save** | `/workouts` | `WorkoutsPage`, `ExercisePicker`, `DatePicker` | Exercise catalog. Write-behind localStorage cache. |
| F5 | Custom exercise (name, category, muscle chips) | `/workouts` modal | `WorkoutsPage` | Feeds F4 and body-map attribution |
| F6 | Meal logging: date, meal type, multi-food search & select, per-food quantity with live kcal/P/C/F preview and total | `/nutrition` modal | `NutritionPage`, `DatePicker` | Food catalog (server must have foods; see §11 R-5) |
| F7 | Today's calorie ring vs `dailyCalorieGoal`, macro bars, Today's Meals list, **Meal Quality Score** (rule-based: protein ≥25 g "leucine", fiber, healthy fat, anti-inflammatory, carb tier) with tips, anti-inflammatory badges | `/nutrition` | `NutritionPage` (`scoreMeal`, `MealScoreCard`) | Derived from today's meals client-side |
| F8 | Custom food (per-100 g macros, serving units) and **custom recipes** (ingredient search, quantities, computed totals), edit and delete recipes, "My Recipes" | `/nutrition` modal | `NutritionPage` | `POST/PUT/DELETE /foods` |
| F9 | Meal history table (last 25 of the fetched 50), delete meal | `/nutrition` | `NutritionPage` | |
| F10 | Weight tracker: log today's weight (time of day, notes); current weight, weekly change vs target, days-to-goal, consistency; trend + smoothed line + goal line; calorie-balance chart; insights | `/weight-tracker` | `WeightTrackerPage` | Correlates F6 meals and F4 cardio; uses profile goals (F13) |
| F11 | Body map: front/back SVG heat map by sessions per muscle with adaptive thresholds; click a muscle → sessions, sets, reps, volume, duration, last trained, top-exercise bar chart; 7/30/90/All periods | `/body-map` | `BodyMapPage`, `BodySVG`, `FrontBodySvg`/`BackBodySvg` | Exercise `muscleGroups` |
| F12 | Statistics: Workouts tab (sessions, volume, avg duration, sets, volume over time, muscle radar, PR table); Nutrition tab (avg calories/protein, days tracked, total, calorie bars, macro pie, calories by meal type); periods | `/stats` | `StatisticsPage` | F4, F6 |
| F13 | Profile: display name, body metrics, goal type, target weight, weekly rate, activity; live BMR/TDEE/recommended calories; daily calorie goal | `/profile` | `ProfilePage` | `PUT /auth/me` (partially persisted; §11 R-3) |
| F14 | Account settings: change username, change password, reset all data (each OTP-protected) | `/settings` | `SettingsPage` | Email delivery |
| F15 | AI Assistant chat (text and voice) with markdown answers, suggestion chips, clarification loop, and **executes actions** (create workout, add exercise with sets, log meal, create AI-estimated food and log it, delete workout) | `/ai-assistant` | `AIAssistantPage` | Groq. User data snapshot (5-min cache) |
| F16 | Floating voice command assistant (confirmation gate, suggestions, clarification) on Workouts and Nutrition | FAB | `VoiceAssistant`, `useVoiceActions`, `useVoiceCommand`, `voiceCommandParser` | Microphone + Groq |
| F17 | Theme toggle (dark/light), responsive mobile layout with bottom nav | global | `ThemeToggle`, `useTheme`, `BottomNav` | |
| F18 | Account suspension and deletion force-logout (heartbeat) | global | `ForceLogoutOverlay`, interceptor | |
| F19 | Gym admin: dashboard stats, members (create, approve, reject, suspend, activate, bulk, reset password, activity) | `/admin/*` | Admin pages | **Out of scope for guest mode** |
| F20 | Super-admin: overview + signup mode settings, admins, all users, global foods and exercises CRUD | `/super-admin/*` | Super-admin pages | **Out of scope for guest mode** |

---

## 4. Existing Happy-Path Workflows [Verified from code]

### W1 — Log a meal (F6 → F7 → F3/F10/F12)
1. **Navigate:** Sidebar "Nutrition" (desktop) or bottom-nav "Nutrition" (mobile) → `/nutrition`. On mount `loadData()` fetches `GET /foods` and `GET /meals?from=<30d ago YYYY-MM-DD>&to=<today YYYY-MM-DD>`, then filters "today" with **local** midnight bounds (`NutritionPage.tsx:258-285`).
2. **Open the modal:** click **Log Meal** (`setShowModal(true)`). The modal has Date (`DatePicker`, default `new Date().toISOString().split('T')[0]`, i.e. the **UTC** date) and Meal Type (default *Lunch*).
3. **Find food:** type in **Search Food**. Filtering is client-side over the fetched foods (`filteredFoods`), and results appear only when the search term is non-empty. Click a row to add `{food, quantity}` to `selectedFoods`; the default quantity is 100 for g/ml and 1 otherwise. The search box clears. "No matches → Create custom food →" opens F8.
4. **Required info:** at least one food. Quantity is optional (falls back to 1). Each selected row shows live kcal/P/C/F (green "✓ leucine" at ≥25 g protein), and with two or more foods a **Total** line appears.
5. **Submit:** **Save (n)** sends one `POST /meals` per food with `{date: new Date(mealDate).toISOString(), mealType, foodItemId, quantity}`. The server computes and stores calories and macros. Then the client closes the modal, resets the form, re-runs `loadData()` and shows the toast "n meals logged successfully".
6. **Where it appears:**
   - **Today's Meals** list (icon by meal type, macros, delete button);
   - **Meal History** table;
   - the **Today's Calories** ring animates (`stroke-dashoffset 0.8s`) and turns red at 100 % of goal;
   - the macro bars update;
   - the **Meal Quality Score** card recomputes.
7. **Elsewhere:**
   - Dashboard "Avg Daily Calories" and "Calorie Trend";
   - Statistics → Nutrition (all cards and charts);
   - Weight Tracker calorie balance and insights.

   These pages pick up the change because they refetch on mount.
8. **Delete:** trash icon → confirmation modal → `DELETE /meals/:id` → reload.

### W2 — Create a workout and log sets (F4 → F3/F11/F12)
1. `/workouts` mount: restore `workout_cache_<userId>` → `GET /exercises` + `GET /workouts?from&to` (UTC date strings) → merge cached entries → start the 30 s flush interval.
2. **New Workout** → modal (title placeholder "Push Day, Leg Day…", date) → **Create Workout** → `POST /workouts {date, title, duration:0, entries:[]}` → reload → the new card auto-expands → toast.
3. **Add Exercise** → `ExercisePicker` modal (auto-focused search over name/category/muscles, grouped by category) → click an exercise. `PUT /workouts/:id` with all entries plus the new one (strength gets one empty set, cardio none) → reload → toast "Exercise added".
4. Edit a set's **Weight (kg)** and **Reps**: these are uncontrolled inputs (`defaultValue` + `onChange`). Each change updates the ref cache, localStorage and UI immediately, and the header shows "• Unsaved changes (auto-saving...)". **Add Set** and set delete work the same way. Cardio entries have Dur(m)/Dist(km).
5. **Persistence:** a flush sends `PUT /workouts/:id {entries}` every 30 s, 1 s after mount, and on unmount (navigation), then toasts "Saved n workout(s)".
6. **Reflected in:**
   - Dashboard (Total Workouts, Total Volume = Σ reps×weight, volume trend, Recent Workouts);
   - Statistics → Workouts (sessions, volume, sets, radar, **Personal Records** = max weight per exercise);
   - Body Map heat map (sessions per muscle) and per-muscle analytics;
   - Weight Tracker calories burned (cardio **duration** only).

### W3 — Log weight (F10)
1. `/weight-tracker` → `GET /analytics/weight-stats?from&to` (default period 30 days).
2. Enter **Weight (kg)**, choose Time of Day, add optional Notes → **Log Weight** → `POST /weight` (one entry per day: an existing entry for today is overwritten; also updates `User.currentWeight` server-side) → toast → reload.
3. The result shows in:
   - **Stat cards**: current, change, weekly change vs target, days to goal, consistency;
   - **Weight Trend** chart (raw + smoothed + goal reference line);
   - **Calorie Balance** chart;
   - **Progress Insights** (on track / slower, deficit/surplus, consistency, efficiency).

### W4 — Explore the body map (F11)
- Pick a period pill → `GET /analytics/body-heatmap`. Colours follow adaptive thresholds:

  ```
  step       = max(1, ceil(max(maxFreq, ceil(days/7)) / 4))
  thresholds = [step, 2·step, 3·step]
  ```
- Hovering shows a tooltip. Clicking a muscle (`g[id]` inside `.svg-muscle-layer`, mapped by `SVG_ID_TO_MUSCLE`) → `GET /analytics/muscle/:m` → the analytics panel. Front/Back toggle.

### W5 — Statistics (F12)
- Choose a tab and period. `Promise.all` fetches workout-stats, nutrition-stats and body-heatmap, and the charts render. Entirely read-only.

### W6 — Profile & goals (F13)
- Edit fields; the recommended-calories box recalculates live from the form values. **Save Changes** → `PUT /auth/me` → merge into `AuthContext.user` + localStorage → toast.
- **Bug [Verified]:** goal-type, target weight, weekly rate, activity, gender and current weight are neither persisted nor echoed back, so they revert after save (§11 R-3). Calorie goal, height, age and display name persist.

### W7 — AI assistant (F15)
- Type or tap a suggestion → `POST /voice/chat {message, pendingAction, history}`. The server builds a system prompt from a cached data snapshot and calls the LLM.
- If clarification is needed, the client keeps `pendingAction` for the next turn. Otherwise it runs `executeActions()`, which calls the CRUD endpoints (e.g. `POST /meals`), and appends "✅ Logged …" lines.
- Chat persists in `sessionStorage`.

### W8 — Account settings (F14)
- Enter the new value → **Send verification code** (`POST /auth/me/otp`) → enter the 6-digit code → confirm. A password change signs the user out.

---

## 5. Guest Mode Architecture Proposal

### 5.1 Approaches evaluated

| Option | Description | Verdict |
|---|---|---|
| A. Shared demo account | Guests log into a real "demo" user | **Rejected.** Concurrent guests corrupt each other's data; a real JWT becomes public; AI cost and abuse exposure; needs reset jobs. |
| B. Ephemeral server-side guest users | `POST /auth/guest` creates a temporary user + seeded data with a TTL; real API used | **Not recommended now.** It adds an **unauthenticated write path** into MongoDB (needs rate limiting/captcha) and a new role or flag that every role check must understand (`authorizeRoles`, guards, admin stats, user lists). It also needs cleanup cascades over four collections, exposes Groq costs to anonymous users, and still needs a seeded food catalog (the server seed has none). Highest fidelity but largest security surface; kept as a future upgrade path (§11). |
| C. Client-side sandbox via axios adapter | Guest requests are answered by an in-browser demo backend with identical contracts | **Recommended.** Zero server/auth changes, no network traffic, perfect isolation, instant reset, works offline, reuses every real page. Main cost: porting the analytics maths (bounded, about 350 lines, testable). |
| D. Screenshot slideshow | Static images + text | **Rejected** by requirement. |

**Tour engine options:**

| Option | Verdict |
|---|---|
| Custom engine | **Recommended.** The tour needs deep coupling: waits for routes, for elements inside modals that mount later, and for demo-store events; click-through only inside the spotlight; "Do it for me" typing into React inputs; theming with FitForge tokens; bottom-sheet-aware placement. Off-the-shelf libraries would need glue for most of this anyway. |
| `driver.js` (MIT, small) | Reasonable fallback (open question Q3). |
| `react-joyride` | React 19 compatibility should be verified first. |
| `intro.js`, `shepherd.js` | Licensing should be checked before any commercial use (both have moved to AGPL/commercial terms in recent versions; verify at install time). |

**Structured tour vs free navigation:** **both**. The tour is structured, but the guest may click elsewhere at any time; the tour then **pauses** and shows a "Resume tour" pill. After the tour ends or is skipped, the guest can explore the sandbox freely.

### 5.2 High-level architecture [Proposed]

```mermaid
flowchart LR
  subgraph Browser
    AP[AuthPage<br/>'Take a product tour'] -->|startGuest()| AC[AuthContext<br/>isGuest + demo user]
    AC --> PL[ProtectedLayout<br/>+ GuestBanner + TourOverlay]
    PL --> Pages[Existing pages<br/>Dashboard / Nutrition / Workouts / ...]
    Pages -->|API.get/post/put/delete| AX[api/axios.ts<br/>request interceptor]
    AX -->|guest active| DA[demo/demoAdapter.ts<br/>route table]
    AX -->|normal user| NET[(Express API<br/>JWT protect)]
    DA --> DS[demo/demoStore.ts<br/>in-memory + sessionStorage snapshot]
    DS --> AN[demo/demoAnalytics.ts<br/>ported calculations]
    DS -- 'demo:mutation' events --> TP[tour/TourProvider.tsx]
    TP --> TO[tour/TourOverlay.tsx<br/>spotlight + card]
    TO -. data-tour selectors .-> Pages
  end
```

### 5.3 Authentication & route handling
- **The server is untouched.** No guest token exists, and the `protect` middleware and JWT secret are unchanged. A guest can never reach a protected endpoint, because the guest adapter answers every request locally and **fails closed** (see 5.5).
- `AuthContext` gains guest support. It stays the single source of truth so every page that calls `useAuth()` works unchanged:
  - `isGuest: boolean`, `startGuest(): Promise<void>`, `endGuest(): void`, `resetGuest(): void`.
  - While a guest session is active, `user` returns the **demo profile** (role `'user'`, status `'active'`, no `token`). `ProtectedLayout`'s existing check `user && user.role === 'user'` passes naturally, and admin/super-admin guards still redirect the guest to `/dashboard`.
  - The **heartbeat is skipped** when `isGuest` (`useEffect` early return).
  - Guest state is **never written to `localStorage['fitforge_user']`**. This matters: the token interceptor and the "not authorized" force-logout branch both key off that entry.
  - `updateProfile()` keeps calling `API.put('/auth/me')`, which the demo adapter answers. When guest, the result is written to the demo store instead of localStorage. `setLocalUser()` gets the same branch.
  - `logout()` while guest calls `endGuest()`. `login()` calls `endGuest()` first, which guarantees mutual exclusion.
- `startGuest()` is only offered when nobody is logged in (`AuthGuard` already redirects logged-in users away from `/`). It refuses if `fitforge_user` exists.
- `AuthGuard` at `/` during a guest session redirects to `/dashboard`, mirroring logged-in behaviour. The guest leaves demo mode only through explicit Exit or Create-account controls.
- **Direct URL / refresh:**
  - Fresh tab, no guest session: `/dashboard` → existing redirect to `/` (unchanged).
  - Same tab with a guest session: `GuestSession` is rehydrated from `sessionStorage` **before** the routes render (`AuthContext`'s existing `loading` state covers this), so the page renders with demo data and the tour resumes (5.7).

### 5.4 Guest session management [Proposed]
- Storage: `sessionStorage['fitforge_guest_session_v1']`:

  ```ts
  {
    version, sessionId, startedAt,
    store: { profile, workouts, meals, weights, customFoods, customExercises },
    tour:  { status: 'running' | 'paused' | 'completed' | 'skipped',
             stepId, completedSections[] }
  }
  ```
- Why tab-scoped `sessionStorage`:
  - closing the tab ends the demo;
  - no cross-user leakage on shared machines;
  - each tab is an independent sandbox.

  The trade-off is accepted (open question Q12): a guest who returns tomorrow starts fresh.
- The snapshot is written after each mutation, debounced. Static catalogs are imported, not stored, which keeps the snapshot to roughly 60–120 KB.
- `sessionId` (random) is used to:
  - suffix all generated IDs and the demo user `_id` (`demo-<sessionId>`), so the Workouts write-behind cache key `workout_cache_demo-<sessionId>` can never collide with a real user's key or a previous demo;
  - make stale cache flushes after a reset hit a 404 and be discarded by the existing `WorkoutsPage` logic.
- The demo module is **lazy-loaded** (`import('../demo')`) on `startGuest()` or rehydration, so authenticated users don't download demo data.

### 5.5 Demo backend: API behaviour [Proposed]
**Routing** (`client/src/api/axios.ts` request interceptor):

```ts
if (isGuestActive()) {
  config.adapter = guestAdapter;
  delete config.headers.Authorization;
}
```

**Fail-closed rules:**
- Any method/path not in the route table resolves to `403 { message: 'This action is not available in demo mode.', demo: true }`.
- The message deliberately avoids "not authorized", "not active" and "suspended" so the existing force-logout interceptor never fires.
- The adapter **never** calls the default XHR adapter. A unit test asserts that `XMLHttpRequest` is not used while guest mode is active.

**Realism:**
- Responses mirror server shapes exactly: `{ sessions, page, limit, total, totalPages }`, populated `exerciseId` / `foodItemId` / `recipeIngredients.ingredientId`, `201` on create, `404` on unknown IDs.
- The adapter adds 150–350 ms of jittered latency so loaders, the ring animation and toasts behave as in production.

**Route table** (each handler ports the server logic noted):

| Route | Mirrors |
|---|---|
| `GET/PUT /auth/me` | Profile read/update. See Q2 for whether goal fields persist. |
| `POST /auth/me/otp`, `/me/change-*`, `/me/reset-data`, `/auth/*` | Locked (403 demo). The Settings page also shows a locked notice (5.9). |
| `GET/POST /exercises` | Catalog + custom (`exercises.js`) |
| `GET/POST /workouts`, `GET/PUT/DELETE /workouts/:id` | `from`/`to` (`$gte`/`$lte` on `new Date(param)`), sort desc, `limit` default 20/max 100, page; populate (`workouts.js`) |
| `GET/POST /foods`, `PUT/DELETE /foods/:id` | `search` filter; **recipe macro computation** (`computeRecipeMacros`); owner checks (`foods.js`) |
| `GET/POST /meals`, `PUT/DELETE /meals/:id` | `date` vs `from`/`to` exclusivity, limit 50 default; macro computation from `gramsPerServing` (`meals.js`) |
| `POST/GET /weight`, `/weight/latest`, `PUT/DELETE /weight/:id` | One-entry-per-day upsert; updates demo `profile.currentWeight` (`weight.js`) |
| `GET /analytics/workout-stats`, `nutrition-stats`, `body-heatmap`, `muscle/:m`, `weight-stats` | Faithful port of `analytics.js` + `utils/calorieCalculator.js`, including UTC-date bucketing, PR logic and heat-map session counting |
| `POST /voice/chat` | **Scripted assistant** (5.6) |
| `POST /voice/transcribe` | 403 demo (the voice FAB is hidden for guests anyway) |

**Events:** every successful mutation emits `window.dispatchEvent(new CustomEvent('fitforge:demo-mutation', { detail: { type: 'meal.created' | 'workout.created' | 'workout.updated' | 'weight.logged' | 'food.created' | 'profile.updated' | …, payload } }))`. The tour listens to these to know an interaction really happened. The events are decoupled from page internals.

### 5.6 Demo data strategy [Proposed]

**Static catalogs** (`demo/demoCatalog.ts`):
- About **70 foods** with realistic per-100 g macros and serving units. The list deliberately includes items that trigger the existing scoring heuristics (`chicken breast`, `brown rice`, `dal`, `oats`, `salmon`, `spinach`, `banana`, `boiled egg`, `idli`, `paneer`, `greek yogurt`, `almonds` …).
- About **45 exercises** copied from `server/seed/seedData.js`, **restricted to the valid `Exercise.muscleGroups` enum**. The seed contains invalid groups (`back`, `core`, `quadriceps`) that the heat map silently ignores (§11 R-6).
- IDs are stable strings (`demo-food-chicken-breast`).

**Generated history** (`demo/demoSeed.ts`):
- Deterministic generation relative to **local today**, so the charts always cover "the last 30 days".
- Persona: "Alex" (fictional). 175 cm, 29 years, moderate activity, goal *lose 0.5 kg/week*, 78.9 → 72 kg, daily calorie goal 2,100.
- **Workouts:** 12 sessions over 30 days (Push/Pull/Legs + one 5 km run) with progressive overload. Bench press tops out at 57.5 kg, so the tour's 60 kg set becomes a **visible new PR**. **No workout today.**
- **Meals:**
  - 26 of the last 30 days logged with 3–4 entries each, about 1,850–2,250 kcal;
  - **today has breakfast only** (oats + milk + banana ≈ 430 kcal), so logging lunch moves the ring visibly;
  - a few recipes are included so "My Recipes" renders.
- **Weight:** 22 entries trending 78.9 → 77.6 kg with ±0.3 kg noise, **none today**. Logging 77.4 increments "days logged", extends the chart and keeps the "On Track!" insight.
- **Timestamps:** seeded entries are stamped at **local noon**. That keeps them on the same calendar day under both the client's local "today" filter and the server-style UTC-day bucketing, for every timezone from UTC-12 to UTC+12.

**Engineered invariants** (unit-tested) so the tour's claims are always true:
- Body map, 30-day period: chest has **4 sessions** and no muscle has more than 6. That gives thresholds `[2,4,6]`. After the tour's Push Day, chest goes 4 → 5, crossing the band from **green to orange**, and the shoulders/triceps counts also rise.
- Today's breakfast-only meal score is "Needs Work"/"Moderate". After chicken + brown rice it gains "Protein ✓" and the score rises.
- Weight trend is −0.35 to −0.5 kg/week (meets 70 % of target → "On Track!").

**Reset:** `resetGuest()`:
1. regenerates the store with a new `sessionId`;
2. clears `workout_cache_demo-*` and `fitforge_ai_chat_history`;
3. bumps a `guestResetNonce` used as the `key` on `<Outlet/>` in `ProtectedLayout`, forcing pages to remount and refetch;
4. navigates to `/dashboard`.

**Scripted AI** (`demo/demoAssistant.ts`):
- Canned, data-aware markdown answers for the four existing suggestion chips. They are computed from the demo store (e.g. this week's average calories vs the 2,100 goal; least-trained muscles from the heat map).
- One action pattern: "Log 2 boiled eggs for snack" returns a real `LOG_MEAL` action with the demo food ID, so the page's existing `executeActions()` really logs it.
- All other prompts get a friendly "In the demo, the coach answers a few sample questions. Create a free account to chat with the live AI about your own data."
- Every scripted reply carries a small "Sample response" label. Copy is static, so there is no LLM call and no cost.

### 5.7 Navigation handling, refresh & resume [Proposed]
- Each tour step declares `route`, `target` (a `data-tour` selector, optionally responsive), `waitFor` (element present / DOM predicate / demo event) and `resumeAt` (the step to restart from after a refresh; for steps inside modals this is the section's first step, because modal state is not persisted).
- The tour drives navigation with `useNavigate()`. The route change happens **before** the target lookup, and the lookup waits up to 5 s with a MutationObserver (pages render `PageLoader` first).
- If the guest navigates away manually, the tour **pauses** and a floating "Resume tour" pill appears. Resuming navigates back to the step's route.
- On refresh: rehydrate the guest session and jump to `resumeAt`. If a section's precondition was already satisfied (e.g. the meal was logged), the tour skips its action steps and shows the result steps.
- Browser Back/Forward is just navigation: the tour pauses if the current route no longer matches the step.

### 5.8 Data isolation [Proposed + Verified rationale]
- No guest request leaves the browser, so real user data is unreachable.
- Shared browser state is handled explicitly:
  - `fitforge_user`: never written during guest mode; `startGuest` refuses if it exists.
  - `workout_cache_<id>`: guest uses a unique `demo-<sessionId>` key and deletes it on exit or reset.
  - `fitforge_ai_chat_history`: cleared on `startGuest` and `endGuest`. Without this, a guest would see the previous real user's chat ([Verified] it is not cleared on logout today). Open question Q10 asks whether to also clear it on real logout.
  - `theme`: shared intentionally.
- The demo store contains only fictional content.

### 5.9 Guest-specific UI adjustments [Proposed]
- **GuestBanner** (top of `ProtectedLayout`, sticky, safe-area aware): "Demo mode — explore freely, nothing is saved." Actions: [Resume/Restart tour] [Reset data] [Create free account] [Exit demo].
- **Sidebar footer:** the user chip shows "Alex (Demo)" and "Exit demo" instead of email/logout, reusing the existing logout-modal styling for the confirmation.
- **SettingsPage:** when `isGuest`, render a locked-state card ("Account security settings are available once you create an account"), because OTP email flows cannot work without an account.
- **VoiceAssistant FAB:** return `null` when `isGuest`. It needs a microphone and the Groq backend, and it would overlap the tour card.
- **AIAssistantPage:** scripted backend (5.6). The voice button shows a tooltip "Voice is available with an account" (handled by the 403 → existing error message path, or hidden).

### 5.10 Exit & conversion [Proposed]
- **Exit demo** (banner, sidebar, tour Exit → "Leave demo?"): `endGuest()` → navigate `/`.
- **Create account** CTAs (banner, completion screen, pause pill): `endGuest()` → navigate `/?mode=signup`. `AuthPage` reads `mode=signup` and opens the Sign Up tab (small change). The completion screen also offers **Sign in**, **Keep exploring** and **Restart tour**.
- Soft nudges, at most two per session:
  - after the first successful meal log: an inline tip in the tour card, "Your real log would sync across devices — create a free account";
  - at the end of the tour: the completion screen.

### 5.11 Security considerations
- No new server endpoints, roles or tokens, and no change to `protect`, `authorizeRoles`, the CORS settings or the rate limits.
- Guest mode is a purely presentational client state. Tampering with `sessionStorage` grants nothing; it only shows demo data.
- The adapter fails closed with the safe 403 message.
- No AI or email cost exposure.
- Tour copy is static (no HTML injection). Scripted AI answers go through the existing `react-markdown` path with no raw HTML.
- **Pre-existing vulnerabilities found during the investigation** (not caused by this feature; recommended as a separate, urgent fix, Q11):
  1. `POST /api/auth/reset-password` (`server/routes/auth.js:346-375`) sets a new password for **any** account given only its email address. There is no OTP or token, only the IP rate limit of 20 per 15 min. This is account takeover.
  2. `/forgot-password` returns success without sending anything.

---

## 6. Tour UX and Complete Step-by-Step Flow

**Conventions:**
- **Info** steps have Next enabled.
- **Action** steps keep Next disabled until the condition is met. They always offer **"Do it for me"**, which programmatically clicks the target or types the shown text into it. Clicks are allowed only inside the spotlight.
- Every step has Back, Skip section and Exit.
- Progress is shown as "Section *s* of 10 · *Name*" with a dot row for the micro-steps of the current section.
- Target names below are the proposed `data-tour` values.

### Section 0 — Welcome (no route change; current route `/dashboard`)
| # | Target | Shown | Interaction → result |
|---|---|---|---|
| 0.1 | none (centred card) | "Welcome to FitForge 👋 You're exploring as **Alex**, a member 4 weeks into a fat-loss goal. In about 5 minutes you'll log a meal, build a workout and see every chart react. Nothing you do is saved." | **Start tour** → 1.1 · **Explore on my own** → tour closes and the banner offers "Start tour" later |

### Section 1 — Dashboard overview (`/dashboard`; needs seeded history)
| # | Target | Explanation | Interaction → next |
|---|---|---|---|
| 1.1 | `dash-stats` (4 stat cards) | "Your last 30 days at a glance: sessions, total lifted volume, average calories and days tracked." | Next |
| 1.2 | `dash-charts` (2 charts) | "Training volume and calorie intake over time. These update as soon as you log." | Next |
| 1.3 | `dash-recent` | "Your most recent sessions. Today's workout will appear here shortly." | Next |
| 1.4 | `nav-primary`: `.sidebar-nav` (≥768 px) **or** `.bottom-nav` (<768 px) | "Everything lives one tap away. Let's start with nutrition." | Next → navigate `/nutrition` |

### Section 2 — Food logging (`/nutrition`; needs today = breakfast only)
| # | Target | Explanation | Interaction → result / advance |
|---|---|---|---|
| 2.1 | `nutri-ring` (ring + macro bars) | "Alex has eaten 430 of 2,100 kcal today. Protein, carbs and fat are tracked below." | Next |
| 2.2 | `nutri-log-btn` | "Let's log lunch. Tap **Log Meal**." | Action: click → advance when `[data-tour="meal-modal"]` exists |
| 2.3 | `meal-type` (select) | "Pick which meal this is." | Action: select **Lunch** (default already Lunch → auto-satisfied; explanation only) |
| 2.4 | `food-search` | "Search the food library. Try **chicken**." | Action: type; Do-it-for-me types "chicken" → advance when a `food-result` row is visible |
| 2.5 | `food-result[data-tour-key="demo-food-chicken-breast"]` | "Tap a food to add it." | Action: click → advance when `selected-food` count ≥ 1 |
| 2.6 | `selected-food` (qty + macro preview) | "Adjust the amount; calories and macros update live. 150 g of chicken already clears the 25 g protein mark ✓." | Do-it-for-me sets qty 150; Next |
| 2.7 | `food-search` | "Add a side: search **brown rice** and tap it. Totals for the whole meal appear below." | Action → advance when `selected-food` count ≥ 2 (Total line visible) |
| 2.8 | `meal-save` | "Save both items to Alex's log." | Action: click → advance on 2 × `meal.created` events and modal unmounted |
| 2.9 | `nutri-ring` | "Watch the ring: 430 → ~845 kcal, and protein jumped." (the toast "2 meals logged" is visible above the overlay) | Next |
| 2.10 | `today-meals` | "Your lunch items are in today's log, tagged by meal." | Next |
| 2.11 | `meal-score` | "FitForge scores each day's meals: protein ✓ now, plus tips to improve." | Next |
| 2.12 | `custom-meal-btn` | "Can't find something? Create custom foods or full recipes; macros are calculated for you." | Next → navigate `/workouts` |

### Section 3 — Building a workout (`/workouts`; needs no workout today)
| # | Target | Explanation | Interaction → result / advance |
|---|---|---|---|
| 3.1 | `new-workout-btn` | "Time to train. Create today's session." | Action: click → modal present |
| 3.2 | `workout-title` | "Name it. Try **Push Day**." | Action/Do-it-for-me types "Push Day" → value non-empty |
| 3.3 | `workout-create` | "Create the session." | Action → `workout.created` event; the card auto-expands (existing behaviour) |
| 3.4 | `add-exercise-btn` (inside the new card) | "Add your first exercise." | Action → `exercise-picker` present |
| 3.5 | `exercise-search` then `exercise-option[data-tour-key="Flat Barbell Bench Press"]` | "Search **bench** and pick *Flat Barbell Bench Press*. Exercises know which muscles they train." | Action → `workout.updated` event, entry rendered |
| 3.6 | `set-row` (first set) | "Log the set: **60 kg × 8**. Alex's previous best was 57.5 kg…" | Do-it-for-me types into both uncontrolled inputs → "Unsaved changes" indicator appears |
| 3.7 | `add-set-btn` | "Add another set the same way." | Action: click → second set row exists |
| 3.8 | `unsaved-indicator` | "Edits save automatically in the background (every 30 s and whenever you leave the page), so nothing is lost mid-workout." | Next → navigate `/body-map`; unmount triggers the existing flush → toast "Saved 1 workout(s)" |

### Section 4 — Body map (`/body-map`, 30 days)
| # | Target | Explanation | Interaction → result |
|---|---|---|---|
| 4.1 | `body-svg` + `heat-legend` | "Every muscle is coloured by how often you trained it. Colours adapt to the period you choose." | Next |
| 4.2 | `.svg-muscle-layer g#chest` | "Chest just moved up a band thanks to today's bench press. Tap it." | Action: click → muscle panel rendered |
| 4.3 | `muscle-panel` | "Sessions, sets, total volume, last trained **today**, and your top exercises." | Next |
| 4.4 | `period-pills` + `body-view-toggle` | "Switch periods or flip to the back view to spot neglected muscles." | Next → `/stats` |

### Section 5 — Statistics (`/stats`)
| # | Target | Explanation | Interaction → result |
|---|---|---|---|
| 5.1 | `stats-pr-table` | "New personal record: Flat Barbell Bench Press, 60 kg, today." | Next |
| 5.2 | `stats-tab-nutrition` | "Switch to Nutrition." | Action: click → tab active |
| 5.3 | `stats-macro-split` | "Macro split and calories by meal type, including the lunch you logged." | Next → `/weight-tracker` |

### Section 6 — Weight tracker (`/weight-tracker`; no entry today)
| # | Target | Explanation | Interaction → result |
|---|---|---|---|
| 6.1 | `weight-form` | "Log this morning's weigh-in: **77.4 kg**." | Do-it-for-me types the value + clicks **Log Weight** → `weight.logged` event |
| 6.2 | `weight-stats` + `weight-trend` | "Current weight, weekly change vs the 0.5 kg target, days to goal, and the smoothed trend line." | Next |
| 6.3 | `weight-insights` | "FitForge connects intake, exercise and weight: Alex is **on track** with a steady deficit." | Next → `/ai-assistant` |

### Section 7 — AI coach (`/ai-assistant`; scripted)
| # | Target | Explanation | Interaction → result |
|---|---|---|---|
| 7.1 | `ai-suggestions` | "Ask the coach about your own data." | Action: tap "How am I doing with my calorie goals?" → scripted, data-aware reply appears |
| 7.2 | `ai-input` | "It can also log for you. Try: *Log 2 boiled eggs for snack*." | Do-it-for-me types + sends → reply with "✅ Logged …"; a real demo `meal.created` event |

### Section 8 — Goals (`/profile`)
| # | Target | Explanation | Interaction → result |
|---|---|---|---|
| 8.1 | `profile-recommended` | "Your calorie target is computed from your body metrics and goal (Mifflin-St Jeor BMR × activity)." | Next (info only; see Q2) |

### Section 9 — Finish (centred card)
| # | Shown | Actions |
|---|---|---|
| 9.1 | A recap with checkmarks (Logged a meal · Built a workout · Set a PR · Logged weight · Asked the coach) and the line "Start tracking your own progress, free." | **Create free account** (primary) · **Sign in** · **Keep exploring** · **Restart tour** |

```mermaid
stateDiagram-v2
  [*] --> Welcome
  Welcome --> Running: Start tour
  Welcome --> Sandbox: Explore on my own
  Running --> Running: Next / Back / Skip section
  Running --> Paused: user navigates away
  Paused --> Running: Resume tour
  Running --> Completed: last step
  Running --> ExitConfirm: Exit / Esc
  ExitConfirm --> Sandbox: Keep exploring
  ExitConfirm --> Signup: Create account
  ExitConfirm --> Running: Cancel
  Completed --> Signup: Create account
  Completed --> Sandbox: Keep exploring
  Completed --> Running: Restart (reset data)
  Sandbox --> Running: Start / Restart tour (banner)
  Sandbox --> [*]: Exit demo (endGuest)
  Signup --> [*]: endGuest → /?mode=signup
```

```mermaid
sequenceDiagram
  participant G as Guest
  participant T as TourOverlay
  participant P as NutritionPage
  participant A as API (axios)
  participant D as demoAdapter/Store
  G->>T: "Do it for me" on step 2.8
  T->>P: click [data-tour=meal-save]
  P->>A: POST /meals ×2
  A->>D: (guest) route → compute macros, insert
  D-->>A: 201 populated MealEntry
  D-->>T: event meal.created ×2
  P->>A: GET /foods, GET /meals (loadData)
  A->>D: query store (from/to, limit 50)
  D-->>P: meals → ring / list / score re-render
  T->>T: advance to 2.9 (spotlight ring)
```

**Back semantics:** Back re-shows the previous explanation. It **does not undo** data changes, and the card says so on result steps. Back into a modal-internal step whose modal has closed jumps to that section's entry step.

**Skip section** marks the section skipped and runs its "fast-forward" so later claims stay true. Skipping Workouts silently creates the Push Day session through the demo store, so Body Map and Statistics still show the PR and the colour change. The card notes: "We added a sample workout so the next steps make sense."

---

## 7. UI/UX Design Proposal

### Visual language (matches FitForge)
- **Tour card:** `--bg-elevated` surface, `--radius-lg` (24 px), `--clay-shadow-hover`, 1 px `--border-color`, Nunito headings (already used in `MealScoreCard`), `--accent-primary` for the primary button and progress. Both themes are supported because the card uses tokens only (`[data-theme="alternate"]`).
- **Spotlight:** a dimmed backdrop (`rgba(0,0,0,.55)`, slight blur on dark, lighter on the alternate theme) with a rounded cut-out matching the target's border radius, plus an animated 2 px `--accent-primary` ring with a soft pulse. Built with four blocker panels around the hole, so clicks pass through **only** inside the hole (on action steps) and are swallowed elsewhere.
- **Card anatomy:**

  ```
  ┌───────────────────────────────────────────┐
  │ NUTRITION · Section 3 of 10       ● ● ○ ○ ○│
  │ Log your lunch                             │
  │ Search the food library. Try "chicken".    │
  │ [ ✨ Do it for me ]                         │
  │───────────────────────────────────────────│
  │ ‹ Back      Skip section      Next ›  (✕)  │
  └───────────────────────────────────────────┘
  ```
  On action steps, Next shows "Waiting…" until the condition is met, then becomes "Next ›" with a small success check.

### Placement & motion
- On desktop (≥768 px) the card floats beside the target (preference right, then bottom, then left, then top) with an arrow, clamped to the viewport with 16 px margins. Position is recomputed on scroll, resize, `ResizeObserver` (target) and `MutationObserver` (layout shifts while charts load).
- On mobile (<768 px) the card **docks** full-width to the top or bottom edge, whichever is opposite the target. Modals are bottom sheets below 1024 px (`mobile-first.css:45`), so steps targeting elements inside a modal dock the card to the **top**. It respects `env(safe-area-inset-*)` and sits clear of the bottom nav (`bottom-nav` height) and the mobile header (60 px).
- The target is scrolled into view (`scrollIntoView({block:'center', behavior: reduced ? 'auto' : 'smooth'})`, including scrollable modal bodies) before the spotlight animates.
- Transitions: the spotlight morphs between targets (220 ms ease-out) and the card cross-fades. Under `prefers-reduced-motion` both are instant (already a pattern in `mobile-first.css:251`).

### Accessibility
- The card is `role="dialog"`, `aria-modal="false"` (the user must interact with the page), `aria-labelledby`/`aria-describedby`. On step change focus moves to the card heading, and step text is mirrored into an `aria-live="polite"` region.
- Keyboard:

  | Key | Action |
  |---|---|
  | `→` / `Enter` | Next (when enabled) |
  | `←` | Back |
  | `Esc` | Exit confirmation |
  | `Tab` | Cycles card controls; `Shift+Tab` from the first control moves into the spotlighted target, so keyboard users can operate the real UI |

- Controls meet 44 × 44 px targets (existing mobile rule), visible focus rings in `--accent-primary`, and contrast checked in both themes.

### Entry point on AuthPage
- Below the Sign In / Create Account button, inside `.auth-card`: a divider ("or") and a full-width **secondary** button "▶ Take a product tour", sub-labelled "No sign-up · about 5 minutes".
- A small text link "Explore the demo on my own" follows, then the existing gym-owner CTA.
- On the mobile auth layout the button sits above the fold.

### Guest banner
- About 40 px, a slim bar inside `.app-main`'s top padding area (desktop) or under the mobile header (mobile).
- Accent-tinted background, "Demo mode" pill and compact action buttons. It collapses to an overflow ⋯ menu below 400 px.

### Completion screen
- A centred card on a dimmed backdrop with confetti-free, subtle success iconography consistent with the existing `CheckCircle` success screens in `AuthPage`.

---

## 8. Technical Implementation Breakdown

### 8.1 Existing files to modify [Verified to exist]
| File | Change | Size |
|---|---|---|
| `client/src/api/axios.ts` | Request interceptor: if guest active → `config.adapter = guestAdapter`, drop the Authorization header. No change to the response interceptor. | S |
| `client/src/context/AuthContext.tsx` | `isGuest`, `startGuest`, `endGuest`, `resetGuest`, `guestResetNonce`; demo `user` projection; skip heartbeat; guest branches in `login`/`logout`/`updateProfile`/`setLocalUser`; rehydrate guest session during `loading`. | M |
| `client/src/App.tsx` | Mount `TourProvider` inside `AuthProvider`; `ProtectedLayout` renders `GuestBanner` + `TourOverlay` when guest and keys `<Outlet key={guestResetNonce}/>`; `AuthGuard` redirects a guest to `/dashboard`. | S |
| `client/src/pages/AuthPage.tsx` | Tour CTA + "explore on my own" link; read `?mode=signup` to preselect Sign Up. | S |
| `client/src/components/Sidebar.tsx` | Guest footer (Exit demo); `data-tour` on the nav. | S |
| `client/src/components/BottomNav.tsx` | `data-tour` on the nav root. | XS |
| `client/src/components/ExercisePicker.tsx` | `data-tour` on the modal, search and options (`data-tour-key={ex.name}`). | XS |
| `client/src/components/VoiceAssistant.tsx` | `if (isGuest) return null`. | XS |
| `client/src/pages/DashboardPage.tsx`, `NutritionPage.tsx`, `WorkoutsPage.tsx`, `BodyMapPage.tsx`, `StatisticsPage.tsx`, `WeightTrackerPage.tsx`, `AIAssistantPage.tsx`, `ProfilePage.tsx` | `data-tour` attributes only (about 3–12 per page). No logic changes, except the optional Phase-0 date fixes (Nutrition/Workouts) if approved. | S each |
| `client/src/pages/SettingsPage.tsx` | Guest locked notice. | S |
| `client/src/index.css` | `@import` of the new `tour/tour.css`, or import it from `TourOverlay`. | XS |

**No server files change.** `server/**` is untouched by the guest feature. Phase-0 items marked optional would touch `server/routes/auth.js` only if approved (Q2/Q11).

### 8.2 New files [Proposed]
```
client/src/demo/
  index.ts              Lazy-loaded entry: createDemoStore, guestAdapter, assistant
  guestSession.ts       sessionStorage read/write/clear, isGuestActive(), sessionId, schema version
  demoCatalog.ts        Static foods (~70) + exercises (~45, valid muscle enum)
  demoSeed.ts           Deterministic 30-day history generator relative to local today + invariants
  demoStore.ts          In-memory collections, CRUD, populate helpers, debounced snapshot, mutation events
  demoAnalytics.ts      Ports: workout-stats, nutrition-stats, body-heatmap, muscle/:m, weight-stats,
                        BMR/TDEE/smoothing/calories-burned (from server/utils/calorieCalculator.js)
  demoAdapter.ts        axios AxiosAdapter: method+path router, query parsing, latency, fail-closed 403
  demoAssistant.ts      Scripted /voice/chat responses (data-aware), one LOG_MEAL action pattern
client/src/tour/
  TourProvider.tsx      Tour state machine (running/paused/…), step index, persistence, event wiring,
                        navigation, Skip fast-forwards, keyboard handling
  TourOverlay.tsx       Spotlight (4 blocker panels + ring), card, placement engine, a11y live region
  TourCard.tsx          Card UI (progress, copy, Do it for me, Back/Skip/Next/Exit)
  TourCompletion.tsx    Finish screen + CTAs
  ResumeTourPill.tsx    Floating pill when paused
  tourSteps.ts          Declarative step definitions (Section 6), copy, targets, waitFor, resumeAt, fastForward
  useTargetRect.ts      Find target by selector, wait (MutationObserver, timeout), track rect
  simulate.ts           simulateClick, simulateType (native value setter + input/change events, works for
                        controlled and uncontrolled React inputs), simulateSelect
  tour.css              Styles using existing tokens; reduced-motion; z-index 9500
client/src/components/
  GuestBanner.tsx       Demo-mode bar with Restart / Reset / Create account / Exit
  GuestLockedNotice.tsx Reusable locked-feature card (Settings)
```

### 8.3 Reused existing pieces [Verified]
- `useNavigate`/routes, `useAuth`, the `API` instance and its interceptors, `PageLoader`, `useToast`/`ToastContainer` (page toasts appear above the overlay), `.modal`/`.btn`/`.card` classes, CSS tokens, lucide icons.
- The existing refetch-on-mount behaviour, and the WorkoutsPage auto-save flush and its 404 handling.
- `AIAssistantPage.executeActions` for the scripted LOG_MEAL demo.
- Analytics logic and calorie formulas from `server/routes/analytics.js` and `server/utils/calorieCalculator.js`, ported line by line with references in code comments.

### 8.4 New dependencies
- **Runtime: none.** The tour engine is custom; recharts and lucide are already present.
- **Dev (needs your approval, Q4):**
  - `vitest`, `@testing-library/react`, `@testing-library/user-event`, `jsdom` for unit and integration tests of the demo backend, the analytics parity and the tour engine;
  - optionally `@playwright/test` for end-to-end runs of the full tour on desktop and mobile viewports.

  Without these, testing is manual only (§10).

### 8.5 Data flow & separation of guest vs authenticated behaviour
- The **only** runtime switch points are:
  1. the axios request interceptor;
  2. `AuthContext` (user projection, heartbeat, storage branches);
  3. four `isGuest` UI branches (`GuestBanner`, Sidebar footer, Settings lock, VoiceAssistant hide).

  All guest logic lives under `client/src/demo/` and `client/src/tour/` and is lazy-loaded.
- When `isGuest` is false, the authenticated code paths behave identically to today apart from inert `data-tour` attributes. That is the regression contract (§10.9).
- Tour ↔ app coupling is limited to `data-tour` selectors (DOM), `fitforge:demo-mutation` events (data) and `useNavigate` (routes). Pages do not import tour code.

---

## 9. Implementation Phases

| Phase | Scope | Tasks | Depends on | Exit criteria |
|---|---|---|---|---|
| **0. Prerequisite fixes** *(each item needs your approval)* | Real-app bugs that would break the tour or show wrong behaviour | (a) Local-date handling: `NutritionPage` (default `mealDate` and the stored timestamp) and `WorkoutsPage` (default `newDate`, `dateRange.to` end-of-local-day) so "today" is correct in every timezone (§11 R-1). (b) Profile goal fields: persist and echo them in `PUT /auth/me` + `buildUserResponse` (§11 R-3, Q2). (c) Clear AI chat on logout (Q10). (d) *Separate track:* secure password reset (Q11). | none | Approved items fixed and manually verified on authenticated flows |
| **1. Demo backend** | Guest sandbox data layer | catalogs, seed + invariants, store + snapshot, analytics ports, adapter + fail-closed, scripted assistant, guest session utils | none | With a dev toggle, every member page renders demo data; DevTools Network shows **0 requests**; analytics outputs match hand-computed fixtures |
| **2. Guest session integration** | Enter / exit / refresh | AuthContext guest API, axios routing, App wiring (`Outlet` key, AuthGuard), AuthPage CTA + `?mode=signup`, GuestBanner, Sidebar footer, Settings lock, VoiceAssistant hide, reset/restart, storage hygiene | 1 | A guest can enter from `/`, use all features in the sandbox, refresh, reset and exit; normal login is unaffected |
| **3. Tour engine** | Generic engine | TourProvider state machine, overlay/spotlight, card, placement (desktop float / mobile dock), scroll-into-view, waitFor (DOM/events/route), simulate utils, keyboard/a11y, pause/resume, persistence | 2 | A two-step sample tour works on desktop and mobile in both themes, including targets inside modals |
| **4. Tour content** | FitForge tour | `data-tour` attributes on pages/components, `tourSteps.ts` (Section 6), fast-forwards for Skip, completion screen, conversion CTAs, copy review | 3 | The full tour completes end to end with real UI changes as described; every Skip path keeps later claims true |
| **5. Hardening** | Quality | Automated tests (if approved), manual matrix (§10), bundle check (demo/tour chunk lazy-loaded), perf (no observer leaks), cross-browser (Chrome, Safari iOS, Firefox, Edge), copy polish | 4 | All acceptance criteria (§12) pass |

Estimated relative effort: P1 ≈ 35 %, P2 ≈ 15 %, P3 ≈ 25 %, P4 ≈ 15 %, P5 ≈ 10 %.

---

## 10. Testing Strategy

**10.1 Guest access without authentication**
- Start a guest session from `/` with empty storage.
- Assert `fitforge_user` is never created, no `Authorization` header is built, **no network requests** are made (adapter spy + DevTools), and the heartbeat never runs.

**10.2 Existing login/signup**
- Regression on sign-in, OTP sign-up, manual sign-up, forgot/reset, pending/approved screens, gym-owner link and the `?mode=signup` deep link.
- `startGuest` is unavailable while logged in; `login()` ends a guest session.

**10.3 Tour navigation**
- Next/Back/Skip/Exit on every step; keyboard shortcuts; progress counts.
- Pause when navigating away, then resume.
- Back across a modal boundary; Esc → exit confirmation.

**10.4 Demonstrated interactions**
- Each action step completes both by real user input and by "Do it for me".
- Specifically test the uncontrolled set inputs in `WorkoutsPage` and the select element.

**10.5 Data updates**
- Ring 430 → ~845 kcal; meal score improves.
- Workout appears on the dashboard; chest band green → orange; bench PR 60 kg today; weight "days logged" +1 and on-track insight; AI LOG_MEAL appears in Nutrition.
- Seed invariants unit-tested (§5.6).
- Analytics port parity tests use fixed fixtures with expected numbers derived from the server algorithms.

**10.6 Isolation**
- After exit, no `workout_cache_demo-*`, no guest session, and no demo chat remain.
- Then log in as a real user: no demo data leaks in, and the real user's chat (if any) is not shown to a later guest.
- Unknown endpoints return the demo 403 without triggering `ForceLogoutOverlay`.

**10.7 Refresh & direct routes**
- Refresh on each section and inside a modal step (expect resume at the section entry).
- Open `/workouts` directly in a fresh tab (expect `/`).
- Duplicate the tab (independent sandbox).
- Corrupt `sessionStorage` JSON (expect a graceful reset).

**10.8 Exit & account creation**
- All Exit and Create-account entry points end the guest session and land on `/` or `/?mode=signup` with a clean state.

**10.9 Responsive & a11y**
- Viewports 360×740, 390×844, 768×1024, 1280×800 and 1920×1080; light/dark; reduced motion.
- Bottom-sheet modals with the card docked; safe areas (iOS simulator).
- Screen reader pass (NVDA/VoiceOver): live-region announcements, focus order.

**10.10 Authenticated regression**
- Full W1–W8 happy paths as a real user on a **non-production database** (see §11 R-8).
- `tsc --noEmit` stays at 0 errors; ESLint introduces no *new* problems beyond today's baseline of 140.
- Production build (`npm run build`) succeeds; the demo/tour code is emitted as a separate lazy chunk.

**Tooling:**
- Vitest + React Testing Library for 10.1, 10.4–10.7 (jsdom).
- Playwright scripted tour runs (desktop + mobile) for 10.3, 10.5 and 10.9.
- Manual checklist for everything else. If dev dependencies are not approved, all of the above becomes a manual checklist.

---

## 11. Risks, Edge Cases, and Open Questions

### Risks & edge cases
| ID | Risk | Mitigation |
|---|---|---|
| **R-1** | **Timezone "today" bug [Verified].** `NutritionPage` defaults the date to the **UTC** day and stores `new Date('YYYY-MM-DD')` (UTC midnight), but "Today's Meals" filters by **local** midnight. West of UTC (and before 05:30 local time in IST) a meal logged "today" lands in yesterday, so it won't appear in Today's Meals or the ring. The tour's core demo would visibly fail for these visitors, and real users are affected too. `WorkoutsPage` has the same UTC default and `to` bound. | Phase 0(a) fix (approval Q1). The demo adapter stays faithful to whatever the client sends. |
| R-2 | Analytics port drifts from the server over time | Single module with line references; parity fixtures; checklist item in PR template: "analytics changed? update demoAnalytics". Optional later: extract shared pure functions. |
| **R-3** | **Profile goals not persisted [Verified].** `PUT /auth/me` ignores `currentWeight`, `goalWeight`, `weightGoalType`, `targetWeeklyChange`, `activityLevel` and `gender`; the login response omits them. So weight-stats `goalWeight` is always 0 for real users ("Set in profile"), while the demo seed would show a goal. | Q2: fix the server (recommended) or keep the tour's Profile step informational and have the mock mirror the server exactly. |
| R-4 | `NutritionPage` protein target reads `user.weight` (not on the type), so it always uses 70 kg → 154 g target [Verified, line 461] | Cosmetic; the demo mirrors it. Optional fix. |
| R-5 | **Empty food seed [Verified].** `defaultFoods` in `server/seed/seedData.js` is a placeholder, so a fresh DB has no foods ("Search 350+ foods" depends on legacy data). | The demo bundles its own catalog. Flagged for the real app. |
| R-6 | Seed exercises use invalid muscle groups (`back`, `core`, `quadriceps`) that bypass validation via `bulkWrite` and are ignored by the heat map [Verified] | The demo catalog uses only valid groups. Flagged for the real app. |
| R-7 | Brittle selectors / async rendering (PageLoader, charts, modals) | `data-tour` attributes (not CSS classes); `waitFor` with MutationObserver + 5 s timeout. On timeout: "Having trouble? Continue" skips to the next resilient step; a dev-mode console warning for missing targets. |
| R-8 | Local server start **writes to the DB** (`seedDatabase`/`seedSuperAdmin` run whenever `NODE_ENV !== 'production'`; `.env` has `NODE_ENV=development`) [Verified]. This is why I did **not** run the app during this phase. | Use a disposable local MongoDB for regression testing in Phase 5. |
| R-9 | `WorkoutsPage` 30 s auto-flush and unmount flush firing during reset or exit | Unique per-session IDs → stale flushes 404 → the existing code drops them; keys are cleared on exit/reset. |
| R-10 | StrictMode double-invokes effects in dev (double flush/fetch) | Idempotent adapter handlers; harmless. |
| R-11 | Uncontrolled inputs (`defaultValue`) in WorkoutsPage do not reflect programmatic values unless events fire | `simulateType` uses the native value setter + bubbling `input` event (React's onChange listens to it). Covered by tests. |
| R-12 | Mobile: the bottom-sheet modal + docked card + on-screen keyboard compete for space | Dock the card at the top when the target is inside a modal; compact card mode under 400 px tall available space; `interactive-widget=resizes-content` is already set in `index.html`. |
| R-13 | Bundle size growth for all users | Lazy `import()` of `demo/` + `tour/`; the AuthPage CTA only triggers the import on click. |
| R-14 | Demo realism vs maintenance (catalog/seed content) | Keep the catalog small and curated; data invariants unit-tested. |
| R-15 | `sessionStorage` unavailable (Safari private mode quirks) or quota exceeded | Fall back to memory-only (refresh resets the demo), with a small notice. |

### Open questions (need your input)
1. **Q1 — Phase 0 date fix:** may I fix the local-vs-UTC date handling in `NutritionPage`/`WorkoutsPage` (affects real users; recommended, otherwise the tour fails for many timezones)?
2. **Q2 — Profile goals:** fix `PUT /auth/me` + login response to persist and return goal fields (recommended), or keep the tour's Profile step info-only and the demo faithful to the current behaviour?
3. **Q3 — Tour engine:** custom engine (recommended, no runtime dependency) or adopt `driver.js`?
4. **Q4 — Test tooling:** approve dev dependencies `vitest`, `@testing-library/react`, `@testing-library/user-event`, `jsdom`? And `@playwright/test` for end-to-end?
5. **Q5 — Tour length:** the full tour (10 sections, about 35 micro-steps, about 5 min) as proposed, or a "short tour" of Nutrition + Workouts + Dashboard only, with the rest as optional chapters?
6. **Q6 — AI in the demo:** scripted, data-aware responses (recommended, zero cost) vs a rate-limited live AI endpoint for guests (not recommended; adds a public cost and abuse surface)?
7. **Q7 — Persona & content:** "Alex", a fat-loss goal, and a mixed Indian + international food list. Any preferred persona, goal or foods?
8. **Q8 — CTA wording/placement:** primary "Take a product tour" + secondary "Explore on my own" (recommended), or a single "Explore as Guest"?
9. **Q9 — Scope:** confirm gym-owner (admin) and super-admin features are **excluded** from the guest experience.
10. **Q10 — Chat history hygiene:** also clear `fitforge_ai_chat_history` on real logout (fixes a cross-user leak on shared devices)?
11. **Q11 — Security issue:** the unauthenticated `POST /api/auth/reset-password` allows account takeover by email alone. Shall I address it as a separate, prioritised change before guest mode?
12. **Q12 — Session lifetime:** tab-scoped demo (recommended) or persist across browser restarts via `localStorage` with a 24 h expiry?
13. **Q13 — Funnel analytics:** there is no analytics infrastructure today. Skip, or add simple event hooks for later?

---

## 12. Acceptance Criteria

**Access & security**
1. The AuthPage shows a clearly visible "Take a product tour" CTA (and an "Explore on my own" link) in both themes and at 360 px width. Activating it enters the demo without any account.
2. During a guest session the browser makes **zero** requests to `/api/*`, verified via the DevTools Network panel and an automated adapter test.
3. No server file is modified by the guest feature; server auth (`protect`, `authorizeRoles`) and its behaviour are unchanged.
4. `localStorage['fitforge_user']` is never written during a guest session; the heartbeat does not run; `ForceLogoutOverlay` never appears in guest mode.
5. Unsupported actions (Settings OTP flows, voice transcription, any unmapped endpoint) show a friendly "available with an account" state and never a crash or a generic error.

**Tour behaviour**

6. The tour covers Sections 0–9 of §6. Every action step completes both by the guest's own interaction and by "Do it for me". Next/Back/Skip section/Exit and keyboard shortcuts work on every step, and the progress indicator is accurate.
7. Visible, correct state changes occur:
   - the ring increases by the logged meal's calories;
   - the new items appear in Today's Meals and the score updates;
   - the new workout appears on the Dashboard and in Recent Workouts;
   - chest changes heat band;
   - a 60 kg bench PR dated today appears in Statistics;
   - the weight entry shows on the chart, with days logged +1 and the on-track insight;
   - the AI "log eggs" action creates a meal visible in Nutrition.
8. Skipping any section still leaves later steps' claims true (fast-forward data).
9. Refreshing on any step resumes the tour at that step or its section entry with data intact. Opening a protected URL in a fresh tab without a guest session redirects to `/`.
10. Navigating away mid-tour pauses it, and "Resume tour" returns to the correct step.

**Exit & conversion**

11. Exit demo, Create account and Sign in end the guest session, remove all guest storage (`fitforge_guest_session_v1`, `workout_cache_demo-*`, demo chat), and land on `/` (Sign Up tab preselected for Create account).
12. Restart tour / Reset data restores the initial demo state and remounts the pages.

**Quality**

13. Responsive at 360–1920 px. On mobile the card docks without covering the spotlighted target, modals (bottom sheets) or the bottom nav. Safe-area insets are respected.
14. Accessible: the dialog semantics, live announcements, visible focus, 44 px targets, reduced-motion support and keyboard operation of both the tour and the spotlighted target.
15. Existing authenticated flows W1–W8 are unchanged (manual regression on a non-production DB). `tsc --noEmit` reports 0 errors, ESLint reports no new problems over the 140-problem baseline, and the production build succeeds with the demo/tour code in a lazy chunk.

---

### Appendix A — What I could not verify at runtime
- I did not run the app. Starting the server seeds the configured MongoDB (R-8), and no browser automation was available in this session. All behaviour above comes from reading the code. Visual details such as exact chart rendering, animation feel and the current mobile layout were inferred from CSS and JSX.
- Admin/super-admin routes were surveyed at route-list level only (out of scope).
- Food search "350+ foods" depends on data already present in your database; the seed currently adds none (R-5).
