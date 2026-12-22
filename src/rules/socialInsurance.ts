import rules from './social_insurance.json';
import type { PolicyContext } from './policyRules';
import { monthsInForce } from './schedule';

// Coverage ends on reaching the age, except the first ages of care and dependent-spouse coverage.
export const AGE_LIMITS = {
    employeePension: 70, elderlyMedical: 75,
    careFrom: 40, careUntil: 65,
    dependentSpouseFrom: 20, dependentSpouseUntil: 60, supporterUntil: 65
};

// Ages for which the plan's national pension is paid, set by the user.
export const paysNationalPension = (age: number, policy: PolicyContext) =>
    age >= (policy.nationalPensionStartAge ?? 20) && age <= (policy.nationalPensionEndAge ?? 59);

function grade(monthly: number) {
    const grades = rules.standard_salary_grades_yen;
    return grades.find((value, index) => index === grades.length - 1
        || monthly < (value + grades[index + 1]) / 2) ?? grades[0];
}

function pensionBase(standard: number, year: number) {
    let cap = rules.employee_pension_insurance.standard_monthly_remuneration.max;
    const base = Math.max(standard, rules.employee_pension_insurance.standard_monthly_remuneration.min);
    for (const next of rules.reform.pension_cap_september) {
        if (year < next.year) break;
        if (year === next.year) return Math.min(base, cap) * 8 + Math.min(base, next.cap) * 4;
        cap = next.cap;
    }
    return Math.min(base, cap) * 12;
}

function standardRemuneration(salary: number, year: number, policy: PolicyContext) {
    const bonus = salary * (policy.salaryBonusRatio ?? 0);
    const count = policy.bonusPaymentsPerYear ?? 2;
    const standard = grade((salary - bonus) / 12);
    const standardBonus = Math.floor(bonus / count / 1000) * 1000;
    const healthPay = standard * 12 + Math.min(standardBonus * count, rules.health_insurance.standard_bonus.annual_cap);
    const pensionPay = pensionBase(standard, year)
        + Math.min(standardBonus, rules.employee_pension_insurance.standard_bonus.per_payment_cap) * count;
    return { healthPay, pensionPay };
}

export function pensionablePayYen(salary: number, year: number, policy: PolicyContext) {
    return salary > 0 ? standardRemuneration(salary, year, policy).pensionPay : 0;
}

// The amount the user adds for each person from 65.
export const addedPremiumYen = (age: number, policy: PolicyContext) =>
    age >= 65 ? policy.retirementInsuranceAnnualYen ?? 0 : 0;

// The employee's share of premiums on a salary.
export function employeePremiumYen(salary: number, age: number, year: number, policy: PolicyContext) {
    if (salary <= 0) return 0;

    const { health_insurance: health, employee_pension_insurance: pension, reform } = rules;
    const region = policy.healthInsuranceRegion as keyof typeof health.rates_by_region;
    const oldHealth = health.rates_by_region[region] ?? health.rates_by_region.tokyo;
    const newHealth = reform.rates_by_region[region] ?? reform.rates_by_region.tokyo;
    const business = policy.employmentInsuranceBusinessType ?? 'general';
    // Calendar-year approximation. Bonuses use the same weighted rates as monthly pay.
    const changed = (start: string) => monthsInForce(year, start) / 12;
    const healthShare = changed(reform.health_from);
    const healthRate = oldHealth * (1 - healthShare) + newHealth * healthShare;
    const careRate = age >= AGE_LIMITS.careFrom && age < AGE_LIMITS.careUntil
        ? rules.nursing_care_insurance.rate * (1 - healthShare) + reform.nursing_rate * healthShare : 0;
    const support = changed(reform.support_from) * reform.child_support_rate;
    const employmentShare = changed(reform.employment_from);
    const employment = rules.employment_insurance.rates[business].employee_rate * (1 - employmentShare)
        + reform.employment_employee_rates[business] * employmentShare;
    const { healthPay, pensionPay } = standardRemuneration(salary, year, policy);
    const healthPremium = age < AGE_LIMITS.elderlyMedical ? healthPay * (healthRate + careRate + support) * health.employee_share_ratio : 0;
    const pensionPremium = age < AGE_LIMITS.employeePension ? pensionPay * pension.rate * pension.employee_share_ratio : 0;
    return salary * employment + healthPremium + pensionPremium;
}

// Premiums of one person when only employee premiums and the user's own amounts are counted.
export function socialPremiumYen(salary: number, age: number, year: number, policy: PolicyContext) {
    const base = policy.socialInsuranceModel !== 'national' ? employeePremiumYen(salary, age, year, policy)
        : paysNationalPension(age, policy) ? (policy.nationalPensionMonthlyYen ?? 0) * 12 : 0;
    return base + addedPremiumYen(age, policy);
}
