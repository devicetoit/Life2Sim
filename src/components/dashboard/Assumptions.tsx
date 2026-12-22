import { Info } from 'lucide-react';
import type { ProjectData, AnnualResult } from '../../types';
import type { Section } from '../editor/DataEditor';
import { formatAmount } from '../../lib/format';
import { mortgagePreset } from '../../rules/housing';

interface Props {
    data: ProjectData;
    results: AnnualResult[];
    edit: (s: Section) => void;
}

function issues(data: ProjectData, results: AnnualResult[]) {
    const { settings: s, people, housing } = data;
    const p = s.policy ?? {};
    const list: { link: Section; text: string }[] = [];
    const add = (link: Section, text: string) => list.push({ link, text });
    const adults = people.filter(person => person.relation === 'self' || person.relation === 'spouse');
    const missing = adults.filter(person => s.baseYear - person.birthYear > 20 &&
        (person.pastCoverageMonths == null || person.pastEmployeePension == null));
    if (results.some(r => !r.expense.living)) add('living', '生活費が0円の年があります。生活費の開始年齢と金額を確認してください。');
    if (p.publicPensionAutoCalculationEnabled !== false && missing.length) {
        add('policy', missing.map(p => p.name).join('・') + 'の過去の年金加入歴に未入力の項目があります。設定した給与・加入期間だけで補っています。');
    }
    if (!p.autoNonEmployeeInsuranceEnabled && p.socialInsuranceModel === 'national' && (!p.nationalPensionMonthlyYen ||
        !p.nationalHealthInsuranceHouseholdBaseYen && !p.nationalHealthInsurancePerMemberYen)) {
        add('policy', '国保または国民年金保険料が0円です。年額と月額を確認してください。');
    }
    if (!p.autoNonEmployeeInsuranceEnabled && !p.retirementInsuranceAnnualYen && adults.some(person => results[results.length - 1].year - person.birthYear >= 65)) {
        add('policy', '退職後の医療・介護保険料が試算に入っていません。「勤務先の保険以外の保険料を自動計算」をオンにするか、年額を入力してください。');
    }
    if (!housing.rentOnly && !housing.owned && housing.mortgageTaxCreditEnabled && housing.loanAmount &&
        ((housing.mortgageTaxCreditMaxLoanBalance ?? 3000) > (mortgagePreset(data).preset.mortgageTaxCreditMaxLoanBalance ?? 0))) {
        add('housing', 'ローン減税の残高上限が新築の参考値を超えています。入居年と要件を確認してください。');
    }
    const last = results[results.length - 1];
    if (last.loanBalance > 0) add('housing', '試算終了時に住宅ローンが' + formatAmount(last.loanBalance) + '万円残ります。返済期間と試算の終了年齢を確認してください。');
    const withdrawal = s.retirementWithdrawalStrategy;
    if (withdrawal?.enabled && (withdrawal.startAge ?? 65) > (s.assetTransferAges?.investment ?? 65)) {
        add('assets', '取り崩しを始める前に投資が現金に移管されます。取り崩しの開始を投資移管年齢以前に設定してください。');
    }
    if (!withdrawal?.enabled && data.assets.some(a => a.type === 'investment') && results.some(r => r.financing.assetTransfer > 0)) {
        add('assets', '投資を' + (s.assetTransferAges?.investment ?? 65) + '歳で一括して現金に移し、その後は運用しない設定です。続ける場合は「不足分だけ取り崩す」を選んでください。');
    }
    if (p.dcPastYears == null && data.assets.some(a => a.type === 'dc' && a.initialAmount > 0)) {
        add('assets', 'DCのこれまでの加入年数が未入力です。受取時の税金を多めに見積もっています。');
    }
    const dc = results.reduce((sum, r) => sum + r.cashflow.unfundedContribution, 0);
    const nisa = results.reduce((sum, r) => sum + r.cashflow.taxableContribution, 0);
    if (dc > 0.001) add('assets', '上限や移管時期などにより、DCの予定額から合計' + formatAmount(dc) + '万円の拠出を見送っています。');
    if (nisa > 0.001) add('assets', 'NISA枠を超える合計' + formatAmount(nisa) + '万円を課税口座に振り分けています。');
    if (s.deathAge) add('events', '遺族年金は保険料の納付要件を満たす前提の概算です。2028年4月以降の死亡では、子のいない期間は原則5年で終わり、その後は配偶者の給与に応じて減ります。');
    return list;
}

export function Assumptions({ data, results, edit }: Props) {
    const warnings = issues(data, results);
    return <details className="assumptions">
        <summary><Info size={17} />計算の前提と出典
            {warnings.length > 0 && <span>確認事項 {warnings.length}件</span>}
        </summary>
        {warnings.length > 0 && <ul>{warnings.map(({ link, text }) => <li key={text}>
            {text} <button className="text-action" onClick={() => edit(link)}>設定を開く</button>
        </li>)}</ul>}
        <p>金額は年末時点の名目額です。金融資産は不動産価値や住宅ローン残高を含みません。0円以下は未補填の不足を含み、借入利息は加算しません。</p>
        <p>2026年12月確認の制度を年単位で概算します。将来は登録済みの最新ルールを継続します。住民税と国保などの保険料は同年の所得で計算し、私的年金とその他収入の課税には対応していません。退職後の保険料は東京23区または全国平均の料率を使い、お住まいの地域とは差があります。</p>
        <p>投資は毎年一定の利回りで利益に年ごとに課税し、初期投資残高は課税口座扱いです。NISAは1人分の合算枠のみを扱います。DCは一時金で受け取るものとし、退職金と近い時期なら控除の重なりも反映します。相場変動は含みません。</p>
        <p>将来の受取額や資産の保証はありません。実際の決定前には公的資料や専門家に確認してください。</p>
        <div className="sources">
            <a href="https://www.nta.go.jp/taxes/shiraberu/taxanswer/shotoku/1410.htm" target="_blank" rel="noreferrer">国税庁</a>
            <a href="https://www.nenkin.go.jp/service/jukyu/seido/roureinenkin/jukyu-yoken/20150401-02.html" target="_blank" rel="noreferrer">日本年金機構</a>
            <a href="https://www.cfa.go.jp/policies/kokoseido/jidouteate/mottoouen" target="_blank" rel="noreferrer">こども家庭庁</a>
            <a href="https://www.fsa.go.jp/policy/nisa2/know/" target="_blank" rel="noreferrer">金融庁</a>
            <a href="https://www.mlit.go.jp/jutakukentiku/house/jutakukentiku_house_tk2_000017.html" target="_blank" rel="noreferrer">国土交通省</a>
        </div>
    </details>;
}
