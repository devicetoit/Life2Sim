import { expect, it } from 'vitest';
import { starterPlan } from '../lib/planEdits';
import { calculateSimulation } from './engine';
import { lumpSumTaxManYen } from '../rules/policyRules';

function plan(retirementAge?: number, dcAge = 65, pay = {}) {
    const data = starterPlan(60, 0, 1000, 0, 0, 2027);
    data.settings.policy = { ...data.settings.policy, autoNonEmployeeInsuranceEnabled: false, dcPastYears: 20, retirementYearsOfService: 30 };
    data.settings.assetTransferAges = { dc: dcAge, investment: 65 };
    data.assets.push({ id: 'dc', name: 'DC', type: 'dc', term: 'long', initialAmount: 1000, rate: 0 });
    if (retirementAge) data.incomes.push({ id: 'r', personId: data.people[0].id, name: '退職金', category: 'retirement', amount: 2000, startAge: retirementAge, endAge: retirementAge, ...pay });
    return calculateSimulation(data);
}
const at = (years: ReturnType<typeof plan>, age: number) => years.find(r => r.age === age)!.expense.tax;

it('follows the published deduction for 30 years of service', () => {
    // 15 million yen is deductible; half of the rest is taxed.
    expect(lumpSumTaxManYen(1500, 30, 2026)).toBe(0);
    expect(lumpSumTaxManYen(2000, 30, 2026)).toBeCloseTo((250 * 0.1 - 9.75) * 1.021 + 25);
});

it('taxes a DC balance above the deduction and takes it from cash', () => {
    const years = plan();
    const expected = lumpSumTaxManYen(1000, 20, 2032);
    expect(expected).toBeGreaterThan(0);
    expect(at(years, 65) - at(years, 64)).toBeCloseTo(expected);
    expect(years.find(r => r.age === 65)!.assets.total).toBeCloseTo(2000 - years.filter(r => r.age <= 65).reduce((sum, r) => sum + r.expense.tax, 0));
});

it('merges both payments received in one year', () => {
    expect(at(plan(65), 65)).toBeCloseTo(lumpSumTaxManYen(3000, 30, 2032));
});

it('loses the overlapping deduction for a DC balance taken after retirement pay', () => {
    const years = plan(60);
    expect(at(years, 60)).toBeCloseTo(lumpSumTaxManYen(2000, 30, 2027));
    expect(at(years, 65)).toBeCloseTo(lumpSumTaxManYen(1000, 20, 2032, 20));
    expect(at(years, 65)).toBeGreaterThan(lumpSumTaxManYen(1000, 20, 2032));
});

it('reduces the deduction of retirement pay within nine years after the DC balance', () => {
    expect(at(plan(69, 60), 69)).toBeCloseTo(lumpSumTaxManYen(2000, 30, 2036, 20));
    expect(at(plan(70, 60), 70)).toBeCloseTo(lumpSumTaxManYen(2000, 30, 2037));
});

it('taxes the retirement pay actually received when it has a peak', () => {
    expect(at(plan(65, 65, { amount: 0, peakAmount: 2000, peakAge: 65 }), 65)).toBeCloseTo(at(plan(65), 65));
});
