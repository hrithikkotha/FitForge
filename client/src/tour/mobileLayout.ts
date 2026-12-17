// Phone layout planning for the tour card.
//
// On a phone the card is a full-width sheet docked to the top or bottom edge,
// so it inevitably covers part of the screen. These helpers choose the edge
// that keeps the spotlighted feature visible and work out how far to scroll
// so the feature sits in the space the card leaves free, instead of under it.

export type DockSide = 'top' | 'bottom';

export interface Box { top: number; bottom: number; height: number }

/** Distance between the card and the screen edge it docks to. */
export const DOCK_EDGE = 12;
/** Breathing room between the card and the feature it points at. */
const GAP = 10;

const toBox = (r: DOMRect | { top: number; bottom: number }): Box => ({ top: r.top, bottom: r.bottom, height: r.bottom - r.top });

/** Where the app's fixed mobile chrome sits (header at the top, tab bar at the bottom). */
function chrome() {
    const vh = window.innerHeight;
    const header = document.querySelector('.mobile-header')?.getBoundingClientRect();
    const nav = document.querySelector('.bottom-nav')?.getBoundingClientRect();
    return {
        headerBottom: header && header.height > 0 ? header.bottom : 0,
        navTop: nav && nav.height > 0 ? nav.top : vh,
        vh,
    };
}

/** Pinned elements (tab bar, sticky bars) can't be moved by scrolling. */
function isPinned(el: Element) {
    for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
        const position = getComputedStyle(n).position;
        if (position === 'fixed' || position === 'sticky') return true;
    }
    return false;
}

/** Nearest ancestor that actually scrolls (e.g. a bottom-sheet modal), else the page. */
export function scrollContainer(el: Element): Element {
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
        const { overflowY } = getComputedStyle(n);
        if ((overflowY === 'auto' || overflowY === 'scroll') && n.scrollHeight > n.clientHeight + 1) return n;
    }
    return document.scrollingElement ?? document.documentElement;
}

const isPage = (scroller: Element) => scroller === document.scrollingElement || scroller === document.documentElement;

function scrollRoom(scroller: Element, extraBottom: number) {
    if (isPage(scroller)) {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        return { up: window.scrollY, down: Math.max(0, max - window.scrollY) + extraBottom };
    }
    return { up: scroller.scrollTop, down: Math.max(0, scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop) };
}

/** Screen band left free for the feature when the card is docked to `side`. */
export function freeRegion(side: DockSide, cardHeight: number, opts: { inModal: boolean; overlapsNav: boolean }): Box {
    const c = chrome();
    if (side === 'bottom') {
        const top = (opts.inModal ? 0 : c.headerBottom) + GAP;
        return toBox({ top, bottom: c.vh - DOCK_EDGE - cardHeight - GAP });
    }
    const bottom = (opts.inModal || opts.overlapsNav ? c.vh : c.navTop) - GAP;
    return toBox({ top: DOCK_EDGE + cardHeight + GAP, bottom });
}

/** Scroll distance (positive = content moves up) that best fits `target` into `region`. */
export function idealScroll(target: Box, region: Box): number {
    if (target.top >= region.top && target.bottom <= region.bottom) return 0;
    if (target.height <= region.height) return target.top - (region.top + (region.height - target.height) / 2);
    return target.top - region.top; // taller than the free band: show its start
}

const visibleShare = (target: Box, region: Box, scrolledBy: number) => {
    const top = Math.max(target.top - scrolledBy, region.top);
    const bottom = Math.min(target.bottom - scrolledBy, region.bottom);
    return Math.max(0, bottom - top) / Math.max(1, Math.min(target.height, region.height));
};

const clampToRoom = (delta: number, room: { up: number; down: number }) =>
    Math.max(-room.up, Math.min(room.down, delta));

/**
 * Picks the dock edge that leaves the most of `el` visible after scrolling.
 * Ties go to the bottom (thumb reach, like the app's own sheets); targets inside
 * a bottom-sheet modal always get a top-docked card, because the sheet is
 * resized to fit underneath it.
 */
export function chooseDockSide(el: Element, cardHeight: number): DockSide {
    if (el.closest('.modal')) return 'top';
    const target = toBox(el.getBoundingClientRect());
    const pinned = isPinned(el);
    const overlapsNav = target.bottom > chrome().navTop;
    const scroller = scrollContainer(el);

    const score = (side: DockSide) => {
        const region = freeRegion(side, cardHeight, { inModal: false, overlapsNav });
        if (pinned) return visibleShare(target, region, 0);
        // A bottom-docked card adds matching padding below the page, so there's room to scroll.
        const room = scrollRoom(scroller, side === 'bottom' ? cardHeight + DOCK_EDGE + GAP : 0);
        return visibleShare(target, region, clampToRoom(idealScroll(target, region), room));
    };

    const bottom = score('bottom');
    const top = score('top');
    return top > bottom + 0.05 ? 'top' : 'bottom';
}

/** Scrolls so `el` sits in the band the docked card leaves free. */
export function scrollIntoFreeRegion(el: Element, side: DockSide, cardHeight: number, smooth: boolean) {
    if (isPinned(el)) return;
    const target = toBox(el.getBoundingClientRect());
    const inModal = el.closest('.modal') !== null;
    const region = freeRegion(side, cardHeight, { inModal, overlapsNav: target.bottom > chrome().navTop });
    const delta = Math.round(idealScroll(target, region));
    if (Math.abs(delta) < 4) return;
    const scroller = scrollContainer(el);
    const behavior: ScrollBehavior = smooth ? 'smooth' : 'auto';
    if (isPage(scroller)) window.scrollBy({ top: delta, behavior });
    else scroller.scrollBy({ top: delta, behavior });
}
