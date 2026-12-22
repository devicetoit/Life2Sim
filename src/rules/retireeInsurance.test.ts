import { describe, expect, it } from 'vitest';
import { starterPlan } from '../lib/planEdits';
import { normalizeProjectData } from '../lib/projectDataNormalizer';
import { calculateSimulation } from '../logic/engine';
import { pensionClass } from '../logic/coverage';
import { initialData } from '../store/initialData';
import { carePremiumYen, elderlyMedicalPremiumYen, flatShare, nationalHealthPremiumYen, type InsuredPerson } from './retireeInsurance';
import { estimateIncomeAmountManYen, residentExemptionYen } from './policyRules';

const person = (patch: Partial<InsuredPerson> = {}): InsuredPerson => ({ age: 50, income: 0, pensionIncome: 0, earner: false, ...patch });

describe('published examples', () => {
    it('matches the ministry figure for a basic pension of 840,000 yen', () => {
        // Nationwide 1,309 yen a month for the medical part (press release of 10 April 2026).
        const yearly = elderlyMedicalPremiumYen(person({ age: 80 }), [person({ age: 80 })], 1);
        expect(Math.round((yearly - 1351 * 0.3) / 12)).toBe(1309);
    });

    it('matches the National Tax Agency pension example', () => {
        expect(estimateIncomeAmountManYen({ year: 2026, age: 66, annualSalaryIncomeManYen: 0, annualPublicPensionIncomeManYen: 350 })).toBe(235);
    });

    it('raises the resident tax threshold for dependents', () => {
        expect([0, 1, 2].map(residentExemptionYen)).toEqual([450000, 1010000, 1360000]);
    });
});

describe('premiums by income', () => {
    it('applies the reduction tiers at their limits', () => {
        const share = (income: number) => flatShare([person({ income })], 1);
        expect([430000, 430001, 740000, 740001, 1000000, 1000001].map(share)).toEqual([
            0.3, 0.5, 0.5, 0.8, 0.8, 1].map(n => expect.closeTo(n)));
    });

    it('adds the care part from 40 to 64 and halves the flat amount for a preschool child', () => {
        const one = [person({ income: 2430000, age: 39 })];
        expect(nationalHealthPremiumYen(one, [], one)).toBeCloseTo(2000000 * 0.1058 + 67073);
        const older = [person({ income: 2430000, age: 40 })];
        expect(nationalHealthPremiumYen(older, [], older) - nationalHealthPremiumYen(one, [], one)).toBeCloseTo(2000000 * 0.0243 + 17800);
        expect(nationalHealthPremiumYen(one, [3], one) - nationalHealthPremiumYen(one, [], one)).toBeCloseTo(65200 / 2);
    });

    it('caps each part', () => {
        const rich = [person({ income: 1e8 })];
        expect(nationalHealthPremiumYen(rich, [], rich)).toBe(670000 + 260000 + 170000 + 30000);
        expect(elderlyMedicalPremiumYen(rich[0], rich, 1)).toBe(871000);
    });

    it('selects the standard care tiers', () => {
        const factor = (income: number, pensionAndOther: number, taxed: boolean, householdTaxed = taxed) =>
            carePremiumYen({ income, pensionAndOther, taxed, householdTaxed }) / 74700;
        expect(factor(0, 826500, false)).toBeCloseTo(0.285);
        expect(factor(0, 1200001, false)).toBeCloseTo(0.685);
        expect(factor(0, 826501, false, true)).toBeCloseTo(1);
        expect(factor(1200000, 0, true)).toBeCloseTo(1.3);
        expect(factor(7200000, 0, true)).toBeCloseTo(2.4);
    });
});

describe('coverage in a projection', () => {
    it('treats a homemaker as a dependent until the partner retires', () => {
        const data = normalizeProjectData(structuredClone(initialData));
        data.incomes = data.incomes.filter(row => row.personId !== 'p2');
        const spouse = data.people[1];
        expect(pensionClass(data, spouse, 2030)).toBe('dependent');
        expect(calculateSimulation(data).find(r => r.year === 2060)!.income.spouse.publicPension).toBeCloseTo(84.73 * 27 / 40);
        data.settings.deathAge = 40;
        expect(pensionClass(data, spouse, 2030)).toBe('national');
    });

    it('charges and credits national pension after leaving work early', () => {
        const data = starterPlan(50, 600, 5000, 10, 5, 2026);
        data.incomes[0].endAge = 54;
        const years = calculateSimulation(normalizeProjectData(data));
        const flat = (47600 + 17600 + 1873) * 0.3 + 17800 * 0.3;
        expect(years.find(r => r.age === 55)!.expense.socialInsurance).toBeCloseTo((17920 * 12 + flat) / 10000);
        expect(years.find(r => r.age === 60)!.expense.socialInsurance).toBeCloseTo(flat / 10000);
    });

    it('keeps the premiums of an older file until the estimate is turned on', () => {
        const old = structuredClone(initialData);
        delete old.settings.policy!.autoNonEmployeeInsuranceEnabled;
        delete old.settings.retirementWithdrawalStrategy;
        const data = normalizeProjectData(old);
        expect(data.settings.policy!.autoNonEmployeeInsuranceEnabled).toBe(false);
        expect(calculateSimulation(data).find(r => r.age === 80)!.expense.socialInsurance).toBe(0);
        expect(data.settings.retirementWithdrawalStrategy!.enabled).toBe(false);
    });
});
