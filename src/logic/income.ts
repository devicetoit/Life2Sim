import type { AnnualResult, Person, ProjectData } from '../types';
import { childAllowance } from '../rules/family';
import { automaticPension } from './pension';
import { grossAtAge } from './salary';
import { householdSurvivorPension } from './survivor';

type Earned = Pick<AnnualResult['income'], 'self'>['self'];
export interface PersonIncome extends Earned {
    retirement: number;
    other: number;
    allowance: number;
}

const emptyEarned = () => ({ salary: 0, publicPension: 0, privatePension: 0, individualPension: 0 });

function personIncome(data: ProjectData, person: Person, year: number): PersonIncome {
    const result = { ...emptyEarned(), retirement: 0, other: 0, allowance: 0 };
    const age = year - person.birthYear;
    const auto = data.settings.policy?.publicPensionAutoCalculationEnabled !== false
        && (person.relation === 'self' || person.relation === 'spouse');
    for (const row of data.incomes) {
        if (row.personId !== person.id || age < row.startAge || age > row.endAge) continue;
        const gross = grossAtAge(row, age);
        switch (row.category) {
            case 'salary': result.salary += gross; break;
            case 'public_pension': if (!auto) result.publicPension += gross; break;
            case 'private_pension': result.privatePension += gross; break;
            case 'individual_pension': result.individualPension += gross; break;
            case 'child_allowance': result.allowance += gross; break;
            case 'retirement': result.retirement += gross; break;
            case 'other': result.other += gross; break;
        }
    }
    if (auto) result.publicPension = automaticPension(data, person, year).total;
    return result;
}

export function householdIncome(data: ProjectData, year: number, isDead: boolean) {
    const income: AnnualResult['income'] = {
        total: 0, self: emptyEarned(), spouse: emptyEarned(), other: 0, retirement: 0,
        assetWithdrawal: 0, childAllowance: childAllowance(year, data.people), survivorPension: 0
    };
    const byPerson = new Map<string, PersonIncome>();
    for (const person of data.people) {
        if (person.birthYear > year) continue;
        if (person.relation === 'self' && isDead) {
            income.survivorPension = householdSurvivorPension(data, person, year);
            continue;
        }
        const amounts = personIncome(data, person, year);
        byPerson.set(person.id, amounts);
        const { retirement, allowance, other, ...earned } = amounts;
        const earnedTotal = Object.values(earned).reduce((sum, n) => sum + n, 0);
        if (person.relation === 'self' || person.relation === 'spouse') income[person.relation] = earned;
        else income.other += earnedTotal;
        income.retirement += retirement;
        income.other += other;
        income.childAllowance += allowance;
        income.total += earnedTotal + other + retirement;
    }
    income.total += income.childAllowance + income.survivorPension;
    return { byPerson, income };
}
