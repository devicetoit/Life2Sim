import type { Person, ProjectData } from '../types';
import { survivorPension } from '../rules/survivorPension';
import { estimateIncomeAmountManYen } from '../rules/policyRules';
import { pensionAmounts } from '../rules/publicPension';
import { estimatesPension } from './coverage';
import { pensionFromSalary, type Pensions } from './pension';
import { grossAtAge, salaryAt } from './salary';

// The pension the survivor actually receives in the plan, and its earnings-related part.
function ownPension(data: ProjectData, pensions: Pensions, person: Person, year: number) {
    if (estimatesPension(data)) return pensions.oldAge(person, year);
    const age = year - person.birthYear;
    const rows = data.incomes.filter(row => row.personId === person.id && row.category === 'public_pension'
        && age >= row.startAge && age <= row.endAge);
    const sum = (list: typeof rows) => list.reduce((total, row) => total + grossAtAge(row, age), 0);
    const total = sum(rows);
    const named = rows.filter(row => row.name.includes('厚生'));
    // Without a row for it, take what exceeds a full basic pension.
    return { total, employee: named.length ? sum(named) : Math.max(0, total - pensionAmounts(year).basic / 10000) };
}

export function householdSurvivorPension(data: ProjectData, pensions: Pensions, self: Person, year: number) {
    const deathAge = data.settings.deathAge ?? 0;
    const deathYear = self.birthYear + deathAge;
    const history = pensions.history(self, deathAge);
    const lastSalary = salaryAt(data, self, deathYear - 1) || salaryAt(data, self, deathYear);
    const insured = data.settings.policy?.socialInsuranceModel !== 'national' && lastSalary > 0 && deathAge < 70;
    const spouse = data.people.find(p => p.relation === 'spouse' && p.birthYear <= deathYear);
    const own = spouse && ownPension(data, pensions, spouse, year);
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
