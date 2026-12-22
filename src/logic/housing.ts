import type { Housing } from '../types';

function monthlyPayment(principal: number, annualRate: number, years: number) {
    if (principal <= 0 || years <= 0) return 0;
    const months = years * 12;
    if (annualRate === 0) return principal / months;
    const rate = annualRate / 100 / 12;
    return principal * rate / -Math.expm1(-months * Math.log1p(rate));
}

// Stepped rates apply in order, then the base rate. Insurance is added to either.
function rateInYear(housing: Housing, elapsed: number) {
    let until = 0;
    const period = housing.interestPeriods.find(p => elapsed < (until += p.years));
    return (period?.rate ?? housing.interestRate) + (housing.danshinRate || 0) + (housing.allDiseaseRate || 0);
}

// Payments and year-end balances by the age of the plan's owner.
export function loanSchedule(housing: Housing) {
    const { loanTerm, purchaseAge, prepayments = [] } = housing;
    const payments: Record<number, number> = {};
    const balances: Record<number, number> = {};
    let principal = housing.rentOnly ? 0 : housing.loanAmount;

    for (let elapsed = 0; elapsed < loanTerm && principal > 0; elapsed++) {
        const age = purchaseAge + elapsed;
        const rate = rateInYear(housing, elapsed);
        const remaining = loanTerm - elapsed;
        const payment = monthlyPayment(principal, rate, remaining);
        for (let month = 0; month < 12; month++) principal -= payment - principal * (rate / 100 / 12);

        const planned = prepayments.reduce((sum, row) => row.age === age ? sum + Math.max(0, row.amount || 0) : sum, 0);
        const prepaid = Math.min(planned, Math.max(0, principal));
        principal -= prepaid;
        payments[age] = payment * 12 + prepaid;
        balances[age] = remaining === 1 ? 0 : Math.max(0, principal);
    }
    return { payments, balances };
}
