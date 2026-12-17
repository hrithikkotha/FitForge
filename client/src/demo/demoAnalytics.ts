// Client-side port of server/routes/analytics.js and server/utils/calorieCalculator.js.
//
// Keep these in lock-step with the server: the demo must show exactly what a
// real account would. Each function names the route it mirrors.

import type { DemoExercise, DemoMeal, DemoProfile, DemoWeight, DemoWorkout } from './types';
import { ALL_MUSCLES } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

const utcDateKey = (iso: string) => new Date(iso).toISOString().split('T')[0];
const inRange = (iso: string, from: Date, to: Date) => {
    const t = new Date(iso).getTime();
    return t >= from.getTime() && t <= to.getTime();
};
const byDateAsc = <T extends { date: string }>(a: T, b: T) =>
    new Date(a.date).getTime() - new Date(b.date).getTime();

type ExerciseLookup = (id: string) => DemoExercise | undefined;

// ── calorieCalculator.js ─────────────────────────────────────────────────────
const MET_VALUES: Record<string, number> = {
    strength: 6.0,
    cardio: 7.0,
    bodyweight: 4.0,
};

export function calculateCaloriesBurned(exercise: DemoExercise | undefined, duration: number, weightKg: number): number {
    if (!duration || !weightKg || duration <= 0 || weightKg <= 0) return 0;
    const met = MET_VALUES[exercise?.category || 'cardio'] || MET_VALUES.cardio;
    return Math.round(met * weightKg * (duration / 60));
}

export function calculateBMR(weightKg: number, heightCm: number, age: number, gender: string): number {
    if (!weightKg || !heightCm || !age || weightKg <= 0 || heightCm <= 0 || age <= 0) return 0;
    return gender === 'male'
        ? Math.round((10 * weightKg) + (6.25 * heightCm) - (5 * age) + 5)
        : Math.round((10 * weightKg) + (6.25 * heightCm) - (5 * age) - 161);
}

export function calculateTDEE(bmr: number, activityLevel: string): number {
    const multipliers: Record<string, number> = {
        sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, very_active: 1.9,
    };
    return Math.round(bmr * (multipliers[activityLevel] || multipliers.moderate));
}

export function calculateSmoothedWeight(entries: { weight: number }[], index: number): number {
    const windowSize = 7;
    const start = Math.max(0, index - Math.floor(windowSize / 2));
    const end = Math.min(entries.length, start + windowSize);
    const window = entries.slice(start, end);
    const sum = window.reduce((acc, e) => acc + e.weight, 0);
    return Number((sum / window.length).toFixed(2));
}

export function calculateExpectedWeightChange(avgDailyBalance: number, days: number): number {
    return Number(((avgDailyBalance * days) / 7700).toFixed(2));
}

// ── GET /analytics/workout-stats ─────────────────────────────────────────────
export function workoutStats(workouts: DemoWorkout[], exerciseById: ExerciseLookup, from: Date, to: Date) {
    const sessions = workouts.filter(w => inRange(w.date, from, to)).sort(byDateAsc);

    let totalDuration = 0;
    let totalSets = 0;
    let totalVolume = 0;
    const personalRecords: Record<string, { weight: number; reps: number; date: string }> = {};
    const volumeOverTime: { date: string; volume: number; title: string }[] = [];

    sessions.forEach(session => {
        totalDuration += session.duration || 0;
        let sessionVolume = 0;
        session.entries.forEach(entry => {
            const exercise = exerciseById(entry.exerciseId);
            (entry.sets || []).forEach(set => {
                totalSets++;
                const vol = (set.reps || 0) * (set.weight || 0);
                totalVolume += vol;
                sessionVolume += vol;
                if (exercise) {
                    const pr = personalRecords[exercise.name];
                    if (!pr || set.weight > pr.weight) {
                        personalRecords[exercise.name] = { weight: set.weight, reps: set.reps, date: session.date };
                    }
                }
            });
        });
        volumeOverTime.push({ date: session.date, volume: sessionVolume, title: session.title });
    });

    const prs = Object.entries(personalRecords)
        .map(([exercise, data]) => ({ exercise, ...data }))
        .sort((a, b) => b.weight - a.weight);

    return {
        period: { from: from.toISOString(), to: to.toISOString() },
        totalSessions: sessions.length,
        totalDuration,
        totalSets,
        totalVolume,
        avgSessionDuration: sessions.length > 0 ? Math.round(totalDuration / sessions.length) : 0,
        personalRecords: prs,
        volumeOverTime,
    };
}

