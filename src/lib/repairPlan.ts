import type { ProjectData } from '../types';
import { roundToYen } from './planEdits';

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);
const lists = ['people', 'incomes', 'contributions', 'assets', 'personalFixedCosts', 'events', 'livingCostSteps', 'educationPlans'];
const isAge = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 130;

// Earlier versions let related fields disagree and left rows behind when a person or an account was deleted.
// Settles only what those versions accepted. Everything else is left for the schema to reject.
export function repairPlan(input: unknown): { plan: unknown; notes: string[] } {
    const notes: string[] = [];
    if (!isRecord(input) || !isRecord(input.settings) || !isRecord(input.housing)
        || !lists.every(key => Array.isArray(input[key]) && (input[key] as unknown[]).every(isRecord))) return { plan: input, notes };
    const plan = structuredClone(input) as unknown as ProjectData;
    const { settings, housing, people } = plan;

    // Rows that never applied, or whose person or account is gone.
    function keep<T extends { name: string }>(rows: T[], valid: (row: T) => boolean, reason: string) {
        const removed = rows.filter(row => !valid(row));
        if (removed.length) notes.push(reason + '「' + removed.map(row => row.name).join('」「') + '」を外しました');
        return rows.filter(valid);
    }
    const inOrder = (row: { startAge?: number; endAge?: number }) => !((row.startAge ?? 0) > (row.endAge ?? 130));
    // Zero used to mean no end.
    const openEnded = (row: { startAge?: number; endAge?: number }) => {
        if (row.endAge === 0 && (row.startAge ?? 0) > 0) delete row.endAge;
    };

    const self = people.find(p => p.relation === 'self');
    if (self && Number.isInteger(self.birthYear) && isAge(settings.startAge) && settings.baseYear !== self.birthYear + settings.startAge) {
        const age = settings.baseYear - self.birthYear;
        if (isAge(age) && age <= settings.endAge) {
            settings.startAge = age;
            notes.push('開始年（' + settings.baseYear + '年）に合わせて開始年齢を' + age + '歳にしました');
        } else {
            settings.baseYear = self.birthYear + settings.startAge;
            notes.push('開始年齢（' + settings.startAge + '歳）に合わせて開始年を' + settings.baseYear + '年にしました');
        }
    }
    if (isAge(settings.deathAge) && settings.deathAge > settings.endAge) {
        settings.deathAge = 0;
        notes.push('試算期間より後の死亡年齢を外しました');
    }
    const { policy } = settings;
    if (isRecord(policy)) {
        // The calculation already limited both of these in the same way.
        const { nisaLifetimeUsedManYen: used, nisaLifetimeLimitManYen: limit = 1800, nationalPensionStartAge: from, nationalPensionEndAge: to } = policy;
        if (used != null && used > limit) policy.nisaLifetimeUsedManYen = limit;
        if (from != null && to != null && from > to) policy.nationalPensionEndAge = from;
    }

    const { price, downPayment, loanAmount } = housing;
    // The calculation has always used the deposit and the loan, never the price.
    if (!housing.rentOnly && [price, downPayment, loanAmount].every(n => Number.isFinite(n) && n >= 0)
        && Math.abs(price - downPayment - loanAmount) > 0.00001) {
        housing.price = roundToYen(downPayment + loanAmount);
        notes.push('頭金と借入額の合計に合わせて購入価格を' + housing.price + '万円にしました');
    }
    if (Array.isArray(housing.interestPeriods)) housing.interestPeriods = housing.interestPeriods.filter(row => row?.years !== 0);

    const hasPerson = (id?: string) => people.some(p => p.id === id);
    plan.incomes = keep(plan.incomes, row => hasPerson(row.personId), '対象者のいない収入');
    plan.incomes = keep(plan.incomes, inOrder, '開始と終了の年齢が逆の収入');
    const peaks = plan.incomes.filter(row => (row.peakAge == null) !== (row.peakAmount == null));
    for (const row of peaks) {
        delete row.peakAge;
        delete row.peakAmount;
    }
    if (peaks.length) notes.push('片方だけのピーク設定（' + peaks.map(row => row.name).join('、') + '）を外しました');

    plan.contributions = keep(plan.contributions, row => plan.assets.some(a => a.id === row.assetId), '対象資産のない積立');
    plan.contributions = keep(plan.contributions, inOrder, '開始と終了の年齢が逆の積立');
    for (const row of plan.contributions) {
        if (row.targetAssetIdAfterEnd && !plan.assets.some(a => a.id === row.targetAssetIdAfterEnd)) delete row.targetAssetIdAfterEnd;
    }

    plan.personalFixedCosts.forEach(openEnded);
    plan.personalFixedCosts = keep(plan.personalFixedCosts, row => row.target === 'family' || hasPerson(row.personId), '対象者のいない固定費');
    plan.personalFixedCosts = keep(plan.personalFixedCosts, inOrder, '開始と終了の年齢が逆の固定費');

    for (const row of plan.events) {
        if (row.interval != null && row.interval < 1) row.interval = 1;
        openEnded(row);
    }
    plan.events = keep(plan.events, row => row.type !== 'periodic' || inOrder(row), '開始と終了の年齢が逆のイベント');

    // Of two living costs from the same age, the later row applied.
    const steps = plan.livingCostSteps.filter((step, i, all) => !all.slice(i + 1).some(other => other.startAge === step.startAge));
    if (steps.length < plan.livingCostSteps.length) notes.push('開始年齢が重なる生活費は、後の行を残しました');
    plan.livingCostSteps = steps;

    plan.educationPlans = plan.educationPlans.filter(row => hasPerson(row.childId));
    for (const { stages } of plan.educationPlans) {
        if (!Array.isArray(stages)) continue;
        for (const stage of stages) if (isRecord(stage) && !inOrder(stage)) stage.endAge = stage.startAge;
    }
    return { plan, notes };
}

// Follows the message that a plan has been loaded.
export const describeRepairs = (notes: string[]) =>
    notes.length ? ' 食い違いのある項目を補いました。' + notes.join('。') + '。内容を確認してください。' : '';
