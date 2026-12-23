import { describe, it, expect } from 'vitest';
import { calculateSimulation } from '../logic/engine';
import { initialData } from '../store/initialData';
import { starterPlan } from './planEdits';
import { projection, difference, spendingGroups, byYear } from './projection';
import { annualCsv } from './annualColumns';
import { normalizeProjectData } from './projectDataNormalizer';
import { planWarnings } from './planWarnings';

describe('decision summaries', () => {
    it('distinguishes liquidity and total assets and never supplies a substitute year', () => {
        const plan = starterPlan(60, 0, 12, 1, 0, 2026);
        plan.settings.endAge = 64;
        plan.settings.policy!.autoNonEmployeeInsuranceEnabled = false;
        plan.assets.push({ ...initialData.assets[2], initialAmount: 30, rate: 0 });
        const summary = projection(calculateSimulation(plan));
        expect(summary.retirement).toBeUndefined();
        expect(summary.availableLimit?.age).toBe(60);
        expect(summary.availableLimit?.assets.available).toBe(0);
        expect(summary.assetLimit?.age).toBe(63);
        expect(summary.last.age).toBe(64);
    });

    it('compares identical calendar years, even when ages differ', () => {
        const run = (age: number, cash: number, year: number) => {
            const plan = starterPlan(age, 0, cash, 0, 0, year);
            plan.settings.policy!.autoNonEmployeeInsuranceEnabled = false;
            return calculateSimulation(plan);
        };
        const a = run(35, 20, 2026);
        const b = run(40, 5, 2027);
        expect(difference(a[0], byYear(b))).toBeUndefined();
        expect(difference(a[1], byYear(b))).toBe(15);
    });

    it('reconciles graph stacks and tabular spending', () => {
        for (const r of calculateSimulation(initialData)) {
            const stack = spendingGroups.reduce((sum, g) => sum + g.value(r), 0);
            expect(stack).toBeCloseTo(r.expense.total);
        }
    });

    it('exports every displayed period, without confusing cash and assets', () => {
        const years = calculateSimulation(initialData);
        const csv = annualCsv(years);
        const [header, ...rows] = csv.split('\r\n');
        expect(rows).toHaveLength(years.length);
        expect(header).toContain('資産増減');
        expect(header).toContain('現金増減');
        expect(header).toContain('家賃・頭金・維持費');
        for (const row of rows) expect(row.split(',')).toHaveLength(header.split(',').length);
    });
});

it('checks the mortgage credit limit of files that do not state whether to claim it', () => {
    const plan = structuredClone(normalizeProjectData(initialData));
    plan.housing.mortgageTaxCreditMaxLoanBalance = 9000;
    const warned = () => planWarnings(plan, calculateSimulation(plan)).some(w => w.text.includes('参考値'));
    expect(warned()).toBe(false);
    delete plan.housing.mortgageTaxCreditEnabled;
    expect(warned()).toBe(true);
});
