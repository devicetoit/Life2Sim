import { expect, it } from 'vitest';
import { starterPlan } from '../lib/planEdits';
import { calculateSimulation } from './engine';

it('counts work after 60 for eligibility but not the basic pension amount', () => {
    const plan = starterPlan(55, 360, 0, 0, 0, 2033);
    const income = calculateSimulation(plan).find(r => r.age === 65)!.income.self;
    expect(income.publicPension).toBeCloseTo(84.73 * 5 / 40 + 360 * 10 * 0.005481);
});

it('does not grant a pension with fewer than 120 qualifying months', () => {
    const plan = starterPlan(65, 0, 1000, 0, 0, 2035);
    plan.people[0].pastCoverageMonths = 119;
    plan.people[0].pastEmployeePension = 30;
    expect(calculateSimulation(plan)[0].income.self.publicPension).toBe(0);
    plan.people[0].pastCoverageMonths = 120;
    expect(calculateSimulation(plan)[0].income.self.publicPension).toBeCloseTo(84.73 / 4 + 30);
});

it('caps the earnings-related pension at the insured salary and ignores future wages', () => {
    const plan = starterPlan(64, 3000, 0, 0, 0, 2035);
    plan.people[0].pastCoverageMonths = 480;
    plan.incomes[0].endAge = 69;
    const income = calculateSimulation(plan).find(r => r.age === 65)!.income.self;
    expect(income.publicPension).toBeCloseTo(84.73 + 900 * 0.005481);
});
