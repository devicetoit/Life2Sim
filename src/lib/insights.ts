import type { AnnualResult, Income, ProjectData } from '../types';
import { isCouple, estimatesPension } from '../logic/coverage';
import { calculateSimulation } from '../logic/engine';
import { monthlyLiving } from '../logic/expenses';
import { pensionClaimAge } from '../logic/settings';
import { patchPolicy, patchSettings, roundToYen } from './planEdits';
import { firstShortage, fixedCosts } from './projection';

const sum = (years: AnnualResult[], get: (r: AnnualResult) => number) => years.reduce((total, r) => total + get(r), 0);
const spending = (r: AnnualResult) => r.expense.total - r.expense.investment + r.cashflow.oneTimeExpense;
const received = (r: AnnualResult) => r.cashflow.recurringIncome + r.cashflow.oneTimeIncome;

// Where the money comes from and goes. opening + in - out equals the closing assets.
export function explain(results: AnnualResult[]) {
    const first = results[0];
    const last = results[results.length - 1];
    const salary = sum(results, r => r.income.self.salary + r.income.spouse.salary);
    const pension = sum(results, r => r.income.self.publicPension + r.income.spouse.publicPension + r.income.survivorPension);
    const returns = sum(results, r => r.cashflow.netReturn);
    const living = sum(results, r => r.expense.living + fixedCosts(r));
    const homes = sum(results, r => r.expense.housing + r.expense.repayment);
    const education = sum(results, r => r.expense.education);
    const taxes = sum(results, r => r.expense.tax + r.expense.socialInsurance);
    const incoming = [
        { label: '開始時の資産', value: first.assets.total - first.cashflow.assetChange },
        { label: '給与', value: salary },
        { label: '公的年金', value: pension },
        { label: 'その他の収入', value: sum(results, received) - salary - pension },
        { label: '運用益（税引後）', value: Math.max(0, returns) }
    ];
    const outgoing = [
        { label: '生活費・固定費', value: living },
        { label: '住まい', value: homes },
        { label: '教育費', value: education },
        { label: '税・社会保険料', value: taxes },
        { label: 'その他の支出', value: sum(results, spending) - living - homes - education - taxes },
        { label: '運用損', value: Math.max(0, -returns) }
    ];
    const peak = results.reduce((max, r) => r.assets.total > max.assets.total ? r : max);
    // The final stretch without any salary.
    let start = results.length;
    while (start > 0 && results[start - 1].income.self.salary + results[start - 1].income.spouse.salary <= 0) start--;
    const later = results.slice(start);
    const retired = later.length ? {
        age: later[0].age,
        income: sum(later, received) / later.length,
        spending: sum(later, spending) / later.length,
        returns: sum(later, r => r.cashflow.netReturn) / later.length
    } : undefined;
    return { incoming: incoming.filter(i => i.value > 0.05), outgoing: outgoing.filter(i => i.value > 0.05), peak, last, retired };
}

export const shortageAge = (results: AnnualResult[]) => firstShortage(results)?.age;

export function reduceLiving(data: ProjectData, monthly: number): ProjectData {
    return {
        ...data, livingCostSteps: data.livingCostSteps.map(step => {
            const total = monthlyLiving(step);
            const ratio = total > 0 ? Math.max(0, total - monthly) / total : 1;
            const breakdown = { ...step.breakdown };
            for (const key of Object.keys(breakdown) as (keyof typeof breakdown)[]) {
                breakdown[key] = roundToYen((breakdown[key] ?? 0) * ratio);
            }
            return { ...step, breakdown };
        })
    };
}

export const WORK_LONGER_YEARS = 3;

function lastSalary(data: ProjectData, relation: 'self' | 'spouse'): Income | undefined {
    const person = data.people.find(p => p.relation === relation);
    const rows = data.incomes.filter(row => row.personId === person?.id && row.category === 'salary' && row.amount > 0);
    const row = rows.sort((a, b) => b.endAge - a.endAge)[0];
    const age = person && data.settings.baseYear - person.birthYear;
    return row && age != null && row.endAge >= age && row.endAge + WORK_LONGER_YEARS <= 75 ? row : undefined;
}

export interface Idea {
    id: string;
    label: string;
    apply: (data: ProjectData) => ProjectData;
}

function candidates(data: ProjectData): Idea[] {
    const { settings, housing, people } = data;
    const ideas: Idea[] = [];
    if (data.livingCostSteps.some(step => monthlyLiving(step) > 1)) {
        ideas.push({ id: 'living', label: '生活費を月1万円減らす', apply: d => reduceLiving(d, 1) });
    }
    for (const relation of ['self', 'spouse'] as const) {
        const row = lastSalary(data, relation);
        if (row) ideas.push({
            id: 'work-' + relation,
            label: (relation === 'self' ? '本人' : '配偶者') + 'が' + (row.endAge + WORK_LONGER_YEARS) + '歳まで働く（' + WORK_LONGER_YEARS + '年延長）',
            apply: d => ({ ...d, incomes: d.incomes.map(i => i.id === row.id ? { ...i, endAge: row.endAge + WORK_LONGER_YEARS } : i) })
        });
    }
    const claimAge = pensionClaimAge(settings);
    const adults = people.filter(isCouple);
    if (estimatesPension(data) && claimAge < 70
        && adults.every(p => settings.baseYear - p.birthYear < claimAge)) {
        ideas.push({
            id: 'pension', label: '年金の受け取りを70歳に遅らせる',
            apply: d => patchPolicy(d, { publicPensionClaimAge: 70 })
        });
    }
    if (housing.rentOnly && housing.rentalCost > 1) {
        ideas.push({
            id: 'rent', label: '家賃を月1万円下げる',
            apply: d => ({ ...d, housing: { ...d.housing, rentalCost: roundToYen(d.housing.rentalCost - 1) } })
        });
    }
    if (!housing.rentOnly && !housing.owned && housing.purchaseAge >= settings.startAge && housing.loanAmount > 500) {
        ideas.push({
            id: 'home', label: '住宅の予算を500万円下げる',
            apply: d => ({ ...d, housing: { ...d.housing, price: d.housing.price - 500, loanAmount: d.housing.loanAmount - 500 } })
        });
    }
    return ideas;
}

