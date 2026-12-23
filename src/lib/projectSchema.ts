import * as z from 'zod/mini';
import type { ProjectData } from '../types';
import socialInsurance from '../rules/social_insurance.json';

const number = (min: number, max: number) => z.number().check(z.minimum(min), z.maximum(max));
const whole = (min: number, max: number) => z.number().check(z.int(), z.minimum(min), z.maximum(max));
const list = <T extends z.ZodMiniType>(row: T, max: number, min = 0) => z.array(row).check(z.minLength(min), z.maxLength(max));

const id = z.string().check(z.minLength(1), z.maxLength(100));
const name = z.string().check(z.maxLength(200));
const age = whole(0, 130);
const birthYear = whole(1800, 2300);
const amount = number(0, 1e8);
const yen = number(0, 1e12);
const rate = number(-100, 100);
const interest = rate.check(z.minimum(0));
const ratio = number(0, 1);
const rateCategory = z.enum(['inflation', 'living', 'living_second', 'fixed', 'education', 'other', 'none']);
const policy = z.partial(z.object({
    enabled: z.boolean(),
    healthInsuranceRegion: z.string().check(z.refine(s => Object.keys(socialInsurance.health_insurance.rates_by_region).includes(s))),
    employmentInsuranceBusinessType: z.enum(['general', 'agriculture_forestry_fisheries_sake', 'construction']),
    residentTaxPerCapitaYen: yen, residentTaxPerCapitaExtraYen: yen, investmentTaxRate: ratio,
    nisaLifetimeLimitManYen: amount, nisaLifetimeUsedManYen: amount, salaryBonusRatio: ratio.check(z.maximum(0.9)),
    bonusPaymentsPerYear: whole(1, 12), socialInsuranceModel: z.enum(['employee', 'national']),
    nationalHealthInsuranceHouseholdBaseYen: yen, nationalHealthInsurancePerMemberYen: yen,
    nationalHealthInsuranceAnnualYen: yen, nationalPensionMonthlyYen: yen, nationalPensionStartAge: age,
    nationalPensionEndAge: age, autoSpouseDeductionEnabled: z.boolean(), autoDependentDeductionEnabled: z.boolean(),
    retirementYearsOfService: age.check(z.minimum(1)), dcPastYears: age, deductionSpouseYen: yen, deductionMedicalYen: yen, deductionOtherYen: yen,
    lifeInsuranceGeneralPremiumYen: yen, lifeInsuranceMedicalPremiumYen: yen, lifeInsurancePensionPremiumYen: yen,
    earthquakeInsurancePremiumYen: yen, hometownDonationYen: yen, publicPensionAutoCalculationEnabled: z.boolean(),
    publicPensionClaimAge: age.check(z.minimum(60), z.maximum(75)), otherPensionMonthlyYen: yen, retirementInsuranceAnnualYen: yen,
    autoNonEmployeeInsuranceEnabled: z.boolean(),
    idecoCategory: z.enum(['self_employed', 'company_employee_no_corporate_pension',
        'company_employee_with_corporate_pension', 'public_servant', 'dependent_spouse'])
}));

const settings = z.object({
    startAge: age, endAge: age, baseYear: birthYear, deathAge: z.optional(age), policy: z.optional(policy),
    rates: z.object({ inflation: rate, living: rate, living_second: z._default(rate, 0), fixed: rate,
        education: rate, other: rate, none: z._default(z.literal(0), 0) }),
    deathSettings: z.optional(z.object({
        livingCostFactor: number(0, 5), independentChildFactor: number(0, 5),
        independentAge: age, funeralCost: amount, emergencyFund: amount, recoveryFund: amount
    })),
    assetTransferAges: z.optional(z.partial(z.object({ investment: age, dc: age }))),
    glipCompatibility: z.optional(z.object({ includeTransfersInIncomeTotal: z.optional(z.boolean()) })),
    retirementWithdrawalStrategy: z.optional(z.partial(z.object({ enabled: z.boolean(), startAge: age })))
});

const housing = z.object({
    purchaseAge: age, rentOnly: z.optional(z.boolean()), owned: z.optional(z.boolean()), cancelLoanOnDeath: z.optional(z.boolean()),
    price: amount, downPayment: amount, loanAmount: amount, loanTerm: age.check(z.maximum(100)),
    interestRate: interest, interestPeriods: z._default(list(z.object({ years: age.check(z.minimum(1)), rate: interest }), 100), []),
    prepayments: z._default(list(z.object({ id, age, amount }), 200), []),
    danshinRate: z._default(interest, 0), danshinType: z._default(name, '一般'),
    allDiseaseRate: z._default(interest, 0), allDiseaseType: z._default(name, 'なし'),
    maintenanceCost: amount, rentalCost: amount, mortgageTaxCreditEnabled: z.optional(z.boolean()),
    mortgageTaxCreditHousingCategory: z.optional(z.enum(['certified', 'zeh', 'energy_saving', 'other'])),
    mortgageTaxCreditRate: z.optional(interest), mortgageTaxCreditYears: z.optional(age),
    mortgageTaxCreditMaxLoanBalance: z.optional(amount), mortgageTaxCreditResidentTaxCapYen: z.optional(yen)
});

