import { expect, it } from 'vitest';
import { calculateSimulation } from '../logic/engine';
import { initialData } from '../store/initialData';
import { explain, improvements, livingCutNeeded, reduceLiving, shortageAge, stressTests } from './insights';
import { starterPlan } from './planEdits';
import { normalizeProjectData } from './projectDataNormalizer';

const plans = {
    sample: normalizeProjectData(initialData),
    short: normalizeProjectData(starterPlan(35, 500, 300, 15, 8, 2026)),
    retired: normalizeProjectData(starterPlan(70, 0, 3000, 10, 0, 2026)),
    unaffordable: normalizeProjectData(starterPlan(35, 0, 100, 5, 20, 2026))
};

it.each(Object.entries(plans))('explains the closing assets of the %s plan without a remainder', (_, data) => {
    const results = calculateSimulation(data);
    const { incoming, outgoing, last } = explain(results);
    const total = (items: { value: number }[]) => items.reduce((sum, i) => sum + i.value, 0);
    // Items under 0.05 are left out.
    expect(Math.abs(total(incoming) - total(outgoing) - last.assets.total)).toBeLessThan(0.3);
});

it('reports the stretch without a salary', () => {
    expect(explain(calculateSimulation(plans.short)).retired?.age).toBe(65);
    expect(explain(calculateSimulation(plans.retired)).retired?.age).toBe(70);
});

it('ranks ideas by the same result the plan shows after applying them', () => {
    for (const data of Object.values(plans)) {
        const results = calculateSimulation(data);
        const { ideas } = improvements(data, results);
        expect(ideas.map(i => i.gain)).toEqual(ideas.map(i => i.gain).sort((a, b) => b - a));
        for (const idea of ideas) {
            const after = calculateSimulation(normalizeProjectData(idea.apply(data)));
            expect(after.at(-1)!.assets.total - results.at(-1)!.assets.total).toBeCloseTo(idea.gain);
            expect(shortageAge(after)).toBe(idea.shortage);
        }
    }
});

it('offers only ideas that fit the plan', () => {
    const ids = (data: typeof plans.sample) => improvements(data, calculateSimulation(data)).ideas.map(i => i.id).sort();
    expect(ids(plans.sample)).toEqual(expect.arrayContaining(['home', 'living', 'work-self', 'work-spouse']));
    expect(ids(plans.sample)).not.toContain('rent');
    expect(ids(plans.short)).toContain('rent');
    expect(ids(plans.retired)).toEqual(['living']);
});

it('finds the smallest saving that avoids a shortage', () => {
    const cut = livingCutNeeded(plans.short)!;
    expect(shortageAge(calculateSimulation(reduceLiving(plans.short, cut)))).toBeUndefined();
    expect(shortageAge(calculateSimulation(reduceLiving(plans.short, cut - 0.1)))).toBeDefined();
    expect(livingCutNeeded(plans.unaffordable)).toBeUndefined();
});

it('shows worse outcomes when returns, prices or pay disappoint', () => {
    const closing = calculateSimulation(plans.sample).at(-1)!.assets.total;
    const risks = stressTests(plans.sample);
    expect(risks.map(r => r.id)).toEqual(['returns', 'prices', 'salary', 'longevity']);
    for (const risk of risks.slice(0, 3)) expect(risk.total).toBeLessThan(closing);
    expect(risks[3].age).toBe(100);
    expect(stressTests(plans.retired).map(r => r.id)).toEqual(['prices', 'longevity']);
});

it('keeps lifelong pensions and costs going in the longevity test', () => {
    const manual = structuredClone(plans.sample);
    manual.settings.policy!.publicPensionAutoCalculationEnabled = false;
    const extended = structuredClone(manual);
    extended.settings.endAge = 100;
    for (const row of extended.incomes) if (row.category === 'public_pension') row.endAge = 110;
    for (const row of extended.personalFixedCosts) if (row.endAge === 95) row.endAge = 110;
    const longevity = stressTests(manual).find(r => r.id === 'longevity')!;
    expect(longevity.total).toBeCloseTo(calculateSimulation(extended).at(-1)!.assets.total);
});
