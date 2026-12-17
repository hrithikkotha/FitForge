import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import API from '../api/axios';
import { localDayRangeISO } from '../utils/date';
import { DEMO_IDS } from './demoCatalog';
import { setDemoLatency } from './demoAdapter';
import { DEMO_MUTATION_EVENT, activateGuest, deactivateGuest, type DemoMutationDetail } from './guestSession';
import { guestAdapter, startDemo } from './index';

const DAY = 24 * 60 * 60 * 1000;
const realXHR = globalThis.XMLHttpRequest;
const networkCalls: string[] = [];

beforeAll(() => {
    setDemoLatency(0, 0);
    // Tripwire: any real HTTP attempt during guest mode fails the suite.
    class NoNetworkXHR {
        open(method: string, url: string) { networkCalls.push(`${method} ${url}`); }
        send() { throw new Error('Network access attempted in guest mode'); }
        setRequestHeader() {}
        abort() {}
    }
    globalThis.XMLHttpRequest = NoNetworkXHR as unknown as typeof XMLHttpRequest;
});

afterAll(() => {
    globalThis.XMLHttpRequest = realXHR;
    deactivateGuest();
});

beforeEach(() => {
    startDemo();
    activateGuest(guestAdapter);
});

const errorOf = async (p: Promise<unknown>) => {
    try {
        await p;
    } catch (err) {
        return err as { response: { status: number; data: { message: string } } };
    }
    throw new Error('Expected the request to fail');
};

