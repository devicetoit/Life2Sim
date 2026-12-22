import type { AnnualResult, ProjectData } from '../types';
import { calculateEducationCosts } from './education';
import { yearExpenses } from './expenses';
import { loanSchedule } from './housing';
import { householdIncome } from './income';
import { householdTax } from './householdTax';
import { dcLumpSumTax } from './lumpSum';
import { createPensions } from './pension';
import { createPortfolio } from './portfolio';

export function calculateSimulation(data: ProjectData): AnnualResult[] {
    const { settings, housing, people } = data;
    const self = people.find(p => p.relation === 'self');
    if (!self) throw new Error('家族構成で本人を指定してください。');
    const baseYear = settings.baseYear || self.birthYear + settings.startAge;
    const loan = loanSchedule(housing);
    const education = calculateEducationCosts(data.educationPlans, people);
    const pensions = createPensions(data);
    const portfolio = createPortfolio(data);
    const lumpSumTax = dcLumpSumTax(data, self);
    const results: AnnualResult[] = [];

    for (let age = settings.startAge; age <= settings.endAge; age++) {
        const year = baseYear + age - settings.startAge;
        const dead = !!settings.deathAge && age >= settings.deathAge;
        const waived = dead && housing.cancelLoanOnDeath && (settings.deathAge ?? 0) >= housing.purchaseAge;
        const { income, byPerson } = householdIncome(data, pensions, year, dead);
        const { expense, irregularExpense, educationFundMaturity, surrenderValue, events } =
            yearExpenses(data, age, year, dead, waived ? 0 : loan.payments[age] ?? 0, education[year] ?? 0);

        const openingCash = portfolio.cashTotal();
        const growth = portfolio.grow();
        const { investment, ideco, dcPayout, dcYears, unfundedContribution, taxableContribution } =
            portfolio.contribute(age, year, dead, income.self.publicPension > 0);
        expense.investment = investment;
        const loanBalance = waived ? 0 : loan.balances[age] ?? 0;
        const taxes = householdTax(data, year, byPerson, loanBalance, ideco);
        // A lump sum paid to survivors is not taxed as income.
        expense.tax = taxes.tax + (dead ? 0 : lumpSumTax(year, dcPayout, dcYears));
        expense.socialInsurance = taxes.socialInsurance;
        expense.total = Object.values(expense).reduce((sum, amount) => sum + amount, 0);

        const recurringIncome = income.total;
        const balance = recurringIncome - expense.total;
        const oneTimeIncome = educationFundMaturity + surrenderValue;
        const oneTimeNet = oneTimeIncome - irregularExpense;
        const netSavings = balance + oneTimeNet;
        const { financing, assets, assetChange } = portfolio.settle(age, netSavings);
        income.assetWithdrawal = financing.total;
        if (settings.glipCompatibility?.includeTransfersInIncomeTotal) income.total += financing.assetTransfer;
        if (!Number.isFinite(assets.total)) throw new Error('計算範囲を超えました。金額や利率を確認してください。');

        results.push({
            year, age, income, expense, financing, assets, events, balance, loanBalance,
            irregularExpense, netSavings, educationFundMaturity, surrenderValue,
            cashflow: {
                recurringIncome, recurringExpense: expense.total, recurringBalance: balance,
                oneTimeIncome, oneTimeExpense: irregularExpense, oneTimeNet,
                financingIn: financing.total, finalNet: portfolio.cashTotal() - openingCash,
                assetChange, ...growth, unfundedContribution, taxableContribution
            }
        });
    }
    return results;
}
