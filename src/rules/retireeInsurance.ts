import rules from './retiree_insurance.json';
import { AGE_LIMITS } from './socialInsurance';
import { inForce } from './schedule';

interface Part { rate: number; per_person: number; cap: number }

export interface InsuredPerson {
    age: number;
    income: number; // Total income after the salary and pension deductions, in yen
    pensionIncome: number; // The public pension part of that income, in yen
    earner: boolean;
}

export const nationalPensionYen = (year: number) => 12 * inForce(rules.national_pension_monthly, year).amount;

// Earners raise the income levels for reduced premiums. Amounts are gross, in ten thousand yen.
export const isEarner = (salary: number, publicPension: number, age: number) => {
    const { salary_over, pension_over, pension_over_65 } = rules.earner;
    return salary > salary_over / 10000 || publicPension > (age >= 65 ? pension_over_65 : pension_over) / 10000;
};

export const dependentIncomeLimitYen = (age: number) =>
    age >= 60 ? rules.dependent_income_limit.age_60_and_over : rules.dependent_income_limit.standard;

const levyBase = (person: InsuredPerson) => Math.max(0, person.income - rules.basic_deduction);

// The share of the flat amount that remains after the reduction for low-income households.
export function flatShare(household: InsuredPerson[], insuredCount: number, lowestIncomeReduction = 0.7) {
    const { extra_earner, pension_deduction_65, tiers } = rules.relief;
    const income = household.reduce((sum, p) => sum + p.income
        - (p.age >= 65 ? Math.min(pension_deduction_65, p.pensionIncome) : 0), 0);
    const earners = household.filter(p => p.earner).length;
    const base = rules.basic_deduction + extra_earner * Math.max(0, earners - 1);
    const index = tiers.findIndex(t => income <= base + t.per_person * insuredCount);
    return 1 - (index === 0 ? lowestIncomeReduction : tiers[index]?.reduction ?? 0);
}

// members are the insured adults; household also includes a head insured elsewhere.
export function nationalHealthPremiumYen(members: InsuredPerson[], childAges: number[], household: InsuredPerson[]) {
    if (!members.length) return 0;
    const moved = household.filter(p => !members.includes(p) && p.age >= AGE_LIMITS.elderlyMedical).length;
    const share = flatShare(household, members.length + childAges.length + moved);
    const part = ({ rate, per_person, cap }: Part, people: InsuredPerson[], children: number) => Math.min(cap,
        people.reduce((sum, p) => sum + levyBase(p) * rate, 0) + per_person * share * (people.length + children));
    // Preschool children pay half; children up to 18 are exempt from the child support part.
    const children = childAges.reduce((sum, age) => sum + (age <= 6 ? 0.5 : 1), 0);
    const { medical, support, care, child_support } = rules.health;
    return part(medical, members, children) + part(support, members, children)
        + part(care, members.filter(p => p.age >= AGE_LIMITS.careFrom && p.age < AGE_LIMITS.careUntil), 0)
        + part(child_support, members, childAges.filter(age => age > 18).length);
}

export function elderlyMedicalPremiumYen(person: InsuredPerson, household: InsuredPerson[], insuredCount: number) {
    const { medical, child_support } = rules.elderly_medical;
    return [medical, child_support].reduce((sum, part) => sum + Math.min(part.cap, levyBase(person) * part.rate
        + part.per_person * flatShare(household, insuredCount, part.lowest_income_reduction)), 0);
}

export function carePremiumYen(input: { income: number; pensionAndOther: number; taxed: boolean; householdTaxed: boolean }) {
    const care = rules.care_65;
    const low = input.pensionAndOther <= care.low_income;
    const factor = input.taxed ? care.taxed.find(t => t.below === null || input.income < t.below)!.factor
        : input.householdTaxed ? care.person_exempt[low ? 0 : 1]
        : care.household_exempt[low ? 0 : input.pensionAndOther <= care.middle_income ? 1 : 2];
    return care.monthly_base * 12 * factor;
}
