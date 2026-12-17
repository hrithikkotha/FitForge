// In-memory demo database. Every write mirrors the corresponding Express
// route (server/routes/*.js) so pages see identical data and side effects.

import { DEMO_EXERCISES, DEMO_FOODS } from './demoCatalog';
import {
    DEMO_MUTATION_EVENT, GUEST_SESSION_KEY, sessionSet,
    type DemoMutationDetail, type DemoMutationType,
} from './guestSession';
import type {
    DemoExercise, DemoFood, DemoMeal, DemoProfile, DemoRecipeIngredient,
    DemoState, DemoWorkout, DemoWorkoutEntry, MealType, TimeOfDay,
} from './types';

const catalogFoodById = new Map(DEMO_FOODS.map(f => [f._id, f]));
const catalogExerciseById = new Map(DEMO_EXERCISES.map(e => [e._id, e]));

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const nowIso = () => new Date().toISOString();
const num = (v: unknown, fallback = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
};

/** Error carrying an HTTP status; the adapter turns it into an axios error. */
export class DemoHttpError extends Error {
    status: number;
    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

// Mirrors computeRecipeMacros in server/routes/foods.js
export function computeRecipeMacros(ingredients: DemoRecipeIngredient[], findFood: (id: string) => DemoFood | undefined) {
    let cals = 0, protein = 0, carbs = 0, fat = 0, totalGrams = 0;
    for (const ri of ingredients) {
        const ing = findFood(String(ri.ingredientId));
        if (!ing) continue;
        const grams = ri.quantity * (ing.gramsPerServing || 1);
        totalGrams += grams;
        const mult = grams / 100;
        cals += ing.caloriesPer100g * mult;
        protein += ing.proteinPer100g * mult;
        carbs += ing.carbsPer100g * mult;
        fat += ing.fatPer100g * mult;
    }
    if (totalGrams === 0) return null;
    return {
        cals: Math.round(cals / totalGrams * 100),
        protein: Math.round((protein / totalGrams * 100) * 10) / 10,
        carbs: Math.round((carbs / totalGrams * 100) * 10) / 10,
        fat: Math.round((fat / totalGrams * 100) * 10) / 10,
        totalGrams,
    };
}

// Mirrors the macro maths in POST/PUT /api/meals
export function mealMacros(food: DemoFood, quantity: number) {
    const mult = (quantity * (food.gramsPerServing || 1)) / 100;
    return {
        calories: Math.round(food.caloriesPer100g * mult),
        protein: Math.round(food.proteinPer100g * mult * 10) / 10,
        carbs: Math.round(food.carbsPer100g * mult * 10) / 10,
        fat: Math.round(food.fatPer100g * mult * 10) / 10,
    };
}

const normaliseEntries = (entries: unknown): DemoWorkoutEntry[] => {
    if (!Array.isArray(entries)) return [];
    return entries.map((raw) => {
        const e = raw as Record<string, unknown>;
        const exRef = e.exerciseId as string | { _id?: string } | undefined;
        const exerciseId = typeof exRef === 'object' && exRef ? String(exRef._id) : String(exRef ?? '');
        const sets = Array.isArray(e.sets) ? e.sets : [];
        return {
            exerciseId,
            sets: sets.map(s => ({ reps: num((s as Record<string, unknown>).reps), weight: num((s as Record<string, unknown>).weight) })),
            duration: num(e.duration),
            distance: num(e.distance),
            caloriesBurned: num(e.caloriesBurned),
        };
    });
};

export class DemoStore {
    state: DemoState;

    constructor(state: DemoState) {
        this.state = state;
    }

    // ── infrastructure ───────────────────────────────────────────────────────
    get userId() { return this.state.profile._id; }

    newId(prefix: string) {
        this.state.counter += 1;
        return `${prefix}-${this.state.sessionId}-${this.state.counter.toString(36)}`;
    }

    persist() {
        sessionSet(GUEST_SESSION_KEY, JSON.stringify(this.state));
    }

