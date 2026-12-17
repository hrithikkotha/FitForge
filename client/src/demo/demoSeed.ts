// Deterministic 30-day history for the demo member, generated relative to
// "now" so the charts always cover the last month.
//
// Tour invariants (covered by demoSeed.test.ts):
//  - no workout and no weigh-in today; today's food log holds breakfast only
//  - 30-day body heatmap: chest = 4 sessions and no muscle above 5, so the
//    heatmap thresholds are [2,4,6] and today's bench press moves chest from
//    the green band (≤4) into the orange band (5–6)
//  - best Flat Barbell Bench Press set so far is 57.5 kg (the tour logs 60 kg)
//  - weight trends down ~0.4 kg/week, meeting 70% of the 0.5 kg/week target

import { DEMO_IDS, DEMO_EXERCISES, DEMO_FOODS } from './demoCatalog';
import { computeRecipeMacros, mealMacros } from './demoStore';
import type {
    DemoFood, DemoMeal, DemoProfile, DemoSet, DemoState, DemoWeight, DemoWorkout, DemoWorkoutEntry, MealType,
} from './types';

const foodById = new Map(DEMO_FOODS.map(f => [f._id, f]));
const exerciseByName = new Map(DEMO_EXERCISES.map(e => [e.name, e]));

export const randomSessionId = () => Math.random().toString(36).slice(2, 8);

/** Local noon `daysAgo` days before `now` (stays on the same calendar day in every timezone). */
const dayAt = (now: Date, daysAgo: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, 12, 0, 0, 0);

/** A moment earlier today that is guaranteed not to be in the future. */
const earlierToday = (now: Date) => {
    const breakfast = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 8, 0, 0, 0);
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 1, 0, 0);
    const candidate = Math.min(breakfast.getTime(), now.getTime() - 60_000);
    return new Date(Math.max(candidate, startOfDay.getTime()));
};

const sets = (count: number, reps: number, weight: number): DemoSet[] =>
    Array.from({ length: count }, () => ({ reps, weight }));

const strength = (name: string, s: DemoSet[]): DemoWorkoutEntry => {
    const ex = exerciseByName.get(name);
    if (!ex) throw new Error(`Unknown demo exercise ${name}`);
    return { exerciseId: ex._id, sets: s, duration: 0, distance: 0, caloriesBurned: 0 };
};

const f = (key: string) => `demo-food-${key}`;
type MenuItem = [foodId: string, quantity: number, mealType: MealType];

// Four rotating day menus (~1.8–1.9k kcal) built from the demo catalog.
const MENUS: MenuItem[][] = [
    [
        [DEMO_IDS.food.oats, 60, 'breakfast'], [DEMO_IDS.food.milk, 200, 'breakfast'], [DEMO_IDS.food.banana, 1, 'breakfast'],
        [f('chicken-curry'), 200, 'lunch'], [DEMO_IDS.food.brownRice, 180, 'lunch'], [f('mixed-vegetable-salad'), 100, 'lunch'],
        [DEMO_IDS.food.greekYogurt, 150, 'snack'], [f('almonds'), 20, 'snack'],
        [f('dal-tadka'), 200, 'dinner'], [f('whole-wheat-roti'), 2, 'dinner'], [f('sauteed-spinach'), 100, 'dinner'], [f('ghee'), 1, 'dinner'],
    ],
    [
        [f('idli'), 4, 'breakfast'], [f('sambar'), 200, 'breakfast'], [f('masala-chai'), 1, 'breakfast'],
        [f('rajma-curry'), 200, 'lunch'], [f('white-rice'), 180, 'lunch'], [f('curd'), 100, 'lunch'],
        [f('protein-bar'), 1, 'snack'], [f('apple'), 1, 'snack'],
        [f('grilled-salmon'), 150, 'dinner'], [f('quinoa'), 150, 'dinner'], [f('broccoli'), 150, 'dinner'],
    ],
    [
        [DEMO_IDS.food.boiledEgg, 3, 'breakfast'], [f('whole-wheat-bread'), 2, 'breakfast'], [f('peanut-butter'), 1, 'breakfast'],
        [f('chicken-biryani'), 300, 'lunch'], [f('mixed-vegetable-salad'), 100, 'lunch'],
        [DEMO_IDS.food.whey, 1, 'snack'], [DEMO_IDS.food.banana, 1, 'snack'],
        [f('paneer'), 100, 'dinner'], [f('whole-wheat-roti'), 2, 'dinner'], [f('broccoli'), 100, 'dinner'],
    ],
    [
        [f('poha'), 250, 'breakfast'], [f('masala-chai'), 1, 'breakfast'],
        [f('chole'), 200, 'lunch'], [f('whole-wheat-roti'), 2, 'lunch'], [f('curd'), 150, 'lunch'],
        [f('walnuts'), 20, 'snack'], [f('orange'), 1, 'snack'],
        [DEMO_IDS.food.chickenBreast, 180, 'dinner'], [f('sweet-potato'), 200, 'dinner'], [f('sauteed-spinach'), 100, 'dinner'],
    ],
];

