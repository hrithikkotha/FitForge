# ADR 0003: Mobile-First Design Strategy

**Status:** Accepted  
**Date:** 2024-04-18 (documented during mobile UI overhaul)  
**Deciders:** Development Team  
**Related:** `client/src/index.css`, `MOBILE_FIRST_CHANGES.md`, `client/src/components/BottomNav.tsx`

---

## Context

FitForge is a fitness tracking app where users log workouts, meals, and weight during or immediately after physical activity. User research and analytics from similar fitness apps show:

- **80%+ of fitness app usage happens on mobile devices**
- Users log data in the gym, at restaurants, at home on couch
- Desktop usage is primarily for analytics review and admin tasks
- Mobile screens range from 320px (iPhone SE) to 430px (iPhone Pro Max)

### Design Approaches Considered
1. **Desktop-first** (design for 1920px, scale down)
2. **Mobile-first** (design for 320px, scale up)
3. **Responsive-only** (fluid layouts without specific breakpoints)
4. **Adaptive** (separate mobile/desktop apps)

---

## Decision

**We adopted a strict mobile-first design approach:**
- **Base design:** 320px viewport (smallest modern smartphone)
- **Progressive enhancement:** Add features/spacing as screen grows
- **Thumb-zone optimization:** Critical actions within 75-125px from bottom of screen
- **Bottom navigation:** Primary nav always accessible to thumbs
- **Desktop as enhancement:** Sidebar + expanded layouts for large screens

---

## Rationale

### Why Mobile-First?

**1. User Behavior**
- Gym logging happens between sets (need quick input)
- Meal logging happens at table (phone in hand)
- Weight tracking happens in bathroom (morning routine on phone)
- **Conclusion:** If mobile experience is poor, app is unusable for primary use case

**2. Thumb Ergonomics**
Modern phones are used one-handed 75% of the time:
```
┌─────────────┐
│             │  ← Hard to reach (top)
│             │
│   CONTENT   │  ← Comfortable zone (middle)
│             │
│ [BOTTOM NAV]│  ← Easy to reach (thumb zone)
└─────────────┘
```

**Solution:** Bottom navigation with 48px+ touch targets in thumb zone (75-125px from bottom)

**3. Performance**
- Mobile users often on cellular data (slower, metered)
- Mobile-first CSS is smaller (desktop styles added with media queries)
- Lazy loading works better (can defer desktop-only features)

**4. Constraint Breeding Creativity**
Designing for smallest screen forces prioritization:
- Must choose what's truly essential
- Prevents feature bloat in UI
- Results in cleaner, more focused design

---

## Implementation Details

### CSS Architecture

**Base Styles (320px+):**
```css
/* client/src/index.css */
.button {
  padding: 12px;
  font-size: 16px;  /* Minimum for touch targets */
  min-height: 48px; /* iOS recommended minimum */
}

.app-main {
  padding: 16px;
  padding-bottom: 80px; /* Space for bottom nav */
}
```

**Tablet Breakpoint (768px+):**
```css
@media (min-width: 768px) {
  .app-layout {
    grid-template-columns: 240px 1fr; /* Show sidebar */
  }
  .bottom-nav {
    display: none; /* Hide mobile nav */
  }
  .app-main {
    padding: 24px; /* More generous spacing */
  }
}
```

**Desktop Breakpoint (1024px+):**
```css
@media (min-width: 1024px) {
  .dashboard-grid {
    grid-template-columns: repeat(3, 1fr); /* 3-column layout */
  }
  .modal {
    max-width: 800px; /* Wider modals on desktop */
  }
}
```

### Bottom Navigation Design

**Component:** `client/src/components/BottomNav.tsx`

**Key Features:**
- Fixed position, 68px height
- 5 primary actions (Dashboard, Workouts, Body Map, Nutrition, AI)
- Icon + label for clarity (labels hidden on smallest phones if needed)
- Active state with color accent
- 48px minimum touch target (iOS Human Interface Guidelines)

**Thumb Zone Calculation:**
```
Average thumb reach from bottom:
- Comfortable: 75-125px
- Maximum stretch: 175px

Bottom nav: 68px height
Icon center: ~34px from bottom
Target size: 48px (extends 24px each side)
Effective zone: 10-58px from bottom ✓ (within comfortable reach)
```

### Mobile-First Component Patterns

**Collapsible Sections:**
```tsx
// Mobile: Collapsed by default (save vertical space)
// Desktop: Expanded by default (screen space available)
const [expanded, setExpanded] = useState(window.innerWidth >= 768);
```

**Data Tables:**
```tsx
// Mobile: Card layout (vertical stack)
// Desktop: Table layout (grid)
<div className="data-table">
  {/* Mobile: each row becomes a card */}
  {/* Desktop: traditional table with columns */}
</div>
```

**Forms:**
```tsx
// Mobile: Full-width inputs, vertical stack
// Desktop: 2-column layout
<form className="form">
  <input type="text" /> {/* 100% width on mobile */}
</form>
```

---

## Alternatives Considered

### Desktop-First
**Pros:**
- Easier to design (more space to work with)
- Clients often review designs on desktop
- Admin features naturally desktop-focused

**Cons:**
- Mobile feels like afterthought (cramped, awkward)
- Harder to retrofit touch targets and thumb zones
- Encourages feature bloat (too much screen space)

**Why rejected:** Would cripple primary use case (gym/meal logging)

---

### Responsive-Only (No Breakpoints)
**Pros:**
- Truly fluid design (works at any size)
- No arbitrary breakpoint decisions
- Modern CSS (clamp, container queries)

**Cons:**
- Harder to reason about (no clear device categories)
- Difficult to test (infinite screen sizes)
- Some layouts need distinct mobile/desktop versions (bottom nav vs sidebar)