    private commit(type: DemoMutationType, payload?: unknown) {
        this.persist();
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent<DemoMutationDetail>(DEMO_MUTATION_EVENT, { detail: { type, payload } }));
        }
    }

    // ── lookups ──────────────────────────────────────────────────────────────
    findFood = (id: string): DemoFood | undefined =>
        catalogFoodById.get(id) ?? this.state.customFoods.find(f => f._id === id);

    findExercise = (id: string): DemoExercise | undefined =>
        catalogExerciseById.get(id) ?? this.state.customExercises.find(e => e._id === id);

    allFoods(): DemoFood[] {
        return [...DEMO_FOODS, ...this.state.customFoods];
    }

    allExercises(): DemoExercise[] {
        return [...DEMO_EXERCISES, ...this.state.customExercises];
    }

    // ── population (mirrors mongoose .populate) ──────────────────────────────
    populateFood(food: DemoFood) {
        return {
            ...clone(food),
            recipeIngredients: food.recipeIngredients.map(ri => ({
                ...ri,
                ingredientId: this.findFood(ri.ingredientId) ? clone(this.findFood(ri.ingredientId)) : null,
            })),
        };
    }

    populateMeal(meal: DemoMeal) {
        const food = this.findFood(meal.foodItemId);
        return { ...clone(meal), foodItemId: food ? this.populateFood(food) : null };
    }

    populateWorkout(workout: DemoWorkout) {
        return {
            ...clone(workout),
            entries: workout.entries.map(e => ({
                ...clone(e),
                exerciseId: this.findExercise(e.exerciseId) ? clone(this.findExercise(e.exerciseId)) : null,
            })),
        };
    }

    // ── profile (/auth/me) ───────────────────────────────────────────────────
    getProfile(): DemoProfile {
        return clone(this.state.profile);
    }

    updateProfile(body: Record<string, unknown>): DemoProfile {
        const p = this.state.profile;
        if (typeof body.displayName === 'string' && body.displayName) p.displayName = body.displayName;
        const enums: Record<string, readonly string[]> = {
            weightGoalType: ['lose', 'gain', 'maintain'],
            activityLevel: ['sedentary', 'light', 'moderate', 'active', 'very_active'],
            gender: ['male', 'female', 'other'],
        };
        for (const [field, allowed] of Object.entries(enums)) {
            const v = body[field];
            if (v === undefined) continue;
            if (typeof v !== 'string' || !allowed.includes(v)) throw new DemoHttpError(400, `Invalid ${field}`);
            (p as unknown as Record<string, unknown>)[field] = v;
        }
        for (const field of ['currentWeight', 'goalWeight', 'targetWeeklyChange', 'height', 'age', 'dailyCalorieGoal'] as const) {
            if (body[field] !== undefined) p[field] = num(body[field], p[field]);
        }
        this.commit('profile.updated', this.getProfile());
        return this.getProfile();
    }

    // ── exercises ────────────────────────────────────────────────────────────
    createExercise(body: Record<string, unknown>): DemoExercise {
        const name = String(body.name ?? '').trim();
        if (!name) throw new DemoHttpError(500, 'Exercise validation failed: name: Exercise name is required');
        const exercise: DemoExercise = {
            _id: this.newId('demo-cex'),
            name,
            category: (['strength', 'cardio', 'bodyweight'].includes(String(body.category)) ? body.category : 'strength') as DemoExercise['category'],
            muscleGroups: (Array.isArray(body.muscleGroups) ? body.muscleGroups : []) as DemoExercise['muscleGroups'],
            isDefault: false,
            userId: this.userId,
        };
        this.state.customExercises.push(exercise);
        this.commit('exercise.created', exercise);
        return clone(exercise);
    }

    // ── workouts ─────────────────────────────────────────────────────────────
    getWorkout(id: string) {
        const w = this.state.workouts.find(x => x._id === id);
        if (!w) throw new DemoHttpError(404, 'Workout not found');
        return w;
    }

    createWorkout(body: Record<string, unknown>) {
        const ts = nowIso();
        const workout: DemoWorkout = {
            _id: this.newId('demo-w'),
            userId: this.userId,
            date: body.date ? new Date(String(body.date)).toISOString() : ts,
            title: body.title === undefined ? 'Workout' : String(body.title),
            duration: num(body.duration),
            notes: body.notes === undefined ? '' : String(body.notes),
            entries: normaliseEntries(body.entries),
            createdAt: ts,
            updatedAt: ts,
        };
        this.state.workouts.push(workout);
        this.commit('workout.created', this.populateWorkout(workout));
        return this.populateWorkout(workout);
    }

    updateWorkout(id: string, body: Record<string, unknown>) {
        const w = this.getWorkout(id);
        if (body.date != null) w.date = new Date(String(body.date)).toISOString();
        if (body.title != null) w.title = String(body.title);
        if (body.duration != null) w.duration = num(body.duration);
        if (body.notes != null) w.notes = String(body.notes);
        if (body.entries != null) w.entries = normaliseEntries(body.entries);
        w.updatedAt = nowIso();
        this.commit('workout.updated', this.populateWorkout(w));
        return this.populateWorkout(w);
    }

    deleteWorkout(id: string) {
        this.getWorkout(id);
        this.state.workouts = this.state.workouts.filter(w => w._id !== id);
        this.commit('workout.deleted', { _id: id });
    }

    // ── foods ────────────────────────────────────────────────────────────────
    createFood(body: Record<string, unknown>) {
        const recipeIngredients = (Array.isArray(body.recipeIngredients) ? body.recipeIngredients : [])
            .map(r => ({
                ingredientId: String((r as Record<string, unknown>).ingredientId),
                quantity: num((r as Record<string, unknown>).quantity, 1),
                servingUnit: String((r as Record<string, unknown>).servingUnit ?? 'g'),
            }));
        const isRecipe = recipeIngredients.length > 0;
        let cals = num(body.caloriesPer100g, NaN);
        let protein = num(body.proteinPer100g);
        let carbs = num(body.carbsPer100g);
        let fat = num(body.fatPer100g);
        let totalGrams = num(body.gramsPerServing, 1) || 1;
        if (isRecipe) {
            const macros = computeRecipeMacros(recipeIngredients, this.findFood);
            if (macros) {
                cals = macros.cals;
                protein = macros.protein;
                carbs = macros.carbs;
                fat = macros.fat;
                totalGrams = macros.totalGrams;
            }
        }
        const name = String(body.name ?? '').trim();
        if (!name || !Number.isFinite(cals)) throw new DemoHttpError(500, 'FoodItem validation failed');
        const food: DemoFood = {
            _id: this.newId('demo-cfood'),
            name,
            caloriesPer100g: cals,
            proteinPer100g: protein,
            carbsPer100g: carbs,
            fatPer100g: fat,
            servingUnit: (isRecipe ? 'serving' : (body.servingUnit || 'g')) as DemoFood['servingUnit'],
            gramsPerServing: totalGrams,
            isDefault: false,
            userId: this.userId,
            isRecipe,
            recipeIngredients,
            isAiEstimated: Boolean(body.isAiEstimated),
            aiEstimateNote: (body.aiEstimateNote as string) ?? null,
        };
        this.state.customFoods.push(food);
        this.commit('food.created', this.populateFood(food));
        return this.populateFood(food);
    }

    private ownFood(id: string, verb: string) {
        const food = this.findFood(id);
        if (!food) throw new DemoHttpError(404, 'Food not found');
        if (food.isDefault || food.userId !== this.userId) throw new DemoHttpError(403, `You cannot ${verb} this food item`);
        return food;
    }

    updateFood(id: string, body: Record<string, unknown>) {
        const food = this.ownFood(id, 'edit');
        if (body.name != null) food.name = String(body.name);
        const ingredients = Array.isArray(body.recipeIngredients) ? body.recipeIngredients : [];
        if (ingredients.length > 0) {
            food.recipeIngredients = ingredients.map(r => ({
                ingredientId: String((r as Record<string, unknown>).ingredientId),
                quantity: num((r as Record<string, unknown>).quantity, 1),
                servingUnit: String((r as Record<string, unknown>).servingUnit ?? 'g'),
            }));
            const macros = computeRecipeMacros(food.recipeIngredients, this.findFood);
            if (macros) {
                food.caloriesPer100g = macros.cals;
                food.proteinPer100g = macros.protein;
                food.carbsPer100g = macros.carbs;
                food.fatPer100g = macros.fat;
                food.gramsPerServing = macros.totalGrams;
            }
            food.isRecipe = true;
            food.servingUnit = 'serving';
        } else {
            if (body.caloriesPer100g != null) food.caloriesPer100g = num(body.caloriesPer100g);
            if (body.proteinPer100g != null) food.proteinPer100g = num(body.proteinPer100g);
            if (body.carbsPer100g != null) food.carbsPer100g = num(body.carbsPer100g);
            if (body.fatPer100g != null) food.fatPer100g = num(body.fatPer100g);
            if (body.servingUnit != null) food.servingUnit = body.servingUnit as DemoFood['servingUnit'];
            if (body.gramsPerServing != null) food.gramsPerServing = num(body.gramsPerServing, 1);
        }
        this.commit('food.updated', this.populateFood(food));
        return this.populateFood(food);
    }

    deleteFood(id: string) {
        this.ownFood(id, 'delete');
        this.state.customFoods = this.state.customFoods.filter(f => f._id !== id);
        this.commit('food.deleted', { _id: id });
    }

    // ── meals ────────────────────────────────────────────────────────────────
    createMeal(body: Record<string, unknown>) {
        const food = this.findFood(String(body.foodItemId));
        if (!food) throw new DemoHttpError(404, 'Food item not found');
        const quantity = num(body.quantity, NaN);
        const mealType = String(body.mealType) as MealType;
        if (!Number.isFinite(quantity) || !['breakfast', 'lunch', 'dinner', 'snack'].includes(mealType) || !body.date) {
            throw new DemoHttpError(500, 'MealEntry validation failed');
        }
        const ts = nowIso();
        const meal: DemoMeal = {
            _id: this.newId('demo-m'),
            userId: this.userId,
            date: new Date(String(body.date)).toISOString(),
            mealType,
            foodItemId: food._id,
            foodName: food.name,
            quantity,
            servingUnit: food.servingUnit || 'g',
            ...mealMacros(food, quantity),
            createdAt: ts,
            updatedAt: ts,
        };
        this.state.meals.push(meal);
        this.commit('meal.created', this.populateMeal(meal));
        return this.populateMeal(meal);
    }

    updateMeal(id: string, body: Record<string, unknown>) {
        const meal = this.state.meals.find(m => m._id === id);
        if (!meal) throw new DemoHttpError(404, 'Meal not found');
        if (body.foodItemId) {
            const food = this.findFood(String(body.foodItemId));
            if (!food) throw new DemoHttpError(404, 'Food item not found');
            const qty = body.quantity != null ? num(body.quantity) : meal.quantity;
            Object.assign(meal, {
                foodItemId: food._id,
                foodName: food.name,
                quantity: qty,
                servingUnit: food.servingUnit || 'g',
                ...mealMacros(food, qty),
            });
        }
        if (body.date != null) meal.date = new Date(String(body.date)).toISOString();
        if (body.mealType != null) meal.mealType = body.mealType as MealType;
        meal.updatedAt = nowIso();
        this.commit('meal.updated', this.populateMeal(meal));
        return this.populateMeal(meal);
    }

    deleteMeal(id: string) {
        if (!this.state.meals.some(m => m._id === id)) throw new DemoHttpError(404, 'Meal not found');
        this.state.meals = this.state.meals.filter(m => m._id !== id);
        this.commit('meal.deleted', { _id: id });
    }

    // ── weight (mirrors server/routes/weight.js) ─────────────────────────────
    private syncCurrentWeight() {
        const latest = [...this.state.weights].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
        this.state.profile.currentWeight = latest ? latest.weight : 0;
    }

    logWeight(body: Record<string, unknown>) {
        const weight = num(body.weight);
        if (!weight || weight <= 0) throw new DemoHttpError(400, 'Valid weight is required');
        const entryDate = body.date ? new Date(String(body.date)) : new Date();
        if (isNaN(entryDate.getTime())) throw new DemoHttpError(400, 'Invalid date');
        const start = new Date(entryDate); start.setHours(0, 0, 0, 0);
        const end = new Date(entryDate); end.setHours(23, 59, 59, 999);

        const ts = nowIso();
        let entry = this.state.weights.find(w => {
            const t = new Date(w.date).getTime();
            return t >= start.getTime() && t <= end.getTime();
        });
        if (entry) {
            entry.weight = weight;
            if (body.notes !== undefined) entry.notes = String(body.notes);
            if (body.timeOfDay) entry.timeOfDay = body.timeOfDay as TimeOfDay;
            entry.updatedAt = ts;
        } else {
            entry = {
                _id: this.newId('demo-wt'),
                userId: this.userId,
                date: entryDate.toISOString(),
                weight,
                notes: body.notes ? String(body.notes) : '',
                timeOfDay: (body.timeOfDay || 'morning') as TimeOfDay,
                createdAt: ts,
                updatedAt: ts,
            };
            this.state.weights.push(entry);
        }
        this.syncCurrentWeight();
        this.commit('weight.logged', clone(entry));
        return clone(entry);
    }

    updateWeight(id: string, body: Record<string, unknown>) {
        const entry = this.state.weights.find(w => w._id === id);
        if (!entry) throw new DemoHttpError(404, 'Weight entry not found');
        if (body.weight !== undefined) entry.weight = num(body.weight, entry.weight);
        if (body.notes !== undefined) entry.notes = String(body.notes);
        if (body.timeOfDay !== undefined) entry.timeOfDay = body.timeOfDay as TimeOfDay;
        entry.updatedAt = nowIso();
        this.syncCurrentWeight();
        this.commit('weight.updated', clone(entry));
        return clone(entry);
    }

    deleteWeight(id: string) {
        if (!this.state.weights.some(w => w._id === id)) throw new DemoHttpError(404, 'Weight entry not found');
        this.state.weights = this.state.weights.filter(w => w._id !== id);
        this.syncCurrentWeight();
        this.commit('weight.deleted', { _id: id });
    }
}
