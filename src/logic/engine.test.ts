import { describe, expect, it } from 'vitest';
import { initialData } from '../store/initialData';
import { normalizeProjectData } from '../lib/projectDataNormalizer';
import { estimateIncomeAmountManYen } from '../rules/policyRules';
import { calculateSimulation } from './engine';

const sample = () => normalizeProjectData(structuredClone(initialData));

describe('income, in ten thousand yen', () => {
    it.each([
        [2025, 120, 65, 55], [2025, 660, 40, 484], [2025, 700, 45, 520],
        [2025, 850, 35, 655], [2025, 851, 35, 656], [2026, 178, 35, 104],
        [2027, 220, 35, 146], [2028, 180, 35, 111]
    ])('salary in %i for %i', (year, salary, age, expected) => {
        expect(estimateIncomeAmountManYen({
            annualSalaryIncomeManYen: salary, age, year, annualPublicPensionIncomeManYen: 0
        })).toBeCloseTo(expected);
    });

    it.each([[65, 330, 220], [65, 331, 220.75], [65, 400, 272.5], [64, 150, 85], [70, 800, 614.5]])(
        'pension at age %i for %i', (age, pension, expected) => {
            expect(estimateIncomeAmountManYen({
                annualSalaryIncomeManYen: 0, age, year: 2025, annualPublicPensionIncomeManYen: pension
            })).toBeCloseTo(expected);
        }
    );
});

describe('household projection', () => {
    it('keeps income and assets when living costs are empty', () => {
        const data = sample();
        data.livingCostSteps = [];
        const [year] = calculateSimulation(data);
        expect(year.income.total).toBe(1112);
        expect(year.expense.living).toBe(0);
        expect(year.assets.total).toBeGreaterThan(1700);
    });

    it('ignores a removed person and their payments', () => {
        const data = sample();
        data.people = data.people.filter(p => p.relation !== 'spouse');
        const [year] = calculateSimulation(data);
        expect(year.income.total).toBe(712);
        expect(year.expense.spouseSpecific).toBe(0);
    });

    it('uses the exact manual pension regardless of the label', () => {
        const data = sample();
        data.settings.policy!.publicPensionAutoCalculationEnabled = false;
        const years = calculateSimulation(data);
        expect(years.find(r => r.age === 65)?.income.self.publicPension).toBe(230);
    });

    it('respects explicitly zero post-peak decay', () => {
        const data = sample();
        data.incomes[0].annualDecayRate = 0;
        expect(calculateSimulation(data).find(r => r.age === 58)?.income.self.salary).toBe(900);
    });

    it('pays the enhanced allowance for the third child', () => {
        const data = sample();
        data.people = data.people.slice(0, 2).concat([8, 6, 4].map(age => ({
            ...data.people[2], id: 'child-' + age, birthYear: 2025 - age
        })));
        expect(calculateSimulation(data)[0].income.childAllowance).toBe(60);
    });

    it('accounts for the actual donation, including the out-of-pocket part', () => {
        const data = sample();
        const [before] = calculateSimulation(data);
        data.settings.policy!.hometownDonationYen = 50000;
        const [after] = calculateSimulation(data);
        expect(after.assets.total - before.assets.total).toBeCloseTo(-0.2);
    });

    it('does not assign survivor income to a household without survivors', () => {
        const data = sample();
        data.people = data.people.slice(0, 1);
        data.settings.deathAge = 45;
        expect(calculateSimulation(data).find(r => r.age === 45)?.income.total).toBe(0);
    });

    it('reconciles spending and year-end balances even across a transfer', () => {
        const data = sample();
        let previous = data.assets.reduce((sum, asset) => sum + asset.initialAmount, 0);
        for (const r of calculateSimulation(data)) {
            const { total, ...costs } = r.expense;
            expect(total).toBeCloseTo(Object.values(costs).reduce((sum, cost) => sum + cost, 0), 7);
            expect(r.cashflow.assetChange).toBeCloseTo(r.assets.total - previous, 7);
            expect(r.cashflow.assetChange).toBeCloseTo(
                r.netSavings + r.expense.investment + r.cashflow.netReturn, 7
            );
            previous = r.assets.total;
        }
    });
});

