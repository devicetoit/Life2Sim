import type { Person } from '../types';
import pension from './pension.json';
import tax from './tax.json';
import { dependentLimit } from './policyRules';

export const supported = (person: Person, year: number) => {
    const age = year - person.birthYear;
    return person.relation === 'child' && age >= 0 && age <= (person.supportedUntilAge ?? 22);
};

export function childAllowance(year: number, people: Person[]) {
    const rules = pension.child_allowance;
    return people.filter(p => supported(p, year) && year - p.birthYear <= 22)
        .sort((a, b) => a.birthYear - b.birthYear)
        .reduce((sum, person, index) => {
            const age = year - person.birthYear;
            if (age > 18) return sum;
            const amount = index >= 2 ? rules.third_or_later : age < 3 ? rules.under_three : rules.standard;
            return sum + amount * 12 / 10000;
        }, 0);
}

const inYen = (national: number, local: number) => ({ national: national * 10000, local: local * 10000 });

export function spouseDeduction(year: number, income: number, partnerIncome: number, partnerAge: number) {
    const { income_limits, bands, local_caps, older } = tax.spouse_deduction;
    const tier = income_limits.findIndex(limit => income <= limit);
    const amount = bands.find(band => partnerIncome <= band.up_to)?.amounts[tier];
    if (amount == null) return inYen(0, 0);
    return partnerAge >= older.from_age && partnerIncome <= dependentLimit(year)
        ? inYen(older.national[tier], older.local[tier]) : inYen(amount, Math.min(amount, local_caps[tier]));
}

export function childDeduction(year: number, age: number, income: number) {
    const eligible = income <= dependentLimit(year);
    if (age >= 19 && age <= 22) {
        const { full, local_cap, tapered_from, bands } = tax.child_deduction.student;
        const amount = eligible ? full : year < tapered_from ? 0 : bands.find(band => income <= band.up_to)?.amount ?? 0;
        return inYen(amount, Math.min(amount, local_cap));
    }
    const { from_age, national, local } = tax.child_deduction.general;
    return eligible && age >= from_age ? inYen(national, local) : inYen(0, 0);
}
