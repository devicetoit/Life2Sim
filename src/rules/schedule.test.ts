import { expect, it } from 'vitest';
import { inForce, monthsInForce } from './schedule';

it('picks the latest row that has started and keeps the first row for earlier years', () => {
    const rows = [{ effective_from: '2025-04-01', amount: 1 }, { effective_from: '2026-04-01', amount: 2 }];
    expect([2020, 2025, 2026, 2040].map(year => inForce(rows, year).amount)).toEqual([1, 1, 2, 2]);
});

it('counts the months of a rule that starts during the year', () => {
    expect([2025, 2026, 2027].map(year => monthsInForce(year, '2026-03-01'))).toEqual([0, 10, 12]);
});
