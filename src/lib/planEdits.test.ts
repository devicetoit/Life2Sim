import { describe, expect, it } from 'vitest';
import { initialData } from '../store/initialData';
import { changePeriod, homeBudget, removePerson, starterPlan, updateAsset } from './planEdits';
import { normalizeProjectData } from './projectDataNormalizer';
import { calculateSimulation } from '../logic/engine';
import { mortgagePreset } from '../rules/housing';

describe('edit invariants', () => {
    it('keeps years consistent after age or birth changes', () => {
        const older = changePeriod(initialData, 'birthYear', 1980);
        expect(older.settings.startAge).toBe(45);
        expect(changePeriod(older, 'startAge', 47).settings.baseYear).toBe(2027);
        expect(changePeriod(older, 'baseYear', 2026).settings.startAge).toBe(46);
    });

    it('protects the self and last cash account', () => {
        expect(removePerson(initialData, 'p1')).toBe(initialData);
        expect(updateAsset(initialData, 'a1')).toBe(initialData);
    });

    it('removes linked rows, including education, income, costs and contributions', () => {
        const d = normalizeProjectData(updateAsset(removePerson(removePerson(initialData, 'p2'), 'p3'), 'a2'));
        expect(d.personalFixedCosts.every(c => c.personId === 'p1')).toBe(true);
        expect(d.educationPlans).toHaveLength(0);
        expect(d.contributions).toHaveLength(1);
        expect(calculateSimulation(d)[0].income.total).toBe(700);
    });

    it('adjusts borrowing and household assets with the price', () => {
        const housing = homeBudget(initialData.housing, 'price', 7500);
        expect(housing.loanAmount).toBe(7000);
        expect(homeBudget(housing, 'loanAmount', 4200).price).toBe(4700);
        const before = calculateSimulation(initialData);
        const after = calculateSimulation({ ...initialData, housing });
        expect(after[5].expense.repayment).toBeGreaterThan(before[5].expense.repayment);
        expect(after.at(-1)!.assets.total).toBeLessThan(before.at(-1)!.assets.total);
    });

    it('does not assume automatic eligibility for a 2030 basic energy-efficient home', () => {
        expect(mortgagePreset(initialData).preset.mortgageTaxCreditMaxLoanBalance).toBe(0);
    });

    it('has no hidden sample family expenses or house purchases on a new plan', () => {
        const data = normalizeProjectData(starterPlan(35, 0, 500, 10, 5, 2026));
        expect(data.people).toHaveLength(1);
        expect(data.incomes).toHaveLength(0);
        const years = calculateSimulation(data);
        expect(years[0].assets.total).toBeCloseTo(320 - years[0].expense.socialInsurance);
        expect(years[0].expense.socialInsurance).toBeGreaterThan(20);
        expect(years.every(r => r.expense.repayment === 0)).toBe(true);
    });
});

describe('older plans and validation feedback', () => {
    it('keeps explicit categories stable when display names change', () => {
        const plan = structuredClone(initialData);
        plan.personalFixedCosts[0].name = '医療保険';
        const imported = normalizeProjectData(plan);
        expect(imported.personalFixedCosts[0].kind).toBe('insurance');
        imported.personalFixedCosts[0].name = '医療';
        expect(calculateSimulation(imported)[0].expense.insurance).toBe(6);
        imported.personalFixedCosts[0].kind = 'fixed';
        imported.personalFixedCosts[0].name = '医療保険';
        expect(calculateSimulation(imported)[0].expense.insurance).toBe(0);
    });

    it('identifies the row causing a date error', () => {
        const plan = structuredClone(initialData);
        plan.incomes[1].endAge = 55;
        expect(() => normalizeProjectData(plan)).toThrow(/収入.*2件目.*終了年齢/);
    });

    it('rejects a partial salary peak rather than silently ignoring it', () => {
        const plan = structuredClone(initialData);
        delete plan.incomes[0].peakAge;
        expect(() => normalizeProjectData(plan)).toThrow(/ピーク/);
    });
});
