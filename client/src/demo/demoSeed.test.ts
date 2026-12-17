import { describe, expect, it } from 'vitest';
import { DEMO_EXERCISES, DEMO_FOODS, DEMO_IDS } from './demoCatalog';
import { bodyHeatmap, weightStats, workoutStats } from './demoAnalytics';
import { createSeedState } from './demoSeed';
import { ALL_MUSCLES } from './types';

const DAY = 24 * 60 * 60 * 1000;
const exerciseById = (id: string) => DEMO_EXERCISES.find(e => e._id === id);
const sameLocalDay = (iso: string, d: Date) => new Date(iso).toDateString() === d.toDateString();

/** BodyMapPage's threshold maths for a period. */
const heatThresholds = (freq: Record<string, number>, days: number) => {
    const scaleMax = Math.max(Math.max(0, ...Object.values(freq)), Math.ceil(days / 7));
    const step = Math.max(1, Math.ceil(scaleMax / 4));
    return [step, step * 2, step * 3];
};

describe('demo catalog', () => {
    it('has unique ids and only valid muscle groups', () => {
        expect(new Set(DEMO_FOODS.map(f => f._id)).size).toBe(DEMO_FOODS.length);
        expect(new Set(DEMO_EXERCISES.map(e => e._id)).size).toBe(DEMO_EXERCISES.length);
        DEMO_EXERCISES.forEach(e => e.muscleGroups.forEach(m => expect(ALL_MUSCLES).toContain(m)));
    });

    it('contains every id the seed, tour and assistant rely on', () => {
        Object.values(DEMO_IDS.food).forEach(id => expect(DEMO_FOODS.some(f => f._id === id)).toBe(true));
        expect(exerciseById(DEMO_IDS.exercise.bench)?.name).toBe('Flat Barbell Bench Press');
    });
});

// Morning, just after midnight and just before midnight: the invariants must hold at any hour.
describe.each([
    new Date(2026, 11, 17, 10, 30),
    new Date(2026, 11, 17, 0, 5),
    new Date(2026, 11, 17, 23, 55),
])('seed at %s', (now) => {
    const state = createSeedState(now, 'test01');

    it('never dates anything in the future', () => {
        [...state.workouts, ...state.meals, ...state.weights].forEach(item => {
            expect(new Date(item.date).getTime()).toBeLessThanOrEqual(now.getTime());
        });
    });

    it('leaves today open for the tour: breakfast only, no workout, no weigh-in', () => {
        const todayMeals = state.meals.filter(m => sameLocalDay(m.date, now));
        expect(todayMeals.length).toBeGreaterThan(0);
        expect(todayMeals.every(m => m.mealType === 'breakfast')).toBe(true);
        expect(state.workouts.some(w => sameLocalDay(w.date, now))).toBe(false);
        expect(state.weights.some(w => sameLocalDay(w.date, now))).toBe(false);
    });

    it('puts chest at 4 sessions so a bench session crosses a heat band', () => {
        const from = new Date(now.getTime() - 30 * DAY);
        const { muscleFrequency } = bodyHeatmap(state.workouts, exerciseById, from, now);
        expect(muscleFrequency.chest).toBe(4);
        expect(Math.max(...Object.values(muscleFrequency))).toBeLessThanOrEqual(5);
        const [, green] = heatThresholds(muscleFrequency, 30);
        expect(muscleFrequency.chest).toBeLessThanOrEqual(green);
        expect(muscleFrequency.chest + 1).toBeGreaterThan(green);
    });

    it('keeps the best bench press below the tour PR of 60 kg', () => {
        const stats = workoutStats(state.workouts, exerciseById, new Date(0), now);
        const bench = stats.personalRecords.find(pr => pr.exercise === 'Flat Barbell Bench Press');
        expect(bench?.weight).toBe(57.5);
    });

    it('trends weight down fast enough to be "on track"', () => {
        const from = new Date(now.getTime() - 30 * DAY);
        const result = weightStats(state.profile, state.weights, state.meals, state.workouts, exerciseById, from, now);
        expect('correlation' in result).toBe(true);
        const avgWeeklyChange = (result.stats as { avgWeeklyChange: number }).avgWeeklyChange;
        expect(avgWeeklyChange).toBeLessThan(0);
        expect(Math.abs(avgWeeklyChange)).toBeGreaterThanOrEqual(state.profile.targetWeeklyChange * 0.7);
    });
});
