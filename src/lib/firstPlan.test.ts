import { expect, it } from 'vitest';
import { calculateSimulation } from '../logic/engine';
import { firstPlan, type FirstPlanInput } from './firstPlan';
import { changePeriod } from './planEdits';
import { normalizeProjectData } from './projectDataNormalizer';

const adult = { age: 42, sex: 'male', salary: 600, lastWorkAge: 64, careerStartAge: 22 } as const;
const input: FirstPlanInput = {
    year: 2026, self: adult, childAges: [], university: '国公立', cash: 500, investment: 0, monthlyInvestment: 0, retirementPay: 0, living: 20,
    home: { type: 'rent', rent: 10 }
};
const run = (patch: Partial<FirstPlanInput>) => {
    const data = normalizeProjectData(firstPlan({ ...input, ...patch }));
    return { data, years: calculateSimulation(data) };
};

it('estimates the past pension from the career so far', () => {
    const { data, years } = run({});
    expect(data.people[0].pastCoverageMonths).toBe(22 * 12);
    // 80% of the salary is 400,000 yen a month, which falls in the 410,000 yen grade.
    expect(data.people[0].pastEmployeePension).toBeCloseTo(41 * 12 * 0.005481 * 20, 1);
    expect(years.find(r => r.age === 65)!.income.self.publicPension).toBeGreaterThan(84.7 * 0.95 + 110);
    expect(run({ self: { ...adult, age: 20 } }).data.people[0].pastEmployeePension).toBe(0);
    expect(run({ self: { ...adult, age: 70, salary: 0 } }).data.people[0].pastEmployeePension).toBeUndefined();
});

it('adds a couple and children with education costs', () => {
    const { data, years } = run({
        spouse: { ...adult, age: 40, sex: 'female', salary: 100, lastWorkAge: 59 }, childAges: [10, 7], university: 'なし'
    });
    expect(data.people.map(p => p.relation)).toEqual(['self', 'spouse', 'child', 'child']);
    expect(years[0].income.spouse.salary).toBe(100);
    expect(years.find(r => r.year === 2046)!.income.spouse.salary).toBe(0);
    expect(years[0].expense.education).toBeCloseTo(60);
    // The older child turns 19 in 2035 and the younger one in 2038.
    expect(years.find(r => r.year === 2034)!.expense.education).toBeGreaterThan(0);
    expect(years.find(r => r.year === 2038)!.expense.education).toBe(0);
});

it('repays the remaining loan of a home already owned, without a purchase or rent', () => {
    const { data, years } = run({ home: { type: 'own', loan: 2400, loanTerm: 20, rate: 0, maintenance: 30 } });
    expect(years[0].events).not.toContain('住宅購入');
    expect(years[0].expense.housing).toBe(30);
    expect(years[0].expense.repayment).toBeCloseTo(120);
    expect(years[19].loanBalance).toBe(0);
    expect(years[20].expense.repayment).toBe(0);
    expect(changePeriod(data, 'startAge', 45).housing.purchaseAge).toBe(45);
});

it('buys at the stated age with the down payment', () => {
    const { years } = run({ home: { type: 'buy', rent: 10, purchaseAge: 45, price: 4000, downPayment: 400, loanTerm: 35, rate: 1.5, maintenance: 20 } });
    const purchase = years.find(r => r.age === 45)!;
    expect(purchase.events).toContain('住宅購入');
    expect(purchase.expense.housing).toBeGreaterThan(400);
    expect(years.find(r => r.age === 44)!.expense.repayment).toBe(0);
});

it('adds monthly investments and retirement pay', () => {
    const { data, years } = run({ monthlyInvestment: 3, retirementPay: 1500 });
    expect(years[0].expense.investment).toBe(36);
    expect(years[0].assets.mediumTerm).toBe(36);
    expect(years.find(r => r.age === 65)!.expense.investment).toBe(0);
    expect(years.find(r => r.age === 64)!.income.retirement).toBe(1500);
    expect(data.settings.policy!.retirementYearsOfService).toBe(43);
});

it('leaves unknown pension history of a DC account for the user to enter', () => {
    const { data } = run({});
    expect(data.settings.policy!.dcPastYears).toBeUndefined();
});
