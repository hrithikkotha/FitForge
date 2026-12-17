import { describe, expect, it } from 'vitest';
import { localDateStr, localDayRangeISO, toEntryDateISO } from './date';

describe('local date helpers', () => {
    it('formats the local calendar date', () => {
        expect(localDateStr(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    });

    it('stores today as "now" and other days at local noon on that day', () => {
        const before = Date.now();
        const today = new Date(toEntryDateISO(localDateStr())).getTime();
        expect(today).toBeGreaterThanOrEqual(before);
        expect(today).toBeLessThanOrEqual(Date.now());

        const past = new Date(toEntryDateISO('2026-03-10'));
        expect([past.getFullYear(), past.getMonth(), past.getDate(), past.getHours()]).toEqual([2026, 2, 10, 12]);
    });

    it('covers the whole of today', () => {
        const { from, to } = localDayRangeISO(30);
        const end = new Date(to);
        expect([end.getHours(), end.getMinutes()]).toEqual([23, 59]);
        expect(localDateStr(end)).toBe(localDateStr());
        expect(new Date(from).getTime()).toBeLessThan(Date.now() - 29 * 24 * 60 * 60 * 1000);
    });
});