// ── GET /analytics/nutrition-stats ───────────────────────────────────────────
export function nutritionStats(allMeals: DemoMeal[], from: Date, to: Date) {
    const meals = allMeals.filter(m => inRange(m.date, from, to)).sort(byDateAsc);

    const dailyMap: Record<string, { calories: number; protein: number; carbs: number; fat: number; meals: number }> = {};
    meals.forEach(meal => {
        const key = utcDateKey(meal.date);
        if (!dailyMap[key]) dailyMap[key] = { calories: 0, protein: 0, carbs: 0, fat: 0, meals: 0 };
        dailyMap[key].calories += meal.calories;
        dailyMap[key].protein += meal.protein;
        dailyMap[key].carbs += meal.carbs;
        dailyMap[key].fat += meal.fat;
        dailyMap[key].meals += 1;
    });

    const dailyTrend = Object.entries(dailyMap)
        .map(([date, data]) => ({ date, ...data }))
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    const totalCalories = meals.reduce((s, m) => s + m.calories, 0);
    const totalProtein = meals.reduce((s, m) => s + m.protein, 0);
    const totalCarbs = meals.reduce((s, m) => s + m.carbs, 0);
    const totalFat = meals.reduce((s, m) => s + m.fat, 0);
    const daysTracked = Object.keys(dailyMap).length;

    const mealTypeBreakdown: Record<string, number> = { breakfast: 0, lunch: 0, dinner: 0, snack: 0 };
    meals.forEach(m => { mealTypeBreakdown[m.mealType] = (mealTypeBreakdown[m.mealType] || 0) + m.calories; });

    return {
        period: { from: from.toISOString(), to: to.toISOString() },
        totalCalories,
        totalProtein: Math.round(totalProtein * 10) / 10,
        totalCarbs: Math.round(totalCarbs * 10) / 10,
        totalFat: Math.round(totalFat * 10) / 10,
        daysTracked,
        avgDailyCalories: daysTracked > 0 ? Math.round(totalCalories / daysTracked) : 0,
        avgDailyProtein: daysTracked > 0 ? Math.round(totalProtein / daysTracked * 10) / 10 : 0,
        dailyTrend,
        mealTypeBreakdown,
    };
}

// ── GET /analytics/body-heatmap ──────────────────────────────────────────────
export function bodyHeatmap(workouts: DemoWorkout[], exerciseById: ExerciseLookup, from: Date, to: Date) {
    const muscleCount: Record<string, number> = {};
    ALL_MUSCLES.forEach(m => { muscleCount[m] = 0; });

    workouts.filter(w => inRange(w.date, from, to)).forEach(session => {
        const sessionMuscles = new Set<string>();
        session.entries.forEach(entry => {
            exerciseById(entry.exerciseId)?.muscleGroups.forEach(mg => sessionMuscles.add(mg));
        });
        sessionMuscles.forEach(m => { if (muscleCount[m] !== undefined) muscleCount[m]++; });
    });

    return { period: { from: from.toISOString(), to: to.toISOString() }, muscleFrequency: muscleCount };
}

// ── GET /analytics/muscle/:muscleGroup ───────────────────────────────────────
export function muscleStats(
    workouts: DemoWorkout[],
    exercises: DemoExercise[],
    exerciseById: ExerciseLookup,
    muscleGroup: string,
    from: Date,
    to: Date,
) {
    const exerciseIds = new Set(exercises.filter(e => (e.muscleGroups as string[]).includes(muscleGroup)).map(e => e._id));
    const sessions = workouts
        .filter(w => inRange(w.date, from, to) && w.entries.some(e => exerciseIds.has(e.exerciseId)))
        .sort(byDateAsc);

    let totalSets = 0, totalReps = 0, totalVolume = 0, totalDuration = 0;
    const breakdown: Record<string, { sets: number; reps: number; volume: number; sessions: number }> = {};
    const sessionDates: string[] = [];

    sessions.forEach(session => {
        let relevant = false;
        session.entries.forEach(entry => {
            const exercise = exerciseById(entry.exerciseId);
            if (!exercise || !(exercise.muscleGroups as string[]).includes(muscleGroup)) return;
            relevant = true;
            const b = breakdown[exercise.name] ??= { sets: 0, reps: 0, volume: 0, sessions: 0 };
            b.sessions += 1;
            (entry.sets || []).forEach(set => {
                totalSets++;
                totalReps += set.reps || 0;
                totalVolume += (set.reps || 0) * (set.weight || 0);
                b.sets++;
                b.reps += set.reps || 0;
                b.volume += (set.reps || 0) * (set.weight || 0);
            });
            if (entry.duration) totalDuration += entry.duration;
        });
        if (relevant) sessionDates.push(session.date);
    });

    const topExercises = Object.entries(breakdown)
        .map(([name, stats]) => ({ name, ...stats }))
        .sort((a, b) => b.volume - a.volume)
        .slice(0, 10);

    const lastTrained = sessionDates.length > 0
        ? new Date(Math.max(...sessionDates.map(d => new Date(d).getTime()))).toISOString()
        : null;

    return {
        muscleGroup,
        period: { from: from.toISOString(), to: to.toISOString() },
        totalSessions: sessionDates.length,
        totalSets,
        totalReps,
        totalVolume,
        totalDuration,
        lastTrained,
        topExercises,
        sessionDates,
    };
}

