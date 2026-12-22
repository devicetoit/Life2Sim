import type { Person } from '../types';
import pension from './pension.json';
import { dependentLimit, pensionAmounts } from './policyRules';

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

export function survivorEstimate(year: number, people: Person[], salary: number) {
    const children = people.filter(p => supported(p, year) && year - p.birthYear <= 18);
    const hasSpouse = people.some(p => p.relation === 'spouse');
    if (!children.length && !hasSpouse) return 0;
    const { basic, first_two_children, additional_child } = pensionAmounts(year);
    const count = children.length - (hasSpouse ? 0 : 1);
    const familyPart = children.length ? (basic + Math.min(count, hasSpouse ? 2 : 1) * first_two_children
        + Math.max(0, children.length - 2) * additional_child) / 10000 : 0;
    // Rough replacement of employment income. Eligibility and coordination require individual review.
    return familyPart + salary * 0.12;
}

const spouseBands = [
    [95, 38, 26, 13], [100, 36, 24, 12], [105, 31, 21, 11], [110, 26, 18, 9],
    [115, 21, 14, 7], [120, 16, 11, 6], [125, 11, 8, 4], [130, 6, 4, 2], [133, 3, 2, 1]
];

export function spouseDeduction(year: number, income: number, partnerIncome: number, partnerAge: number) {
    const tier = income <= 900 ? 1 : income <= 950 ? 2 : income <= 1000 ? 3 : 0;
    const amount = spouseBands.find(([limit]) => partnerIncome <= limit);
    if (!tier || !amount) return { national: 0, local: 0 };
    const older = partnerAge >= 70 && partnerIncome <= dependentLimit(year);
    const national = older ? [0, 48, 32, 16][tier] : amount[tier];
    const local = older ? [0, 38, 26, 13][tier] : Math.min(amount[tier], [0, 33, 22, 11][tier]);
    return { national: national * 10000, local: local * 10000 };
}

export function childDeduction(year: number, age: number, income: number) {
    const eligible = income <= dependentLimit(year);
    if (age >= 19 && age <= 22) {
        const limits = [85, 90, 95, 100, 105, 110, 115, 120, 123];
        const index = limits.findIndex(limit => income <= limit);
        const amount = eligible ? 63 : year < 2025 ? 0 : [63, 61, 51, 41, 31, 21, 11, 6, 3][index] ?? 0;
        return { national: amount * 10000, local: Math.min(amount, 45) * 10000 };
    }
    return eligible && age >= 16 ? { national: 380000, local: 330000 } : { national: 0, local: 0 };
}
