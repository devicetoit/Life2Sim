import type { Housing, ProjectData } from '../types';

// Used when the plan does not state its own terms.
const DEFAULT_CREDIT = { rate: 0.7, years: 13, maxBalance: 3000, residentCap: 97500 };

export const claimsMortgageCredit = (h: Housing) => h.mortgageTaxCreditEnabled !== false && h.loanTerm >= 10;

export const mortgageCreditTerms = (h: Housing) => ({
    rate: h.mortgageTaxCreditRate ?? DEFAULT_CREDIT.rate,
    years: h.mortgageTaxCreditYears ?? DEFAULT_CREDIT.years,
    maxBalance: h.mortgageTaxCreditMaxLoanBalance ?? DEFAULT_CREDIT.maxBalance,
    residentCap: h.mortgageTaxCreditResidentTaxCapYen ?? DEFAULT_CREDIT.residentCap
});

// New builds only. Unverified transitional exceptions require a manual override.
// https://www.mlit.go.jp/page/content/001975596.pdf#page=5
// https://www.mlit.go.jp/report/press/content/001975751.pdf
// https://www.mlit.go.jp/jutakukentiku/house/jutakukentiku_house_tk2_000017.html
export function mortgagePreset({ people, housing }: ProjectData) {
    const self = people.find(person => person.relation === 'self')!;
    const year = self.birthYear + housing.purchaseAge;
    const spouse = people.find(p => p.relation === 'spouse');
    const young = spouse && spouse.birthYear <= year && (housing.purchaseAge < 40 || year - spouse.birthYear < 40);
    const parent = people.some(p => p.relation === 'child' && year >= p.birthYear && year - p.birthYear <= 18);
    const bonus = !!young || parent;
    const supported = year >= 2024 && year <= 2030;
    const category = housing.mortgageTaxCreditHousingCategory ?? 'energy_saving';
    const limits = {
        certified: bonus ? 5000 : 4500, zeh: bonus ? 4500 : 3500,
        energy_saving: year >= 2028 ? 0 : year >= 2026 ? (bonus ? 3000 : 2000) : (bonus ? 4000 : 3000),
        other: 0
    };
    const limit = supported ? limits[category] : 0;
    const preset: Partial<Housing> = {
        mortgageTaxCreditRate: DEFAULT_CREDIT.rate, mortgageTaxCreditYears: limit ? DEFAULT_CREDIT.years : 0,
        mortgageTaxCreditMaxLoanBalance: limit, mortgageTaxCreditResidentTaxCapYen: DEFAULT_CREDIT.residentCap
    };
    return { year, bonus, supported, preset };
}
