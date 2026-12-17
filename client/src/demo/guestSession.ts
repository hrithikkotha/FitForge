// Guest (demo) session primitives.
//
// Deliberately tiny and dependency-free: it is imported eagerly by the axios
// instance and AuthContext, while the heavy demo backend (seed data, analytics,
// adapter) is lazy-loaded from ./index only when a guest session starts.

import type { AxiosAdapter } from 'axios';

export const GUEST_SESSION_KEY = 'fitforge_guest_session_v1';
export const GUEST_TOUR_KEY = 'fitforge_guest_tour_v1';
/** Same key AIAssistantPage uses for its chat history. */
export const AI_CHAT_KEY = 'fitforge_ai_chat_history';
/** WorkoutsPage caches edits under `workout_cache_<userId>`; demo user ids start with `demo-`. */
const DEMO_WORKOUT_CACHE_PREFIX = 'workout_cache_demo-';

/** Fired on window by the demo backend after every successful write. */
export const DEMO_MUTATION_EVENT = 'fitforge:demo-mutation';

export type DemoMutationType =
    | 'workout.created' | 'workout.updated' | 'workout.deleted'
    | 'exercise.created'
    | 'food.created' | 'food.updated' | 'food.deleted'
    | 'meal.created' | 'meal.updated' | 'meal.deleted'
    | 'weight.logged' | 'weight.updated' | 'weight.deleted'
    | 'profile.updated';

export interface DemoMutationDetail {
    type: DemoMutationType;
    payload?: unknown;
}

// ── Active flag + adapter registry ───────────────────────────────────────────
let guestActive = false;
let guestAdapter: AxiosAdapter | null = null;

export const isGuestActive = () => guestActive;
export const getGuestAdapter = () => guestAdapter;

export const activateGuest = (adapter: AxiosAdapter) => {
    guestAdapter = adapter;
    guestActive = true;
};

export const deactivateGuest = () => {
    guestActive = false;
    guestAdapter = null;
};

// ── Tab-scoped storage with in-memory fallback ───────────────────────────────
// sessionStorage can throw (privacy modes, quota); the demo then still works
// for the lifetime of the page, it just won't survive a refresh.
const memory = new Map<string, string>();

export const sessionGet = (key: string): string | null => {
    try {
        return sessionStorage.getItem(key) ?? memory.get(key) ?? null;
    } catch {
        return memory.get(key) ?? null;
    }
};

export const sessionSet = (key: string, value: string) => {
    try {
        sessionStorage.setItem(key, value);
        memory.delete(key);
    } catch {
        memory.set(key, value);
    }
};

export const sessionRemove = (key: string) => {
    memory.delete(key);
    try { sessionStorage.removeItem(key); } catch { /* unavailable */ }
};

export const hasStoredGuestSession = () => sessionGet(GUEST_SESSION_KEY) !== null;

/** Removes per-page scratch state the real pages keep for the demo user. */
export const clearDemoScratch = () => {
    sessionRemove(AI_CHAT_KEY);
    try {
        Object.keys(localStorage)
            .filter(k => k.startsWith(DEMO_WORKOUT_CACHE_PREFIX))
            .forEach(k => localStorage.removeItem(k));
    } catch { /* unavailable */ }
};

/** Wipes everything a guest session leaves behind. */
export const clearGuestStorage = () => {
    sessionRemove(GUEST_SESSION_KEY);
    sessionRemove(GUEST_TOUR_KEY);
    clearDemoScratch();
};

// ── Tour progress persistence ────────────────────────────────────────────────
export type TourStatus = 'idle' | 'running' | 'paused' | 'exit-confirm' | 'completed';

export interface PersistedTourState {
    status: TourStatus;
    stepId: string | null;
    /** Action steps the guest has completed at least once (keeps Next enabled on Back). */
    completed: string[];
}

export const readTourState = (): PersistedTourState | null => {
    const raw = sessionGet(GUEST_TOUR_KEY);
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw) as PersistedTourState;
        return parsed && typeof parsed.status === 'string' ? parsed : null;
    } catch {
        return null;
    }
};

export const writeTourState = (state: PersistedTourState) => {
    sessionSet(GUEST_TOUR_KEY, JSON.stringify(state));
};
