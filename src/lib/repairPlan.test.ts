import { expect, it } from 'vitest';
import { initialData } from '../store/initialData';
import { useStore } from '../store';
import { calculateSimulation } from '../logic/engine';
import { normalizeProjectData } from './projectDataNormalizer';
import { repairPlan } from './repairPlan';

const sample = () => structuredClone(initialData);
const load = (input: unknown) => {
    const { plan, notes } = repairPlan(input);
    return { data: normalizeProjectData(plan), notes };
};

it('leaves a consistent plan as it is', () => {
    const plan = sample();
    expect(repairPlan(plan)).toEqual({ plan, notes: [] });
    for (const broken of [null, [], {}, { ...plan, incomes: [null] }]) {
        expect(repairPlan(broken)).toEqual({ plan: broken, notes: [] });
        expect(() => load(broken)).toThrow();
    }
});

it('takes the price from the deposit and the loan, so the result stays', () => {
    const plan = sample();
    plan.housing.price = 5200;
    const { data, notes } = load(plan);
    expect(data.housing).toMatchObject({ price: 5000, downPayment: 500, loanAmount: 4500 });
    expect(notes).toHaveLength(1);
    expect(calculateSimulation(data)).toEqual(calculateSimulation(normalizeProjectData(sample())));
});

it('follows the start year, or the start age when the year cannot be right', () => {
    const plan = sample();
    plan.settings.baseYear = 2026;
    expect(load(plan).data.settings).toMatchObject({ baseYear: 2026, startAge: 36 });
    plan.settings.baseYear = 1980;
    expect(load(plan).data.settings).toMatchObject({ baseYear: 2025, startAge: 35 });
    plan.settings.startAge = 1000;
    expect(() => load(plan)).toThrow(/開始年齢/);
});

it('drops rows left behind by a deleted person or account and names them', () => {
    const plan = sample();
    plan.people = plan.people.filter(p => p.relation === 'self');
    plan.assets = plan.assets.filter(a => a.type !== 'dc');
    const { data, notes } = load(plan);
    expect(data.incomes.every(row => row.personId === 'p1')).toBe(true);
    expect(data.contributions.map(row => row.name)).toEqual(['NISA積立']);
    expect(data.educationPlans).toEqual([]);
    expect(notes.join()).toContain('DC積立');
});

it('settles zero intervals, open ends, half-entered peaks and ranges that never applied', () => {
    const plan = sample();
    plan.events[0].interval = 0;
    plan.events[0].endAge = 0;
    plan.personalFixedCosts[0].endAge = 0;
    delete plan.incomes[0].peakAge;
    plan.incomes[1].endAge = 50;
    plan.livingCostSteps.push({ ...plan.livingCostSteps[0], id: 'later' });
    plan.settings.deathAge = 120;
    const { data } = load(plan);
    expect(data.events[0]).toMatchObject({ interval: 1 });
    expect(data.events[0].endAge).toBeUndefined();
    expect(data.personalFixedCosts[0].endAge).toBeUndefined();
    expect(data.incomes[0].peakAmount).toBeUndefined();
    expect(data.incomes.some(row => row.id === 'inc1-2')).toBe(false);
    expect(data.livingCostSteps.filter(s => s.startAge === 35).map(s => s.id)).toEqual(['later']);
    expect(data.settings.deathAge).toBe(0);
});

it('reports the changes when the store takes the plan', () => {
    const { setData, compareWith, reset } = useStore.getState();
    const plan = sample();
    plan.housing.price = 5200;
    expect(setData(plan, 'file')).toHaveLength(1);
    expect(useStore.getState().error).toBeNull();
    expect(compareWith(plan)).toHaveLength(1);
    expect(setData(sample(), 'file')).toEqual([]);
    reset();
});
