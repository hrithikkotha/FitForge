// axios adapter that answers API requests from the in-memory demo store.
//
// Installed per-request by api/axios.ts while a guest session is active, so
// no guest request ever reaches the network. Unknown routes fail closed with a
// 403 whose message deliberately avoids the phrases the force-logout
// interceptor looks for ("not authorized", "not active", "suspended").

import { AxiosError, AxiosHeaders, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { bodyHeatmap, muscleStats, nutritionStats, weightStats, workoutStats } from './demoAnalytics';
import { respondToChat } from './demoAssistant';
import { DemoHttpError, type DemoStore } from './demoStore';

export const DEMO_LOCKED_MESSAGE = 'This feature is available once you create a free account.';

interface RouteContext {
    store: DemoStore;
    query: URLSearchParams;
    body: Record<string, unknown>;
    rawBody: unknown;
    params: string[];
}
type Handler = (ctx: RouteContext) => { status?: number; data: unknown };
type Route = [method: string, pattern: RegExp, handler: Handler];

const ok = (data: unknown, status = 200) => ({ status, data });

const parseDate = (value: string | null, fallback: Date) => {
    if (!value) return fallback;
    const d = new Date(value);
    if (isNaN(d.getTime())) throw new DemoHttpError(400, 'Invalid date format for from/to (use ISO 8601)');
    return d;
};

/** Default analytics window used by the server routes. */
const analyticsRange = (query: URLSearchParams, defaultDays = 30) => ({
    from: parseDate(query.get('from'), new Date(Date.now() - defaultDays * 24 * 60 * 60 * 1000)),
    to: parseDate(query.get('to'), new Date()),
});

/** from/to filter + pagination exactly like GET /workouts and GET /meals. */
function listQuery<T extends { date: string }>(items: T[], query: URLSearchParams, defaultLimit: number) {
    let result = items;
    if (query.get('from') || query.get('to')) {
        const from = query.get('from') ? parseDate(query.get('from'), new Date(0)) : null;
        const to = query.get('to') ? parseDate(query.get('to'), new Date()) : null;
        result = result.filter(i => {
            const t = new Date(i.date).getTime();
            return (!from || t >= from.getTime()) && (!to || t <= to.getTime());
        });
    }
    const page = Math.max(1, parseInt(query.get('page') || '', 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.get('limit') || '', 10) || defaultLimit));
    const sorted = [...result].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    return { items: sorted.slice((page - 1) * limit, page * limit), page, limit, total: sorted.length, totalPages: Math.ceil(sorted.length / limit) };
}

const byName = <T extends { name: string }>(a: T, b: T) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

const ROUTES: Route[] = [
    // ── profile ──────────────────────────────────────────────────────────────
    ['get', /^\/auth\/me$/, ({ store }) => ok(store.getProfile())],
    ['put', /^\/auth\/me$/, ({ store, body }) => ok(store.updateProfile(body))],

    // ── exercises ────────────────────────────────────────────────────────────
    ['get', /^\/exercises$/, ({ store }) => ok(store.allExercises().sort(byName))],
    ['post', /^\/exercises$/, ({ store, body }) => ok(store.createExercise(body), 201)],

    // ── workouts ─────────────────────────────────────────────────────────────
    ['get', /^\/workouts$/, ({ store, query }) => {
        const { items, ...meta } = listQuery(store.state.workouts, query, 20);
        return ok({ sessions: items.map(w => store.populateWorkout(w)), ...meta });
    }],
    ['post', /^\/workouts$/, ({ store, body }) => ok(store.createWorkout(body), 201)],
    ['get', /^\/workouts\/([^/]+)$/, ({ store, params }) => ok(store.populateWorkout(store.getWorkout(params[0])))],
    ['put', /^\/workouts\/([^/]+)$/, ({ store, params, body }) => ok(store.updateWorkout(params[0], body))],
    ['delete', /^\/workouts\/([^/]+)$/, ({ store, params }) => {
        store.deleteWorkout(params[0]);
        return ok({ message: 'Workout deleted' });
    }],

    // ── foods ────────────────────────────────────────────────────────────────
    ['get', /^\/foods$/, ({ store, query }) => {
        const search = (query.get('search') || '').trim().toLowerCase();
        if (search.length > 100) throw new DemoHttpError(400, 'Search term too long (max 100 characters)');
        const foods = store.allFoods().filter(f => !search || f.name.toLowerCase().includes(search));
        return ok(foods.sort(byName).map(f => store.populateFood(f)));
    }],
    ['post', /^\/foods$/, ({ store, body }) => ok(store.createFood(body), 201)],
    ['put', /^\/foods\/([^/]+)$/, ({ store, params, body }) => ok(store.updateFood(params[0], body))],
    ['delete', /^\/foods\/([^/]+)$/, ({ store, params }) => {
        store.deleteFood(params[0]);
        return ok({ message: 'Food deleted' });
    }],

    // ── meals ────────────────────────────────────────────────────────────────
    ['get', /^\/meals$/, ({ store, query }) => {
        if (query.get('date') && (query.get('from') || query.get('to'))) {
            throw new DemoHttpError(400, 'Use either "date" or "from"/"to" filters, not both');
        }
        let source = store.state.meals;
        const day = query.get('date');
        if (day) {
            const d = parseDate(day, new Date());
            const start = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
            const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
            source = source.filter(m => {
                const t = new Date(m.date).getTime();
                return t >= start && t < end;
            });
        }
        const { items, ...meta } = listQuery(source, query, 50);
        return ok({ meals: items.map(m => store.populateMeal(m)), ...meta });
    }],
    ['post', /^\/meals$/, ({ store, body }) => ok(store.createMeal(body), 201)],
    ['put', /^\/meals\/([^/]+)$/, ({ store, params, body }) => ok(store.updateMeal(params[0], body))],
    ['delete', /^\/meals\/([^/]+)$/, ({ store, params }) => {
        store.deleteMeal(params[0]);
        return ok({ message: 'Meal deleted' });
    }],

    // ── weight ───────────────────────────────────────────────────────────────
    ['post', /^\/weight$/, ({ store, body }) => ok(store.logWeight(body), 201)],
    ['get', /^\/weight$/, ({ store, query }) => {
        let entries = store.state.weights;
        if (query.get('from')) entries = entries.filter(w => new Date(w.date) >= new Date(query.get('from')!));
        if (query.get('to')) entries = entries.filter(w => new Date(w.date) <= new Date(query.get('to')!));
        const limit = parseInt(query.get('limit') || '90', 10) || 90;
        return ok([...entries].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, limit));
    }],
    ['get', /^\/weight\/latest$/, ({ store }) => {
        const latest = [...store.state.weights].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
        if (!latest) throw new DemoHttpError(404, 'No weight entries found');
        return ok(latest);
    }],
    ['put', /^\/weight\/([^/]+)$/, ({ store, params, body }) => ok(store.updateWeight(params[0], body))],
    ['delete', /^\/weight\/([^/]+)$/, ({ store, params }) => {
        store.deleteWeight(params[0]);
        return ok({ message: 'Weight entry deleted successfully' });
    }],

    // ── analytics ────────────────────────────────────────────────────────────
    ['get', /^\/analytics\/workout-stats$/, ({ store, query }) => {
        const { from, to } = analyticsRange(query);
        return ok(workoutStats(store.state.workouts, store.findExercise, from, to));
    }],
    ['get', /^\/analytics\/nutrition-stats$/, ({ store, query }) => {
        const { from, to } = analyticsRange(query);
        return ok(nutritionStats(store.state.meals, from, to));
    }],
    ['get', /^\/analytics\/body-heatmap$/, ({ store, query }) => {
        const { from, to } = analyticsRange(query);
        return ok(bodyHeatmap(store.state.workouts, store.findExercise, from, to));
    }],
    ['get', /^\/analytics\/muscle\/([^/]+)$/, ({ store, query, params }) => {
        const { from, to } = analyticsRange(query);
        return ok(muscleStats(store.state.workouts, store.allExercises(), store.findExercise, decodeURIComponent(params[0]), from, to));
    }],
    ['get', /^\/analytics\/weight-stats$/, ({ store, query }) => {
        const { from, to } = analyticsRange(query, 90);
        const s = store.state;
        return ok(weightStats(s.profile, s.weights, s.meals, s.workouts, store.findExercise, from, to));
    }],

    // ── AI coach (scripted) ──────────────────────────────────────────────────
    ['post', /^\/voice\/chat$/, ({ store, body, rawBody }) => {
        if (typeof FormData !== 'undefined' && rawBody instanceof FormData) {
            throw new DemoHttpError(403, 'Voice messages are available once you create a free account. Try typing your question instead.');
        }
        return ok(respondToChat(store, String(body.message ?? '')));
    }],
];

