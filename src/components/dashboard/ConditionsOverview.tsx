import { Pencil } from 'lucide-react';
import type { AnnualResult, ProjectData } from '../../types';
import type { Section } from '../editor/DataEditor';
import { formatAmount } from '../../lib/format';
import { educationTemplates } from '../../logic/education';

interface Props {
    data: ProjectData;
    selected: AnnualResult;
    edit: (section: Section) => void;
}

interface Row {
    label: string;
    value: string;
}

interface Card {
    section: Section;
    title: string;
    rows: Row[];
    empty?: string;
    year?: Row; // The simulated amount in the selected year
}

const MAX_ROWS = 6;
const num = (value: number) => value.toLocaleString('ja-JP');
const man = (value: number) => num(value) + '万円';
const ages = (start?: number, end?: number) => (start ?? '') + '〜' + (end ?? '') + '歳';
const sum = (values: number[]) => values.reduce((total, n) => total + n, 0);

function incomeRows({ incomes, people, settings }: ProjectData): Row[] {
    const automatic = settings.policy?.publicPensionAutoCalculationEnabled !== false;
    const rows = incomes.flatMap(row => {
        const person = people.find(p => p.id === row.personId);
        // Registered public pensions are ignored for the couple while automatic calculation is on.
        if (automatic && row.category === 'public_pension' && (person?.relation === 'self' || person?.relation === 'spouse')) return [];
        const peak = row.peakAmount != null && row.peakAge != null;
        const change = peak ? '→' + man(row.peakAmount!) + '（' + row.peakAge + '歳）' : '';
        const growth = !peak && row.annualGrowthRate ? ' 年' + num(row.annualGrowthRate * 100) + '%' : '';
        return [{ label: (person?.name ?? '') + ' ' + row.name, value: man(row.amount) + change + growth + ' ' + ages(row.startAge, row.endAge) }];
    });
    return automatic ? [...rows, { label: '公的年金', value: '自動計算' }] : rows;
}

function housingRows({ housing: h }: ProjectData): Row[] {
    const rent = { label: h.rentOnly ? '賃貸を継続' : '購入前の家賃', value: '月 ' + man(h.rentalCost) };
    if (h.rentOnly) return [rent];
    const rows = h.owned ? [{ label: '持ち家', value: h.loanAmount > 0 ? 'ローン残高 ' + man(h.loanAmount) : 'ローンなし' }] : [
        rent,
        { label: '購入', value: h.purchaseAge + '歳 ' + man(h.price) },
        { label: '頭金 / 借入', value: num(h.downPayment) + ' / ' + man(h.loanAmount) },
    ];
    if (h.loanAmount > 0) rows.push(
        { label: '返済', value: h.loanTerm + '年 ' + (h.interestPeriods.length ? '段階金利' : num(h.interestRate) + '%') },
        { label: '住宅ローン減税', value: h.mortgageTaxCreditEnabled !== false && h.loanTerm >= 10 ? '試算に含む' : '含まない' }
    );
    return [...rows, { label: '維持費', value: '年 ' + man(h.maintenanceCost) }];
}

function educationRows({ people, educationPlans }: ProjectData): Row[] {
    return people.filter(p => p.relation === 'child').map(child => {
        const plan = educationPlans.find(p => p.childId === child.id);
        if (!plan) return { label: child.name, value: '未設定' };
        const template = educationTemplates[plan.templateName ?? 'default'] ?? educationTemplates.default;
        const total = plan.stages?.length ? sum(plan.stages.map(s => s.totalAmount ?? 0))
            : plan.totalAmountOverride ?? sum(template.yearlyCosts.map(c => c.amount));
        return { label: child.name, value: '累計 ' + man(total) };
    });
}

function eventRows({ events, settings }: ProjectData): Row[] {
    const rows = events.map(e => ({
        label: e.name,
        value: (e.category === 'education_fund' || e.category === 'surrender_value' ? '受取 ' : '') + man(e.amount) + ' '
            + (e.type === 'one_time' ? e.startAge + '歳' : ages(e.startAge, e.endAge) + ' ' + (e.interval ?? 1) + '年ごと')
    }));
    return settings.deathAge ? [{ label: 'もしもの試算', value: '本人が' + settings.deathAge + '歳で死亡' }, ...rows] : rows;
}

function assetRows({ assets, contributions, settings }: ProjectData): Row[] {
    const strategy = settings.retirementWithdrawalStrategy;
    const rows = [
        ...assets.map(a => ({ label: a.name, value: man(a.initialAmount) + ' 年利' + num(a.rate) + '%' })),
        ...contributions.map(c => ({ label: c.name,
            value: (c.frequency === 'monthly' ? '月 ' : '年 ') + man(c.amount) + ' ' + ages(c.startAge, c.endAge) }))
    ];
    if (!assets.some(a => a.type === 'investment')) return rows;
    const transfer = strategy?.enabled ? { label: '投資の取り崩し', value: (strategy.startAge ?? 65) + '歳から不足分だけ' }
        : { label: '投資の現金化', value: (settings.assetTransferAges?.investment ?? 65) + '歳で一括' };
    return [transfer, ...rows];
}

