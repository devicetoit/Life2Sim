import type { AnnualResult, Person, ProjectData } from '../types';
import { estimateBasicPensionAnnualManYen, getPensionClaimAdjustmentFactor } from '../rules/policyRules';
import { childAllowance, survivorEstimate } from '../rules/family';
import { pensionablePayYen } from '../rules/socialInsurance';
import pension from '../rules/pension.json';

export const grossAtAge = (inc: ProjectData['incomes'][number], personAge: number): number => {
    let gross = inc.amount;

    if (inc.peakAmount != null && inc.peakAge != null) {
        if (personAge <= inc.peakAge) {
            const totalYears = inc.peakAge - inc.startAge;
            const elapsed = personAge - inc.startAge;
            const ratio = totalYears > 0 ? elapsed / totalYears : 1;
            gross = inc.amount + (inc.peakAmount - inc.amount) * (1 - Math.pow(1 - ratio, 1.4));
        } else {
            const elapsedSincePeak = personAge - inc.peakAge;
            const plateauYears = 2;
            if (elapsedSincePeak <= plateauYears) {
                gross = inc.peakAmount;
            } else {
                const decayElapsed = elapsedSincePeak - plateauYears;
                gross = inc.peakAmount * Math.pow(1 - (inc.annualDecayRate ?? 0.005), decayElapsed);
            }
        }
    } else if (inc.annualGrowthRate) {
        const elapsed = personAge - inc.startAge;
        gross = gross * Math.pow(1 + inc.annualGrowthRate, elapsed);
    }

    return gross;
};

type Earned = Pick<AnnualResult['income'], 'self'>['self'];
export interface PersonIncome extends Earned {
    retirement: number;
    other: number;
    allowance: number;
}

const emptyEarned = () => ({ salary: 0, publicPension: 0, privatePension: 0, individualPension: 0 });

function automaticPension(data: ProjectData, person: Person, year: number) {
    const { policy, baseYear } = data.settings;
    const age = year - person.birthYear;
    const claimAge = policy?.publicPensionClaimAge ?? 65;
    if (age < claimAge) return 0;
    const national = policy?.socialInsuranceModel === 'national';
    const salaries = data.incomes.filter(row => row.personId === person.id && row.category === 'salary');
    const firstAge = baseYear - person.birthYear;
    let months = person.pastCoverageMonths ?? 0;
    let employee = person.pastEmployeePension ?? 0;
    let qualifyingMonths = months;
    // Use only the history already earned by the start of this projection year.
    for (let a = 0; a < Math.min(age, 70); a++) {
        const amount = salaries.reduce((sum, row) =>
            a >= row.startAge && a <= row.endAge ? sum + grossAtAge(row, a) : sum, 0);
        const covered = national
            ? a >= (policy.nationalPensionStartAge ?? 20) && a <= (policy.nationalPensionEndAge ?? 59)
            : amount > 0;
        if (covered && (person.pastCoverageMonths == null || a >= firstAge)) {
            qualifyingMonths += 12;
            if (a >= 20 && (a < 60 || national)) months += 12;
        }
        if (!national && amount > 0 && (person.pastEmployeePension == null || a >= firstAge)) {
            const base = pensionablePayYen(amount * 10000, person.birthYear + a, policy ?? {});
            employee += base * pension.earnings_related.annual_rate / 10000;
        }
    }
    if (qualifyingMonths < pension.old_age_basic_pension.minimum_coverage_years * 12) return 0;
    return estimateBasicPensionAnnualManYen({ year, claimAge, coverageMonths: months })
        + employee * getPensionClaimAdjustmentFactor(claimAge);
}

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
    if (auto) result.publicPension = automaticPension(data, person, year);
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
            const priorYear = person.birthYear + (data.settings.deathAge ?? 0) - 1;
            const salary = personIncome(data, person, priorYear).salary;
            income.survivorPension = survivorEstimate(year, data.people,
                data.settings.policy?.socialInsuranceModel === 'national' ? 0 : salary);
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