// Smallest cut in monthly living costs (steps of 1,000 yen) that keeps funds available throughout.
function* findLivingCut(data: ProjectData) {
    const covers = (tenths: number) => shortageAge(calculateSimulation(reduceLiving(data, tenths / 10))) == null;
    let high = Math.floor(Math.max(0, ...data.livingCostSteps.map(monthlyLiving)) * 10);
    if (!high || !covers(high)) return undefined;
    let low = 0;
    while (high - low > 1) {
        yield;
        const middle = Math.floor((low + high) / 2);
        if (covers(middle)) high = middle;
        else low = middle;
    }
    return high / 10;
}

// Pensions and regular costs entered up to the end of the plan are meant to last for life.
function liveUntil(data: ProjectData, endAge: number): ProjectData {
    const { settings, people } = data;
    const extra = endAge - settings.endAge;
    const lastYear = settings.baseYear + settings.endAge - settings.startAge;
    const extend = <T extends { endAge?: number }>(row: T, personId?: string): T => {
        const person = people.find(p => p.id === personId);
        const age = person ? lastYear - person.birthYear : settings.endAge;
        return row.endAge != null && row.endAge >= age ? { ...row, endAge: Math.max(row.endAge, age + extra) } : row;
    };
    return {
        ...patchSettings(data, { endAge }),
        incomes: data.incomes.map(row => /pension$/.test(row.category) ? extend(row, row.personId) : row),
        personalFixedCosts: data.personalFixedCosts.map(row => extend(row, row.target === 'family' ? undefined : row.personId)),
        events: data.events.map(row => row.type === 'periodic' ? extend(row) : row)
    };
}

// Conditions the user cannot control, each applied to the whole plan.
function* runStressTests(data: ProjectData) {
    const { settings } = data;
    const tests: { id: string; label: string; plan: ProjectData }[] = [];
    const grows = (a: ProjectData['assets'][number]) => a.type !== 'cash' && a.rate > 0
        && (a.initialAmount > 0 || data.contributions.some(c => c.assetId === a.id && c.amount > 0));
    if (data.assets.some(grows)) tests.push({
        id: 'returns', label: '運用の利回りが見込みの半分',
        plan: { ...data, assets: data.assets.map(a => grows(a) ? { ...a, rate: a.rate / 2 } : a) }
    });
    const { rates } = settings;
    tests.push({
        id: 'prices', label: '物価が毎年1%多く上がり、収入は増えない',
        plan: patchSettings(data, { rates: {
            ...rates, inflation: rates.inflation + 1, living: rates.living + 1, fixed: rates.fixed + 1, education: rates.education + 1, other: rates.other + 1
        } })
    });
    if (data.incomes.some(row => row.category === 'salary' && row.amount > 0)) tests.push({
        id: 'salary', label: '給与が見込みより1割少ない',
        plan: { ...data, incomes: data.incomes.map(row => row.category === 'salary'
            ? { ...row, amount: row.amount * 0.9, peakAmount: row.peakAmount == null ? undefined : row.peakAmount * 0.9 } : row) }
    });
    if (settings.endAge < 100) tests.push({ id: 'longevity', label: '100歳まで生きる', plan: liveUntil(data, 100) });
    const risks = [];
    for (const { id, label, plan } of tests) {
        yield;
        const changed = calculateSimulation(plan);
        const last = changed[changed.length - 1];
        risks.push({ id, label, age: last.age, total: last.assets.total, shortage: shortageAge(changed) });
    }
    return risks;
}

// Yields between simulations so that the screen can respond while they run.
export function* findImprovements(data: ProjectData, results: AnnualResult[]) {
    const closing = results[results.length - 1].assets.total;
    const ideas = [];
    for (const idea of candidates(data)) {
        const changed = calculateSimulation(idea.apply(data));
        const gain = changed[changed.length - 1].assets.total - closing;
        if (gain > 0.05) ideas.push({ ...idea, gain, shortage: shortageAge(changed) });
        yield;
    }
    ideas.sort((a, b) => b.gain - a.gain);
    const shortage = shortageAge(results);
    const risks = yield* runStressTests(data);
    return { ideas, risks, shortage, cut: shortage == null ? undefined : yield* findLivingCut(data) };
}

function finish<T>(work: Generator<undefined, T>): T {
    for (;;) {
        const step = work.next();
        if (step.done) return step.value;
    }
}

export const livingCutNeeded = (data: ProjectData) => finish(findLivingCut(data));
export const stressTests = (data: ProjectData) => finish(runStressTests(data));
export const improvements = (data: ProjectData, results: AnnualResult[]) => finish(findImprovements(data, results));

export type Improvements = ReturnType<typeof improvements>;
