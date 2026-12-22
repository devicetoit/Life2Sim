import type { AnnualResult, ProjectData, RateCategory } from '../types';
import { calculateEducationCosts, educationTemplates } from './education';
import { loanSchedule } from './housing';
import { householdIncome } from './income';
import { householdTax } from './householdTax';
import { dcLumpSumTax } from './lumpSum';
import { createPortfolio } from './portfolio';

function yearExpenses(data: ProjectData, age: number, year: number, dead: boolean,
    loanPayment: number, education: number) {
    const { settings, housing, people } = data;
    const index = age - settings.startAge;
    const adjusted = (value: number, category: RateCategory) =>
        value * Math.pow(1 + (settings.rates[category] ?? 0) / 100, index);

    const step = data.livingCostSteps.filter(s => s.startAge <= age)
        .sort((a, b) => b.startAge - a.startAge)[0];
    const monthly = Object.values(step?.breakdown ?? {}).reduce((sum, n) => sum + (n ?? 0), 0);
    const renting = housing.rentOnly || age < housing.purchaseAge;
    const homeCost = renting ? housing.rentalCost * 12 : housing.maintenanceCost;
    const expense: AnnualResult['expense'] = {
        total: 0, living: adjusted(monthly * 12, 'living'),
        housing: adjusted(homeCost, 'inflation') + (!renting && age === housing.purchaseAge ? housing.downPayment : 0),
        education: adjusted(education, 'education'),
        futurePlan: 0, selfSpecific: 0, spouseSpecific: 0, familySpecific: 0,
        repayment: renting ? 0 : loanPayment, investment: 0, insurance: 0, tax: 0, socialInsurance: 0,
        donation: (settings.policy?.hometownDonationYen ?? 0) / 10000
    };

    const death = settings.deathSettings;
    if (dead && death) {
        expense.living *= death.livingCostFactor;
        const children = people.filter(p => p.relation === 'child');
        if (death.independentAge > 0 && children.length && children.every(c => year - c.birthYear >= death.independentAge)) {
            expense.living *= death.independentChildFactor;
        }
        if (age === settings.deathAge) expense.futurePlan += death.funeralCost + death.emergencyFund + death.recoveryFund;
    }

    for (const cost of data.personalFixedCosts) {
        const family = cost.target === 'family';
        const person = family ? undefined : people.find(p => p.id === cost.personId);
        if (!family && (!person || (dead && person.relation === 'self'))) continue;
        const targetAge = person ? year - person.birthYear : age;
        if (targetAge < (cost.startAge ?? 0) || targetAge > (cost.endAge ?? Infinity)) continue;
        const amount = adjusted(cost.amount * 12, 'fixed');
        if (cost.kind === 'insurance' || (!cost.kind && cost.name.includes('保険'))) expense.insurance += amount;
        else if (person?.relation === 'self') expense.selfSpecific += amount;
        else if (person?.relation === 'spouse') expense.spouseSpecific += amount;
        else expense.familySpecific += amount;
    }

    let irregularExpense = 0, educationFundMaturity = 0, surrenderValue = 0;
    const events: string[] = [];
    if (age === settings.deathAge && dead) events.push('世帯主の死亡');
    if (!renting && !housing.owned && age === housing.purchaseAge) events.push('住宅購入');
    for (const event of data.events) {
        const hit = event.type === 'one_time' ? age === event.startAge
            : age >= event.startAge && age <= (event.endAge ?? Infinity)
                && (age - event.startAge) % (event.interval ?? 1) === 0;
        if (!hit) continue;
        const amount = adjusted(event.amount, event.rateCategory);
        events.push(event.name);
        switch (event.category) {
            case 'irregular': irregularExpense += amount; break;
            case 'education_fund': educationFundMaturity += amount; break;
            case 'surrender_value': surrenderValue += amount; break;
            default: expense.futurePlan += amount;
        }
    }
    return { expense, irregularExpense, educationFundMaturity, surrenderValue, events };
}

export function calculateSimulation(data: ProjectData): AnnualResult[] {
    const { settings, housing, people } = data;
    const self = people.find(p => p.relation === 'self');
    if (!self) throw new Error('家族構成で本人を指定してください。');
    const baseYear = settings.baseYear || self.birthYear + settings.startAge;
    const loan = loanSchedule(housing);
    const education = calculateEducationCosts(data.educationPlans, educationTemplates, people);
    const portfolio = createPortfolio(data);
    const lumpSumTax = dcLumpSumTax(data, self);
    const results: AnnualResult[] = [];

    for (let age = settings.startAge; age <= settings.endAge; age++) {
        const year = baseYear + age - settings.startAge;
        const dead = !!settings.deathAge && age >= settings.deathAge;
        const waived = dead && housing.cancelLoanOnDeath && (settings.deathAge ?? 0) >= housing.purchaseAge;
        const { income, byPerson } = householdIncome(data, year, dead);
        const { expense, irregularExpense, educationFundMaturity, surrenderValue, events } =
            yearExpenses(data, age, year, dead, waived ? 0 : loan.payments[age] ?? 0, education[year] ?? 0);

        const openingCash = portfolio.cashTotal();
        const growth = portfolio.grow();
        const { investment, ideco, unfundedContribution, taxableContribution } = portfolio.contribute(age, year, dead, income.self.publicPension > 0);
        expense.investment = investment;
        const loanBalance = waived ? 0 : loan.balances[age] ?? 0;
        const taxes = householdTax(data, year, byPerson, loanBalance, ideco);
        // A lump sum paid to survivors is not taxed as income.
        expense.tax = taxes.tax + (dead ? 0 : lumpSumTax(year, portfolio.dcDue(age), portfolio.dcYears()));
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
