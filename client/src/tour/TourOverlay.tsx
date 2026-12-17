import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
    Check, ChevronLeft, ChevronRight, Dumbbell, Flame, LogIn, Play, Scale, Sparkles, Trophy, UserPlus, Utensils, X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTour } from './tourContext';
import { SECTIONS, STEPS, type TourStep } from './tourSteps';
import './tour.css';

interface Rect { top: number; left: number; width: number; height: number }
interface Geometry {
    rect: Rect | null;
    /** Box the card must not cover: the enclosing modal for targets inside one, else the target. */
    avoid: Rect | null;
    inModal: boolean;
    missing: boolean;
}
const NO_TARGET: Geometry = { rect: null, avoid: null, inModal: false, missing: false };

const toRect = (r: DOMRect): Rect => ({ top: Math.round(r.top), left: Math.round(r.left), width: Math.round(r.width), height: Math.round(r.height) });

const PAD = 8;
const MARGIN = 16;
const MISSING_AFTER_MS = 6000;
const MOBILE_QUERY = '(max-width: 767.98px)';

const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

const targetsOf = (step: TourStep): string[] => {
    const t = typeof step.target === 'function' ? step.target() : step.target;
    if (!t) return [];
    return Array.isArray(t) ? t : [t];
};

/** Renders **bold** segments in step copy. */
const rich = (text: string): ReactNode =>
    text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
        part.startsWith('**') && part.endsWith('**')
            ? <strong key={i}>{part.slice(2, -2)}</strong>
            : <Fragment key={i}>{part}</Fragment>);

