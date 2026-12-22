import type { Person, ProjectData } from '../types';
import type { PersonIncome } from './income';
import { childDeduction, spouseDeduction, supported } from '../rules/family';
import { carePremiumYen, elderlyMedicalPremiumYen, isEarner, nationalHealthPremiumYen, nationalPensionYen, type InsuredPerson } from '../rules/retireeInsurance';
import { claimsMortgageCredit, mortgageCreditTerms } from '../rules/housing';
import { addedPremiumYen, AGE_LIMITS, employeePremiumYen } from '../rules/socialInsurance';
import { estimatesCoverage, healthClass, isCouple, pensionClass } from './coverage';
import { dependentLimit, estimateAnnualTaxAndSocialInsurance, estimateIncomeAmountManYen, residentExemptionYen } from '../rules/policyRules';

type Row = {
    person: Person;
    income: number;
    input: { age: number; year: number; annualSalaryIncomeManYen: number; annualPublicPensionIncomeManYen: number;
        annualRetirementIncomeManYen: number };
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
            earner: isEarner(salary, publicPension, age)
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
        // Employees over the age of company health insurance still pay the other premiums on their salary.
        const employed = r.health === 'employee' || (r.health === 'elderly' && policy.socialInsuranceModel !== 'national');
        let premium = r.health === 'elderly' ? elderlyMedicalPremiumYen(r.insured, withHead(elderly), elderly.length) : 0;
        if (employed) premium += employeePremiumYen(r.salary * 10000, r.insured.age, year, policy);
        if (pensionClass(data, person, year) === 'national') premium += nationalPensionYen(year);
        if (r.insured.age >= AGE_LIMITS.careUntil) premium += addedPremiumYen(r.insured.age, policy) + carePremiumYen({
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
    const adults = people.filter(p => isCouple(p) && byPerson.has(p.id));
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
    const [higher, lower] = spouses as (Row | undefined)[];
    const children = rows.filter(row => supported(row.person, year));
    const member = policy.nationalHealthInsurancePerMemberYen ?? policy.nationalHealthInsuranceAnnualYen ?? 0;
    // Dependents raise the income level at which resident tax starts.
    const dependents = (row: Row) => (lower && row === higher && lower.income <= dependentLimit(year) ? 1 : 0)
        + (row.person === primary ? children.filter(child => child.income <= dependentLimit(year)).length : 0);
    const estimated = estimatesCoverage(data)
        ? estimatedPremiums(data, year, byPerson, spouses, spouses.find(row => row.person === primary), dependents) : undefined;
    const householdPremium = estimated ? estimated.household : policy.socialInsuranceModel === 'national' && adults.length
        ? (policy.nationalHealthInsuranceHouseholdBaseYen ?? 0) + member * adults.length : 0;

    // Deductions for national and resident tax, in yen.
    const deductions = (row: Row) => {
        const isPrimary = row.person === primary;
        const own = isPrimary ? (policy.deductionMedicalYen ?? 0) + (policy.deductionOtherYen ?? 0)
            + (policy.deductionSpouseYen ?? 0) + householdPremium + ideco * 10000 : 0;
        const credits = [];
        if (policy.autoSpouseDeductionEnabled !== false && !policy.deductionSpouseYen && lower && row === higher) {
            credits.push(spouseDeduction(year, row.income, lower.income, lower.input.age));
        }
        if (isPrimary && policy.autoDependentDeductionEnabled !== false) {
            credits.push(...children.map(child => childDeduction(year, child.input.age, child.income)));
        }
        return {
            additionalDeductionYen: credits.reduce((sum, credit) => sum + credit.national, own),
            residentDeductionYen: credits.reduce((sum, credit) => sum + credit.local, own)
        };
    };

    const credit = mortgageCreditTerms(housing);
    const claimsCredit = claimsMortgageCredit(housing) && balance > 0
        && age >= housing.purchaseAge && age < housing.purchaseAge + credit.years;
    let tax = 0, socialInsurance = householdPremium / 10000;
    for (const row of rows) {
        const { input, person } = row;
        if (!adults.includes(person) && !input.annualSalaryIncomeManYen && !input.annualPublicPensionIncomeManYen
            && !input.annualRetirementIncomeManYen) continue;
        const result = estimateAnnualTaxAndSocialInsurance({
            ...input,
            ...deductions(row),
            socialPremiumYen: estimated?.personal.get(person.id),
            residentDependents: dependents(row),
            primary: person === primary,
            mortgageTaxCredit: person === self && claimsCredit ? {
                yearEndLoanBalanceManYen: balance,
                creditRatePercent: credit.rate,
                maxLoanBalanceManYen: credit.maxBalance,
                residentTaxCapYen: credit.residentCap
            } : undefined,
            context: policy
        });
        tax += result.annualTaxManYen;
        socialInsurance += result.annualSocialInsuranceManYen;
    }
    return { tax, socialInsurance };
}
