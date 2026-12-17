import { createContext, useContext } from 'react';
import type { TourStatus } from '../demo/guestSession';
import type { TourContext, TourStep } from './tourSteps';

export interface TourContextValue {
    status: TourStatus;
    index: number;
    step: TourStep;
    sectionIndex: number;
    /** Position of the current step within its section (0-based) and the section's length. */
    sectionStep: number;
    sectionLength: number;
    actionDone: boolean;
    canNext: boolean;
    doingIt: boolean;
    ctx: TourContext;
    next: () => void;
    back: () => void;
    skipSection: () => void;
    doIt: () => Promise<void>;
    requestExit: () => void;
    cancelExit: () => void;
    pause: () => void;
    resume: () => void;
    start: () => void;
    restart: () => Promise<void>;
    exploreOnMyOwn: () => void;
    createAccount: () => void;
}

export const TourCtx = createContext<TourContextValue | null>(null);

export const useTour = () => {
    const value = useContext(TourCtx);
    if (!value) throw new Error('useTour must be used within TourProvider');
    return value;
};
