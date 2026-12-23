import { expect, it } from 'vitest';
import { starterPlan } from '../lib/planEdits';
import { calculateSimulation } from './engine';
import { createPortfolio } from './portfolio';

function example(startAge = 35) {
    const data = starterPlan(startAge, 0, 2000, 0, 0, 2027);
    data.assets.push({ id: 'fund', name: '株式', type: 'investment', term: 'medium', rate: 10, initialAmount: 0 });
    data.assets.push({ id: 'dc', name: '確定拠出', type: 'dc', term: 'long', rate: 0, initialAmount: 0 });
    data.settings.policy!.autoNonEmployeeInsuranceEnabled = false;
    data.settings.assetTransferAges = { dc: 75, investment: 75 };
    return data;
}

it('shares the NISA annual ceiling and applies tax only to the excess', () => {
    const plan = example();
    plan.contributions = ['a', 'b'].map(id => ({
        id, assetId: 'fund', name: id, amount: 200, account: 'nisa', startAge: 35, endAge: 35, frequency: 'yearly'
    }));
    const [first, second] = calculateSimulation(plan);
    expect(first.cashflow.taxableContribution).toBe(40);
    expect(first.assets.total).toBe(2000);
    expect(second.cashflow.investmentTax).toBeCloseTo(4 * 0.20315);
    expect(second.assets.total).toBeCloseTo(2040 - 4 * 0.20315);
});

it('restores only the sold cost on the next yearly purchase', () => {
    const plan = example();
    plan.assets[0].initialAmount = 0;
    plan.settings.policy!.nisaLifetimeLimitManYen = 100;
    plan.contributions = [{
        id: 'a', assetId: 'fund', name: '積立', amount: 100, account: 'nisa', startAge: 35, endAge: 36, frequency: 'yearly'
    }];
    const portfolio = createPortfolio(plan);
    portfolio.contribute(35, 2027, false);
    portfolio.grow();
    portfolio.settle(35, -55);
    expect(portfolio.contribute(36, 2028, false).taxableContribution).toBeCloseTo(50);
});

it('uses explicit taxable accounts even with NISA in the name', () => {
    const plan = example();
    plan.contributions = [{
        id: 'a', assetId: 'fund', name: '旧NISA', amount: 100, account: 'standard', startAge: 35, endAge: 35, frequency: 'yearly'
    }];
    expect(calculateSimulation(plan)[1].cashflow.investmentTax).toBeCloseTo(10 * 0.20315);
});

it('shares the DC cap and stops contributions after pension take-up, before transfer', () => {
    const plan = example(64);
    plan.people[0].pastCoverageMonths = 480;
    plan.contributions = ['a', 'b'].map(id => ({
        id, assetId: 'dc', name: id, amount: 5, startAge: 64, endAge: 72, frequency: 'monthly'
    }));
    const [before, after] = calculateSimulation(plan);
    expect(before.expense.investment).toBeCloseTo(74.4);
    expect(before.cashflow.unfundedContribution).toBeCloseTo(45.6);
    expect(after.expense.investment).toBe(0);
    expect(after.cashflow.unfundedContribution).toBe(120);
    expect(after.assets.available).toBeLessThan(after.assets.total);
});

it('keeps a second cash account liquid before selling investments', () => {
    const plan = example();
    plan.assets[1].initialAmount = 100;
    plan.assets.push({ ...plan.assets[0], id: 'second', initialAmount: 500 });
    const p = createPortfolio(plan);
    const result = p.settle(35, -2300);
    expect(p.cashTotal()).toBe(200);
    expect(result.financing.assetLiquidation).toBe(0);
    expect(result.assets.byCategory.fund).toBe(100);
});

it('gives survivors the DC balance in the year of death', () => {
    const plan = example();
    plan.assets[0].initialAmount = 100;
    plan.assets[2].initialAmount = 1000;
    plan.settings.deathAge = 40;
    const years = calculateSimulation(plan);
    const at = (age: number) => years.find(r => r.age === age)!;
    expect(at(39).assets.byCategory.dc).toBe(1000);
    expect(at(40).financing.assetTransfer).toBe(1000);
    expect(at(40).assets.byCategory.dc).toBe(0);
    expect(at(40).assets.available).toBe(at(40).assets.total);
    expect(at(40).expense.tax).toBe(0);
});