/** Occasional treats so the meal-quality score varies day to day. */
const TREATS: Record<number, MenuItem[]> = {
    8: [[f('samosa'), 1, 'snack']],
    21: [[f('samosa'), 1, 'snack'], [f('gulab-jamun'), 1, 'snack']],
};
const MEAL_REST_DAYS = new Set([3, 10, 17, 24]);
const WEIGH_IN_SKIP_DAYS = new Set([3, 5, 10, 12, 17, 19, 24]);
export const TODAY_BREAKFAST: MenuItem[] = [
    [DEMO_IDS.food.oats, 60, 'breakfast'], [DEMO_IDS.food.milk, 200, 'breakfast'], [DEMO_IDS.food.banana, 1, 'breakfast'],
];

export function createSeedState(now: Date = new Date(), sessionId: string = randomSessionId()): DemoState {
    let counter = 0;
    const id = (prefix: string) => `${prefix}-${sessionId}-${(++counter).toString(36)}`;
    const userId = `demo-${sessionId}`;
    const stamp = (d: Date) => ({ date: d.toISOString(), createdAt: d.toISOString(), updatedAt: d.toISOString() });

    const profile: DemoProfile = {
        _id: userId,
        username: 'alex.demo',
        email: 'alex@example.com',
        displayName: 'Alex',
        currentWeight: 77.6,
        goalWeight: 72,
        weightGoalType: 'lose',
        targetWeeklyChange: 0.5,
        activityLevel: 'moderate',
        gender: 'male',
        height: 175,
        age: 29,
        dailyCalorieGoal: 2100,
        role: 'user',
        status: 'active',
        gymName: '',
        adminId: null,
        emailVerified: true,
    };

    // ── Workouts: Push / Pull / Legs × 4 weeks + one run ─────────────────────
    const workouts: DemoWorkout[] = [];
    const addWorkout = (daysAgo: number, title: string, duration: number, entries: DemoWorkoutEntry[]) => {
        workouts.push({ _id: id('demo-w'), userId, title, duration, notes: '', entries, ...stamp(dayAt(now, daysAgo)) });
    };
    [27, 20, 13, 6].forEach((d, i) => addWorkout(d, 'Push Day', 55 + i * 2, [
        strength('Flat Barbell Bench Press', sets(3, 8, 50 + i * 2.5)),
        strength('Overhead Barbell Press', sets(3, 8, 32.5 + i * 2.5)),
        strength('Cable Tricep Pushdown', sets(3, 12, 22.5 + i * 2.5)),
    ]));
    [25, 18, 11, 4].forEach((d, i) => addWorkout(d, 'Pull Day', 50 + i * 2, [
        strength('Barbell Bent-Over Row', sets(3, 8, 50 + i * 2.5)),
        strength('Lat Pulldown', sets(3, 10, 45 + i * 2.5)),
        strength('Barbell Curl', sets(3, 10, 22.5 + i * 2.5)),
    ]));
    [23, 16, 9, 2].forEach((d, i) => addWorkout(d, 'Leg Day', 60 + i * 2, [
        strength('Barbell Back Squat', sets(3, 6, 75 + i * 5)),
        strength('Romanian Deadlift', sets(3, 8, 70 + i * 5)),
        strength('Leg Press', sets(3, 10, 110 + i * 10)),
        strength('Standing Calf Raise', sets(3, 15, 40)),
        strength('Plank', sets(3, 45, 0)),
    ]));
    const running = exerciseByName.get('Running')!;
    addWorkout(14, 'Easy 5K', 32, [{ exerciseId: running._id, sets: [], duration: 30, distance: 5.2, caloriesBurned: 0 }]);

    // ── Custom recipe ─────────────────────────────────────────────────────────
    const recipeIngredients = [
        { ingredientId: DEMO_IDS.food.oats, quantity: 50, servingUnit: 'g' },
        { ingredientId: DEMO_IDS.food.greekYogurt, quantity: 150, servingUnit: 'g' },
        { ingredientId: DEMO_IDS.food.whey, quantity: 1, servingUnit: 'scoop' },
        { ingredientId: DEMO_IDS.food.banana, quantity: 1, servingUnit: 'piece' },
    ];
    const macros = computeRecipeMacros(recipeIngredients, fid => foodById.get(fid))!;
    const recipe: DemoFood = {
        _id: id('demo-cfood'),
        name: 'Protein Overnight Oats',
        caloriesPer100g: macros.cals,
        proteinPer100g: macros.protein,
        carbsPer100g: macros.carbs,
        fatPer100g: macros.fat,
        servingUnit: 'serving',
        gramsPerServing: macros.totalGrams,
        isDefault: false,
        userId,
        isRecipe: true,
        recipeIngredients,
    };

    // ── Meals ────────────────────────────────────────────────────────────────
    const meals: DemoMeal[] = [];
    const addMeal = (date: Date, [foodId, quantity, mealType]: MenuItem) => {
        const food = foodById.get(foodId);
        if (!food) throw new Error(`Unknown demo food ${foodId}`);
        meals.push({
            _id: id('demo-m'), userId, mealType, foodItemId: foodId, foodName: food.name,
            quantity, servingUnit: food.servingUnit, ...mealMacros(food, quantity), ...stamp(date),
        });
    };
    for (let d = 29; d >= 1; d--) {
        if (MEAL_REST_DAYS.has(d)) continue;
        const date = dayAt(now, d);
        MENUS[d % MENUS.length].forEach(item => addMeal(date, item));
        (TREATS[d] || []).forEach(item => addMeal(date, item));
    }
    TODAY_BREAKFAST.forEach(item => addMeal(earlierToday(now), item));

    // ── Weigh-ins: 79.2 → 77.6 kg with deterministic noise ───────────────────
    const weights: DemoWeight[] = [];
    for (let d = 29; d >= 1; d--) {
        if (WEIGH_IN_SKIP_DAYS.has(d)) continue;
        const trend = 77.6 + ((d - 1) / 28) * 1.6;
        const noise = d === 1 || d === 29 ? 0 : Math.round(Math.sin(d * 1.7) * 0.25 * 10) / 10;
        weights.push({
            _id: id('demo-wt'), userId, weight: Math.round((trend + noise) * 10) / 10,
            notes: d === 15 ? 'Felt a bit bloated' : '', timeOfDay: 'morning', ...stamp(dayAt(now, d)),
        });
    }

    return {
        version: 1,
        sessionId,
        counter,
        profile,
        workouts,
        meals,
        weights,
        customFoods: [recipe],
        customExercises: [],
    };
}