const schema = z.object({
    settings, housing,
    people: list(z.object({
        id, name, birthYear, sex: z.enum(['male', 'female']), relation: z.enum(['self', 'spouse', 'child', 'other']),
        supportedUntilAge: z.optional(age), pastCoverageMonths: z.optional(whole(0, 480)),
        pastEmployeePension: z.optional(amount)
    }), 50, 1),
    incomes: list(z.object({
        id, name, amount, personId: id, startAge: age, endAge: age, taxRate: z.optional(z.number()),
        category: z.enum(['salary', 'public_pension', 'private_pension', 'individual_pension', 'retirement', 'child_allowance', 'other']),
        annualGrowthRate: z.optional(number(-1, 1)), annualDecayRate: z.optional(ratio),
        peakAge: z.optional(age), peakAmount: z.optional(amount)
    }), 300),
    assets: list(z.object({
        id, name, type: z.enum(['cash', 'investment', 'dc']), term: z.enum(['short', 'medium', 'long']),
        initialAmount: amount, rate
    }), 100, 1),
    contributions: list(z.object({
        id, name, amount, assetId: id, account: z.optional(z.enum(['standard', 'nisa', 'ideco'])),
        frequency: z._default(z.enum(['monthly', 'yearly']), 'yearly'), startAge: age, endAge: age,
        targetAssetIdAfterEnd: z.optional(id)
    }), 300),
    livingCostSteps: list(z.object({
        id, startAge: age,
        breakdown: z.object({ food: amount, communication: amount, dailyGoods: amount, utilities: amount,
            housing: z.optional(amount), hobby: amount, other: amount })
    }), 131),
    events: list(z.object({
        id, name, amount, startAge: age, endAge: z.optional(age), interval: z.optional(age.check(z.minimum(1))),
        category: z.enum(['future_plan', 'irregular', 'education_fund', 'surrender_value', 'other']),
        type: z.enum(['one_time', 'periodic']), rateCategory
    }), 500),
    personalFixedCosts: list(z.object({
        id, name, amount, kind: z.optional(z.enum(['fixed', 'insurance'])), personId: z.optional(id), target: z._default(z.enum(['person', 'family']), 'person'),
        startAge: z.optional(age), endAge: z.optional(age)
    }), 300),
    educationPlans: list(z.object({
        childId: id, templateName: z.optional(name), totalAmountOverride: z.optional(amount),
        stages: z.optional(list(z.object({
            id, name, category: z.optional(name), startAge: age, endAge: age, totalAmount: z.optional(amount)
        }), 100))
    }), 50)
});

const labels: Record<string, string> = {
    people: '家族構成', settings: '基本設定・制度', housing: '住まい', contributions: '積立',
    livingCostSteps: '生活費', events: 'イベント', assets: '資産', educationPlans: '教育費',
    incomes: '収入', personalFixedCosts: '固定費', startAge: '開始年齢', endAge: '終了年齢', birthYear: '生年',
    baseYear: '開始年', amount: '金額', loanTerm: '返済期間', rate: '利率', policy: '制度',
    publicPensionClaimAge: '年金受給開始年齢', pastCoverageMonths: '加入月数', interval: '間隔',
    rates: '年間変化率', loanAmount: '借入金額', price: '購入価格', downPayment: '頭金',
    interestPeriods: '段階金利', years: '年数', rentalCost: '家賃', maintenanceCost: '年間維持費',
    prepayments: '繰上返済', initialAmount: '現在の金額', assetTransferAges: '資産移管年齢',
    stages: '教育区分', totalAmount: '累計額', breakdown: '内訳', peakAge: 'ピーク年齢',
    peakAmount: 'ピーク金額', pastEmployeePension: '過去の厚生年金', supportedUntilAge: '扶養終了年齢',
    investmentTaxRate: '運用益課税率', salaryBonusRatio: '賞与比率', retirementYearsOfService: '退職時の勤続年数',
    bonusPaymentsPerYear: '賞与回数', annualGrowthRate: '年成長率', annualDecayRate: '減衰率'
};

type Parsed = z.infer<typeof schema>;

function describe(issue: z.core.$ZodIssue, input: unknown) {
    const path = issue.path.map(key => typeof key === 'number' ? (key + 1) + '件目' : labels[String(key)] ?? String(key)).join(' / ');
    if (path === '基本設定・制度 / 開始年齢') {
        // The start age also follows from the birth year and the start year.
        const value = (input as { settings: { startAge: unknown } }).settings.startAge;
        return '開始年齢が' + value + '歳になっています。生年・開始年・開始年齢を確認してください。';
    }
    const percentage = ['annualGrowthRate', 'annualDecayRate', 'salaryBonusRatio', 'investmentTaxRate',
        'livingCostFactor', 'independentChildFactor'].includes(String(issue.path.at(-1)));
    const bound = (value: number | bigint) => percentage ? Number(value) * 100 + '%' : String(value);
    const help = issue.code === 'too_small' ? bound(issue.minimum) + '以上で入力してください。'
        : issue.code === 'too_big' ? bound(issue.maximum) + '以下で入力してください。'
        : issue.code === 'invalid_type' && issue.expected === 'integer' ? '整数で入力してください。'
        : '必須項目・形式・数値の範囲を確認してください。';
    return (path || '設定ファイル') + '：' + help;
}