// ── GET /analytics/weight-stats ──────────────────────────────────────────────
export function weightStats(
    profile: DemoProfile,
    weights: DemoWeight[],
    meals: DemoMeal[],
    workouts: DemoWorkout[],
    exerciseById: ExerciseLookup,
    from: Date,
    to: Date,
) {
    const entries = weights.filter(w => inRange(w.date, from, to)).sort(byDateAsc);

    if (entries.length === 0) {
        return {
            entries: [],
            trend: [],
            stats: {
                daysLogged: 0,
                consistency: 0,
                startWeight: 0,
                currentWeight: profile.currentWeight || 0,
                change: 0,
                percentChange: 0,
            },
        };
    }

    const trend = entries.map((entry, index) => ({
        date: utcDateKey(entry.date),
        weight: entry.weight,
        smoothedWeight: calculateSmoothedWeight(entries, index),
        notes: entry.notes,
    }));

    const startWeight = entries[0].weight;
    const currentWeight = entries[entries.length - 1].weight;
    const change = Number((currentWeight - startWeight).toFixed(2));
    const percentChange = startWeight > 0 ? Number(((change / startWeight) * 100).toFixed(1)) : 0;

    const totalDays = Math.ceil((to.getTime() - from.getTime()) / DAY_MS);
    const daysLogged = entries.length;
    const consistency = totalDays > 0 ? Math.round((daysLogged / totalDays) * 100) : 0;

    const daysTracked = (new Date(entries[entries.length - 1].date).getTime() - new Date(entries[0].date).getTime()) / DAY_MS;
    const weeksTracked = daysTracked / 7;
    const avgWeeklyChange = weeksTracked > 0 ? Number((change / weeksTracked).toFixed(2)) : 0;

    const bmr = calculateBMR(profile.currentWeight || 70, profile.height || 170, profile.age || 30, profile.gender || 'male');
    const tdee = calculateTDEE(bmr, profile.activityLevel || 'moderate');

    const dailyCalories: Record<string, number> = {};
    meals.filter(m => inRange(m.date, from, to)).forEach(meal => {
        const key = utcDateKey(meal.date);
        dailyCalories[key] = (dailyCalories[key] || 0) + (meal.calories || 0);
    });

    const dailyCaloriesBurned: Record<string, number> = {};
    workouts.filter(w => inRange(w.date, from, to)).forEach(workout => {
        const key = utcDateKey(workout.date);
        if (!dailyCaloriesBurned[key]) dailyCaloriesBurned[key] = 0;
        workout.entries.forEach(entry => {
            const exercise = exerciseById(entry.exerciseId);
            if (entry.duration && exercise) {
                dailyCaloriesBurned[key] += calculateCaloriesBurned(exercise, entry.duration, profile.currentWeight || 70);
            }
        });
    });

    const calorieKeys = Object.keys(dailyCalories);
    const avgDailyCalories = calorieKeys.length > 0
        ? Math.round(calorieKeys.reduce((s, k) => s + dailyCalories[k], 0) / calorieKeys.length)
        : 0;
    const burnKeys = Object.keys(dailyCaloriesBurned);
    const avgCaloriesBurned = burnKeys.length > 0
        ? Math.round(burnKeys.reduce((s, k) => s + dailyCaloriesBurned[k], 0) / burnKeys.length)
        : 0;

    const avgDailyBalance = avgDailyCalories - (tdee + avgCaloriesBurned);
    const expectedChange = calculateExpectedWeightChange(avgDailyBalance, daysTracked);
    const efficiency = expectedChange !== 0 ? Number(((change / expectedChange) * 100).toFixed(0)) : 0;

    let daysToGoal = 0;
    if (profile.goalWeight && profile.goalWeight !== currentWeight && avgWeeklyChange !== 0) {
        const weeksToGoal = Math.abs((profile.goalWeight - currentWeight) / avgWeeklyChange);
        daysToGoal = Math.ceil(weeksToGoal * 7);
        if (profile.weightGoalType === 'lose' && avgWeeklyChange > 0) daysToGoal = -1;
        if (profile.weightGoalType === 'gain' && avgWeeklyChange < 0) daysToGoal = -1;
    }

    return {
        entries,
        trend,
        stats: {
            daysLogged,
            consistency,
            startWeight,
            currentWeight,
            change,
            percentChange,
            avgWeeklyChange,
            targetWeeklyChange: profile.targetWeeklyChange || 0.5,
            goalWeight: profile.goalWeight || 0,
            weightGoalType: profile.weightGoalType || 'maintain',
            daysToGoal,
        },
        correlation: {
            bmr,
            tdee,
            avgDailyCalories,
            avgCaloriesBurned,
            avgDailyBalance,
            expectedChange,
            actualChange: change,
            efficiency,
        },
        dailyData: trend.map(t => ({
            date: t.date,
            weight: t.weight,
            smoothedWeight: t.smoothedWeight,
            calories: dailyCalories[t.date] || 0,
            caloriesBurned: dailyCaloriesBurned[t.date] || 0,
            balance: (dailyCalories[t.date] || 0) - (tdee + (dailyCaloriesBurned[t.date] || 0)),
        })),
    };
}
