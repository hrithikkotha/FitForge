import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import {
    Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Dumbbell, Flame, LogIn, Play, Scale, Sparkles, Trophy, UserPlus, Utensils, X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { chooseDockSide, DOCK_EDGE, scrollIntoFreeRegion, type DockSide } from './mobileLayout';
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
    /** Phones only: which screen edge the card docks to for this target. */
    side: DockSide;
}
const NO_TARGET: Geometry = { rect: null, avoid: null, inModal: false, missing: false, side: 'bottom' };

const toRect = (r: DOMRect): Rect => ({ top: Math.round(r.top), left: Math.round(r.left), width: Math.round(r.width), height: Math.round(r.height) });

const PAD = 8;
const MARGIN = 16;
const MISSING_AFTER_MS = 6000;
const MOBILE_QUERY = '(max-width: 767.98px)';
/** Frames to wait after docking so reserved space (padding, resized sheets) is laid out before scrolling. */
const SETTLE_FRAMES = 3;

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

/** Desktop: brings `el` comfortably into view. */
function ensureInView(el: Element) {
    const r = el.getBoundingClientRect();
    const topLimit = 72;
    const bottomLimit = window.innerHeight - 88;
    if (r.top >= topLimit && r.bottom <= bottomLimit) return;
    const tall = r.height > bottomLimit - topLimit;
    el.scrollIntoView({ block: tall ? 'start' : 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}

/**
 * Tracks the current step's target every frame (pages load, animate and
 * re-render under us). On phones it also picks the card's dock edge and
 * scrolls the target into the space the card leaves free.
 */
function useTargetGeometry(step: TourStep, active: boolean, mobile: boolean, cardRef: RefObject<HTMLDivElement | null>): Geometry {
    const [geo, setGeo] = useState<Geometry>(NO_TARGET);
    const tracking = active && Boolean(step.target);

    useEffect(() => {
        if (!tracking) return;
        const startedAt = Date.now();
        let trackedEl: Element | null = null;
        let side: DockSide | null = null;
        let settle = 0;          // frames left before the (re)positioning scroll
        let plannedHeight = 0;   // card height the last scroll was planned for
        let lastKey = '';
        let raf = 0;

        // The on-screen keyboard (or rotation) changes the free space: re-plan the scroll.
        const replan = () => { settle = SETTLE_FRAMES; };
        window.addEventListener('resize', replan);
        window.visualViewport?.addEventListener('resize', replan);

        const tick = () => {
            let el: Element | null = null;
            for (const selector of targetsOf(step)) {
                const candidate = document.querySelector(selector);
                const r = candidate?.getBoundingClientRect();
                if (candidate && r && r.width > 0 && r.height > 0) { el = candidate; break; }
            }

            if (el && el !== trackedEl) {
                trackedEl = el;
                side = null;
                if (!mobile) ensureInView(el);
            }

            if (el && mobile) {
                const cardHeight = cardRef.current?.offsetHeight ?? 0;
                if (cardHeight > 0) {
                    if (!side) {
                        side = chooseDockSide(el, cardHeight);
                        settle = SETTLE_FRAMES;
                    } else if (Math.abs(cardHeight - plannedHeight) > 24 && settle === 0) {
                        settle = SETTLE_FRAMES; // card collapsed / expanded
                    }
                    if (settle > 0 && --settle === 0) {
                        plannedHeight = cardHeight;
                        scrollIntoFreeRegion(el, side, cardHeight, !prefersReducedMotion());
                    }
                }
            }

            let next: Geometry;
            if (el) {
                const modal = el.closest('.modal');
                next = {
                    rect: toRect(el.getBoundingClientRect()),
                    avoid: modal ? toRect(modal.getBoundingClientRect()) : null,
                    inModal: modal !== null,
                    missing: false,
                    side: side ?? 'bottom',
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
        return () => {
            cancelAnimationFrame(raf);
            window.removeEventListener('resize', replan);
            window.visualViewport?.removeEventListener('resize', replan);
        };
    }, [step, tracking, mobile, cardRef]);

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

/**
 * Phones: a target taller than the free band would run under the docked card;
 * end the spotlight at the card's edge so the two never overlap.
 */
function clipToFreeBand(hole: Rect, side: DockSide, cardHeight: number): Rect {
    const gap = 6;
    if (side === 'bottom') {
        const limit = window.innerHeight - DOCK_EDGE - cardHeight - gap;
        const bottom = Math.min(hole.top + hole.height, limit);
        return bottom - hole.top < 48 ? hole : { ...hole, height: bottom - hole.top };
    }
    const limit = DOCK_EDGE + cardHeight + gap;
    const top = Math.max(hole.top, limit);
    const bottom = hole.top + hole.height;
    return bottom - top < 48 ? hole : { ...hole, top, height: bottom - top };
}

/** Desktop: place the card beside the target (or the modal it lives in). */
function placeCardDesktop(avoid: Rect | null, card: { width: number; height: number }): CSSProperties {
    if (!avoid) return {};
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const { width: w, height: h } = card;
    const clampX = (x: number) => Math.max(MARGIN, Math.min(x, vw - w - MARGIN));
    const clampY = (y: number) => Math.max(MARGIN, Math.min(y, vh - h - MARGIN));
    const wide = avoid.width > vw * 0.45;
    const sides = wide ? ['bottom', 'top', 'right', 'left'] : ['right', 'left', 'bottom', 'top'];

    for (const side of sides) {
        if (side === 'right' && avoid.left + avoid.width + MARGIN + w <= vw - MARGIN) {
            return { left: avoid.left + avoid.width + MARGIN, top: clampY(avoid.top + avoid.height / 2 - h / 2) };
        }
        if (side === 'left' && avoid.left - MARGIN - w >= MARGIN) {
            return { left: avoid.left - MARGIN - w, top: clampY(avoid.top + avoid.height / 2 - h / 2) };
        }
        if (side === 'bottom' && avoid.top + avoid.height + MARGIN + h <= vh - MARGIN) {
            return { top: avoid.top + avoid.height + MARGIN, left: clampX(avoid.left + avoid.width / 2 - w / 2) };
        }
        if (side === 'top' && avoid.top - MARGIN - h >= MARGIN) {
            return { top: avoid.top - MARGIN - h, left: clampX(avoid.left + avoid.width / 2 - w / 2) };
        }
    }
    // Target fills the screen: park the card in a corner.
    return { right: 24, bottom: 24 };
}

const dockStyle = (side: DockSide): CSSProperties => (side === 'top'
    ? { top: `calc(env(safe-area-inset-top, 0px) + ${DOCK_EDGE}px)` }
    : { bottom: `calc(env(safe-area-inset-bottom, 0px) + ${DOCK_EDGE}px)` });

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

interface StepCardProps {
    missing: boolean;
    /** Phone layout: single-row footer, progress bar, minimise control. */
    compact: boolean;
    side: DockSide;
    onCollapse: () => void;
}

const StepCard = ({ missing, compact, side, onCollapse }: StepCardProps) => {
    const {
        step, index, sectionIndex, sectionStep, sectionLength, actionDone, canNext, doingIt,
        next, back, skipSection, doIt, requestExit, exploreOnMyOwn,
    } = useTour();
    const body = typeof step.body === 'function' ? step.body() : step.body;
    const section = SECTIONS[sectionIndex];
    const isWelcome = step.section === 'welcome';
    const isLastBeforeFinish = STEPS[index + 1]?.section === 'finish';
    const canDoIt = Boolean(step.action?.doIt) && !actionDone;

    const doItButton = canDoIt && (
        <button type="button" className={`tour-doit ${compact ? 'tour-doit--grow' : ''}`} onClick={() => { void doIt(); }} disabled={doingIt}>
            <Sparkles size={14} /> {doingIt ? 'Working...' : (step.action?.doItLabel ?? 'Do it for me')}
        </button>
    );
    const nextButton = (
        <button
            type="button"
            className="btn btn-primary tour-next"
            onClick={next}
            disabled={!canNext}
            title={canNext ? undefined : 'Finish this step first, or use “Do it for me”'}
        >
            {isLastBeforeFinish ? 'Finish' : 'Next'} <ChevronRight size={16} />
        </button>
    );

    if (isWelcome) {
        return (
            <>
                <div className="tour-head">
                    <span className="tour-chip">{section.title}</span>
                    <button type="button" className="tour-icon-btn" onClick={requestExit} aria-label="Exit tour"><X size={16} /></button>
                </div>
                <h3 id="tour-title" className="tour-title" tabIndex={-1}>{step.title}</h3>
                <p id="tour-body" className="tour-body">{rich(body)}</p>
                <div className="tour-footer">
                    <button type="button" className="tour-btn-ghost" onClick={exploreOnMyOwn}>Explore on my own</button>
                    <button type="button" className="btn btn-primary tour-next" onClick={next} autoFocus>
                        <Play size={15} /> Start tour
                    </button>
                </div>
            </>
        );
    }

    if (compact) {
        const progress = Math.round((index / (STEPS.length - 1)) * 100);
        return (
            <>
                <div className="tour-progressbar" aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>
                <div className="tour-head">
                    <span className="tour-chip">{section.title}</span>
                    <span className="tour-progress" aria-label={`Section ${sectionIndex + 1} of ${SECTIONS.length}`}>
                        {sectionIndex + 1}/{SECTIONS.length}
                    </span>
                    <button type="button" className="tour-link tour-skip" onClick={skipSection}>Skip</button>
                    <button type="button" className="tour-icon-btn tour-icon-btn--push" onClick={onCollapse} aria-label="Minimise tour" aria-expanded="true">
                        {side === 'bottom' ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
                    </button>
                    <button type="button" className="tour-icon-btn" onClick={requestExit} aria-label="Exit tour"><X size={16} /></button>
                </div>
                <h3 id="tour-title" className="tour-title" tabIndex={-1}>{step.title}</h3>
                <p id="tour-body" className="tour-body">{rich(body)}</p>
                {missing && <p className="tour-hint">This part of the page isn't showing yet. You can continue with Next.</p>}
                <div className="tour-footer tour-footer--compact">
                    <button type="button" className="tour-btn-ghost tour-btn-square" onClick={back} disabled={index === 0} aria-label="Back">
                        <ChevronLeft size={18} />
                    </button>
                    {doItButton || (step.action && actionDone && <span className="tour-done-chip"><Check size={14} /> Done</span>)}
                    {nextButton}
                </div>
            </>
        );
    }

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
                    {doItButton}
                </div>
            )}

            <div className="tour-footer">
                <button type="button" className="tour-btn-ghost" onClick={back} disabled={index === 0}>
                    <ChevronLeft size={16} /> Back
                </button>
                <button type="button" className="tour-link tour-skip" onClick={skipSection}>Skip section</button>
                {nextButton}
            </div>
        </>
    );
};

/** Phones: the minimised tour, a slim bar that keeps the page visible. */
const PeekBar = ({ side, onExpand }: { side: DockSide; onExpand: () => void }) => {
    const { step, index, canNext, next } = useTour();
    return (
        <div className="tour-peek">
            <button type="button" className="tour-peek-expand" onClick={onExpand} aria-label="Show tour step" aria-expanded="false">
                {side === 'bottom' ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                <span id="tour-title" className="tour-peek-title">{step.title}</span>
                <span className="tour-peek-count">{index}/{STEPS.length - 1}</span>
            </button>
            <button type="button" className="btn btn-primary tour-next tour-next--icon" onClick={next} disabled={!canNext} aria-label="Next step">
                <ChevronRight size={18} />
            </button>
        </div>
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
    const cardRef = useRef<HTMLDivElement>(null);
    const geo = useTargetGeometry(step, spotlightActive, mobile, cardRef);
    const [cardSize, setCardSize] = useState({ width: 360, height: 240 });
    const [nudging, setNudging] = useState(false);
    // Minimised state belongs to one step; every new step opens expanded.
    const [collapsedStep, setCollapsedStep] = useState<string | null>(null);
    const collapsed = mobile && spotlightActive && collapsedStep === step.id;
    const stepIdRef = useRef(step.id);
    useLayoutEffect(() => { stepIdRef.current = step.id; }, [step.id]);

    // Clicking outside the spotlight gives the card a little shake instead of doing nothing.
    useEffect(() => {
        if (!nudging) return;
        const id = setTimeout(() => setNudging(false), 450);
        return () => clearTimeout(id);
    }, [nudging]);

    // Measure the card for placement and reserved space.
    useLayoutEffect(() => {
        const el = cardRef.current;
        if (!el) return;
        const ro = new ResizeObserver(() => setCardSize({ width: el.offsetWidth, height: el.offsetHeight }));
        ro.observe(el);
        return () => ro.disconnect();
    }, [visible, status]);

    // Phones: reserve room for the docked card so pages and sheets can make space for it.
    const dockedOnPhone = mobile && spotlightActive && geo.rect !== null;
    useEffect(() => {
        const root = document.documentElement;
        if (!dockedOnPhone) return;
        root.classList.add('tour-mobile');
        root.dataset.tourDock = geo.side;
        root.style.setProperty('--tour-reserve', `${cardSize.height + DOCK_EDGE * 2}px`);
        return () => {
            root.classList.remove('tour-mobile');
            delete root.dataset.tourDock;
            root.style.removeProperty('--tour-reserve');
        };
    }, [dockedOnPhone, geo.side, cardSize.height]);

    // Phones: get out of the way while the guest types into the page (the keyboard eats half the screen).
    useEffect(() => {
        if (!mobile || !spotlightActive) return;
        const onFocusIn = (e: FocusEvent) => {
            if (isTypingTarget(e.target) && !cardRef.current?.contains(e.target as Node)) setCollapsedStep(stepIdRef.current);
        };
        let expandTimer: ReturnType<typeof setTimeout> | undefined;
        const onFocusOut = (e: FocusEvent) => {
            if (!isTypingTarget(e.target) || cardRef.current?.contains(e.relatedTarget as Node | null)) return;
            // Deferred so a tap on the minimised bar (e.g. Next) lands before the card re-expands.
            clearTimeout(expandTimer);
            expandTimer = setTimeout(() => {
                if (!isTypingTarget(document.activeElement)) setCollapsedStep(null);
            }, 300);
        };
        document.addEventListener('focusin', onFocusIn);
        document.addEventListener('focusout', onFocusOut);
        return () => {
            clearTimeout(expandTimer);
            document.removeEventListener('focusin', onFocusIn);
            document.removeEventListener('focusout', onFocusOut);
        };
    }, [mobile, spotlightActive]);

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

    let hole = spotlightActive && geo.rect ? holeFor(geo.rect) : null;
    if (hole && mobile && !collapsed) hole = clipToFreeBand(hole, geo.side, cardSize.height);
    const centered = !hole;
    const interactive = Boolean(step.action) || Boolean(step.interactive);
    let position: CSSProperties | undefined;
    if (!centered) {
        position = mobile ? dockStyle(geo.side) : placeCardDesktop(geo.avoid ? holeFor(geo.avoid) : hole, cardSize);
    }
    const bump = () => setNudging(true);

    return createPortal(
        <div className={`tour-root ${mobile ? 'tour-root--mobile' : ''}`}>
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
                    mobile && !centered ? `tour-card--docked tour-card--dock-${geo.side}` : '',
                    collapsed ? 'tour-card--collapsed' : '',
                    nudging ? 'tour-card--nudge' : '',
                    status === 'completed' ? 'tour-card--finish' : '',
                ].join(' ')}
                style={position}
                role="dialog"
                aria-modal="false"
                aria-labelledby="tour-title"
                aria-describedby={collapsed ? undefined : 'tour-body'}
            >
                <div aria-live="polite" className="tour-live">
                    {status === 'completed' ? <CompletionCard />
                        : status === 'exit-confirm' ? <ExitConfirmCard />
                            : collapsed ? <PeekBar side={geo.side} onExpand={() => setCollapsedStep(null)} />
                                : (
                                    <StepCard
                                        missing={geo.missing}
                                        compact={mobile}
                                        side={geo.side}
                                        onCollapse={() => setCollapsedStep(step.id)}
                                    />
                                )}
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default TourOverlay;
