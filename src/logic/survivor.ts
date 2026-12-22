import type { Person, ProjectData } from '../types';
import { survivorPension } from '../rules/survivorPension';
import { estimateIncomeAmountManYen } from '../rules/policyRules';
import { automaticPension, pensionFromSalary, pensionHistory } from './pension';
import { salaryAt } from './salary';

export function householdSurvivorPension(data: ProjectData, self: Person, year: number) {
    const deathAge = data.settings.deathAge ?? 0;
    const deathYear = self.birthYear + deathAge;
    const history = pensionHistory(data, self, deathAge);
    const lastSalary = salaryAt(data, self, deathYear - 1) || salaryAt(data, self, deathYear);
    const insured = data.settings.policy?.socialInsuranceModel !== 'national' && lastSalary > 0 && deathAge < 70;
    const spouse = data.people.find(p => p.relation === 'spouse' && p.birthYear <= deathYear);
    const own = spouse && automaticPension(data, spouse, year);
    return survivorPension({
        year, deathYear,
        childBirthYears: data.people.filter(p => p.relation === 'child' && p.birthYear <= deathYear).map(p => p.birthYear),
        deceased: {
            ...history, insured,
            employee: insured && !history.employeeMonths ? pensionFromSalary(data, lastSalary, deathYear) : history.employee,
            employeeMonths: insured ? Math.max(12, history.employeeMonths) : history.employeeMonths
        },
        spouse: spouse && {
            birthYear: spouse.birthYear, female: spouse.sex === 'female', incomeIn: y => estimateIncomeAmountManYen({
                year: y, age: y - spouse.birthYear, annualSalaryIncomeManYen: salaryAt(data, spouse, y), annualPublicPensionIncomeManYen: 0
            }),
            salaryAtDeath: salaryAt(data, spouse, deathYear), ownPension: own?.total ?? 0, ownEmployeePension: own?.employee ?? 0
        }
    });
}
