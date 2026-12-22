import { z } from 'zod';
import socialInsurance from '../rules/social_insurance.json';

const id = z.string().min(1).max(100);
const name = z.string().max(200);
const age = z.number().int().min(0).max(130);
const birthYear = z.number().int().min(1800).max(2300);
const amount = z.number().finite().min(0).max(1e8);
const yen = z.number().finite().min(0).max(1e12);
const rate = z.number().finite().min(-100).max(100);
const interest = rate.min(0);
const ratio = z.number().finite().min(0).max(1);
const rateCategory = z.enum(['inflation', 'living', 'living_second', 'fixed', 'education', 'other', 'none']);
const policy = z.object({
    enabled: z.boolean(),
    healthInsuranceRegion: z.string().refine(s => Object.keys(socialInsurance.health_insurance.rates_by_region).includes(s)),
    employmentInsuranceBusinessType: z.enum(['general', 'agriculture_forestry_fisheries_sake', 'construction']),
    residentTaxPerCapitaYen: yen, residentTaxPerCapitaExtraYen: yen, investmentTaxRate: ratio,
    nisaLifetimeLimitManYen: amount, nisaLifetimeUsedManYen: amount, salaryBonusRatio: ratio.max(0.9),
    bonusPaymentsPerYear: z.number().int().min(1).max(12), socialInsuranceModel: z.enum(['employee', 'national']),
    nationalHealthInsuranceHouseholdBaseYen: yen, nationalHealthInsurancePerMemberYen: yen,
    nationalHealthInsuranceAnnualYen: yen, nationalPensionMonthlyYen: yen, nationalPensionStartAge: age,
    nationalPensionEndAge: age, autoSpouseDeductionEnabled: z.boolean(), autoDependentDeductionEnabled: z.boolean(),
    retirementYearsOfService: age.min(1), dcPastYears: age, deductionSpouseYen: yen, deductionMedicalYen: yen, deductionOtherYen: yen,
    lifeInsuranceGeneralPremiumYen: yen, lifeInsuranceMedicalPremiumYen: yen, lifeInsurancePensionPremiumYen: yen,
    earthquakeInsurancePremiumYen: yen, hometownDonationYen: yen, publicPensionAutoCalculationEnabled: z.boolean(),
    publicPensionClaimAge: age.min(60).max(75), otherPensionMonthlyYen: yen, retirementInsuranceAnnualYen: yen,
    autoNonEmployeeInsuranceEnabled: z.boolean(),
    idecoCategory: z.enum(['self_employed', 'company_employee_no_corporate_pension',
        'company_employee_with_corporate_pension', 'public_servant', 'dependent_spouse'])
}).partial();

const settings = z.object({
    startAge: age, endAge: age, baseYear: birthYear, deathAge: age.optional(), policy: policy.optional(),
    rates: z.object({ inflation: rate, living: rate, living_second: rate.default(0), fixed: rate,
        education: rate, other: rate, none: z.literal(0).default(0) }),
    deathSettings: z.object({
        livingCostFactor: z.number().min(0).max(5), independentChildFactor: z.number().min(0).max(5),
        independentAge: age, funeralCost: amount, emergencyFund: amount, recoveryFund: amount
    }).optional(),
    assetTransferAges: z.object({ investment: age, dc: age }).partial().optional(),
    glipCompatibility: z.object({ includeTransfersInIncomeTotal: z.boolean().optional() }).optional(),
    retirementWithdrawalStrategy: z.object({ enabled: z.boolean(), startAge: age }).partial().optional()
});

