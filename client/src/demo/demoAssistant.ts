// Scripted stand-in for POST /api/voice/chat in demo mode.
//
// No LLM is called: answers are computed from the demo data, and "log ..."
// requests return the same LOG_MEAL actions the real endpoint emits, so
// AIAssistantPage's executeActions() performs a real (demo) write.

import { bodyHeatmap } from './demoAnalytics';
import type { DemoStore } from './demoStore';
import type { MealType } from './types';

const DEMO_NOTE = '\n\n---\n*Sample answer from the demo coach. Create a free account to chat with the live AI coach about your own data.*';

const startOfLocalDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const label = (m: string) => m.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

/** Spoken food words → demo catalog ids (longest phrases first). */
const FOOD_ALIASES: [RegExp, string][] = [
    [/chicken breast|grilled chicken|chicken/, 'demo-food-chicken-breast'],
    [/boiled eggs?|eggs?/, 'demo-food-boiled-egg'],
    [/brown rice/, 'demo-food-brown-rice'],
    [/white rice|rice/, 'demo-food-white-rice'],
    [/greek yogh?urt|yogh?urt/, 'demo-food-greek-yogurt'],
    [/oats|oatmeal/, 'demo-food-rolled-oats'],
    [/bananas?/, 'demo-food-banana'],
    [/apples?/, 'demo-food-apple'],
    [/almonds?/, 'demo-food-almonds'],
    [/paneer/, 'demo-food-paneer'],
    [/idlis?/, 'demo-food-idli'],
    [/dosas?/, 'demo-food-masala-dosa'],
    [/protein bar/, 'demo-food-protein-bar'],
    [/whey|protein shake/, 'demo-food-whey-protein'],
    [/dal/, 'demo-food-dal-tadka'],
    [/roti|chapati/, 'demo-food-whole-wheat-roti'],
];

const WORD_NUMBERS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };

function parseLogRequest(store: DemoStore, text: string) {
    const lower = text.toLowerCase();
    if (!/\b(log|add|ate|had|eaten|track)\b/.test(lower)) return null;
    const match = FOOD_ALIASES.find(([re]) => re.test(lower));
    if (!match) return null;
    const food = store.findFood(match[1]);
    if (!food) return null;

    const mealType = (lower.match(/\b(breakfast|lunch|dinner|snack)\b/)?.[1] ?? 'snack') as MealType;
    const grams = lower.match(/(\d+(?:\.\d+)?)\s*(g|grams?|ml)\b/);
    const count = lower.match(/\b(\d+(?:\.\d+)?|a|an|one|two|three|four|five|six)\b/);
    const perPiece = food.servingUnit !== 'g' && food.servingUnit !== 'ml';
    let quantity = perPiece ? 1 : 100;
    if (grams && !perPiece) quantity = Number(grams[1]);
    else if (count && perPiece) quantity = WORD_NUMBERS[count[1]] ?? Number(count[1]);

    return { food, quantity, mealType };
}

function calorieReport(store: DemoStore) {
    const { profile, meals } = store.state;
    const today = startOfLocalDay(new Date());
    const weekStart = new Date(today); weekStart.setDate(today.getDate() - 6);
    const byDay = new Map<string, number>();
    meals.forEach(m => {
        const d = new Date(m.date);
        if (d < weekStart) return;
        const key = startOfLocalDay(d).toDateString();
        byDay.set(key, (byDay.get(key) || 0) + m.calories);
    });
    const todayKcal = byDay.get(today.toDateString()) || 0;
    const past = [...byDay.entries()].filter(([k]) => k !== today.toDateString()).map(([, v]) => v);
    const avg = past.length ? Math.round(past.reduce((a, b) => a + b, 0) / past.length) : 0;
    const diff = profile.dailyCalorieGoal - avg;
    return `**This week at a glance**\n\n` +
        `- You logged food on **${past.length} of the last 6 days**, averaging **${avg.toLocaleString()} kcal/day** against your **${profile.dailyCalorieGoal.toLocaleString()} kcal** goal.\n` +
        `- That's about **${Math.abs(diff)} kcal ${diff >= 0 ? 'under' : 'over'}** target per day, which fits your goal of losing ${profile.targetWeeklyChange} kg/week.\n` +
        `- Today so far: **${todayKcal.toLocaleString()} kcal**. A protein-forward lunch (e.g. grilled chicken + brown rice) keeps you on pace.\n\n` +
        `Tip: you're consistent on weekdays and skip logging about once a week. Logging every day makes your weight trend more accurate.`;
}

