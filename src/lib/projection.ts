import type { AnnualResult } from '../types';

export const byYear = (years?: AnnualResult[]) => new Map(years?.map(result => [result.year, result]));
export type Comparison = ReturnType<typeof byYear>;

export function difference(result: AnnualResult, baseline: Comparison) {
    const previous = baseline.get(result.year);
    return previous ? result.assets.total - previous.assets.total : undefined;
}

// The first year without any money that can be spent.
export const firstShortage = (years: AnnualResult[]) => years.find(r => r.assets.available <= 0);

export const fixedCosts = ({ expense }: AnnualResult) => expense.selfSpecific + expense.spouseSpecific + expense.familySpecific;

export function projection(years: AnnualResult[], year?: number) {
    const last = years[years.length - 1];
    const retirement = years.find(r => r.age === 65);
    const availableLimit = firstShortage(years);
    const assetLimit = years.find(r => r.assets.total <= 0);
    const lowest = years.reduce((min, r) => r.assets.available < min.assets.available ? r : min);
    const largestDrop = years.reduce((min, r) => r.cashflow.assetChange < min.cashflow.assetChange ? r : min);
    const selected = years.find(row => row.year === year) ?? availableLimit ?? retirement ?? last;
    return { first: years[0], last, retirement, availableLimit, assetLimit, lowest, largestDrop, selected };
}

interface SpendingGroup {
    label: string;
    color: string;
    value: (r: AnnualResult) => number;
}

export const spendingGroups: SpendingGroup[] = [
    { label: '生活費', color: '#39a68e', value: r => r.expense.living },
    { label: '固定費', color: '#a2d8bf', value: fixedCosts },
    { label: '住居費', color: '#688ab9', value: r => r.expense.housing },
    { label: 'ローン', color: '#a1bfed', value: r => r.expense.repayment },
    { label: '教育費', color: '#f1b157', value: r => r.expense.education },
    { label: '予定支出', color: '#d78364', value: r => r.expense.futurePlan },
    { label: '保険料', color: '#c3a5ce', value: r => r.expense.insurance },
    { label: '税・社保', color: '#728591', value: r => r.expense.tax + r.expense.socialInsurance },
    { label: '寄附', color: '#b46784', value: r => r.expense.donation },
    { label: '積立', color: '#6d69a9', value: r => r.expense.investment }
];
