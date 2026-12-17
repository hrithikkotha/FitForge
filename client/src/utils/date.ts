// Local-calendar date helpers.
//
// Date inputs in the app (DatePicker) work with local 'YYYY-MM-DD' strings,
// while `new Date('YYYY-MM-DD')` parses as UTC midnight. Mixing the two puts
// entries on the wrong day for anyone not on UTC, so always go through these.

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar date of `d` as 'YYYY-MM-DD'. */
export const localDateStr = (d: Date = new Date()): string =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * ISO timestamp to store for an entry picked on local date `dateStr`.
 * Today → the current moment (so "last N days" windows ending now include it);
 * other days → local noon, which stays on the same calendar day in every timezone.
 */
export const toEntryDateISO = (dateStr: string): string => {
    if (dateStr === localDateStr()) return new Date().toISOString();
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0, 0).toISOString();
};

/** ISO bounds covering the last `days` local days, through the end of today. */
export const localDayRangeISO = (days: number): { from: string; to: string } => {
    const now = new Date();
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);
    const to = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    return { from: from.toISOString(), to: to.toISOString() };
};