function neglectedMuscles(store: DemoStore) {
    const to = new Date();
    const from = new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
    const { muscleFrequency } = bodyHeatmap(store.state.workouts, store.findExercise, from, to);
    const sorted = Object.entries(muscleFrequency).sort((a, b) => a[1] - b[1]);
    const lows = sorted.slice(0, 3).map(([m, n]) => `- **${label(m)}**: ${n} session${n === 1 ? '' : 's'} in 30 days`).join('\n');
    const top = sorted[sorted.length - 1];
    return `Here's what your last 30 days say:\n\n${lows}\n\nYour most-trained area is **${label(top[0])}** (${top[1]} sessions). ` +
        `Add shrugs or face pulls on Pull Day for traps and rear delts, and keep one weekly core block. ` +
        `Open the **Body Map** to see this as a heat map.`;
}

const WORKOUT_PLAN = `**4-day muscle-building split** (based on your current Push/Pull/Legs routine)\n\n` +
    `| Day | Focus | Key lifts |\n|---|---|---|\n` +
    `| Mon | Push | Bench press 4×6–8, Overhead press 3×8, Dips 3×10 |\n` +
    `| Tue | Pull | Barbell row 4×8, Lat pulldown 3×10, Face pull 3×15 |\n` +
    `| Thu | Legs | Back squat 4×6, Romanian deadlift 3×8, Calf raise 3×15 |\n` +
    `| Sat | Full body | Deadlift 3×5, Incline DB press 3×10, Hammer curl 3×12 |\n\n` +
    `Add 2.5 kg once you hit the top of a rep range on every set. Your bench has gone 50 → 57.5 kg in four weeks, so keep that momentum.`;

const DIET_PLAN = (goal: number) => `**Sample day at ~${goal.toLocaleString()} kcal (fat-loss, high protein)**\n\n` +
    `- **Breakfast:** overnight oats with Greek yogurt, whey and banana (~480 kcal, 40 g protein)\n` +
    `- **Lunch:** grilled chicken breast 150 g, brown rice 150 g, salad (~520 kcal, 50 g protein)\n` +
    `- **Snack:** apple + 20 g almonds (~210 kcal)\n` +
    `- **Dinner:** dal tadka, 2 rotis, sautéed spinach (~560 kcal, 25 g protein)\n` +
    `- **Evening:** Greek yogurt 150 g (~150 kcal)\n\n` +
    `That's roughly **140 g protein**, enough to keep muscle while you lose about 0.5 kg a week.`;

export function respondToChat(store: DemoStore, message: string) {
    const text = message.trim();
    const lower = text.toLowerCase();
    const base = { transcript: text, needsClarification: false, clarifyingQuestion: null, pendingAction: null };

    const log = parseLogRequest(store, text);
    if (log) {
        return {
            ...base,
            response: `Done! I've added that to your ${log.mealType} log.${DEMO_NOTE}`,
            actions: [{
                type: 'LOG_MEAL',
                foodId: log.food._id,
                foodName: log.food.name,
                quantity: log.quantity,
                mealType: log.mealType,
                description: `Log ${log.food.name}`,
            }],
        };
    }

    let response: string;
    if (/calorie|on track|how am i doing/.test(lower)) response = calorieReport(store);
    else if (/neglect|muscle|body part|weak/.test(lower)) response = neglectedMuscles(store);
    else if (/workout plan|training plan|routine|program/.test(lower)) response = WORKOUT_PLAN;
    else if (/diet|meal plan|what (should|can) i eat/.test(lower)) response = DIET_PLAN(store.state.profile.dailyCalorieGoal);
    else {
        response = `In the demo I can answer a few sample questions, for example:\n\n` +
            `- *How am I doing with my calorie goals?*\n- *What muscles am I neglecting?*\n` +
            `- *Create a workout plan for me*\n- *Log 2 boiled eggs for snack*`;
    }
    return { ...base, response: response + DEMO_NOTE, actions: [] };
}
