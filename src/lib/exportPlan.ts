import { consultationData } from './consultationData';
import type { AnnualResult, ProjectData } from '../types';
import { firstShortage } from './projection';

function table<T extends object>(title: string, rows: T[], keys: (keyof T & string)[]) {
    return ['[' + title + ']', keys.join('\t'), ...rows.map(row => keys.map(key => row[key] ?? '').join('\t')), ''];
}

export function parameterText(data: ProjectData) {
    return [
        'Life2Sim 設定エクスポート', '出力日: ' + new Date().toISOString(), '',
        ...table('People', data.people, ['id', 'name', 'relation', 'birthYear', 'sex', 'supportedUntilAge', 'pastCoverageMonths', 'pastEmployeePension']),
        ...table('Incomes', data.incomes, ['id', 'personId', 'name', 'category', 'amount', 'startAge', 'endAge',
            'annualGrowthRate', 'peakAmount', 'peakAge', 'annualDecayRate']),
        ...table('Assets', data.assets, ['id', 'name', 'type', 'term', 'initialAmount', 'rate']),
        ...table('Contributions', data.contributions, ['id', 'name', 'assetId', 'amount', 'frequency', 'startAge', 'endAge', 'targetAssetIdAfterEnd', 'account']),
        ...table('LivingCostSteps', data.livingCostSteps.map(s => ({ ...s, ...s.breakdown, housing: s.breakdown.housing ?? 0 })),
            ['id', 'startAge', 'food', 'communication', 'dailyGoods', 'utilities', 'housing', 'hobby', 'other']),
        ...table('Events', data.events, ['id', 'name', 'category', 'amount', 'type', 'startAge', 'endAge', 'interval', 'rateCategory']),
        ...table('EducationPlans', data.educationPlans.map(p => ({ ...p, stagesJson: JSON.stringify(p.stages ?? []) })),
            ['childId', 'templateName', 'totalAmountOverride', 'stagesJson']),
        '[Housing]', JSON.stringify(data.housing, null, 2), '',
        ...table('PersonalFixedCosts', data.personalFixedCosts.map(p => ({ ...p, target: p.target ?? 'person' })),
            ['id', 'kind', 'target', 'personId', 'name', 'amount', 'startAge', 'endAge']),
        '[Settings]', JSON.stringify(data.settings, null, 2)
    ].join('\n');
}

const summaryColumns: [string, (r: AnnualResult) => number][] = [
    ['income_total', r => r.income.total],
    ['recurring_income', r => r.cashflow.recurringIncome],
    ['recurring_expense', r => r.cashflow.recurringExpense],
    ['recurring_balance', r => r.cashflow.recurringBalance],
    ['one_time_net', r => r.cashflow.oneTimeNet],
    ['financing_in', r => r.cashflow.financingIn],
    ['cash_change', r => r.cashflow.finalNet],
    ['asset_change', r => r.cashflow.assetChange],
    ['available', r => r.assets.available],
    ['net_return', r => r.cashflow.netReturn],
    ['investment_tax', r => r.cashflow.investmentTax],
    ['tax', r => r.expense.tax],
    ['social_insurance', r => r.expense.socialInsurance],
    ['assets_total', r => r.assets.total],
    ['assets_short', r => r.assets.shortTerm],
    ['assets_medium', r => r.assets.mediumTerm],
    ['assets_long', r => r.assets.longTerm],
    ['loan_balance', r => r.loanBalance]
];

export function consultationText(data: ProjectData, input: AnnualResult[], template: string) {
    const { plan, years: results } = consultationData(data, input);
    const recurringDeficit = results.find(r => r.cashflow.recurringBalance < 0);
    const finalDeficit = results.find(r => r.cashflow.finalNet < 0);
    const unavailable = firstShortage(results);
    const assetDepletion = results.find(r => r.assets.total <= 0);
    const retirement60 = results.find(r => r.age === 60);
    const retirement65 = results.find(r => r.age === 65);
    const finalYear = results.at(-1);
    const when = (r?: AnnualResult) => r ? r.age + '歳 (' + r.year + '年)' : 'なし';
    const total = (r?: AnnualResult) => r ? r.assets.total.toFixed(1) + '万円' : 'N/A';
    const max = (get: (r: AnnualResult) => number) => Math.max(0, ...results.map(get)).toFixed(1) + '万円';

    return [
        template.trim(), '',
        '## 出力日時', '',
        '- ' + new Date().toISOString(), '',
        '## サマリー', '',
        `- シミュレーション期間: ${data.settings.startAge}歳〜${data.settings.endAge}歳`,
        `- 結果年数: ${results.length}年`,
        `- 最終資産合計: ${total(finalYear)}`,
        `- 最小資産合計: ${results.length ? Math.min(...results.map(r => r.assets.total)).toFixed(1) + '万円' : 'N/A'}`,
        `- 経常収支が初めて赤字になる年齢: ${when(recurringDeficit)}`,
        `- 現金増減が初めて赤字になる年齢: ${when(finalDeficit)}`,
        `- 利用可能額が0以下になる年齢: ${when(unavailable)}`,
        `- 資産合計が0以下になる年齢: ${when(assetDepletion)}`,
        `- 60歳時点の資産合計: ${total(retirement60)}`,
        `- 65歳時点の資産合計: ${total(retirement65)}`,
        `- 年間税額の最大値: ${max(r => r.expense.tax)}`,
        `- 年間社会保険料の最大値: ${max(r => r.expense.socialInsurance)}`, '',
        '## 設定値(JSON)', '',
        '```json', JSON.stringify(plan, null, 2), '```', '',
        '## 年次結果サマリー(TSV)', '',
        '```tsv',
        ['year', 'age', ...summaryColumns.map(([name]) => name)].join('\t'),
        ...results.map(r => [r.year, r.age, ...summaryColumns.map(([, get]) => get(r).toFixed(1))].join('\t')),
        '```', '',
        '## 注目年の詳細(JSON)', '',
        '```json',
        JSON.stringify({ recurringDeficit, finalDeficit, unavailable, assetDepletion, retirement60, retirement65, finalYear }, null, 2),
        '```'
    ].join('\n');
}
