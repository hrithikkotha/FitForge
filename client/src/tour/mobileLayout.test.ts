import { describe, expect, it } from 'vitest';
import { idealScroll, type Box } from './mobileLayout';

const box = (top: number, height: number): Box => ({ top, bottom: top + height, height });
const region = box(70, 560); // free band above a bottom-docked card on a 844px phone

describe('idealScroll', () => {
    it('leaves a target that already fits alone', () => {
        expect(idealScroll(box(100, 200), region)).toBe(0);
    });

    it('centres a target that is hidden behind the card', () => {
        const target = box(700, 120);
        const delta = idealScroll(target, region);
        const moved = target.top - delta;
        expect(moved - region.top).toBeCloseTo(region.bottom - (moved + target.height));
    });

    it('pulls a target down when it sits above the free band', () => {
        expect(idealScroll(box(-300, 100), region)).toBeLessThan(0);
    });

    it('shows the start of a target taller than the free band', () => {
        expect(idealScroll(box(400, 900), region)).toBe(400 - region.top);
    });
});
