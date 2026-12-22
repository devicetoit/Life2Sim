import { expect, it } from 'vitest';
import { byYear } from '../../lib/projection';
import { starterPlan } from '../../lib/planEdits';
import { calculateSimulation } from '../../logic/engine';
import { linePath, scale, series } from './plot';

it('uses a finite centred point for a single zero year and clamps pointer input', () => {
    const plot = scale(0, 0, 275, 1);
    expect(plot.x(0)).toBe((plot.left + plot.right) / 2);
    expect(plot.index(-10)).toBe(0);
    expect(plot.index(400)).toBe(0);
    expect(plot.ticks).toContain(0);
    expect(Number.isFinite(plot.y(0))).toBe(true);
});

it('maps points back to their year, includes losses, and leaves comparison gaps open', () => {
    const plot = scale(-738, 2801, 610, 61);
    for (let index = 0; index < 61; index++) expect(plot.index(plot.x(index))).toBe(index);
    expect(plot.ticks[0]).toBeLessThanOrEqual(-738);
    expect(plot.ticks.at(-1)).toBeGreaterThanOrEqual(2801);
    expect(linePath(plot, [undefined, 10, 15, undefined, -4]).match(/[ML]/g)).toEqual(['M', 'L', 'M']);
});

it('aligns reference values with calendar years and matches spending totals including contributions', () => {
    const plan = starterPlan(35, 300, 50, 12, 6, 2025);
    plan.assets.push({ id: 'fund', name: '投資', type: 'investment', term: 'medium', initialAmount: 0, rate: 2 });
    plan.contributions = [{
        id: 'save', assetId: 'fund', name: '積立', frequency: 'monthly', amount: 4, startAge: 35, endAge: 59
    }];
    const years = calculateSimulation(plan);
    const ref = calculateSimulation(starterPlan(30, 420, 0, 15, 6, 2026));
    const assets = series('assets', years, plan.assets, byYear(ref));
    expect(assets.lines.at(-1)?.values.slice(0, 2)).toEqual([undefined, ref[0].assets.total]);
    const spending = series('balance', years, plan.assets, byYear());
    const breakdown = series('breakdown', years, plan.assets, byYear());
    expect(breakdown.min).toBeLessThan(0);
    for (const [index, row] of years.entries()) {
        expect(spending.layers.reduce((sum, layer) => sum + layer.values[index], 0)).toBeCloseTo(row.expense.total, 7);
        expect(breakdown.layers.reduce((sum, layer) => sum + layer.values[index], 0)).toBeCloseTo(row.assets.total, 7);
    }
});
