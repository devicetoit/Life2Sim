import type { AnnualResult, ProjectData } from '../types';
import { estimatesPension, isCouple } from '../logic/coverage';
import { transferAge, withdrawalAge } from '../logic/settings';
import { claimsMortgageCredit, mortgageCreditTerms, mortgagePreset } from '../rules/housing';
import { formatMan } from './format';
import type { Section } from './sections';

// Conditions worth checking before relying on the result, with the section that changes them.
export function planWarnings(data: ProjectData, results: AnnualResult[]) {
    const { settings: s, people, housing } = data;
    const p = s.policy ?? {};
    const last = results[results.length - 1];
    const list: { link: Section; text: string }[] = [];
    const add = (link: Section, text: string) => list.push({ link, text });
    const adults = people.filter(isCouple);
    const missing = adults.filter(person => s.baseYear - person.birthYear > 20 &&
        (person.pastCoverageMonths == null || person.pastEmployeePension == null));
    if (results.some(r => !r.expense.living)) add('living', '生活費が0円の年があります。生活費の開始年齢と金額を確認してください。');
    if (estimatesPension(data) && missing.length) {
        add('policy', missing.map(p => p.name).join('・') + 'の過去の年金加入歴に未入力の項目があります。設定した給与・加入期間だけで補っています。');
    }
    if (!p.autoNonEmployeeInsuranceEnabled && p.socialInsuranceModel === 'national' && (!p.nationalPensionMonthlyYen ||
        !p.nationalHealthInsuranceHouseholdBaseYen && !p.nationalHealthInsurancePerMemberYen)) {
        add('policy', '国保または国民年金保険料が0円です。年額と月額を確認してください。');
    }
    if (!p.autoNonEmployeeInsuranceEnabled && !p.retirementInsuranceAnnualYen && adults.some(person => last.year - person.birthYear >= 65)) {
        add('policy', '退職後の医療・介護保険料が試算に入っていません。「勤務先の保険以外の保険料を自動計算」をオンにするか、年額を入力してください。');
    }
    if (!housing.rentOnly && !housing.owned && claimsMortgageCredit(housing) && housing.loanAmount &&
        (mortgageCreditTerms(housing).maxBalance > (mortgagePreset(data).preset.mortgageTaxCreditMaxLoanBalance ?? 0))) {
        add('housing', 'ローン減税の残高上限が新築の参考値を超えています。入居年と要件を確認してください。');
    }
    if (last.loanBalance > 0) add('housing', '試算終了時に住宅ローンが' + formatMan(last.loanBalance) + '残ります。返済期間と試算の終了年齢を確認してください。');
    const withdrawal = withdrawalAge(s);
    const investmentMoves = transferAge(s, 'investment');
    if (withdrawal != null && withdrawal > investmentMoves) {
        add('assets', '取り崩しを始める前に投資が現金に移管されます。取り崩しの開始を投資移管年齢以前に設定してください。');
    }
    if (withdrawal == null && data.assets.some(a => a.type === 'investment') && results.some(r => r.financing.assetTransfer > 0)) {
        add('assets', '投資を' + investmentMoves + '歳で一括して現金に移し、その後は運用しない設定です。続ける場合は「不足分だけ取り崩す」を選んでください。');
    }
    if (p.dcPastYears == null && data.assets.some(a => a.type === 'dc' && a.initialAmount > 0)) {
        add('assets', 'DCのこれまでの加入年数が未入力です。受取時の税金を多めに見積もっています。');
    }
    const dc = results.reduce((sum, r) => sum + r.cashflow.unfundedContribution, 0);
    const nisa = results.reduce((sum, r) => sum + r.cashflow.taxableContribution, 0);
    if (dc > 0.001) add('assets', '上限や移管時期などにより、DCの予定額から合計' + formatMan(dc) + 'の拠出を見送っています。');
    if (nisa > 0.001) add('assets', 'NISA枠を超える合計' + formatMan(nisa) + 'を課税口座に振り分けています。');
    if (s.deathAge) add('events', '遺族年金は保険料の納付要件を満たす前提の概算です。2028年4月以降の死亡では、子のいない期間は原則5年で終わり、その後は配偶者の給与に応じて減ります。');
    return list;
}
