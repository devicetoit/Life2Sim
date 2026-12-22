import pension from './pension.json';
import { pensionAmounts } from './publicPension';
import { inForce } from './schedule';

const rules = pension.survivor;

interface SurvivorInput {
    year: number;
    deathYear: number;
    childBirthYears: number[];
    deceased: { employee: number; employeeMonths: number; qualifyingMonths: number; insured: boolean };
    spouse?: {
        birthYear: number;
        female: boolean;
        incomeIn: (year: number) => number; // Income after deductions, in ten thousand yen
        salaryAtDeath: number;
        ownPension: number;
        ownEmployeePension: number;
    };
}

const isMinor = (birthYear: number, year: number) => year >= birthYear && year - birthYear <= 18;

export function basicSurvivorPension(year: number, children: number, hasSpouse: boolean) {
    if (!children) return 0;
    const { basic, first_two_children, additional_child } = pensionAmounts(year);
    const uniform = year >= rules.reform_year;
    const first = uniform ? rules.child_addition_from_reform : first_two_children;
    const later = uniform ? rules.child_addition_from_reform : additional_child;
    // Without a spouse the first child receives the basic amount itself.
    const additions = Array.from({ length: children }, (_, i) => i < 2 ? first : later).slice(hasSpouse ? 0 : 1);
    return (basic + additions.reduce((sum, n) => sum + n, 0)) / 10000;
}

// Earnings-related pension of the deceased. Deaths while insured count at least 300 months.
export function deceasedPension({ employee, employeeMonths, qualifyingMonths, insured }: SurvivorInput['deceased']) {
    if (insured) return employee * Math.max(1, rules.minimum_months / Math.max(1, employeeMonths));
    return qualifyingMonths >= rules.minimum_months ? employee : 0;
}

// Continued payments after five years: a third of the income over the first limit is withheld, then half.
export function continuedSuspension(income: number) {
    const first = rules.continued_income_first / 10000;
    const second = rules.continued_income_second / 10000;
    return Math.max(0, Math.min(income, second) - first) / 3 + Math.max(0, income - second) / 2;
}

type Entitlement = 'none' | 'lifetime' | 'five_years' | 'reformed';

function entitlement(spouse: NonNullable<SurvivorInput['spouse']>, deathYear: number, startYear: number): Entitlement {
    const ageAtDeath = deathYear - spouse.birthYear;
    const reformed = deathYear >= rules.reform_year && ageAtDeath < 60
        && (!spouse.female || spouse.birthYear >= rules.reformed_wife_birth_year);
    if (reformed) return 'reformed';
    if (spouse.salaryAtDeath >= rules.income_limit / 10000) return 'none';
    if (!spouse.female) return ageAtDeath >= 55 ? 'lifetime' : 'none';
    return startYear - spouse.birthYear < 30 ? 'five_years' : 'lifetime';
}

// Annual amount in ten thousand yen. Assumes that the contribution requirement is met.
export function survivorPension({ year, deathYear, childBirthYears, deceased, spouse }: SurvivorInput) {
    const full = deceasedPension(deceased);
    const standard = full * 0.75;
    const minors = childBirthYears.filter(birth => isMinor(birth, year)).length;
    if (minors) return basicSurvivorPension(year, minors, !!spouse) + standard;
    if (!spouse) return 0;

    const family = childBirthYears.filter(birth => isMinor(birth, deathYear));
    const startYear = family.length ? Math.max(...family) + 19 : deathYear;
    const age = year - spouse.birthYear;
    const startAge = startYear - spouse.birthYear;
    const type = entitlement(spouse, deathYear, startYear);
    if (type === 'none' || (type === 'five_years' && year - startYear >= 5)) return 0;
    const widowAddition = spouse.female && age < 65 && startAge >= 40 && startAge < 65
        && (deceased.insured || deceased.employeeMonths >= 240)
        ? inForce(rules.widow_addition, year).amount / 10000
            * (deathYear < rules.reform_year ? 1 : Math.max(0, rules.widow_addition_end - deathYear) / 26) : 0;

    if (type === 'reformed') {
        // The right ends at 65, on receiving an old-age pension, or after two years of full suspension.
        if (age >= 65 || spouse.ownEmployeePension > 0) return 0;
        // The extra quarter and the income test apply only if the basic pension ended before 60.
        if (startAge >= 60) return Math.max(0, standard + widowAddition - spouse.ownPension);
        const amount = full + widowAddition;
        const paid = (y: number) => y - startYear < 5 ? amount
            : Math.max(0, amount - continuedSuspension(spouse.incomeIn(y - 1)));
        for (let y = startYear + 6; y <= year; y++) if (!paid(y - 1) && !paid(y)) return 0;
        return Math.max(0, paid(year) - spouse.ownPension);
    }
    if (!spouse.female && age < 60) return 0;
    const amount = standard + widowAddition;
    if (age >= 65) {
        const own = spouse.ownEmployeePension;
        return Math.max(0, Math.max(amount, full / 2 + own / 2) - own);
    }
    // Before 65 only one of the two pensions is paid.
    return Math.max(0, amount - spouse.ownPension);
}