/** Brings `el` comfortably into view, clear of the fixed mobile header / bottom nav. */
function ensureInView(el: Element) {
    const r = el.getBoundingClientRect();
    const topLimit = 72;
    const bottomLimit = window.innerHeight - 88;
    if (r.top >= topLimit && r.bottom <= bottomLimit) return;
    const tall = r.height > bottomLimit - topLimit;
    el.scrollIntoView({ block: tall ? 'start' : 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}

/** Tracks the current step's target every frame (pages load, animate and re-render under us). */
function useTargetGeometry(step: TourStep, active: boolean): Geometry {
    const [geo, setGeo] = useState<Geometry>(NO_TARGET);

    const tracking = active && Boolean(step.target);

    useEffect(() => {
        if (!tracking) return;
        const startedAt = Date.now();
        let scrolledFor: Element | null = null;
        let lastKey = '';
        let raf = 0;

        const tick = () => {
            let el: Element | null = null;
            for (const selector of targetsOf(step)) {
                const candidate = document.querySelector(selector);
                const r = candidate?.getBoundingClientRect();
                if (candidate && r && r.width > 0 && r.height > 0) { el = candidate; break; }
            }
            let next: Geometry;
            if (el) {
                if (scrolledFor !== el) {
                    scrolledFor = el;
                    ensureInView(el);
                }
                const modal = el.closest('.modal');
                const rect = toRect(el.getBoundingClientRect());
                next = {
                    rect,
                    avoid: modal ? toRect(modal.getBoundingClientRect()) : null,
                    inModal: modal !== null,
                    missing: false,
                };
            } else {
                next = { ...NO_TARGET, missing: Date.now() - startedAt > MISSING_AFTER_MS };
            }
            const key = JSON.stringify(next);
            if (key !== lastKey) {
                lastKey = key;
                setGeo(next);
            }
            raf = requestAnimationFrame(tick);
        };
        tick();
        return () => cancelAnimationFrame(raf);
    }, [step, tracking]);

    return tracking ? geo : NO_TARGET;
}

/** Spotlight hole: the target rect padded and clamped to the viewport. */
const holeFor = (rect: Rect): Rect => {
    const top = Math.max(4, rect.top - PAD);
    const left = Math.max(4, rect.left - PAD);
    const bottom = Math.min(window.innerHeight - 4, rect.top + rect.height + PAD);
    const right = Math.min(window.innerWidth - 4, rect.left + rect.width + PAD);
    return { top, left, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
};

/** Where the card goes: beside the target on desktop, docked top/bottom on phones. */
function placeCard(hole: Rect | null, card: { width: number; height: number }, inModal: boolean, mobile: boolean): CSSProperties {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!hole) return {};

    if (mobile) {
        const targetInLowerHalf = hole.top + hole.height / 2 > vh / 2;
        return inModal || targetInLowerHalf
            ? { top: 'calc(env(safe-area-inset-top, 0px) + 12px)' }
            : { bottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)' };
    }

    const { width: w, height: h } = card;
    const clampX = (x: number) => Math.max(MARGIN, Math.min(x, vw - w - MARGIN));
    const clampY = (y: number) => Math.max(MARGIN, Math.min(y, vh - h - MARGIN));
    const wide = hole.width > vw * 0.45;
    const sides = wide ? ['bottom', 'top', 'right', 'left'] : ['right', 'left', 'bottom', 'top'];

    for (const side of sides) {
        if (side === 'right' && hole.left + hole.width + MARGIN + w <= vw - MARGIN) {
            return { left: hole.left + hole.width + MARGIN, top: clampY(hole.top + hole.height / 2 - h / 2) };
        }
        if (side === 'left' && hole.left - MARGIN - w >= MARGIN) {
            return { left: hole.left - MARGIN - w, top: clampY(hole.top + hole.height / 2 - h / 2) };
        }
        if (side === 'bottom' && hole.top + hole.height + MARGIN + h <= vh - MARGIN) {
            return { top: hole.top + hole.height + MARGIN, left: clampX(hole.left + hole.width / 2 - w / 2) };
        }
        if (side === 'top' && hole.top - MARGIN - h >= MARGIN) {
            return { top: hole.top - MARGIN - h, left: clampX(hole.left + hole.width / 2 - w / 2) };
        }
    }
    // Target fills the screen: park the card in a corner.
    return { right: 24, bottom: 24 };
}

const isTypingTarget = (el: EventTarget | null) =>
    el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

function useIsMobile() {
    const [mobile, setMobile] = useState(() => window.matchMedia(MOBILE_QUERY).matches);
    useEffect(() => {
        const mq = window.matchMedia(MOBILE_QUERY);
        const onChange = () => setMobile(mq.matches);
        mq.addEventListener('change', onChange);
        return () => mq.removeEventListener('change', onChange);
    }, []);
    return mobile;
}

// ── Pieces ───────────────────────────────────────────────────────────────────

const Blockers = ({ hole, interactive, onBlocked }: { hole: Rect; interactive: boolean; onBlocked: () => void }) => {
    const bottom = hole.top + hole.height;
    const right = hole.left + hole.width;
    const panels: CSSProperties[] = [
        { top: 0, left: 0, right: 0, height: hole.top },
        { top: bottom, left: 0, right: 0, bottom: 0 },
        { top: hole.top, left: 0, width: hole.left, height: hole.height },
        { top: hole.top, left: right, right: 0, height: hole.height },
    ];
    if (!interactive) panels.push({ top: hole.top, left: hole.left, width: hole.width, height: hole.height });
    return (
        <>
            {panels.map((style, i) => (
                <div key={i} className="tour-blocker" style={style} onClick={onBlocked} aria-hidden="true" />
            ))}
        </>
    );
};

const CompletionCard = () => {
    const { createAccount, pause, restart } = useTour();
    const { endGuest } = useAuth();
    const navigate = useNavigate();
    const signIn = () => {
        endGuest();
        navigate('/', { replace: true });
    };
    const recap = [
        { icon: <Utensils size={16} />, text: 'Logged a meal and watched your macros update' },
        { icon: <Dumbbell size={16} />, text: 'Built a workout with auto-saving sets' },
        { icon: <Trophy size={16} />, text: 'Set a personal record and lit up the body map' },
        { icon: <Scale size={16} />, text: 'Tracked your weight against your goal' },
        { icon: <Sparkles size={16} />, text: 'Had the AI coach analyse and log for you' },
    ];
    return (
        <>
            <div className="tour-finish-icon"><Flame size={28} /></div>
            <h3 id="tour-title" className="tour-title" tabIndex={-1}>That's FitForge!</h3>
            <p id="tour-body" className="tour-body">Start tracking your own progress. It's free, and takes under a minute.</p>
            <ul className="tour-recap">
                {recap.map(item => (
                    <li key={item.text}><span className="tour-recap-icon">{item.icon}</span>{item.text}<Check size={14} className="tour-recap-check" /></li>
                ))}
            </ul>
            <button type="button" className="btn btn-primary tour-wide-btn" onClick={createAccount}>
                <UserPlus size={17} /> Create my free account
            </button>
            <div className="tour-finish-links">
                <button type="button" className="tour-link" onClick={signIn}>
                    <LogIn size={14} /> I already have an account
                </button>
                <button type="button" className="tour-link" onClick={pause}>Keep exploring the demo</button>
                <button type="button" className="tour-link" onClick={() => { void restart(); }}>Restart tour</button>
            </div>
        </>
    );
};

const ExitConfirmCard = () => {
    const { cancelExit, pause, createAccount } = useTour();
    return (
        <>
            <h3 id="tour-title" className="tour-title" tabIndex={-1}>Leave the tour?</h3>
            <p id="tour-body" className="tour-body">
                You can keep exploring the demo on your own and pick the tour up again from the banner at any time.
            </p>
            <div className="tour-stack">
                <button type="button" className="btn btn-primary tour-wide-btn" onClick={pause}>Keep exploring on my own</button>
                <button type="button" className="btn btn-secondary tour-wide-btn" onClick={createAccount}>
                    <UserPlus size={16} /> Create a free account
                </button>
                <button type="button" className="tour-link" onClick={cancelExit}>Back to the tour</button>
            </div>
        </>
    );
};

const StepCard = ({ missing }: { missing: boolean }) => {
    const {
        step, index, sectionIndex, sectionStep, sectionLength, actionDone, canNext, doingIt,
        next, back, skipSection, doIt, requestExit, exploreOnMyOwn,
    } = useTour();
    const body = typeof step.body === 'function' ? step.body() : step.body;
    const section = SECTIONS[sectionIndex];
    const isWelcome = step.section === 'welcome';
    const isLastBeforeFinish = STEPS[index + 1]?.section === 'finish';

    return (
        <>
            <div className="tour-head">
                <span className="tour-chip">{section.title}</span>
                <span className="tour-progress">Section {sectionIndex + 1} of {SECTIONS.length}</span>
                <button type="button" className="tour-icon-btn" onClick={requestExit} aria-label="Exit tour">
                    <X size={16} />
                </button>
            </div>
            {sectionLength > 1 && (
                <div className="tour-dots" aria-hidden="true">
                    {Array.from({ length: sectionLength }, (_, i) => (
                        <span key={i} className={`tour-dot ${i < sectionStep ? 'is-done' : ''} ${i === sectionStep ? 'is-current' : ''}`} />
                    ))}
                </div>
            )}
            <h3 id="tour-title" className="tour-title" tabIndex={-1}>{step.title}</h3>
            <p id="tour-body" className="tour-body">{rich(body)}</p>
            {missing && <p className="tour-hint">This part of the page isn't showing yet. You can continue with Next.</p>}

            {step.action && (
                <div className={`tour-action ${actionDone ? 'is-done' : ''}`}>
                    <span className="tour-action-status">
                        {actionDone ? <><Check size={14} /> Done</> : step.action.optional ? 'Optional' : 'Your turn'}
                    </span>
                    {step.action.doIt && !actionDone && (
                        <button type="button" className="tour-doit" onClick={() => { void doIt(); }} disabled={doingIt}>
                            <Sparkles size={14} /> {doingIt ? 'Working...' : (step.action.doItLabel ?? 'Do it for me')}
                        </button>
                    )}
                </div>
            )}

            {isWelcome ? (
                <div className="tour-footer">
                    <button type="button" className="tour-btn-ghost" onClick={exploreOnMyOwn}>Explore on my own</button>
                    <button type="button" className="btn btn-primary tour-next" onClick={next} autoFocus>
                        <Play size={15} /> Start tour
                    </button>
                </div>
            ) : (
                <div className="tour-footer">
                    <button type="button" className="tour-btn-ghost" onClick={back} disabled={index === 0}>
                        <ChevronLeft size={16} /> Back
                    </button>
                    <button type="button" className="tour-link tour-skip" onClick={skipSection}>Skip section</button>
                    <button
                        type="button"
                        className="btn btn-primary tour-next"
                        onClick={next}
                        disabled={!canNext}
                        title={canNext ? undefined : 'Finish this step first, or use “Do it for me”'}
                    >
                        {isLastBeforeFinish ? 'Finish' : 'Next'} <ChevronRight size={16} />
                    </button>
                </div>
            )}
        </>
    );
};

const ResumePill = () => {
    const { step, sectionIndex, resume } = useTour();
    return createPortal(
        <button type="button" className="tour-resume-pill" onClick={resume}>
            <Play size={14} /> Resume tour <span className="tour-resume-section">· {SECTIONS[sectionIndex]?.title ?? step.title}</span>
        </button>,
        document.body,
    );
};

// ── Overlay ──────────────────────────────────────────────────────────────────

const TourOverlay = () => {
    const tour = useTour();
    const { status, step, index, canNext, next, back, requestExit, cancelExit } = tour;
    const visible = status === 'running' || status === 'exit-confirm' || status === 'completed';
    const spotlightActive = status === 'running';
    const mobile = useIsMobile();
    const geo = useTargetGeometry(step, spotlightActive);
    const cardRef = useRef<HTMLDivElement>(null);
    const [cardSize, setCardSize] = useState({ width: 360, height: 240 });
    const [nudging, setNudging] = useState(false);

    // Clicking outside the spotlight gives the card a little shake instead of doing nothing.
    useEffect(() => {
        if (!nudging) return;
        const id = setTimeout(() => setNudging(false), 450);
        return () => clearTimeout(id);
    }, [nudging]);

    // Measure the card for placement.
    useLayoutEffect(() => {
        const el = cardRef.current;
        if (!el) return;
        const ro = new ResizeObserver(() => setCardSize({ width: el.offsetWidth, height: el.offsetHeight }));
        ro.observe(el);
        return () => ro.disconnect();
    }, [visible, status]);

    // Move focus to the new step's heading, unless the guest is typing into the page.
    useEffect(() => {
        if (!visible || isTypingTarget(document.activeElement)) return;
        const id = requestAnimationFrame(() => cardRef.current?.querySelector<HTMLElement>('#tour-title')?.focus({ preventScroll: true }));
        return () => cancelAnimationFrame(id);
    }, [visible, index, status]);

    // Keyboard: ←/→ to move, Esc to leave.
    useEffect(() => {
        if (!visible) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                if (status === 'exit-confirm') cancelExit(); else if (status === 'running') requestExit();
                return;
            }
            if (status !== 'running' || isTypingTarget(e.target)) return;
            if (e.key === 'ArrowRight' && canNext && step.section !== 'welcome') { e.preventDefault(); next(); }
            if (e.key === 'ArrowLeft' && index > 0) { e.preventDefault(); back(); }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [visible, status, canNext, index, step, next, back, requestExit, cancelExit]);

    if (status === 'paused') return <ResumePill />;
    if (!visible) return null;

    const hole = spotlightActive && geo.rect ? holeFor(geo.rect) : null;
    const centered = !hole;
    const interactive = Boolean(step.action) || Boolean(step.interactive);
    const avoid = hole && geo.avoid ? holeFor(geo.avoid) : hole;
    const position = placeCard(avoid, cardSize, geo.inModal, mobile);
    const bump = () => setNudging(true);

    return createPortal(
        <div className="tour-root">
            {hole ? (
                <>
                    <div className="tour-spot" style={hole} aria-hidden="true" />
                    <Blockers hole={hole} interactive={interactive} onBlocked={bump} />
                </>
            ) : (
                <div className="tour-backdrop" onClick={bump} aria-hidden="true" />
            )}
            <div
                ref={cardRef}
                className={[
                    'tour-card',
                    centered ? 'tour-card--center' : '',
                    mobile && !centered ? 'tour-card--docked' : '',
                    nudging ? 'tour-card--nudge' : '',
                    status === 'completed' ? 'tour-card--finish' : '',
                ].join(' ')}
                style={centered ? undefined : position}
                role="dialog"
                aria-modal="false"
                aria-labelledby="tour-title"
                aria-describedby="tour-body"
            >
                <div aria-live="polite" className="tour-live">
                    {status === 'completed' ? <CompletionCard />
                        : status === 'exit-confirm' ? <ExitConfirmCard />
                            : <StepCard missing={geo.missing} />}
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default TourOverlay;
