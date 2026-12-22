import { consultationData } from './consultationData';
import type { AnnualResult, ProjectData } from '../types';

export function parameterText(data: ProjectData) {
    const lines: string[] = [];
    lines.push(`Life2Sim 設定エクスポート`);
    lines.push(`出力日: ${new Date().toISOString()}`);
    lines.push('');

    lines.push('[People]');
    lines.push('id\tname\trelation\tbirthYear\tsex\tsupportedUntilAge\tpastCoverageMonths\tpastEmployeePension');
    data.people.forEach(p => lines.push(`${p.id}\t${p.name}\t${p.relation}\t${p.birthYear}\t${p.sex}\t${p.supportedUntilAge ?? ''}\t${p.pastCoverageMonths ?? ''}\t${p.pastEmployeePension ?? ''}`));
    lines.push('');

    lines.push('[Incomes]');
    lines.push('id\tpersonId\tname\tcategory\tamount\tstartAge\tendAge\tannualGrowthRate\tpeakAmount\tpeakAge\tannualDecayRate');
    data.incomes.forEach(i => lines.push(`${i.id}\t${i.personId}\t${i.name}\t${i.category}\t${i.amount}\t${i.startAge}\t${i.endAge}\t${i.annualGrowthRate ?? ''}\t${i.peakAmount ?? ''}\t${i.peakAge ?? ''}\t${i.annualDecayRate ?? ''}`));
    lines.push('');

    lines.push('[Assets]');
    lines.push('id\tname\ttype\tterm\tinitialAmount\trate');
    data.assets.forEach(a => lines.push(`${a.id}\t${a.name}\t${a.type}\t${a.term}\t${a.initialAmount}\t${a.rate}`));
    lines.push('');

    lines.push('[Contributions]');
    lines.push('id\tname\tassetId\tamount\tfrequency\tstartAge\tendAge\ttargetAssetIdAfterEnd\taccount');
    data.contributions.forEach(c => lines.push(`${c.id}\t${c.name}\t${c.assetId}\t${c.amount}\t${c.frequency}\t${c.startAge}\t${c.endAge}\t${c.targetAssetIdAfterEnd ?? ''}\t${c.account ?? ''}`));
    lines.push('');

    lines.push('[LivingCostSteps]');
    lines.push('id\tstartAge\tfood\tcommunication\tdailyGoods\tutilities\thousing\thobby\tother');
    data.livingCostSteps.forEach(s => lines.push(`${s.id}\t${s.startAge}\t${s.breakdown.food}\t${s.breakdown.communication}\t${s.breakdown.dailyGoods}\t${s.breakdown.utilities}\t${s.breakdown.housing ?? 0}\t${s.breakdown.hobby}\t${s.breakdown.other}`));
    lines.push('');

    lines.push('[Events]');
    lines.push('id\tname\tcategory\tamount\ttype\tstartAge\tendAge\tinterval\trateCategory');
    data.events.forEach(e => lines.push(`${e.id}\t${e.name}\t${e.category}\t${e.amount}\t${e.type}\t${e.startAge}\t${e.endAge ?? ''}\t${e.interval ?? ''}\t${e.rateCategory}`));
    lines.push('');

    lines.push('[EducationPlans]');
    lines.push('childId\ttemplateName\ttotalAmountOverride\tstagesJson');
    data.educationPlans.forEach(p => lines.push(`${p.childId}\t${p.templateName ?? ''}\t${p.totalAmountOverride ?? ''}\t${JSON.stringify(p.stages ?? [])}`));
    lines.push('');

    lines.push('[Housing]');
    lines.push(JSON.stringify(data.housing, null, 2));
    lines.push('');

    lines.push('[PersonalFixedCosts]');
    lines.push('id\tkind\ttarget\tpersonId\tname\tamount\tstartAge\tendAge');
    data.personalFixedCosts.forEach(p => lines.push(`${p.id}\t${p.kind ?? ''}\t${p.target ?? 'person'}\t${p.personId ?? ''}\t${p.name}\t${p.amount}\t${p.startAge ?? ''}\t${p.endAge ?? ''}`));
    lines.push('');

    lines.push('[Settings]');
    lines.push(JSON.stringify(data.settings, null, 2));

    return lines.join('\n');
}