function policyRows({ settings }: ProjectData): Row[] {
    const p = settings.policy ?? {};
    const rows = [
        { label: '社会保険', value: p.socialInsuranceModel === 'national' ? '国保・国民年金' : '会社員など' },
        { label: '公的年金', value: p.publicPensionAutoCalculationEnabled !== false
            ? '自動計算 ' + (p.publicPensionClaimAge ?? 65) + '歳から' : '手入力' },
        { label: '退職後などの保険料', value: p.autoNonEmployeeInsuranceEnabled ? '自動計算'
            : '65歳以降 1人 年 ' + man((p.retirementInsuranceAnnualYen ?? 0) / 10000) },
        { label: '生活費 / 物価の上昇', value: '年 ' + num(settings.rates.living) + '% / ' + num(settings.rates.inflation) + '%' }
    ];
    if (p.hometownDonationYen) rows.push({ label: '寄附', value: '年 ' + man(p.hometownDonationYen / 10000) });
    return rows;
}

function overviewCards(data: ProjectData, r: AnnualResult): Card[] {
    const { settings, people, personalFixedCosts: fixed } = data;
    const { expense } = r;
    const yen = (value: number) => formatAmount(value) + '万円';
    const steps = [...data.livingCostSteps].sort((a, b) => a.startAge - b.startAge).map(step => ({
        label: step.startAge + '歳から', value: '月 ' + man(sum(Object.values(step.breakdown).map(n => n ?? 0)))
    }));
    return [
        { section: 'household', title: '家族・期間', rows: [
            { label: '試算期間', value: ages(settings.startAge, settings.endAge) },
            ...people.map(p => ({ label: p.name, value: p.birthYear + '年生まれ' }))
        ] },
        { section: 'income', title: '収入', rows: incomeRows(data), year: { label: '経常収入', value: yen(r.cashflow.recurringIncome) } },
        { section: 'living', title: '生活費', rows: fixed.length ? [{ label: '固定費・保険', value: fixed.length + '件' }, ...steps] : steps,
            empty: '生活費は未設定です', year: { label: '生活費・固定費・保険料', value: yen(expense.living + expense.selfSpecific
                + expense.spouseSpecific + expense.familySpecific + expense.insurance) } },
        { section: 'housing', title: '住まい', rows: housingRows(data),
            year: { label: '住居費・返済', value: yen(expense.housing + expense.repayment) } },
        { section: 'education', title: '教育費', rows: educationRows(data), empty: '子どもの登録はありません',
            year: { label: '教育費', value: yen(expense.education) } },
        { section: 'events', title: 'イベント', rows: eventRows(data), empty: '予定しているイベントはありません',
            year: { label: '予定・臨時支出', value: yen(expense.futurePlan + r.irregularExpense) } },
        { section: 'assets', title: '資産・積立', rows: assetRows(data), year: { label: '年末資産', value: yen(r.assets.total) } },
        { section: 'policy', title: '税・年金', rows: policyRows(data),
            year: { label: '税・社会保険料', value: yen(expense.tax + expense.socialInsurance) } }
    ];
}

export function ConditionsOverview({ data, selected, edit }: Props) {
    return <section aria-label="試算条件の一覧" className="conditions">
        <div className="conditions-heading">
            <h2>試算条件</h2>
            <small>各項目の下段は{selected.age}歳（{selected.year}年）の試算額</small>
        </div>
        <div className="conditions-grid">
            {overviewCards(data, selected).map(({ section, title, rows, empty, year }) => {
                const visible = rows.length > MAX_ROWS ? rows.slice(0, MAX_ROWS - 1) : rows;
                return <div className="condition-card" key={section}>
                    <div className="condition-title">
                        <h3>{title}</h3>
                        <button className="text-action" aria-label={title + 'を編集'} onClick={() => edit(section)}>
                            <Pencil size={13} aria-hidden />編集
                        </button>
                    </div>
                    {visible.length ? <dl>
                        {visible.map((row, i) => <div key={i}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}
                    </dl> : <p className="hint">{empty}</p>}
                    {rows.length > visible.length && <p className="hint">ほか{rows.length - visible.length}件</p>}
                    {year && <dl className="condition-year"><div><dt>{year.label}</dt><dd>{year.value}</dd></div></dl>}
                </div>;
            })}
        </div>
    </section>;
}
