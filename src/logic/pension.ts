import type { Person, ProjectData } from '../types';
import { estimateBasicPensionAnnualManYen, getPensionClaimAdjustmentFactor } from '../rules/policyRules';
import { pensionablePayYen } from '../rules/socialInsurance';
import pension from '../rules/pension.json';
import { estimatesCoverage, pensionClass } from './coverage';
import { salaryAt } from './salary';

// The annual earnings-related pension (in ten thousand yen) that one year of this salary adds.
export const pensionFromSalary = (data: ProjectData, salary: number, year: number) =>
    pensionablePayYen(salary * 10000, year, data.settings.policy ?? {}) * pension.earnings_related.annual_rate / 10000;

// Contributions made before the person reaches the given age.
export function pensionHistory(data: ProjectData, person: Person, age: number) {
    const { policy, baseYear } = data.settings;
    const national = policy?.socialInsuranceModel === 'national';
    const firstAge = baseYear - person.birthYear;
    let months = person.pastCoverageMonths ?? 0;
    let qualifyingMonths = months;
    let employee = person.pastEmployeePension ?? 0;
    // Without a stated period, assume that past employment began at 22.
    let employeeMonths = person.pastEmployeePension ? person.pastCoverageMonths ?? Math.max(0, firstAge - 22) * 12 : 0;
    for (let a = 0; a < Math.min(age, 70); a++) {
        const year = person.birthYear + a;
        const salary = salaryAt(data, person, year);
        const type = estimatesCoverage(data) && a >= firstAge ? pensionClass(data, person, year)
            : national ? a >= (policy.nationalPensionStartAge ?? 20) && a <= (policy.nationalPensionEndAge ?? 59) ? 'national' : 'none'
            : salary > 0 ? 'employee' : 'none';
        if (type !== 'none' && (person.pastCoverageMonths == null || a >= firstAge)) {
            qualifyingMonths += 12;
            if (a >= 20 && (a < 60 || type === 'national')) months += 12;
        }
        if (type === 'employee' && (person.pastEmployeePension == null || a >= firstAge)) {
            employee += pensionFromSalary(data, salary, year);
            employeeMonths += 12;
        }
    }
    return { months, qualifyingMonths, employee, employeeMonths };
}

export function automaticPension(data: ProjectData, person: Person, year: number) {
    const age = year - person.birthYear;
    const claimAge = data.settings.policy?.publicPensionClaimAge ?? 65;
    if (age < claimAge) return { total: 0, employee: 0 };
    const history = pensionHistory(data, person, age);
    if (history.qualifyingMonths < pension.old_age_basic_pension.minimum_coverage_years * 12) return { total: 0, employee: 0 };
    return {
        total: estimateBasicPensionAnnualManYen({ year, claimAge, coverageMonths: history.months })
            + history.employee * getPensionClaimAdjustmentFactor(claimAge),
        employee: history.employee
    };
}
