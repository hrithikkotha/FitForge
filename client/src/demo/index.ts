// Lazy-loaded entry point of the demo backend (imported via `import('../demo')`).

import { DEMO_IDS } from './demoCatalog';
import { createDemoAdapter } from './demoAdapter';
import { createSeedState } from './demoSeed';
import { DemoStore } from './demoStore';
import { GUEST_SESSION_KEY, sessionGet } from './guestSession';
import type { DemoProfile, DemoState } from './types';

let store: DemoStore | null = null;

export const guestAdapter = createDemoAdapter(() => store);

/** Starts a fresh demo with newly generated history. */
export function startDemo(): DemoProfile {
    store = new DemoStore(createSeedState());
    store.persist();
    return store.getProfile();
}

/** Restores the demo saved in this tab, or null if there is none / it is unreadable. */
export function resumeDemo(): DemoProfile | null {
    const raw = sessionGet(GUEST_SESSION_KEY);
    if (!raw) return null;
    try {
        const state = JSON.parse(raw) as DemoState;
        if (state?.version !== 1 || !state.profile?._id) return null;
        store = new DemoStore(state);
        return store.getProfile();
    } catch {
        return null;
    }
}

export function endDemo() {
    store = null;
}

// ── Helpers used by the product tour ────────────────────────────────────────
const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

export const tourData = {
    todayCalories(): number {
        return store ? store.state.meals.filter(m => isToday(m.date)).reduce((s, m) => s + m.calories, 0) : 0;
    },
    calorieGoal(): number {
        return store?.state.profile.dailyCalorieGoal ?? 2100;
    },
    /** Ensures the meal the Nutrition chapter logs exists (used when the chapter is skipped). */
    ensureLunch() {
        if (!store || store.state.meals.some(m => m.mealType === 'lunch' && isToday(m.date))) return;
        const date = new Date().toISOString();
        store.createMeal({ date, mealType: 'lunch', foodItemId: DEMO_IDS.food.chickenBreast, quantity: 150 });
        store.createMeal({ date, mealType: 'lunch', foodItemId: DEMO_IDS.food.brownRice, quantity: 150 });
    },
    /** Heaviest Flat Barbell Bench Press set and whether it was set today. */
    benchRecord(): { weight: number; today: boolean } {
        let best = { weight: 0, today: false };
        store?.state.workouts.forEach(w => w.entries
            .filter(e => e.exerciseId === DEMO_IDS.exercise.bench)
            .forEach(e => e.sets.forEach(s => {
                if (s.weight > best.weight) best = { weight: s.weight, today: isToday(w.date) };
            })));
        return best;
    },
    /** Ensures today's bench-press session from the Workouts chapter exists. */
    ensureBenchWorkout() {
        if (!store) return;
        // Any bench entry today counts: its sets may still be in WorkoutsPage's
        // write-behind cache, which flushes when the page unmounts.
        const hasBench = store.state.workouts.some(w => isToday(w.date)
            && w.entries.some(e => e.exerciseId === DEMO_IDS.exercise.bench));
        if (hasBench) return;
        store.createWorkout({
            date: new Date().toISOString(),
            title: 'Push Day',
            entries: [{ exerciseId: DEMO_IDS.exercise.bench, sets: [{ reps: 8, weight: 60 }, { reps: 8, weight: 60 }] }],
        });
    },
    /** Ensures today's weigh-in from the Weight chapter exists. */
    ensureWeighIn() {
        if (!store || store.state.weights.some(w => isToday(w.date))) return;
        store.logWeight({ weight: 77.4, timeOfDay: 'morning' });
    },
};
