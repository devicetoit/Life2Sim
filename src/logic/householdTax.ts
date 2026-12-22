import type { ProjectData } from '../types';
import type { PersonIncome } from './income';
import { childDeduction, spouseDeduction, supported } from '../rules/family';
import { dependentLimit, estimateAnnualTaxAndSocialInsurance, estimateIncomeAmountManYen } from '../rules/policyRules';

export function householdTax(data: ProjectData, year: number, byPerson: Map<string, PersonIncome>,
    balance: number, ideco: number) {
    const { people, housing } = data;
    const policy = data.settings.policy ?? {};
    const self = people.find(p => p.relation === 'self')!;
    const spouse = people.find(p => p.relation === 'spouse');
    const age = year - self.birthYear;
    const adults = people.filter(p => (p.relation === 'self' || p.relation === 'spouse') && byPerson.has(p.id));
    const primary = byPerson.has(self.id) ? self : spouse;
    const hasYoungDependent = people.some(child => {
        if (!supported(child, year) || year - child.birthYear >= 23) return false;
        const inc = byPerson.get(child.id);
        return inc && estimateIncomeAmountManYen({
            year, age: year - child.birthYear, annualSalaryIncomeManYen: inc.salary,
            annualPublicPensionIncomeManYen: inc.publicPension
        }) <= dependentLimit(year);
    });
    const rows = people.flatMap(person => {
        const amounts = byPerson.get(person.id);
        if (!amounts) return [];
        const input = {
            age: year - person.birthYear, year, hasYoungDependent: adults.includes(person) && hasYoungDependent,
            annualSalaryIncomeManYen: amounts.salary,
            annualPublicPensionIncomeManYen: amounts.publicPension,
            annualRetirementIncomeManYen: amounts.retirement
        };
        return [{ person, input, income: estimateIncomeAmountManYen(input) }];
    });

    const spouses = rows.filter(row => adults.includes(row.person)).sort((a, b) => b.income - a.income);
    const children = rows.filter(row => supported(row.person, year));
    const member = policy.nationalHealthInsurancePerMemberYen ?? policy.nationalHealthInsuranceAnnualYen ?? 0;
    const householdPremium = policy.socialInsuranceModel === 'national' && adults.length
        ? (policy.nationalHealthInsuranceHouseholdBaseYen ?? 0) + member * adults.length : 0;
    let tax = 0, socialInsurance = householdPremium / 10000;
    for (const row of rows) {
        const { input, person, income } = row;
        const isPrimary = person === primary;
        const isAdult = adults.includes(person);
        if (!isAdult && !input.annualSalaryIncomeManYen && !input.annualPublicPensionIncomeManYen && !input.annualRetirementIncomeManYen) continue;

        let deduction = isPrimary ? (policy.deductionMedicalYen ?? 0) + (policy.deductionOtherYen ?? 0)
            + (policy.deductionSpouseYen ?? 0) + householdPremium + ideco * 10000 : 0;
        let local = deduction;
        if (policy.autoSpouseDeductionEnabled !== false && !policy.deductionSpouseYen && spouses.length === 2 && spouses[0] === row) {
            const partner = spouses[1];
            const credit = spouseDeduction(year, income, partner.income, partner.input.age);
            deduction += credit.national;
            local += credit.local;
        }
        if (isPrimary && policy.autoDependentDeductionEnabled !== false) {
            for (const child of children) {
                const credit = childDeduction(year, child.input.age, child.income);
                deduction += credit.national;
                local += credit.local;
            }
        }

        const eligible = person === self && housing.loanTerm >= 10 && housing.mortgageTaxCreditEnabled !== false && balance > 0
            && age >= housing.purchaseAge && age < housing.purchaseAge + (housing.mortgageTaxCreditYears ?? 13);
        const estimated = estimateAnnualTaxAndSocialInsurance({
            ...input,
            additionalDeductionYen: deduction,
            residentDeductionYen: local,
            primary: isPrimary,
            mortgageTaxCredit: eligible ? {
                yearEndLoanBalanceManYen: balance,
                creditRatePercent: housing.mortgageTaxCreditRate ?? 0.7,
                maxLoanBalanceManYen: housing.mortgageTaxCreditMaxLoanBalance ?? 3000,
                residentTaxCapYen: housing.mortgageTaxCreditResidentTaxCapYen ?? 97500
            } : undefined,
            context: policy
        });
        tax += estimated.annualTaxManYen;
        socialInsurance += estimated.annualSocialInsuranceManYen;
    }
    return { tax, socialInsurance };
}