describe('mortgage balance', () => {
    it('shows what remains after instalments and prepayment, without subtracting the debt from financial assets', () => {
        const data = sample();
        Object.assign(data.housing, { purchaseAge: 36, price: 1000, downPayment: 0, loanAmount: 1000,
            loanTerm: 10, interestRate: 0, interestPeriods: [], prepayments: [{ id: 'extra', age: 36, amount: 90 }] });
        const years = calculateSimulation(data);
        expect(years[0].loanBalance).toBe(0);
        expect(years[1].expense.repayment).toBeCloseTo(190);
        expect(years[1].loanBalance).toBeCloseTo(810);
        expect(years[2].loanBalance).toBeCloseTo(720);
        expect(years[10].loanBalance).toBe(0);
        expect(years[1].assets.total).toBeCloseTo(Object.values(years[1].assets.byCategory).reduce((a, b) => a + b));
    });

    it('removes the outstanding loan on an insured death and when renting', () => {
        const data = sample();
        data.settings.deathAge = 42;
        data.housing.cancelLoanOnDeath = true;
        const years = calculateSimulation(data);
        expect(years[6].loanBalance).toBeGreaterThan(0);
        expect(years[7].loanBalance).toBe(0);
        expect(years[7].expense.repayment).toBe(0);
        data.housing.rentOnly = true;
        expect(calculateSimulation(data).every(r => r.loanBalance === 0)).toBe(true);
    });
});

it('reconciles each year across salary levels, returns and household scenarios', () => {
    const variants = ['base', 'rent', 'death', 'manual', 'national', 'prepay', 'keep'];
    for (const salary of [0, 110, 400, 710, 1320]) {
        for (const rate of [-8, 0, 1.5, 3, 7]) {
            for (const variant of variants) {
                const d = sample();
                Object.assign(d.incomes[0], { amount: salary, peakAge: undefined, peakAmount: undefined });
                d.assets[1].rate = rate;
                if (variant === 'rent') d.housing.rentOnly = true;
                if (variant === 'death') {
                    d.settings.deathAge = 52;
                    d.housing.cancelLoanOnDeath = true;
                }
                if (variant === 'manual') d.settings.policy!.publicPensionAutoCalculationEnabled = false;
                if (variant === 'national') Object.assign(d.settings.policy!, {
                    socialInsuranceModel: 'national', nationalHealthInsuranceHouseholdBaseYen: 300000,
                    nationalPensionMonthlyYen: 17500
                });
                if (variant === 'prepay') d.housing.prepayments = [{ id: 'extra', age: 48, amount: 1000 }];
                if (variant === 'keep') d.settings.retirementWithdrawalStrategy!.enabled = true;
                verifyTotals(d, [variant, salary, rate].join('/'));
            }
        }
    }
}, 20000);

function verifyTotals(data: typeof initialData, scenario: string) {
    let previous = data.assets.reduce((sum, asset) => sum + asset.initialAmount, 0);
    const sum = (values: Record<string, number>) => Object.values(values).reduce((a, b) => a + b, 0);
    const years = calculateSimulation(data);
    expect(years, scenario).toHaveLength(61);
    for (const row of years) {
        const { total, ...expenses } = row.expense;
        const expected = previous + row.netSavings + row.cashflow.netReturn + row.expense.investment;
        const delta = Math.max(
            Math.abs(total - sum(expenses)),
            Math.abs(row.assets.total - expected),
            Math.abs(row.assets.total - sum(row.assets.byCategory))
        );
        expect(delta, scenario + '/' + row.year).toBeLessThan(1e-6);
        previous = row.assets.total;
    }
}

it('offsets the survivor pension with the pension entered by hand, not with an estimate', () => {
    const plan = sample();
    plan.settings.deathAge = 64;
    plan.settings.policy!.publicPensionAutoCalculationEnabled = false;
    const survivor = (amount: number, name: string) => {
        const incomes = plan.incomes.filter(row => row.category !== 'public_pension');
        if (amount) incomes.push({ id: 'own', personId: 'p2', name, category: 'public_pension', amount, startAge: 65, endAge: 95 });
        return calculateSimulation({ ...plan, incomes }).find(r => r.age === 70)!.income.survivorPension;
    };
    const full = survivor(0, '');
    expect(full).toBeCloseTo(93.3, 1);
    expect(survivor(80, '公的年金')).toBeCloseTo(full);
    expect(survivor(20, '老齢厚生年金')).toBeCloseTo(full - 20);
    expect(survivor(500, '公的年金')).toBe(0);
});
