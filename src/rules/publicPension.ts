import pension from './pension.json';
import { inForce } from './schedule';

export const pensionAmounts = (year: number) => inForce(pension.annual_amounts, year);

export function getPensionClaimAdjustmentFactor(claimAge: number) {
    const monthDiff = (claimAge - pension.old_age_basic_pension.default_claim_age) * 12;
    const early = pension.early_claim_adjustment;
    const late = pension.deferred_claim_adjustment;
    return monthDiff < 0 ? 1 - Math.min(-monthDiff * early.monthly_rate, early.max_reduction)
        : 1 + Math.min(monthDiff * late.monthly_rate, late.max_increase);
}

export function estimateBasicPensionAnnualManYen(input: { year: number; claimAge: number; coverageMonths: number }) {
    return pensionAmounts(input.year).basic / 10000 * getPensionClaimAdjustmentFactor(input.claimAge)
        * Math.min(480, Math.max(0, input.coverageMonths)) / 480;
}
