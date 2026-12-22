import type { SimulationSettings } from '../types';
import tax from './tax.json';
import { socialPremiumYen } from './socialInsurance';

export type PolicyContext = NonNullable<SimulationSettings['policy']>;
const YEN = 10000;
const PER_CAPITA_YEN = tax.resident_tax.per_capita_yen_default + tax.resident_tax.forest_environment_tax_yen_default;
export const DEFAULT_SERVICE_YEARS = 30;
const reformFor = (year: number) => tax.income_tax.reforms.filter(row => row.from <= year).at(-1);
export const dependentLimit = (year: number) => (reformFor(year)?.dependent ?? 480000) / YEN;

export function basicDeductionYen(income: number, year: number, resident = false) {
    const reform = reformFor(year);
    const index = tax.income_tax.basic_deduction_limits.findIndex(limit => income <= limit);
    if (!resident && reform && index >= 0) return reform.basic[index];
    const band = tax.basic_deduction.findIndex(b => b.max_total_income === null || income <= b.max_total_income);
    return resident ? tax.resident_tax.basic_deduction[band] : tax.basic_deduction[band].amount;
}

interface IncomeInput {
    year?: number;
    age: number;
    hasYoungDependent?: boolean;
    annualSalaryIncomeManYen: number;
    annualPublicPensionIncomeManYen: number;
}

function wageIncome(salary: number, year: number) {
    const rules = tax.salary_income_deduction;
    const minimum = reformFor(year)?.salary_min ?? 0;
    if (salary < minimum + 1000) return 0;
    if (year === 2026 || year === 2027) {
        if (salary < 2200000) return rules.special_2026_2027.filter(b => b.from <= salary).at(-1)?.income ?? salary - minimum;
    }
    if (year === 2025 && salary < 1900000) return salary - minimum;
    if (year >= rules.rounding_from && salary >= (year === 2025 ? 1900000 : 2200000) && salary < 6600000) {
        const quarters = Math.floor(salary / rules.rounding_step);
        return salary < 3600000 ? quarters * 2800 - 80000 : quarters * 3200 - 440000;
    }
    const band = rules.bands.find(b => b.up_to === null || salary <= b.up_to)!;
    const deduction = Math.max(minimum, band.fixed_amount ?? salary * (band.rate ?? 0) + (band.offset ?? 0));
    return Math.max(0, salary - deduction);
}

function incomeYen(input: IncomeInput) {
    const year = input.year ?? 2025;
    const salary = Math.max(0, Math.round(input.annualSalaryIncomeManYen * YEN));
    const publicPension = Math.max(0, Math.round(input.annualPublicPensionIncomeManYen * YEN));
    const rule = tax.salary_income_deduction.dependent_adjustment;
    const familyAdjustment = year >= rule.from && input.hasYoungDependent
        ? Math.ceil(Math.max(0, Math.min(rule.ceiling, salary) - rule.threshold) * rule.rate) : 0;
    const wages = wageIncome(salary, year) - familyAdjustment;
    const pensionBands = input.age >= 65 ? tax.public_pension_deduction.age_65_and_over : tax.public_pension_deduction.under_65;
    const band = pensionBands.bands.find(b => b.up_to === null || publicPension <= b.up_to)!;
    const pensionDeduction = band.fixed_amount ?? publicPension * (band.rate ?? 0) + (band.offset ?? 0);
    const reduction = wages > 20000000 ? 200000 : wages > 10000000 ? 100000 : 0;
    const pensionIncome = Math.max(0, publicPension - pensionDeduction + reduction);
    const adjustment = Math.max(0, Math.min(100000, wages) + Math.min(100000, pensionIncome) - 100000);
    return Math.round(wages + pensionIncome - adjustment);
}

export const estimateIncomeAmountManYen = (input: IncomeInput) => incomeYen(input) / YEN;

// Total income up to which no resident tax is due, using the thresholds of large cities.
export function residentExemptionYen(dependents: number) {
    const { single_exemption_yen: single, family_exemption_per_person: person, family_exemption_extra: extra } = tax.resident_tax;
    return dependents > 0 ? person * (dependents + 1) + extra : single;
}

const roundedBase = (amount: number) => Math.max(0, Math.floor(amount / 1000) * 1000);
function nationalTax(base: number) {
    const bracket = tax.income_tax.brackets.find(b => b.up_to === null || base <= b.up_to)!;
    return Math.max(0, base * bracket.rate - bracket.deduction);
}

const surtaxRate = (year: number) => {
    const additional = tax.income_tax.additional_rates.filter(r => r.from <= year).at(-1);
    return additional ? additional.defense + additional.reconstruction : tax.income_tax.reconstruction_surtax_rate;
};

