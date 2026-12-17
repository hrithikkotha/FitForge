// The FitForge product tour, as data.
//
// Steps point at `data-tour` attributes on the real pages. Action steps wait
// for the guest to do the thing (or "Do it for me"), detected from the DOM or
// from demo-backend mutation events, never from page internals.

import { tourData } from '../demo';
import type { DemoMutationType } from '../demo/guestSession';
import { clickOn, query, selectValue, sleep, typeInto, waitFor, waitUntil } from './simulate';

export type SectionId =
    | 'welcome' | 'dashboard' | 'nutrition' | 'workouts' | 'bodymap'
    | 'stats' | 'weight' | 'ai' | 'goals' | 'finish';

export interface TourContext {
    /** Number of demo writes of `type` since the current step started. */
    count: (type: DemoMutationType) => number;
}

export interface TourSection {
    id: SectionId;
    title: string;
    /** Run on "Skip section" so later chapters' claims stay true. */
    fastForward?: () => void;
}

export interface TourStep {
    id: string;
    section: SectionId;
    /** Route the step lives on; the tour navigates there when the step starts. */
    route?: string;
    /** CSS selector(s); the first match is spotlighted. Omit for a centred card. */
    target?: string | string[] | (() => string | string[]);
    title: string;
    body: string | (() => string);
    action?: {
        /** True once the guest has done what the step asks. */
        done: (ctx: TourContext) => boolean;
        doIt?: () => Promise<void>;
        doItLabel?: string;
        /** Optional actions keep Next enabled before they're done. */
        optional?: boolean;
        /** Advance automatically once done (default true). */
        autoAdvance?: boolean;
    };
    /** Clicks pass through the spotlight on info steps too. */
    interactive?: boolean;
    /** Precondition (e.g. a modal is open). If it stays false, jump to `recoverTo`. */
    requires?: (ctx: TourContext) => boolean;
    /** Step to fall back to when `requires` fails, and to resume at after a refresh. */
    recoverTo?: string;
}

const t = (name: string) => `[data-tour="${name}"]`;
const keyed = (name: string, key: string) => `[data-tour="${name}"][data-tour-key="${key}"]`;
const exists = (selector: string) => query(selector) !== null;
const count = (selector: string) => document.querySelectorAll(selector).length;
const isMobile = () => window.matchMedia('(max-width: 767.98px)').matches;

const CHICKEN_RESULT = keyed('food-result', 'demo-food-chicken-breast');
const RICE_RESULT = keyed('food-result', 'demo-food-brown-rice');
const BENCH_NAME = 'Flat Barbell Bench Press';
const BENCH_BLOCK = keyed('exercise-block', BENCH_NAME);

async function pickFood(searchText: string, resultSelector: string) {
    if (!exists(resultSelector)) {
        await typeInto(t('food-search'), searchText);
    }
    const row = await waitFor(resultSelector);
    clickOn(row);
}

async function fillSet(row: Element | null, weight: string, reps: string) {
    if (!row) return;
    await typeInto(row.querySelector<HTMLInputElement>(t('set-weight')), weight);
    await sleep(150);
    await typeInto(row.querySelector<HTMLInputElement>(t('set-reps')), reps);
}

const setFilled = (row: Element | null) => {
    const w = row?.querySelector<HTMLInputElement>(t('set-weight'));
    const r = row?.querySelector<HTMLInputElement>(t('set-reps'));
    return !!w && !!r && Number(w.value) > 0 && Number(r.value) > 0;
};

export const SECTIONS: TourSection[] = [
    { id: 'welcome', title: 'Welcome' },
    { id: 'dashboard', title: 'Dashboard' },
    { id: 'nutrition', title: 'Nutrition', fastForward: () => tourData.ensureLunch() },
    { id: 'workouts', title: 'Workouts', fastForward: () => tourData.ensureBenchWorkout() },
    { id: 'bodymap', title: 'Body Map' },
    { id: 'stats', title: 'Statistics' },
    { id: 'weight', title: 'Weight' },
    { id: 'ai', title: 'AI Coach' },
    { id: 'goals', title: 'Goals' },
    { id: 'finish', title: 'Finish' },
];

