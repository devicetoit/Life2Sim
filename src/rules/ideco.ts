import investment from './investment.json';
import type { PolicyContext } from './policyRules';
import { monthsInForce } from './schedule';

export function idecoAnnualLimit(year: number, context: PolicyContext, age = 35) {
    const { monthly_caps_by_category: caps, reform, combined_company_pension_cap: combined } = investment.ideco;
    const category = context.idecoCategory ?? 'company_employee_no_corporate_pension';
    const other = context.otherPensionMonthlyYen ?? 0;
    const shared = category === 'company_employee_with_corporate_pension' || category === 'public_servant';
    if (age >= reform.age_limit) return 0;
    const old = age >= investment.ideco.age_limit ? 0 : shared ? Math.min(caps[category], Math.max(0, combined - other)) : caps[category];
    const next = category === 'dependent_spouse' ? caps[category]
        : Math.max(0, (category === 'self_employed' ? reform.self_employed : reform.employee_combined) - other);
    const months = monthsInForce(year, reform.effective_from);
    return (old * (12 - months) + next * months) / 10000;
}