// overlap: years already used for the deduction of another lump sum.
function retirementTax(gross: number, tenure: number, surtax: number, overlap = 0) {
    const { yearly, long_yearly, long_from, minimum } = tax.retirement_income;
    const forYears = (n: number) => Math.min(n, long_from) * yearly + Math.max(0, n - long_from) * long_yearly;
    const deduction = overlap ? Math.max(0, forYears(tenure) - forYears(overlap)) : Math.max(minimum, forYears(tenure));
    const taxable = roundedBase((gross - deduction) / 2);
    return nationalTax(taxable) * (1 + surtax) + taxable * tax.resident_tax.standard_income_levy_rate;
}

export const lumpSumTaxManYen = (amount: number, tenure: number, year: number, overlap = 0) =>
    retirementTax(amount * YEN, tenure, surtaxRate(year), overlap) / YEN;

function insuranceDeduction(policy: PolicyContext, resident: boolean, enhanced: boolean) {
    const life = [policy.lifeInsuranceGeneralPremiumYen, policy.lifeInsuranceMedicalPremiumYen,
        policy.lifeInsurancePensionPremiumYen].reduce<number>((sum, premium = 0, index) => {
        const threshold = resident ? 12000 : enhanced && index === 0 ? 30000 : 20000;
        const offset = resident ? 14000 : threshold;
        const deduction = Math.min(premium, (premium + threshold) / 2, premium / 4 + offset, offset * 2);
        return sum + deduction;
    }, 0);
    const earthquake = Math.min(50000, policy.earthquakeInsurancePremiumYen ?? 0);
    return Math.min(resident ? 70000 : 120000, life) + (resident ? earthquake / 2 : earthquake);
}

export interface MortgageCredit {
    yearEndLoanBalanceManYen: number;
    creditRatePercent?: number;
    maxLoanBalanceManYen?: number;
    residentTaxCapYen?: number;
}

interface TaxInput extends IncomeInput {
    socialPremiumYen?: number; // Replaces the employee estimate
    residentDependents?: number;
    annualRetirementIncomeManYen?: number;
    additionalDeductionYen?: number;
    residentDeductionYen?: number;
    mortgageTaxCredit?: MortgageCredit;
    primary?: boolean;
    context?: PolicyContext;
}

export function estimateAnnualTaxAndSocialInsurance(input: TaxInput) {
    const { context = {}, year = 2025, primary = true, mortgageTaxCredit: credit } = input;
    const salary = input.annualSalaryIncomeManYen * YEN;
    const income = incomeYen(input);
    const social = input.socialPremiumYen ?? socialPremiumYen(salary, input.age, year, context);
    const enhanced = !!input.hasYoungDependent && (year === 2026 || year === 2027);
    const taxableBase = (resident: boolean) => {
        const extra = resident ? input.residentDeductionYen ?? input.additionalDeductionYen : input.additionalDeductionYen;
        const premiums = primary ? insuranceDeduction(context, resident, enhanced) : 0;
        return roundedBase(income - basicDeductionYen(income, year, resident) - (extra ?? 0) - social - premiums);
    };
    const taxable = taxableBase(false);
    const surtax = surtaxRate(year);
    const national = nationalTax(taxable);
    const exempt = income <= residentExemptionYen(input.residentDependents ?? 0);
    const perCapita = exempt ? 0 : (context.residentTaxPerCapitaYen ?? PER_CAPITA_YEN) + (context.residentTaxPerCapitaExtraYen ?? 0);
    const local = exempt ? 0 : taxableBase(true) * tax.resident_tax.standard_income_levy_rate;
    const mortgage = credit && income <= 20000000
        ? Math.min(credit.yearEndLoanBalanceManYen, credit.maxLoanBalanceManYen ?? 0) * YEN * (credit.creditRatePercent ?? 0) / 100 : 0;
    const localCredit = Math.min(local, Math.max(0, mortgage - national), taxable * 0.05, credit?.residentTaxCapYen ?? 0);
    const afterMortgage = Math.max(0, national - mortgage) * (1 + surtax) + local - localCredit;

    // Annual approximation: basic tax relief plus the special resident credit, limited to 20% of the levy.
    const donation = primary ? Math.max(0, (context.hometownDonationYen ?? 0) - 2000) : 0;
    const incomeRelief = (national - nationalTax(Math.max(0, taxable - donation))) * (1 + surtax);
    const basicRelief = Math.min(local, donation * 0.1);
    const relief = Math.min(donation, afterMortgage, incomeRelief + basicRelief + local * 0.2);
    const retirement = retirementTax((input.annualRetirementIncomeManYen ?? 0) * YEN,
        context.retirementYearsOfService ?? DEFAULT_SERVICE_YEARS, surtax);
    return {
        annualTaxManYen: (afterMortgage - relief + retirement + perCapita) / YEN,
        annualSocialInsuranceManYen: social / YEN
    };
}
