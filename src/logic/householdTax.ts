import type { Person, ProjectData } from '../types';
import type { PersonIncome } from './income';
import { childDeduction, spouseDeduction, supported } from '../rules/family';
import { carePremiumYen, elderlyMedicalPremiumYen, nationalHealthPremiumYen, nationalPensionYen, type InsuredPerson } from '../rules/retireeInsurance';
import { socialPremiumYen } from '../rules/socialInsurance';
import { estimatesCoverage, healthClass, pensionClass } from './coverage';
import { dependentLimit, estimateAnnualTaxAndSocialInsurance, estimateIncomeAmountManYen, residentExemptionYen } from '../rules/policyRules';

type Row = {
    person: Person;
    income: number;
    input: { age: number; year: number; annualSalaryIncomeManYen: number; annualPublicPensionIncomeManYen: number };
};

// Premiums outside an employer's plan, in yen: national health, elderly medical, long-term care and national pension.
function estimatedPremiums(data: ProjectData, year: number, byPerson: Map<string, PersonIncome>, adults: Row[],
    primary: Row | undefined, dependents: (row: Row) => number) {
    const policy = data.settings.policy ?? {};
    const rows = adults.map(row => {
        const gross = byPerson.get(row.person.id)!;
        const { age, annualSalaryIncomeManYen: salary, annualPublicPensionIncomeManYen: publicPension } = row.input;
        const other = estimateIncomeAmountManYen({ ...row.input, annualPublicPensionIncomeManYen: 0 });
        const insured: InsuredPerson = {
            age, income: row.income * 10000, pensionIncome: Math.max(0, row.income - other) * 10000,
            earner: salary > 55 || publicPension > (age >= 65 ? 125 : 60)
        };
        return {
            row, insured, salary, pensionAndOther: (publicPension + other) * 10000,
            health: healthClass(data, row.person, year, gross.salary + gross.publicPension + gross.privatePension
                + gross.individualPension + gross.other),
            taxed: insured.income > residentExemptionYen(dependents(row))
        };
    });
    const elderly = rows.filter(r => r.health === 'elderly').map(r => r.insured);
    const members = rows.filter(r => r.health === 'national').map(r => r.insured);
    const head = rows.find(r => r.row === primary)?.insured;
    const withHead = (people: InsuredPerson[]) => head && !people.includes(head) ? [...people, head] : people;
    const childAges = rows.some(r => r.health === 'employee') ? []
        : data.people.filter(p => supported(p, year) && !byPerson.get(p.id)?.salary).map(p => year - p.birthYear);
    const personal = new Map(rows.map(r => {
        const { person } = r.row;
        let premium = r.health === 'employee' ? socialPremiumYen(r.salary * 10000, r.insured.age, year, { ...policy, retirementInsuranceAnnualYen: 0 })
            : r.health === 'elderly' ? elderlyMedicalPremiumYen(r.insured, withHead(elderly), elderly.length)
                + (r.salary > 0 && policy.socialInsuranceModel !== 'national'
                    ? socialPremiumYen(r.salary * 10000, r.insured.age, year, { ...policy, retirementInsuranceAnnualYen: 0 }) : 0) : 0;
        if (pensionClass(data, person, year) === 'national') premium += nationalPensionYen(year);
        if (r.insured.age >= 65) premium += (policy.retirementInsuranceAnnualYen ?? 0) + carePremiumYen({
            income: r.insured.income, pensionAndOther: r.pensionAndOther, taxed: r.taxed, householdTaxed: rows.some(other => other.taxed)
        });
        return [person.id, premium] as const;
    }));
    return { household: nationalHealthPremiumYen(members, childAges, withHead(members)), personal };
}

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
    // Dependents raise the income level at which resident tax starts.
    const dependents = (row: Row) => (spouses.length === 2 && spouses[0].person === row.person && spouses[1].income <= dependentLimit(year) ? 1 : 0)
        + (row.person === primary ? children.filter(child => child.income <= dependentLimit(year)).length : 0);
    const estimated = estimatesCoverage(data)
        ? estimatedPremiums(data, year, byPerson, spouses, spouses.find(row => row.person === primary), dependents) : undefined;
    const householdPremium = estimated ? estimated.household : policy.socialInsuranceModel === 'national' && adults.length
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
        const result = estimateAnnualTaxAndSocialInsurance({
            ...input,
            socialPremiumYen: estimated?.personal.get(person.id),
            residentDependents: dependents(row),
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
        tax += result.annualTaxManYen;
        socialInsurance += result.annualSocialInsuranceManYen;
    }
    return { tax, socialInsurance };
}
