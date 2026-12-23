import type { Person, ProjectData } from '../types';
import { DEFAULT_SERVICE_YEARS, lumpSumTaxManYen } from '../rules/policyRules';
import tax from '../rules/tax.json';
import { grossAtAge } from './salary';

const { dc_after_retirement_years: AFTER, retirement_after_dc_years: BEFORE } = tax.retirement_income.overlap;

// Extra tax caused by taking the DC balance at once, on top of the tax already due on retirement pay.
// The returned function remembers the payout, so call it once per year in ascending order.
export function dcLumpSumTax(data: ProjectData, self: Person) {
    const service = data.settings.policy?.retirementYearsOfService ?? DEFAULT_SERVICE_YEARS;
    const retirementPay = (year: number) => data.incomes.reduce((sum, row) => {
        const age = year - self.birthYear;
        return row.personId === self.id && row.category === 'retirement' && age >= row.startAge && age <= row.endAge ? sum + grossAtAge(row, age) : sum;
    }, 0);
    let paid: { year: number; tenure: number } | undefined;

    return (year: number, dc: number, contributionYears: number) => {
        const pay = retirementPay(year);
        if (dc > 0) {
            const tenure = Math.max(1, contributionYears + (data.settings.policy?.dcPastYears ?? 0));
            paid = { year, tenure };
            // Both in one year: the periods are merged into the longer one.
            if (pay > 0) return lumpSumTaxManYen(pay + dc, Math.max(tenure, service), year) - lumpSumTaxManYen(pay, service, year);
            const earlier = Array.from({ length: AFTER }, (_, i) => year - 1 - i).some(y => retirementPay(y) > 0);
            return lumpSumTaxManYen(dc, tenure, year, earlier ? Math.min(tenure, service) : 0);
        }
        if (paid && pay > 0 && year - paid.year <= BEFORE) {
            return lumpSumTaxManYen(pay, service, year, Math.min(paid.tenure, service)) - lumpSumTaxManYen(pay, service, year);
        }
        return 0;
    };
}