**Why rejected:** Too complex for small team. Breakpoints provide clear design targets.

---

### Adaptive (Separate Mobile App)
**Pros:**
- Best possible experience for each platform
- Native mobile features (push notifications, haptics)
- Faster performance (compiled code)

**Cons:**
- 2x development effort (web + native)
- Requires React Native or native skills
- Code duplication (business logic, API calls)
- 2x maintenance burden

**Why rejected:** Not feasible for MVP. Can add native app later if needed (web first validates market).

---

## Consequences

### Positive
- ✅ **Excellent mobile UX** - App feels natural on phones (primary use case)
- ✅ **Fast mobile performance** - Minimal CSS, optimized bundle size
- ✅ **Easy thumb access** - Bottom nav always reachable, no stretching required
- ✅ **Progressive enhancement** - Desktop users get extra features, not essential
- ✅ **Cleaner design** - Mobile constraints forced prioritization of essential features

### Negative
- ⚠️ **Desktop feels basic** - Desktop users might expect richer UI
- ⚠️ **More testing needed** - Must test on real mobile devices, not just DevTools
- ⚠️ **Breakpoint jumps** - Layout shifts noticeably at 768px and 1024px
- ⚠️ **Mobile performance critical** - Any slowdown is immediately noticeable on phones

### Mitigation Strategies

**Desktop Enhancement:**
- Add keyboard shortcuts for power users (Ctrl+N for new workout)
- Use larger screen space for data visualizations (charts, graphs)
- Show more data in tables (more columns visible)
- Hover states for richer interactions

**Testing:**
- Test on real devices: iPhone SE (smallest), iPhone 14 Pro (average), iPad Mini
- Use Chrome DevTools device emulation for quick checks
- Throttle network to simulate 3G (mobile data)

**Performance:**
- Lazy load non-critical components (`React.lazy()`)
- Optimize images (WebP, responsive sizes)
- Minimize bundle size (tree-shaking, code splitting)

---

## Design Guidelines

### Touch Targets
- **Minimum size:** 48x48px (iOS guideline)
- **Recommended:** 56x56px (Material Design)
- **Spacing:** 8px minimum between targets

### Typography
- **Base font:** 16px (prevents iOS zoom on input focus)
- **Headings:** 1.5rem - 2rem (mobile), 2rem - 3rem (desktop)
- **Line height:** 1.5 for body text (readable on small screens)

### Spacing
- **Mobile:** 16px padding/margins (conserve vertical space)
- **Tablet:** 24px padding/margins
- **Desktop:** 32px padding/margins

### Colors
- **High contrast:** Text must be readable in bright sunlight (gym, outdoors)
- **Dark mode default:** Easier on eyes in evening (bedtime weight logging)
- **Amber accents:** Warm, motivational color (not aggressive red)

### Forms
- **Large inputs:** 48px minimum height (easy to tap)
- **Clear labels:** Always visible (not placeholder-only)
- **Inline validation:** Immediate feedback (long forms on mobile are painful)
- **Keyboard types:** `type="number"` shows numeric keyboard, `type="email"` shows @ key

---

## Specific Mobile Optimizations Implemented

### Guest Mode Tour
**Problem:** Desktop-designed tooltips obscured by fingers on phones  
**Solution:**
- Detect screen size, reposition tooltips above/below target
- Ensure pulsing indicator visible even when tooltip shows
- Auto-advance tour on correct interaction (no manual "Next" tap)

**Reference:** `client/src/tour/GuestExperience.tsx`, commit `2313a43`

### Bottom Navigation
**Problem:** Generic nav bars have tiny touch targets  
**Solution:**
- 68px total height (accommodates icon + label + padding)
- Active state with color + icon fill (clear visual feedback)
- Icons from `lucide-react` (consistent style, optimized SVGs)

**Reference:** `client/src/components/BottomNav.tsx`

### Form Inputs
**Problem:** Default inputs too small, hard to tap accurately  
**Solution:**
- 48px minimum height on all inputs
- 16px font size (prevents iOS auto-zoom)
- Clear focus states (3px border, accent color)

---

## Success Metrics

**Mobile UX:**
- ✅ All primary actions reachable with one thumb
- ✅ Forms complete without zooming
- ✅ No horizontal scroll on 320px screens
- ✅ 48px+ touch targets on all interactive elements

**Performance:**
- ✅ Lighthouse mobile score: 90+ (target)
- ✅ Time to Interactive: <3s on 3G
- ✅ Bundle size: <500KB initial load

**User Feedback (Future):**
- Track mobile vs desktop usage ratio (expect 80/20)
- Monitor session duration by device (mobile should not be shorter)
- Survey: "How easy was it to log workouts on mobile?" (target: 4.5/5)

---

## Review Schedule

**Next review:** June 2025 (after 6 months of user data)  
**Triggers for re-evaluation:**
- Mobile usage drops below 70% (unexpected desktop preference)
- User complaints about mobile UX (thumb reach, tap accuracy)
- Native app development begins (might change web mobile priority)
- CSS container queries become standard (might simplify responsive logic)

---

## References

- [Apple Human Interface Guidelines - Touch Targets](https://developer.apple.com/design/human-interface-guidelines/ios/visual-design/adaptivity-and-layout/)
- [Material Design - Touch Targets](https://material.io/design/usability/accessibility.html#layout-and-typography)
- [The Thumb Zone - Mobile UX](https://www.smashingmagazine.com/2016/09/the-thumb-zone-designing-for-mobile-users/)
- [Mobile First Design - Luke Wroblewski](https://www.lukew.com/ff/entry.asp?933)
- Internal: `MOBILE_FIRST_CHANGES.md` (detailed implementation notes)
