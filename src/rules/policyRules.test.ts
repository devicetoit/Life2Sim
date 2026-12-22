import { describe, expect, it } from 'vitest';
import { basicDeductionYen, estimateIncomeAmountManYen, idecoAnnualLimit, estimateAnnualTaxAndSocialInsurance } from './policyRules';
import { childDeduction, spouseDeduction, survivorEstimate } from './family';
import { socialPremiumYen } from './socialInsurance';
import { initialData } from '../store/initialData';
import { starterPlan } from '../lib/planEdits';
import { calculateSimulation } from '../logic/engine';

const income = (year: number, gross: number, hasYoungDependent = false) => estimateIncomeAmountManYen({
    annualSalaryIncomeManYen: gross, annualPublicPensionIncomeManYen: 0, year, age: 35, hasYoungDependent
});

describe('income boundaries for the published years', () => {
    it.each([
        [2025, 65.0999, 0], [2025, 189.9, 124.9], [2025, 190.2, 125],
        [2026, 74.0999, 0], [2026, 219.29, 145.1], [2026, 219.49, 145.3], [2027, 219.9, 145.6],
        [2026, 220.39, 146], [2025, 359.99, 243.72], [2026, 659.99, 483.68], [2026, 660, 484]
    ])('rounds salary under 660 in %i at %f', (year, salary, expected) => {
        expect(income(year, salary)).toBeCloseTo(expected, 4);
    });

    it('applies the salary adjustment once to each qualifying parent', () => {
        expect(income(2026, 900, true)).toBe(700);
        expect(income(2026, 900)).toBe(705);
        expect(income(2026, 1500, true)).toBe(1290);
    });

    it('uses separate national and resident deductions', () => {
        expect(basicDeductionYen(4800000, 2025)).toBe(680000);
        expect(basicDeductionYen(4800000, 2026)).toBe(1040000);
        expect(basicDeductionYen(4800000, 2028)).toBe(620000);
        expect(basicDeductionYen(4800000, 2026, true)).toBe(430000);
        expect(basicDeductionYen(25100000, 2026)).toBe(0);
        expect(spouseDeduction(2026, 750, 0, 50)).toEqual({ national: 380000, local: 330000 });
        expect(childDeduction(2026, 21, 85)).toEqual({ national: 630000, local: 450000 });
        expect(childDeduction(2026, 21, 123.01)).toEqual({ national: 0, local: 0 });
    });
});

describe('household policy', () => {
    it('includes per-household and per-adult NHI payments exactly once in costs and deductions', () => {
        const plan = starterPlan(40, 650, 0, 0, 0, 2026);
        plan.settings.policy = { socialInsuranceModel: 'national', nationalPensionMonthlyYen: 17000 };
        const base = calculateSimulation(plan)[0];
        plan.settings.policy.nationalHealthInsuranceHouseholdBaseYen = 250000;
        plan.settings.policy.nationalHealthInsurancePerMemberYen = 50000;
        const next = calculateSimulation(plan)[0];
        expect(next.expense.socialInsurance - base.expense.socialInsurance).toBeCloseTo(30);
        expect(next.expense.tax).toBeLessThan(base.expense.tax);
    });

    it('does not give a loan credit on a five-year mortgage', () => {
        const plan = structuredClone(initialData);
        Object.assign(plan.housing, { purchaseAge: 35, loanTerm: 5, mortgageTaxCreditEnabled: false });
        const before = calculateSimulation(plan)[0];
        plan.housing.mortgageTaxCreditEnabled = true;
        expect(calculateSimulation(plan)[0].expense.tax).toBe(before.expense.tax);
    });

    it('uses weighted rates, age cutoffs, and user-provided retirement premiums', () => {
        expect(socialPremiumYen(3600000, 40, 2025, {}) - socialPremiumYen(3600000, 39, 2025, {})).toBeCloseTo(28620);
        expect(socialPremiumYen(0, 65, 2026, { retirementInsuranceAnnualYen: 120000 })).toBe(120000);
        expect(socialPremiumYen(3600000, 30, 2026, { healthInsuranceRegion: 'tokyo' }))
            .not.toBe(socialPremiumYen(3600000, 30, 2026, { healthInsuranceRegion: 'osaka' }));
    });

    it('handles December 2026 and existing employer contributions', () => {
        const context = { idecoCategory: 'company_employee_with_corporate_pension' as const, otherPensionMonthlyYen: 40000 };
        expect(idecoAnnualLimit(2025, context)).toBe(18);
        expect(idecoAnnualLimit(2026, context)).toBe(18.7);
        expect(idecoAnnualLimit(2027, context)).toBe(26.4);
    });

    it('excludes survivor benefit from gross taxable household earnings', () => {
        const plan = structuredClone(initialData);
        plan.settings.deathAge = 36;
        const result = calculateSimulation(plan)[1];
        expect(result.income.survivorPension).toBeGreaterThan(0);
        expect(result.income.survivorPension).toBe(survivorEstimate(2026, plan.people, 700));
        const spouse = estimateAnnualTaxAndSocialInsurance({
            year: 2026, age: 34, annualSalaryIncomeManYen: 400, annualPublicPensionIncomeManYen: 0
        });
        expect(result.expense.tax).toBeCloseTo(spouse.annualTaxManYen);
    });
});