describe('guest adapter through the real API instance', () => {
    it('serves demo data without touching the network', async () => {
        const { data: me } = await API.get('/auth/me');
        expect(me.displayName).toBe('Alex');
        const { data } = await API.get('/workouts');
        expect(data.sessions.length).toBeGreaterThan(0);
        expect(data.limit).toBe(20);
        expect(data.sessions[0].entries[0].exerciseId).toHaveProperty('muscleGroups');
        const dates = data.sessions.map((s: { date: string }) => new Date(s.date).getTime());
        expect(dates).toEqual([...dates].sort((a, b) => b - a));
        expect(networkCalls).toEqual([]);
    });

    it('logs a meal with server-identical macros and shows it in today\'s range and stats', async () => {
        const seen: DemoMutationDetail[] = [];
        const listener = (e: Event) => seen.push((e as CustomEvent<DemoMutationDetail>).detail);
        window.addEventListener(DEMO_MUTATION_EVENT, listener);

        const { status, data: meal } = await API.post('/meals', {
            date: new Date().toISOString(), mealType: 'lunch', foodItemId: DEMO_IDS.food.chickenBreast, quantity: 150,
        });
        window.removeEventListener(DEMO_MUTATION_EVENT, listener);

        expect(status).toBe(201);
        expect(meal).toMatchObject({ calories: 248, protein: 46.5, carbs: 0, fat: 5.4, foodName: 'Chicken Breast (grilled)' });
        expect(meal.foodItemId).toHaveProperty('name', 'Chicken Breast (grilled)');
        expect(seen.map(s => s.type)).toEqual(['meal.created']);

        const { from, to } = localDayRangeISO(30);
        const { data: list } = await API.get(`/meals?from=${from}&to=${to}`);
        expect(list.meals[0]._id).toBe(meal._id);
        expect(list.limit).toBe(50);

        const { data: stats } = await API.get(`/analytics/nutrition-stats?from=${new Date(Date.now() - 30 * DAY).toISOString()}&to=${new Date().toISOString()}`);
        expect(stats.mealTypeBreakdown.lunch).toBeGreaterThanOrEqual(248);
    });

    it('reflects a new bench session in the heat map, PRs and muscle analytics', async () => {
        const { data: workout } = await API.post('/workouts', { date: new Date().toISOString(), title: 'Push Day', duration: 0, entries: [] });
        await API.put(`/workouts/${workout._id}`, {
            entries: [{ exerciseId: DEMO_IDS.exercise.bench, sets: [{ reps: 8, weight: 60 }], duration: 0, distance: 0 }],
        });
        const range = `from=${new Date(Date.now() - 30 * DAY).toISOString()}&to=${new Date().toISOString()}`;

        const { data: heat } = await API.get(`/analytics/body-heatmap?${range}`);
        expect(heat.muscleFrequency.chest).toBe(5);

        const { data: stats } = await API.get(`/analytics/workout-stats?${range}`);
        const pr = stats.personalRecords.find((p: { exercise: string }) => p.exercise === 'Flat Barbell Bench Press');
        expect(pr.weight).toBe(60);

        const { data: chest } = await API.get(`/analytics/muscle/chest?${range}`);
        expect(new Date(chest.lastTrained).toDateString()).toBe(new Date().toDateString());
        expect(chest.topExercises[0].name).toBe('Flat Barbell Bench Press');
    });

    it('upserts one weigh-in per day, updates current weight and includes it "up to now"', async () => {
        await API.post('/weight', { date: new Date().toISOString(), weight: 77.4, timeOfDay: 'morning' });
        await API.post('/weight', { date: new Date().toISOString(), weight: 77.2, timeOfDay: 'morning' });
        const { data: me } = await API.get('/auth/me');
        expect(me.currentWeight).toBe(77.2);

        const { data } = await API.get('/analytics/weight-stats', {
            params: { from: new Date(Date.now() - 30 * DAY).toISOString(), to: new Date().toISOString() },
        });
        const todays = data.entries.filter((e: { date: string }) => new Date(e.date).toDateString() === new Date().toDateString());
        expect(todays).toHaveLength(1);
        expect(data.stats.currentWeight).toBe(77.2);
    });

    it('computes recipe macros like the server', async () => {
        const { data } = await API.post('/foods', {
            name: 'Chicken & Rice Bowl',
            recipeIngredients: [
                { ingredientId: DEMO_IDS.food.chickenBreast, quantity: 150, servingUnit: 'g' },
                { ingredientId: DEMO_IDS.food.brownRice, quantity: 150, servingUnit: 'g' },
            ],
        });
        // (165*1.5 + 112*1.5) / 300 g * 100
        expect(data).toMatchObject({ isRecipe: true, servingUnit: 'serving', gramsPerServing: 300, caloriesPer100g: 139 });
    });

    it('persists profile goal fields', async () => {
        await API.put('/auth/me', { goalWeight: 70, weightGoalType: 'gain', activityLevel: 'active' });
        const { data } = await API.get('/auth/me');
        expect(data).toMatchObject({ goalWeight: 70, weightGoalType: 'gain', activityLevel: 'active' });
        expect((await errorOf(API.put('/auth/me', { gender: 'robot' }))).response.status).toBe(400);
    });

    it('scripts the AI coach, including a real LOG_MEAL action', async () => {
        const { data } = await API.post('/voice/chat', { message: 'Log 2 boiled eggs for snack', history: '[]' });
        expect(data.actions).toEqual([expect.objectContaining({
            type: 'LOG_MEAL', foodId: DEMO_IDS.food.boiledEgg, quantity: 2, mealType: 'snack',
        })]);
        const { data: answer } = await API.post('/voice/chat', { message: 'How am I doing with my calorie goals this week?' });
        expect(answer.response).toMatch(/kcal/);
        expect(answer.actions).toEqual([]);
    });

    it('fails closed on anything outside the demo without triggering force-logout', async () => {
        const forceLogout = vi.fn();
        window.addEventListener('fitforge_force_logout', forceLogout);
        for (const call of [API.post('/auth/me/otp', { purpose: 'reset_data' }), API.get('/admin/users'), API.get('/super-admin/stats')]) {
            const err = await errorOf(call);
            expect(err.response.status).toBe(403);
            expect(err.response.data.message).not.toMatch(/not authorized|not active|suspended/i);
        }
        await new Promise(r => setTimeout(r, 0));
        window.removeEventListener('fitforge_force_logout', forceLogout);
        expect(forceLogout).not.toHaveBeenCalled();
        expect(networkCalls).toEqual([]);
    });

    it('rejects requests when guest mode is active but no demo backend is registered', async () => {
        activateGuest(undefined as never);
        const err = await errorOf(API.get('/workouts'));
        expect(err).toBeInstanceOf(Error);
        expect(networkCalls).toEqual([]);
    });
});
