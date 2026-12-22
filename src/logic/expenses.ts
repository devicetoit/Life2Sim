import type { AnnualResult, LivingCostStep, PersonalFixedCost, ProjectData, RateCategory } from '../types';

export const monthlyLiving = (step: LivingCostStep) =>
    Object.values(step.breakdown).reduce<number>((sum, n) => sum + (n ?? 0), 0);

// Older files have no kind and mark insurance only in the name.
export const fixedCostKind = ({ kind, name }: PersonalFixedCost) => kind ?? (name.includes('保険') ? 'insurance' : 'fixed');

export function yearExpenses(data: ProjectData, age: number, year: number, dead: boolean,
    loanPayment: number, education: number) {
    const { settings, housing, people } = data;
    const index = age - settings.startAge;
    const adjusted = (value: number, category: RateCategory) =>
        value * Math.pow(1 + (settings.rates[category] ?? 0) / 100, index);

    const step = data.livingCostSteps.filter(s => s.startAge <= age)
        .sort((a, b) => b.startAge - a.startAge)[0];
    const renting = housing.rentOnly || age < housing.purchaseAge;
    const homeCost = renting ? housing.rentalCost * 12 : housing.maintenanceCost;
    const expense: AnnualResult['expense'] = {
        total: 0, living: adjusted(step ? monthlyLiving(step) * 12 : 0, 'living'),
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
        if (fixedCostKind(cost) === 'insurance') expense.insurance += amount;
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