const housing = z.object({
    purchaseAge: age, rentOnly: z.boolean().optional(), owned: z.boolean().optional(), cancelLoanOnDeath: z.boolean().optional(),
    price: amount, downPayment: amount, loanAmount: amount, loanTerm: age.max(100),
    interestRate: interest, interestPeriods: z.array(z.object({ years: age.min(1), rate: interest })).max(100).default([]),
    prepayments: z.array(z.object({ id, age, amount })).max(200).default([]),
    danshinRate: interest.default(0), danshinType: name.default('一般'),
    allDiseaseRate: interest.default(0), allDiseaseType: name.default('なし'),
    maintenanceCost: amount, rentalCost: amount, mortgageTaxCreditEnabled: z.boolean().optional(),
    mortgageTaxCreditHousingCategory: z.enum(['certified', 'zeh', 'energy_saving', 'other']).optional(),
    mortgageTaxCreditRate: interest.optional(), mortgageTaxCreditYears: age.optional(),
    mortgageTaxCreditMaxLoanBalance: amount.optional(), mortgageTaxCreditResidentTaxCapYen: yen.optional()
});

const schema = z.object({
    settings, housing,
    people: z.array(z.object({
        id, name, birthYear, sex: z.enum(['male', 'female']), relation: z.enum(['self', 'spouse', 'child', 'other']),
        supportedUntilAge: age.optional(), pastCoverageMonths: z.number().int().min(0).max(480).optional(),
        pastEmployeePension: amount.optional()
    })).min(1).max(50),
    incomes: z.array(z.object({
        id, name, amount, personId: id, startAge: age, endAge: age, taxRate: z.number().finite().optional(),
        category: z.enum(['salary', 'public_pension', 'private_pension', 'individual_pension', 'retirement', 'child_allowance', 'other']),
        annualGrowthRate: z.number().min(-1).max(1).optional(), annualDecayRate: ratio.optional(),
        peakAge: age.optional(), peakAmount: amount.optional()
    })).max(300),
    assets: z.array(z.object({
        id, name, type: z.enum(['cash', 'investment', 'dc']), term: z.enum(['short', 'medium', 'long']),
        initialAmount: amount, rate
    })).min(1).max(100),
    contributions: z.array(z.object({
        id, name, amount, assetId: id, account: z.enum(['standard', 'nisa', 'ideco']).optional(),
        frequency: z.enum(['monthly', 'yearly']).default('yearly'), startAge: age, endAge: age,
        targetAssetIdAfterEnd: id.optional()
    })).max(300),
    livingCostSteps: z.array(z.object({
        id, startAge: age,
        breakdown: z.object({ food: amount, communication: amount, dailyGoods: amount, utilities: amount,
            housing: amount.optional(), hobby: amount, other: amount })
    })).max(131),
    events: z.array(z.object({
        id, name, amount, startAge: age, endAge: age.optional(), interval: age.min(1).optional(),
        category: z.enum(['future_plan', 'irregular', 'education_fund', 'surrender_value', 'other']),
        type: z.enum(['one_time', 'periodic']), rateCategory
    })).max(500),
    personalFixedCosts: z.array(z.object({
        id, name, amount, kind: z.enum(['fixed', 'insurance']).optional(), personId: id.optional(), target: z.enum(['person', 'family']).default('person'),
        startAge: age.optional(), endAge: age.optional()
    })).max(300),
    educationPlans: z.array(z.object({
        childId: id, templateName: name.optional(), totalAmountOverride: amount.optional(),
        stages: z.array(z.object({
            id, name, category: name.optional(), startAge: age, endAge: age, totalAmount: amount.optional()
        })).max(100).optional()
    })).max(50)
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

function unique(items: string[], field: string) {
    if (new Set(items).size !== items.length) throw new Error(field + 'が重複しています。');
}

export function parseProject(input: unknown) {
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const path = issue.path.map(key => typeof key === 'number' ? (key + 1) + '件目' : labels[String(key)] ?? String(key)).join(' / ');
        const percentage = ['annualGrowthRate', 'annualDecayRate', 'salaryBonusRatio', 'investmentTaxRate',
            'livingCostFactor', 'independentChildFactor'].includes(String(issue.path.at(-1)));
        const bound = (value: number | bigint) => percentage ? Number(value) * 100 + '%' : String(value);
        const help = issue.code === 'too_small' ? bound(issue.minimum) + '以上で入力してください。'
            : issue.code === 'too_big' ? bound(issue.maximum) + '以下で入力してください。'
            : issue.code === 'invalid_type' && issue.expected === 'integer' ? '整数で入力してください。'
            : '必須項目・形式・数値の範囲を確認してください。';
        throw new Error((path || '設定ファイル') + '：' + help);
    }
    const d = parsed.data;
    for (const field of ['people', 'assets', 'incomes', 'events', 'contributions', 'personalFixedCosts', 'livingCostSteps'] as const) {
        unique(d[field].map(item => item.id), labels[field] + 'のID');
    }
    unique(d.educationPlans.map(plan => plan.childId), '教育費の対象者');
    unique(d.livingCostSteps.map(step => String(step.startAge)), '生活費の開始年齢');
    unique(d.housing.prepayments.map(row => row.id), '繰上返済のID');
    for (const plan of d.educationPlans) unique((plan.stages ?? []).map(s => s.id), '教育区分のID');

    const self = d.people.filter(p => p.relation === 'self');
    if (self.length !== 1) throw new Error('家族構成で本人を1人指定してください。');
    if (d.people.filter(p => p.relation === 'spouse').length > 1) throw new Error('配偶者は1人だけ指定できます。');
    const { startAge, endAge, baseYear, policy, deathAge } = d.settings;
    if (endAge < startAge) throw new Error('基本設定の終了年齢は開始年齢以降にしてください。');
    if (baseYear !== self[0].birthYear + startAge) throw new Error('本人の生年と開始年齢の合計を開始年に合わせてください。');
    if (deathAge && (deathAge < startAge || deathAge > endAge)) throw new Error('もしもの年齢を試算期間内に設定してください。');
    if ((policy?.nationalPensionStartAge ?? 20) > (policy?.nationalPensionEndAge ?? 59)) throw new Error('国民年金の加入期間を確認してください。');
    if ((policy?.nisaLifetimeUsedManYen ?? 0) > (policy?.nisaLifetimeLimitManYen ?? 1800)) throw new Error('NISA既使用枠が生涯枠を超えています。');
    if (!d.assets.some(a => a.type === 'cash')) throw new Error('現金口座を1件以上残してください。');
    if (d.contributions.some(row => !d.assets.some(a => a.id === row.assetId))) throw new Error('積立の対象資産がありません。');
    if (d.contributions.some(row => row.targetAssetIdAfterEnd && !d.assets.some(a => a.id === row.targetAssetIdAfterEnd))) {
        throw new Error('積立終了後の移動先資産がありません。');
    }
    const people = new Set(d.people.map(person => person.id));
    if (d.incomes.some(row => !people.has(row.personId)) ||
        d.personalFixedCosts.some(row => row.target === 'person' && !people.has(row.personId ?? ''))) {
        throw new Error('収入・固定費の対象者が家族構成にありません。');
    }
    if (d.educationPlans.some(plan => !d.people.some(p => p.id === plan.childId && p.relation === 'child'))) {
        throw new Error('教育費の対象者を家族構成の「子」に指定してください。');
    }
    function checkDates(items: { startAge?: number; endAge?: number }[], label: string) {
        const index = items.findIndex(item => (item.startAge ?? 0) > (item.endAge ?? 130));
        if (index >= 0) throw new Error(label + 'の' + (index + 1) + '件目の終了年齢は開始年齢以降にしてください。');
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
    if (peak >= 0) throw new Error('収入の' + (peak + 1) + '件目でピーク年齢とピーク金額を両方入力するか、両方空欄にしてください。');
    const h = d.housing;
    if (!h.rentOnly && Math.abs(h.price - h.downPayment - h.loanAmount) > 0.00001) {
        throw new Error('住宅の購入価格と、頭金・借入額の合計を合わせてください。');
    }
    if (!h.rentOnly && h.loanAmount > 0 && h.loanTerm === 0) throw new Error('ローン返済期間は1年以上にしてください。');
    return d;
}
