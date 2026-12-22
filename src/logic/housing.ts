import type { Housing } from '../types';

// Calculate PMT for housing loan (Monthly) -> Return Monthly Pmt
const calculateMonthlyPayment = (principal: number, annualRatePercent: number, remainingYears: number): number => {
    if (principal <= 0 || remainingYears <= 0) return 0;
    if (annualRatePercent === 0) return principal / (remainingYears * 12);

    const monthlyRate = annualRatePercent / 100 / 12;
    const numPayments = remainingYears * 12;
    return principal * monthlyRate / -Math.expm1(-numPayments * Math.log1p(monthlyRate));
};

export function loanSchedule(housing: Housing) {
    const loanRepaymentsByAge: Record<number, number> = {};
    const loanYearEndBalancesByAge: Record<number, number> = {};
    const loanPrepaymentsByAge = (housing.prepayments || []).reduce<Record<number, number>>((acc, item) => {
        acc[item.age] = (acc[item.age] || 0) + Math.max(0, item.amount || 0);
        return acc;
    }, {});
    let remainingPrincipal = housing.loanAmount;
    let loanCurrentAge = housing.purchaseAge;

    if (!housing.rentOnly && housing.loanAmount > 0 && housing.loanTerm > 0) {
        let elapsedYears = 0;
        while (elapsedYears < housing.loanTerm && remainingPrincipal > 0) {
            // Find current interest rate based on interestPeriods
            let currentRate = housing.interestRate;
            let yearsAcc = 0;
            for (const period of housing.interestPeriods) {
                yearsAcc += period.years;
                if (elapsedYears < yearsAcc) {
                    currentRate = period.rate;
                    break;
                }
            }
            // Add Danshin Rate and All-Disease Rate
            currentRate += (housing.danshinRate || 0);
            currentRate += (housing.allDiseaseRate || 0);

            const remainingTerm = housing.loanTerm - elapsedYears;
            const monthlyPayment = calculateMonthlyPayment(remainingPrincipal, currentRate, remainingTerm);
            let yearlyPayment = monthlyPayment * 12;

            // Update principal for next year
            // Annuity repayment: Payment = Interest + Principal
            for (let m = 0; m < 12; m++) {
                const monthlyInterest = remainingPrincipal * (currentRate / 100 / 12);
                const principalRepayment = monthlyPayment - monthlyInterest;
                remainingPrincipal -= principalRepayment;
            }

            const extraPrepayment = Math.min(
                Math.max(0, loanPrepaymentsByAge[loanCurrentAge] || 0),
                Math.max(0, remainingPrincipal)
            );
            if (extraPrepayment > 0) {
                remainingPrincipal -= extraPrepayment;
                yearlyPayment += extraPrepayment;
            }

            loanRepaymentsByAge[loanCurrentAge] = yearlyPayment;
            loanYearEndBalancesByAge[loanCurrentAge] = remainingTerm === 1 ? 0 : Math.max(0, remainingPrincipal);

            loanCurrentAge++;
            elapsedYears++;
        }
    }
    return { payments: loanRepaymentsByAge, balances: loanYearEndBalancesByAge };
}
