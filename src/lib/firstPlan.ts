import type { Person, ProjectData } from '../types';
import { cloneDefaultEducationStages, getEducationStagePresetTotal } from '../components/editor/options';
import { pensionFromSalary } from '../logic/pension';
import { homeBudget, starterPlan } from './planEdits';

export interface AdultInput {
    age: number;
    sex: Person['sex'];
    salary: number;
    lastWorkAge: number;
    careerStartAge: number;
}

export interface FirstPlanInput {
    year: number;
    self: AdultInput;
    spouse?: AdultInput;
    childAges: number[];
    university: '国公立' | '私立文系' | '私立理系' | 'なし';
    cash: number;
    investment: number;
    monthlyInvestment: number;
    retirementPay: number;
    living: number;
    home:
        | { type: 'rent'; rent: number }
        | { type: 'buy'; rent: number; purchaseAge: number; price: number; downPayment: number; loanTerm: number; rate: number; maintenance: number }
        | { type: 'own'; loan: number; loanTerm: number; rate: number; maintenance: number };
}

// Past pay is unknown, so assume an average below the current salary.
export const PAST_PAY_RATIO = 0.8;

function pastPension(data: ProjectData, { age, salary, careerStartAge }: AdultInput): Partial<Person> {
    const pastCoverageMonths = Math.max(0, Math.min(age, 60) - 20) * 12;
    // Without a salary the past career cannot be estimated. The report asks the user to check it.
    if (!salary) return { pastCoverageMonths };
    const years = Math.max(0, Math.min(age, 70) - careerStartAge);
    const yearly = pensionFromSalary(data, salary * PAST_PAY_RATIO, data.settings.baseYear);
    return { pastCoverageMonths, pastEmployeePension: Math.round(yearly * years * 10) / 10 };
}

function educationStages(university: FirstPlanInput['university']) {
    const stages = cloneDefaultEducationStages();
    if (university === 'なし') return stages.filter(s => !s.id.startsWith('university'));
    return stages.map(s => s.id === 'university'
        ? { ...s, category: university, totalAmount: getEducationStagePresetTotal(s.id, university) } : s);
}

export function firstPlan(input: FirstPlanInput): ProjectData {
    const { year, self, spouse, childAges, home } = input;
    const data = starterPlan(self.age, self.salary, input.cash, input.living, home.type === 'own' ? 0 : home.rent, year);
    data.incomes = data.incomes.map(row => ({ ...row, endAge: Math.max(self.age, self.lastWorkAge) }));
    data.people = [{ ...data.people[0], sex: self.sex, ...pastPension(data, self) }];
    if (spouse) {
        data.people.push({ id: 'spouse', name: '配偶者', relation: 'spouse', birthYear: year - spouse.age, sex: spouse.sex, ...pastPension(data, spouse) });
        if (spouse.salary > 0) data.incomes.push({ id: 'income-spouse', name: '給与', personId: 'spouse', category: 'salary',
            amount: spouse.salary, startAge: spouse.age, endAge: Math.max(spouse.age, spouse.lastWorkAge) });
    }
    childAges.forEach((age, i) => {
        const id = 'child-' + (i + 1);
        data.people.push({ id, name: '第' + (i + 1) + '子', relation: 'child', birthYear: year - age, sex: 'female' });
        data.educationPlans.push({ childId: id, stages: educationStages(input.university) });
    });
    if (input.investment > 0 || input.monthlyInvestment > 0) {
        data.assets.push({ id: 'investment', name: '投資', type: 'investment', term: 'medium', initialAmount: input.investment, rate: 3 });
    }
    const lastWorkAge = Math.max(self.age, self.lastWorkAge);
    if (input.monthlyInvestment > 0) {
        data.contributions.push({ id: 'saving', name: 'NISA積立', assetId: 'investment', account: 'nisa',
            amount: input.monthlyInvestment, frequency: 'monthly', startAge: self.age, endAge: lastWorkAge });
    }
    if (input.retirementPay > 0) {
        data.incomes.push({ id: 'retirement', personId: data.people[0].id, name: '退職金', category: 'retirement',
            amount: input.retirementPay, startAge: lastWorkAge, endAge: lastWorkAge });
        data.settings.policy = { ...data.settings.policy, retirementYearsOfService: Math.max(1, lastWorkAge - self.careerStartAge + 1) };
    }
    if (home.type !== 'rent') {
        const owned = home.type === 'own';
        const base = {
            ...data.housing, rentOnly: false, owned, loanTerm: home.loanTerm, interestRate: home.rate, interestPeriods: [],
            maintenanceCost: home.maintenance, purchaseAge: owned ? self.age : home.purchaseAge, downPayment: owned ? 0 : home.downPayment
        };
        data.housing = homeBudget(base, owned ? 'loanAmount' : 'price', owned ? home.loan : home.price);
    }
    return data;
}
