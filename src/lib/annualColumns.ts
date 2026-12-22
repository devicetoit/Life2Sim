import type { AnnualResult } from '../types';
import { difference, type Comparison } from './projection';

type Column = { label: string; get: (row: AnnualResult) => number | undefined };
const column = (label: string, get: Column['get']): Column => ({ label, get });

export function annualColumns(baseline?: Comparison) {
    return {
        概要: [
            column('年末資産', r => r.assets.total),
            ...(baseline?.size ? [column('比較元の資産', r => baseline.get(r.year)?.assets.total),
                column('資産の差', r => difference(r, baseline))] : []),
            column('利用可能額', r => r.assets.available),
            column('資産増減', r => r.cashflow.assetChange),
            column('経常収入', r => r.cashflow.recurringIncome),
            column('経常支出', r => r.cashflow.recurringExpense),
            column('経常収支', r => r.cashflow.recurringBalance),
            column('臨時収支', r => r.cashflow.oneTimeNet),
            column('現金増減', r => r.cashflow.finalNet),
            column('住宅ローン残高', r => r.loanBalance)
        ],
        収入: [
            column('本人給与', r => r.income.self.salary),
            column('本人公的年金', r => r.income.self.publicPension),
            column('本人私的年金', r => r.income.self.privatePension),
            column('本人個人年金', r => r.income.self.individualPension),
            column('配偶者給与', r => r.income.spouse.salary),
            column('配偶者公的年金', r => r.income.spouse.publicPension),
            column('配偶者私的年金', r => r.income.spouse.privatePension),
            column('配偶者個人年金', r => r.income.spouse.individualPension),
            column('児童・追加手当', r => r.income.childAllowance),
            column('遺族年金', r => r.income.survivorPension),
            column('退職金', r => r.income.retirement),
            column('その他収入', r => r.income.other),
            column('収入合計（互換用）', r => r.income.total)
        ],
        支出: [
            column('生活費', r => r.expense.living),
            column('家賃・頭金・維持費', r => r.expense.housing),
            column('ローン返済', r => r.expense.repayment),
            column('教育費', r => r.expense.education),
            column('予定支出', r => r.expense.futurePlan),
            column('本人固定費', r => r.expense.selfSpecific),
            column('配偶者固定費', r => r.expense.spouseSpecific),
            column('家族固定費', r => r.expense.familySpecific),
            column('保険料', r => r.expense.insurance),
            column('税金', r => r.expense.tax),
            column('社会保険料', r => r.expense.socialInsurance),
            column('寄附', r => r.expense.donation),
            column('積立', r => r.expense.investment)
        ],
        資金移動: [
            column('臨時収入', r => r.cashflow.oneTimeIncome),
            column('学資・満期金', r => r.educationFundMaturity),
            column('解約返戻金', r => r.surrenderValue),
            column('臨時支出', r => r.cashflow.oneTimeExpense),
            column('積立後の収支', r => r.netSavings),
            column('投資取り崩し', r => r.financing.assetLiquidation),
            column('現金への移管', r => r.financing.assetTransfer),
            column('資金移動計', r => r.financing.total),
            column('DC拠出見送り', r => r.cashflow.unfundedContribution),
            column('NISA枠超過', r => r.cashflow.taxableContribution)
        ],
        運用: [
            column('短期資産', r => r.assets.shortTerm),
            column('中期資産', r => r.assets.mediumTerm),
            column('長期資産', r => r.assets.longTerm),
            column('運用損益（税引後）', r => r.cashflow.netReturn),
            column('運用課税（控除済み）', r => r.cashflow.investmentTax)
        ]
    };
}

export type AnnualGroup = keyof ReturnType<typeof annualColumns>;

export function annualCsv(results: AnnualResult[], baseline?: Comparison) {
    const columns = Object.values(annualColumns(baseline)).flat();
    return [
        ['西暦', '年齢', ...columns.map(c => c.label)].join(','),
        ...results.map(row => [row.year, row.age, ...columns.map(c => c.get(row)?.toFixed(1) ?? '')].join(','))
    ].join('\r\n');
}