// ── adapter plumbing ─────────────────────────────────────────────────────────
let latency: [min: number, max: number] = [150, 350];
/** Tests set this to [0, 0]. */
export const setDemoLatency = (min: number, max: number) => { latency = [min, max]; };

const parseBody = (data: unknown): Record<string, unknown> => {
    if (typeof data === 'string' && data) {
        try { return JSON.parse(data) as Record<string, unknown>; } catch { return {}; }
    }
    if (data && typeof data === 'object' && !(typeof FormData !== 'undefined' && data instanceof FormData)) {
        return data as Record<string, unknown>;
    }
    return {};
};

const resolveRequest = (config: InternalAxiosRequestConfig) => {
    const url = new URL(config.url || '/', 'http://demo.local');
    const query = new URLSearchParams(url.search);
    Object.entries((config.params || {}) as Record<string, unknown>).forEach(([k, v]) => {
        if (v !== undefined && v !== null) query.set(k, String(v));
    });
    return { method: (config.method || 'get').toLowerCase(), path: url.pathname.replace(/\/+$/, '') || '/', query };
};

export function createDemoAdapter(getStore: () => DemoStore | null): AxiosAdapter {
    return (config) => {
        const { method, path, query } = resolveRequest(config);
        let status: number;
        let data: unknown;

        // Run the handler synchronously so writes apply in request order;
        // only the response is delayed to mimic network latency.
        try {
            const store = getStore();
            if (!store) throw new DemoHttpError(403, DEMO_LOCKED_MESSAGE);
            const route = ROUTES.find(([m, re]) => m === method && re.test(path));
            if (!route) throw new DemoHttpError(403, DEMO_LOCKED_MESSAGE);
            const params = path.match(route[1])!.slice(1);
            ({ status = 200, data } = route[2]({ store, query, params, body: parseBody(config.data), rawBody: config.data }));
            data = JSON.parse(JSON.stringify(data ?? null));
        } catch (err) {
            status = err instanceof DemoHttpError ? err.status : 500;
            data = { message: err instanceof Error ? err.message : 'Demo error', demo: true };
        }

        const response: AxiosResponse = {
            data,
            status,
            statusText: String(status),
            headers: new AxiosHeaders(),
            config,
            request: { demo: true },
        };
        const delay = latency[0] + Math.random() * (latency[1] - latency[0]);

        return new Promise((resolve, reject) => {
            setTimeout(() => {
                if (status >= 200 && status < 300) {
                    resolve(response);
                } else {
                    reject(new AxiosError(
                        (data as { message?: string })?.message || `Request failed with status code ${status}`,
                        status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST,
                        config,
                        response.request,
                        response,
                    ));
                }
            }, delay);
        });
    };
}
