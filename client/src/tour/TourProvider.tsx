import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
    DEMO_MUTATION_EVENT, readTourState, writeTourState,
    type DemoMutationDetail, type TourStatus,
} from '../demo/guestSession';
import { TourCtx, type TourContextValue } from './tourContext';
import { SECTIONS, STEPS, stepIndex, type TourContext } from './tourSteps';

const POLL_MS = 250;
/** Grace period before a failing `requires` triggers recovery (pages render a loader first). */
const REQUIRES_GRACE_MS = 1500;
const AUTO_ADVANCE_MS = 900;

/** Route of step `i`, inheriting from earlier steps when a step doesn't set one. */
const routeFor = (i: number) => {
    for (let j = i; j >= 0; j--) if (STEPS[j].route) return STEPS[j].route;
    return undefined;
};

const sectionOf = (i: number) => SECTIONS.findIndex(s => s.id === STEPS[i].section);

/** After a refresh, steps inside a modal restart from the step that opens it. */
const resumeIndex = (stepId: string | null) => {
    const i = stepIndex(stepId);
    const recover = STEPS[i].recoverTo;
    return recover ? stepIndex(recover) : i;
};

export function TourProvider({ children }: { children: ReactNode }) {
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const { resetGuest, endGuest } = useAuth();

    const initial = useMemo(() => readTourState() ?? { status: 'idle' as TourStatus, stepId: null, completed: [] }, []);
    const [status, setStatus] = useState<TourStatus>(initial.status === 'exit-confirm' ? 'running' : initial.status);
    const [index, setIndex] = useState(() => resumeIndex(initial.stepId));
    const [completed, setCompleted] = useState<Set<string>>(() => new Set(initial.completed));
    const [actionDone, setActionDone] = useState(false);
    const [doingIt, setDoingIt] = useState(false);

    const step = STEPS[index];
    const counts = useRef(new Map<string, number>());
    const stepStartedAt = useRef(Date.now());
    const indexRef = useRef(index);
    const statusRef = useRef(status);
    const pendingNav = useRef<string | null>(null);
    useLayoutEffect(() => {
        indexRef.current = index;
        statusRef.current = status;
    }, [index, status]);

    const ctx = useMemo<TourContext>(() => ({ count: type => counts.current.get(type) ?? 0 }), []);

    // ── persistence ──────────────────────────────────────────────────────────
    useEffect(() => {
        writeTourState({ status, stepId: STEPS[index].id, completed: [...completed] });
    }, [status, index, completed]);

    // ── demo write events (for "did the guest actually save it?" checks) ─────
    useEffect(() => {
        const onMutation = (e: Event) => {
            const { type } = (e as CustomEvent<DemoMutationDetail>).detail;
            counts.current.set(type, (counts.current.get(type) ?? 0) + 1);
        };
        window.addEventListener(DEMO_MUTATION_EVENT, onMutation);
        return () => window.removeEventListener(DEMO_MUTATION_EVENT, onMutation);
    }, []);

    // ── entering a step ──────────────────────────────────────────────────────
    useEffect(() => {
        counts.current.clear();
        stepStartedAt.current = Date.now();
        setActionDone(false);
    }, [index]);

    // Navigate to the step's page while running.
    useEffect(() => {
        if (status !== 'running') return;
        const route = routeFor(index);
        if (route && pathname !== route) {
            pendingNav.current = route;
            navigate(route);
        }
        // pathname deliberately omitted: user navigation pauses instead (below)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [index, status, navigate]);

    // The guest navigated somewhere else (e.g. browser Back): pause, don't fight them.
    const lastPath = useRef(pathname);
    useEffect(() => {
        if (pathname === lastPath.current) return;
        lastPath.current = pathname;
        if (pendingNav.current === pathname) {
            pendingNav.current = null;
            return;
        }
        const expected = routeFor(indexRef.current);
        if (statusRef.current === 'running' && expected && pathname !== expected) setStatus('paused');
    }, [pathname]);

    const goTo = useCallback((i: number) => {
        const target = Math.max(0, Math.min(STEPS.length - 1, i));
        setIndex(target);
        if (STEPS[target].section === 'finish') setStatus('completed');
    }, []);

    const next = useCallback(() => goTo(indexRef.current + 1), [goTo]);

    // ── action completion + precondition recovery ───────────────────────────
    useEffect(() => {
        if (status !== 'running') return;
        let misses = 0;
        let advanceTimer: ReturnType<typeof setTimeout> | undefined;
        let done = false;
        const id = setInterval(() => {
            const s = STEPS[indexRef.current];
            if (s.requires && Date.now() - stepStartedAt.current > REQUIRES_GRACE_MS) {
                misses = s.requires(ctx) ? 0 : misses + 1;
                if (misses >= 2 && s.recoverTo) {
                    misses = 0;
                    setIndex(stepIndex(s.recoverTo));
                    return;
                }
            }
            if (s.action && !done && s.action.done(ctx)) {
                done = true;
                setActionDone(true);
                setCompleted(prev => (prev.has(s.id) ? prev : new Set(prev).add(s.id)));
                if (s.action.autoAdvance !== false) {
                    const stepAtDone = indexRef.current;
                    advanceTimer = setTimeout(() => {
                        if (indexRef.current === stepAtDone && statusRef.current === 'running') goTo(stepAtDone + 1);
                    }, AUTO_ADVANCE_MS);
                }
            }
        }, POLL_MS);
        return () => {
            clearInterval(id);
            if (advanceTimer) clearTimeout(advanceTimer);
        };
    }, [status, index, ctx, goTo]);

    // ── controls ─────────────────────────────────────────────────────────────
    const back = useCallback(() => {
        let i = indexRef.current - 1;
        // Skip steps whose precondition no longer holds (e.g. a modal that has closed).
        while (i > 0 && STEPS[i].requires && !STEPS[i].requires!(ctx)) i--;
        setIndex(Math.max(0, i));
    }, [ctx]);

    const skipSection = useCallback(() => {
        const current = sectionOf(indexRef.current);
        SECTIONS[current].fastForward?.();
        const nextStart = STEPS.findIndex((_, i) => i > indexRef.current && sectionOf(i) > current);
        goTo(nextStart < 0 ? STEPS.length - 1 : nextStart);
    }, [goTo]);

    const doIt = useCallback(async () => {
        const run = STEPS[indexRef.current].action?.doIt;
        if (!run) return;
        setDoingIt(true);
        try {
            await run();
        } finally {
            setDoingIt(false);
        }
    }, []);

    const requestExit = useCallback(() => setStatus('exit-confirm'), []);
    const cancelExit = useCallback(() => setStatus('running'), []);
    const pause = useCallback(() => setStatus('paused'), []);
    const resume = useCallback(() => setStatus('running'), []);

    const start = useCallback(() => {
        setIndex(0);
        setStatus('running');
    }, []);

    const restart = useCallback(async () => {
        await resetGuest();
        setCompleted(new Set());
        setIndex(0);
        setStatus('running');
    }, [resetGuest]);

    const exploreOnMyOwn = useCallback(() => {
        setIndex(stepIndex('dash-stats'));
        setStatus('paused');
    }, []);

    const createAccount = useCallback(() => {
        endGuest();
        navigate('/?mode=signup', { replace: true });
    }, [endGuest, navigate]);

    const sectionIndex = sectionOf(index);
    const sectionSteps = STEPS.filter(s => s.section === step.section);
    const canNext = !step.action || step.action.optional === true || actionDone || completed.has(step.id);

    const value: TourContextValue = {
        status, index, step, sectionIndex,
        sectionStep: sectionSteps.indexOf(step),
        sectionLength: sectionSteps.length,
        actionDone: actionDone || completed.has(step.id),
        canNext, doingIt, ctx,
        next, back, skipSection, doIt, requestExit, cancelExit, pause, resume, start, restart, exploreOnMyOwn, createAccount,
    };

    return <TourCtx.Provider value={value}>{children}</TourCtx.Provider>;
}