export const STEPS: TourStep[] = [
    // ── Welcome ──────────────────────────────────────────────────────────────
    {
        id: 'welcome', section: 'welcome', route: '/dashboard',
        title: 'Welcome to FitForge 👋',
        body: "You're exploring as **Alex**, a member four weeks into a fat-loss goal. In about five minutes you'll log a meal, build a workout and watch every chart react, all in the real app. Nothing you do here is saved.",
    },

    // ── Dashboard ────────────────────────────────────────────────────────────
    {
        id: 'dash-stats', section: 'dashboard', route: '/dashboard', target: t('dash-stats'),
        title: 'Your month at a glance',
        body: 'Sessions, total weight lifted, average daily calories and days tracked, all for the last 30 days.',
    },
    {
        // Phones stack both charts (~1,100px); spotlight the first so it fits on screen.
        id: 'dash-charts', section: 'dashboard', route: '/dashboard',
        target: () => (isMobile() ? `${t('dash-charts')} > .card` : t('dash-charts')),
        title: 'Trends that update as you log',
        body: 'Training volume and calorie intake over time. Every workout and meal you log feeds straight into these charts.',
    },
    {
        id: 'dash-recent', section: 'dashboard', route: '/dashboard',
        target: () => (isMobile() ? [`${t('dash-recent')} .workout-item`, t('dash-recent')] : t('dash-recent')),
        title: 'Recent sessions',
        body: "Alex's latest workouts. The one you're about to build will show up at the top.",
    },
    {
        id: 'nav', section: 'dashboard', route: '/dashboard',
        target: () => (isMobile() ? t('nav-bottom') : t('nav-sidebar')),
        title: 'Everything is one tap away',
        body: "Workouts, nutrition, weight, the body map, statistics and the AI coach. Let's start with what Alex eats.",
    },

    // ── Nutrition ────────────────────────────────────────────────────────────
    {
        id: 'nutri-ring', section: 'nutrition', route: '/nutrition', target: t('nutri-ring'),
        title: "Today's calories",
        body: () => `Alex has had **${tourData.todayCalories()} of ${tourData.calorieGoal()} kcal** today, just breakfast so far. Protein, carbs and fat are tracked underneath.`,
    },
    {
        id: 'nutri-open', section: 'nutrition', route: '/nutrition', target: t('nutri-log-btn'),
        title: 'Log lunch',
        body: 'Tap **Log Meal** to open the food logger.',
        action: {
            done: () => exists(t('meal-modal')),
            doIt: async () => { clickOn(t('nutri-log-btn')); },
        },
    },
    {
        id: 'meal-type', section: 'nutrition', route: '/nutrition', target: t('meal-type'), interactive: true,
        title: 'Pick the meal',
        body: "Choose which meal you're logging. It's already set to **Lunch**.",
        action: {
            done: () => query<HTMLSelectElement>(t('meal-type'))?.value === 'lunch',
            doIt: async () => { selectValue(t('meal-type'), 'lunch'); },
            optional: true,
            autoAdvance: false,
        },
        requires: () => exists(t('meal-modal')),
        recoverTo: 'nutri-open',
    },
    {
        id: 'food-search', section: 'nutrition', route: '/nutrition', target: t('food-search'),
        title: 'Search the food library',
        body: 'Type **chicken**. Results show calories and macros per 100 g.',
        action: {
            done: () => exists(CHICKEN_RESULT),
            doIt: async () => { await typeInto(t('food-search'), 'chicken'); },
        },
        requires: () => exists(t('meal-modal')),
        recoverTo: 'nutri-open',
    },
    {
        id: 'food-pick', section: 'nutrition', route: '/nutrition', target: [CHICKEN_RESULT, t('food-search')],
        title: 'Add it to the meal',
        body: 'Tap **Chicken Breast (grilled)**.',
        action: {
            done: () => count(t('selected-food')) >= 1,
            doIt: () => pickFood('chicken', CHICKEN_RESULT),
        },
        requires: () => exists(t('meal-modal')),
        recoverTo: 'nutri-open',
    },
    {
        id: 'food-qty', section: 'nutrition', route: '/nutrition', target: t('selected-food'),
        title: 'Adjust the portion',
        body: 'Calories and macros update live as you change the amount. Make it **150 g**: that alone clears the 25 g protein mark (✓ leucine).',
        action: {
            done: () => query<HTMLInputElement>(t('selected-food-qty'))?.value === '150',
            doIt: async () => { await typeInto(t('selected-food-qty'), '150'); },
            optional: true,
            autoAdvance: false,
        },
        requires: () => exists(t('meal-modal')),
        recoverTo: 'nutri-open',
    },
    {
        id: 'food-rice', section: 'nutrition', route: '/nutrition', target: [RICE_RESULT, t('food-search')],
        title: 'Add a side',
        body: 'Search **brown rice** and tap it. A total for the whole meal appears below.',
        action: {
            done: () => count(t('selected-food')) >= 2,
            doIt: () => pickFood('brown rice', RICE_RESULT),
        },
        requires: () => exists(t('meal-modal')),
        recoverTo: 'nutri-open',
    },
    {
        id: 'meal-save', section: 'nutrition', route: '/nutrition', target: t('meal-save'),
        title: 'Save the meal',
        body: "Save both foods to today's log.",
        action: {
            done: ctx => ctx.count('meal.created') >= 1 && !exists(t('meal-modal')),
            doIt: async () => { clickOn(t('meal-save')); },
        },
        requires: ctx => exists(t('meal-modal')) || ctx.count('meal.created') >= 1,
        recoverTo: 'nutri-open',
    },
    {
        id: 'nutri-result', section: 'nutrition', route: '/nutrition', target: t('nutri-ring'),
        title: 'Instant feedback',
        body: () => `The ring jumped to **${tourData.todayCalories()} kcal** and protein is way up. Everything that uses this data updates too.`,
    },
    {
        // Phones: the newest entry (the lunch just logged) rather than the whole list.
        id: 'today-meals', section: 'nutrition', route: '/nutrition',
        target: () => (isMobile() ? [`${t('today-meals')} .meal-item`, t('today-meals')] : t('today-meals')),
        title: "Lunch is in today's log",
        body: 'Each item shows its meal, portion and macros. Tap the bin icon to remove a mistake.',
    },
    {
        id: 'meal-score', section: 'nutrition', route: '/nutrition', target: t('meal-score'),
        title: 'Meal quality score',
        body: "FitForge rates the day's food for protein, fibre, healthy fats, anti-inflammatory foods and carb quality, and suggests how to improve.",
    },
    {
        id: 'custom-meal', section: 'nutrition', route: '/nutrition', target: t('custom-meal-btn'),
        title: 'Custom foods & recipes',
        body: "Can't find something? Create your own foods or whole recipes; FitForge works out the macros from the ingredients.",
    },

    // ── Workouts ─────────────────────────────────────────────────────────────
    {
        id: 'new-workout', section: 'workouts', route: '/workouts', target: t('new-workout-btn'),
        title: "Build today's workout",
        body: 'Alex trains Push / Pull / Legs. Tap **New Workout** to start today\'s session.',
        action: {
            done: () => exists(t('workout-modal')),
            doIt: async () => { clickOn(t('new-workout-btn')); },
        },
    },
    {
        id: 'workout-title', section: 'workouts', route: '/workouts', target: t('workout-title'),
        title: 'Name it',
        body: 'Call it **Push Day**.',
        action: {
            done: () => (query<HTMLInputElement>(t('workout-title'))?.value.trim().length ?? 0) > 0,
            doIt: async () => { await typeInto(t('workout-title'), 'Push Day'); },
            autoAdvance: false,
        },
        requires: () => exists(t('workout-modal')),
        recoverTo: 'new-workout',
    },
    {
        id: 'workout-create', section: 'workouts', route: '/workouts', target: t('workout-create'),
        title: 'Create the session',
        body: 'Tap **Create Workout**.',
        action: {
            done: ctx => ctx.count('workout.created') >= 1 && !exists(t('workout-modal')),
            doIt: async () => { clickOn(t('workout-create')); },
        },
        requires: ctx => exists(t('workout-modal')) || ctx.count('workout.created') >= 1,
        recoverTo: 'new-workout',
    },
    {
        id: 'add-exercise', section: 'workouts', route: '/workouts', target: t('add-exercise-btn'),
        title: 'Add an exercise',
        body: 'Your new session is open. Tap **Add Exercise**.',
        action: {
            done: () => exists(t('exercise-picker')) || exists(BENCH_BLOCK),
            doIt: async () => { clickOn(t('add-exercise-btn')); },
        },
    },
    {
        id: 'pick-exercise', section: 'workouts', route: '/workouts',
        target: [keyed('exercise-option', BENCH_NAME), t('exercise-search')],
        interactive: true,
        title: 'Pick an exercise',
        body: `Search **bench** and choose **${BENCH_NAME}**. Every exercise knows which muscles it works.`,
        action: {
            done: () => exists(BENCH_BLOCK),
            doIt: async () => {
                const option = keyed('exercise-option', BENCH_NAME);
                await typeInto(t('exercise-search'), 'bench');
                clickOn(await waitFor(option));
            },
        },
        // The picker closes before the saved exercise re-renders; the write event bridges that gap.
        requires: ctx => exists(t('exercise-picker')) || exists(BENCH_BLOCK) || ctx.count('workout.updated') > 0,
        recoverTo: 'add-exercise',
    },
    {
        id: 'log-set', section: 'workouts', route: '/workouts', target: `${BENCH_BLOCK} ${t('set-row')}`,
        title: 'Log your first set',
        body: "Enter **60 kg × 8 reps**. Alex's best bench press so far is 57.5 kg, so this is a new record.",
        action: {
            done: () => setFilled(query(`${BENCH_BLOCK} ${t('set-row')}`)),
            doIt: () => fillSet(query(`${BENCH_BLOCK} ${t('set-row')}`), '60', '8'),
            autoAdvance: false,
        },
    },
    {
        id: 'add-set', section: 'workouts', route: '/workouts', target: `${BENCH_BLOCK} ${t('add-set-btn')}`,
        title: 'Add another set',
        body: 'Tap **Add Set** and log set two the same way.',
        action: {
            done: () => count(`${BENCH_BLOCK} ${t('set-row')}`) >= 2,
            doIt: async () => {
                clickOn(`${BENCH_BLOCK} ${t('add-set-btn')}`);
                await waitUntil(() => count(`${BENCH_BLOCK} ${t('set-row')}`) >= 2);
                const rows = document.querySelectorAll(`${BENCH_BLOCK} ${t('set-row')}`);
                await fillSet(rows[rows.length - 1], '60', '8');
            },
            autoAdvance: false,
        },
    },
    {
        id: 'autosave', section: 'workouts', route: '/workouts', target: [t('unsaved-indicator'), t('workouts-header')],
        title: 'Edits save themselves',
        body: 'Sets are saved in the background every 30 seconds and whenever you leave the page, so nothing is lost mid-workout.',
    },

    // ── Body map ─────────────────────────────────────────────────────────────
    {
        id: 'body-map', section: 'bodymap', route: '/body-map',
        target: () => (isMobile() ? [`${t('body-map')} .body-svg-container`, t('body-map')] : t('body-map')),
        title: 'Your training heat map',
        body: "Each muscle is coloured by how many sessions trained it in the last 30 days. Today's push session just counted for chest, shoulders and triceps.",
    },
    {
        id: 'body-chest', section: 'bodymap', route: '/body-map', target: `${t('body-map')} .svg-muscle-layer g#chest`,
        title: 'Tap a muscle',
        body: "Chest moved into the next colour band thanks to today's bench press. Tap **Chest** for the details.",
        action: {
            done: () => exists(keyed('muscle-panel', 'chest')),
            doIt: async () => {
                if (!exists(`${t('body-map')} .svg-muscle-layer g#chest`)) clickOn(`${t('body-view-toggle')} button`);
                clickOn(await waitFor(`${t('body-map')} .svg-muscle-layer g#chest path`));
            },
        },
    },
    {
        id: 'muscle-panel', section: 'bodymap', route: '/body-map', target: [t('muscle-panel'), t('body-map')],
        title: 'Muscle analytics',
        body: 'Sessions, sets, total volume and when it was last trained, plus which exercises did the most work.',
    },
    {
        id: 'body-period', section: 'bodymap', route: '/body-map', target: t('period-pills'),
        title: 'Change the window',
        body: "Switch between 7, 30 or 90 days or all time, or flip to the back view to spot muscles you're neglecting.",
    },

    // ── Statistics ───────────────────────────────────────────────────────────
    {
        id: 'stats-pr', section: 'stats', route: '/stats', target: t('stats-pr-table'),
        title: 'Personal records',
        body: () => {
            const pr = tourData.benchRecord();
            const lead = pr.today
                ? `New PR: **${BENCH_NAME}, ${pr.weight} kg**, set today.`
                : `Alex's best bench press is **${pr.weight} kg**. Beat it and it updates here.`;
            return `${lead} FitForge tracks the heaviest set of every exercise automatically.`;
        },
    },
    {
        id: 'stats-nutrition', section: 'stats', route: '/stats', target: t('stats-tab-nutrition'),
        title: 'Nutrition statistics',
        body: 'Switch to the **Nutrition** tab.',
        action: {
            done: () => query(t('stats-tab-nutrition'))?.classList.contains('active') ?? false,
            doIt: async () => { clickOn(t('stats-tab-nutrition')); },
        },
    },
    {
        id: 'stats-macros', section: 'stats', route: '/stats', target: t('stats-macro-split'),
        title: 'Where the calories come from',
        body: 'Macro split, daily calories and calories per meal type, including the lunch you just logged.',
    },

    // ── Weight ───────────────────────────────────────────────────────────────
    {
        id: 'weight-enter', section: 'weight', route: '/weight-tracker',
        target: () => (isMobile() ? t('weight-input') : t('weight-form')),
        title: 'Log a weigh-in',
        body: "Enter this morning's weight: **77.4 kg**.",
        action: {
            done: () => Number(query<HTMLInputElement>(t('weight-input'))?.value) > 0,
            doIt: async () => { await typeInto(t('weight-input'), '77.4'); },
            autoAdvance: false,
        },
    },
    {
        id: 'weight-save', section: 'weight', route: '/weight-tracker', target: t('weight-submit'),
        title: 'Save it',
        body: 'Tap **Log Weight**. Your chart, weekly trend and insights update straight away.',
        action: {
            done: ctx => ctx.count('weight.logged') >= 1,
            doIt: async () => {
                if (!(Number(query<HTMLInputElement>(t('weight-input'))?.value) > 0)) await typeInto(t('weight-input'), '77.4');
                await sleep(150);
                clickOn(t('weight-submit'));
            },
        },
    },
    {
        id: 'weight-stats', section: 'weight', route: '/weight-tracker', target: t('weight-stats'),
        title: 'Progress toward the goal',
        body: 'Current weight, weekly change against the 0.5 kg target, an estimate of days to goal, and how consistently Alex weighs in.',
    },
    {
        id: 'weight-trend', section: 'weight', route: '/weight-tracker', target: t('weight-trend'),
        title: 'The trend, not the noise',
        body: 'Daily weigh-ins bounce around. The orange line is a smoothed 7-day trend, and the dashed line is the 72 kg goal.',
    },
    {
        id: 'weight-insights', section: 'weight', route: '/weight-tracker', target: t('weight-insights'),
        title: 'Insights that connect everything',
        body: "FitForge combines food, exercise and weight to tell you whether you're on track, and why.",
    },

    // ── AI coach ─────────────────────────────────────────────────────────────
    {
        id: 'ai-ask', section: 'ai', route: '/ai-assistant', target: [t('ai-suggestions'), t('ai-input-area')],
        title: 'Ask your AI coach',
        body: 'The coach answers using your own logs. Tap **How am I doing with my calorie goals?**',
        action: {
            done: () => count('.ai-chat-message--assistant') >= 1 && !exists('.ai-chat-typing'),
            doIt: async () => {
                const chip = query(`${t('ai-suggestions')} button`);
                if (chip) {
                    clickOn(chip);
                    return;
                }
                await typeInto(t('ai-input'), 'How am I doing with my calorie goals?');
                clickOn(t('ai-send'));
            },
        },
    },
    {
        id: 'ai-log', section: 'ai', route: '/ai-assistant', target: t('ai-input-area'),
        title: 'Let the coach log for you',
        body: 'It can log food and workouts too. Try **Log 2 boiled eggs for snack**.',
        action: {
            done: ctx => ctx.count('meal.created') >= 1,
            doIt: async () => {
                await waitUntil(() => !query<HTMLTextAreaElement>(t('ai-input'))?.disabled);
                await typeInto(t('ai-input'), 'Log 2 boiled eggs for snack', 25);
                await sleep(150);
                clickOn(t('ai-send'));
            },
        },
    },

    // ── Goals ────────────────────────────────────────────────────────────────
    {
        id: 'goals', section: 'goals', route: '/profile', target: t('profile-recommended'),
        title: 'Targets built for you',
        body: 'Your daily calorie target comes from your height, weight, age, activity level and goal (Mifflin-St Jeor). Change any of them and it updates instantly.',
    },

    // ── Finish ───────────────────────────────────────────────────────────────
    {
        id: 'finish', section: 'finish',
        title: "That's FitForge!",
        body: 'You logged a meal, built a workout, set a PR, tracked your weight and asked the coach. Start tracking your own progress, free.',
    },
];

export const stepIndex = (id: string | null | undefined) => {
    const i = STEPS.findIndex(s => s.id === id);
    return i < 0 ? 0 : i;
};