export function consultationText(data: ProjectData, input: AnnualResult[], template: string) {
    const { plan, years: results } = consultationData(data, input);
    const unavailable = results.find(r => r.assets.available <= 0);
    const now = new Date();
    const lines = [template.trim(), ''];
    const recurringDeficit = results.find(r => r.cashflow.recurringBalance < 0);
    const finalDeficit = results.find(r => r.cashflow.finalNet < 0);
    const assetDepletion = results.find(r => r.assets.total <= 0);
    const retirement60 = results.find(r => r.age === 60);
    const retirement65 = results.find(r => r.age === 65);
    const finalYear = results[results.length - 1];
    const minAsset = results.reduce((min, r) => Math.min(min, r.assets.total), Number.POSITIVE_INFINITY);
    const maxTax = results.reduce((max, r) => Math.max(max, r.expense.tax), 0);
    const maxSocialInsurance = results.reduce((max, r) => Math.max(max, r.expense.socialInsurance), 0);

    lines.push('## 出力日時');
    lines.push('');
    lines.push(`- ${now.toISOString()}`);
    lines.push('');
    lines.push('## サマリー');
    lines.push('');
    lines.push(`- シミュレーション期間: ${data.settings.startAge}歳〜${data.settings.endAge}歳`);
    lines.push(`- 結果年数: ${results.length}年`);
    lines.push(`- 最終資産合計: ${finalYear ? finalYear.assets.total.toFixed(1) : 'N/A'}万円`);
    lines.push(`- 最小資産合計: ${Number.isFinite(minAsset) ? minAsset.toFixed(1) : 'N/A'}万円`);
    lines.push(`- 経常収支が初めて赤字になる年齢: ${recurringDeficit ? `${recurringDeficit.age}歳 (${recurringDeficit.year}年)` : 'なし'}`);
    lines.push(`- 現金増減が初めて赤字になる年齢: ${finalDeficit ? `${finalDeficit.age}歳 (${finalDeficit.year}年)` : 'なし'}`);
    lines.push('- 利用可能額が0以下になる年齢 ' + (unavailable ? unavailable.age + '歳（' + unavailable.year + '年）' : 'なし'));
    lines.push(`- 資産合計が0以下になる年齢: ${assetDepletion ? `${assetDepletion.age}歳 (${assetDepletion.year}年)` : 'なし'}`);
    lines.push(`- 60歳時点の資産合計: ${retirement60 ? `${retirement60.assets.total.toFixed(1)}万円` : 'N/A'}`);
    lines.push(`- 65歳時点の資産合計: ${retirement65 ? `${retirement65.assets.total.toFixed(1)}万円` : 'N/A'}`);
    lines.push(`- 年間税額の最大値: ${maxTax.toFixed(1)}万円`);
    lines.push(`- 年間社会保険料の最大値: ${maxSocialInsurance.toFixed(1)}万円`);
    lines.push('');
    lines.push('## 設定値(JSON)');
    lines.push('');
    lines.push('```json');
    lines.push(JSON.stringify(plan, null, 2));
    lines.push('```');
    lines.push('');
    lines.push('## 年次結果サマリー(TSV)');
    lines.push('');
    lines.push('```tsv');
    lines.push([
        'year',
        'age',
        'income_total',
        'recurring_income',
        'recurring_expense',
        'recurring_balance',
        'one_time_net',
        'financing_in',
        'cash_change', 'asset_change', 'available', 'net_return', 'investment_tax',
        'tax',
        'social_insurance',
        'assets_total',
        'assets_short',
        'assets_medium',
        'assets_long', 'loan_balance'
    ].join('\t'));
    results.forEach((r) => {
        lines.push([
            r.year,
            r.age,
            r.income.total.toFixed(1),
            r.cashflow.recurringIncome.toFixed(1),
            r.cashflow.recurringExpense.toFixed(1),
            r.cashflow.recurringBalance.toFixed(1),
            r.cashflow.oneTimeNet.toFixed(1),
            r.cashflow.financingIn.toFixed(1),
            r.cashflow.finalNet.toFixed(1), r.cashflow.assetChange.toFixed(1), r.assets.available.toFixed(1),
            r.cashflow.netReturn.toFixed(1), r.cashflow.investmentTax.toFixed(1),
            r.expense.tax.toFixed(1),
            r.expense.socialInsurance.toFixed(1),
            r.assets.total.toFixed(1),
            r.assets.shortTerm.toFixed(1),
            r.assets.mediumTerm.toFixed(1),
            r.assets.longTerm.toFixed(1), r.loanBalance.toFixed(1)
        ].join('\t'));
    });
    lines.push('```');
    lines.push('');
    lines.push('## 注目年の詳細(JSON)');
    lines.push('');
    lines.push('```json');
    lines.push(JSON.stringify({
        recurringDeficit,
        finalDeficit,
        unavailable,
        assetDepletion,
        retirement60,
        retirement65,
        finalYear
    }, null, 2));
    lines.push('```');

    return lines.join('\n');
}