// Conditions between fields, in the order in which they are reported.
function conflicts(d: Parsed) {
    const found: string[] = [];
    const unique = (items: string[], field: string) => {
        if (new Set(items).size !== items.length) found.push(field + 'が重複しています。');
    };
    for (const field of ['people', 'assets', 'incomes', 'events', 'contributions', 'personalFixedCosts', 'livingCostSteps'] as const) {
        unique(d[field].map(item => item.id), labels[field] + 'のID');
    }
    unique(d.educationPlans.map(plan => plan.childId), '教育費の対象者');
    unique(d.livingCostSteps.map(step => String(step.startAge)), '生活費の開始年齢');
    unique(d.housing.prepayments.map(row => row.id), '繰上返済のID');
    for (const plan of d.educationPlans) unique((plan.stages ?? []).map(s => s.id), '教育区分のID');

    const self = d.people.filter(p => p.relation === 'self');
    if (self.length !== 1) found.push('家族構成で本人を1人指定してください。');
    if (d.people.filter(p => p.relation === 'spouse').length > 1) found.push('配偶者は1人だけ指定できます。');
    const { startAge, endAge, baseYear, policy, deathAge } = d.settings;
    if (endAge < startAge) found.push('基本設定の終了年齢は開始年齢以降にしてください。');
    if (self.length && baseYear !== self[0].birthYear + startAge) found.push('本人の生年と開始年齢の合計を開始年に合わせてください。');
    if (deathAge && (deathAge < startAge || deathAge > endAge)) found.push('もしもの年齢を試算期間内に設定してください。');
    if ((policy?.nationalPensionStartAge ?? 20) > (policy?.nationalPensionEndAge ?? 59)) found.push('国民年金の加入期間を確認してください。');
    if ((policy?.nisaLifetimeUsedManYen ?? 0) > (policy?.nisaLifetimeLimitManYen ?? 1800)) found.push('NISA既使用枠が生涯枠を超えています。');
    if (!d.assets.some(a => a.type === 'cash')) found.push('現金口座を1件以上残してください。');
    if (d.contributions.some(row => !d.assets.some(a => a.id === row.assetId))) found.push('積立の対象資産がありません。');
    if (d.contributions.some(row => row.targetAssetIdAfterEnd && !d.assets.some(a => a.id === row.targetAssetIdAfterEnd))) {
        found.push('積立終了後の移動先資産がありません。');
    }
    const people = new Set(d.people.map(person => person.id));
    if (d.incomes.some(row => !people.has(row.personId)) ||
        d.personalFixedCosts.some(row => row.target === 'person' && !people.has(row.personId ?? ''))) {
        found.push('収入・固定費の対象者が家族構成にありません。');
    }
    if (d.educationPlans.some(plan => !d.people.some(p => p.id === plan.childId && p.relation === 'child'))) {
        found.push('教育費の対象者を家族構成の「子」に指定してください。');
    }
    function checkDates(items: { startAge?: number; endAge?: number }[], label: string) {
        const index = items.findIndex(item => (item.startAge ?? 0) > (item.endAge ?? 130));
        if (index >= 0) found.push(label + 'の' + (index + 1) + '件目の終了年齢は開始年齢以降にしてください。');
    }
    checkDates(d.incomes, '収入');
    checkDates(d.personalFixedCosts, '生活費・固定費');
    checkDates(d.contributions, '資産・積立');
    checkDates(d.events.map(row => row.type === 'periodic' ? row : {}), 'イベント');
    d.educationPlans.forEach(plan => {
        const person = d.people.find(p => p.id === plan.childId);
        checkDates(plan.stages ?? [], '教育費（' + person?.name + '）');
    });
    const peak = d.incomes.findIndex(row => (row.peakAge == null) !== (row.peakAmount == null));
    if (peak >= 0) found.push('収入の' + (peak + 1) + '件目でピーク年齢とピーク金額を両方入力するか、両方空欄にしてください。');
    const h = d.housing;
    if (!h.rentOnly && Math.abs(h.price - h.downPayment - h.loanAmount) > 0.00001) {
        found.push('住宅の購入価格と、頭金・借入額の合計を合わせてください。');
    }
    if (!h.rentOnly && h.loanAmount > 0 && h.loanTerm === 0) found.push('ローン返済期間は1年以上にしてください。');
    return found;
}

export function parseProject(input: unknown) {
    const parsed = schema.safeParse(input);
    if (!parsed.success) throw new Error(describe(parsed.error.issues[0], input));
    const [conflict] = conflicts(parsed.data);
    if (conflict) throw new Error(conflict);
    return parsed.data;
}

// Every problem of a plan being edited, worded as parseProject reports the first one.
export function listProblems(data: ProjectData) {
    const parsed = schema.safeParse(data);
    return [...(parsed.error?.issues ?? []).map(issue => describe(issue, data)), ...conflicts(data as Parsed)];
}
