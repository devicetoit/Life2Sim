import { ProjectData, AnnualResult, RateCategory, Person, EducationTemplate, EducationPlan, EducationStage } from '../types';
import {
    estimateAnnualTaxAndSocialInsurance,
    getAdjustedBasicPensionAnnualManYen,
    estimateBasicPensionAnnualManYen,
    estimateEmployeePensionAnnualManYen,
    capContributionByPolicyRules,
    estimateIncomeAmountManYen,
    PolicyContext
} from '../rules/policyRules';
import investmentRules from '../rules/investment.json';

// Utility to calculate compound rate
const getRate = (rates: Record<RateCategory, number>, category: RateCategory): number => {
    return (rates[category] || 0) / 100;
};

const applyAnnualRate = (baseAmount: number, annualRate: number, yearIndex: number): number => {
    if (baseAmount === 0 || annualRate === 0 || yearIndex <= 0) return baseAmount;
    return baseAmount * Math.pow(1 + annualRate, yearIndex);
};

// Calculate PMT for housing loan (Monthly) -> Return Monthly Pmt
const calculateMonthlyPayment = (principal: number, annualRatePercent: number, remainingYears: number): number => {
    if (principal <= 0 || remainingYears <= 0) return 0;
    if (annualRatePercent === 0) return principal / (remainingYears * 12);

    const monthlyRate = annualRatePercent / 100 / 12;
    const numPayments = remainingYears * 12;
    const monthlyPayment = (principal * monthlyRate * Math.pow(1 + monthlyRate, numPayments)) / (Math.pow(1 + monthlyRate, numPayments) - 1);

    return monthlyPayment;
};

// Create a map of Education Costs by Year (based on Child's age)
const calculateEducationCosts = (
    plans: EducationPlan[],
    templates: Record<string, EducationTemplate>,
    children: Person[]
): Record<number, number> => {
    const costsByYear: Record<number, number> = {};

    plans.forEach(plan => {
        const child = children.find(p => p.id === plan.childId);
        if (!child) return;

        if (plan.stages && plan.stages.length > 0) {
            plan.stages.forEach((stage: EducationStage) => {
                const startAge = Math.floor(stage.startAge);
                const endAge = Math.max(startAge, Math.floor(stage.endAge));
                const yearCount = Math.max(1, endAge - startAge + 1);
                const annualAmount = (stage.totalAmount || 0) / yearCount;
                for (let targetAge = startAge; targetAge <= endAge; targetAge += 1) {
                    const targetYear = child.birthYear + targetAge;
                    costsByYear[targetYear] = (costsByYear[targetYear] || 0) + annualAmount;
                }
            });
            return;
        }

        const templateName = plan.templateName || 'default';
        const template = templates[templateName];
        if (!template) return;

        // Calculate scaling factor
        let scale = 1.0;
        if (plan.totalAmountOverride !== undefined) {
            const templateTotal = template.yearlyCosts.reduce((sum: number, item: { amount: number }) => sum + item.amount, 0);
            if (templateTotal > 0) {
                scale = plan.totalAmountOverride / templateTotal;
            }
        }

        template.yearlyCosts.forEach((item: { age: number, amount: number }) => {
            const age = item.age;
            // Child's age = currentYear - birthYear
            // Year when child is `age` => birthYear + age
            const targetYear = child.birthYear + age;

            const cost = item.amount * scale;
            costsByYear[targetYear] = (costsByYear[targetYear] || 0) + cost;
        });
    });

    return costsByYear;
};

// 児童手当の計算 (2025年〜の新ルール)
const calculateChildAllowance = (year: number, children: Person[]): number => {
    const activeChildren = children
        .map(c => ({ age: year - c.birthYear }))
        .filter(c => c.age >= 0 && c.age <= 18)
        .sort((a, b) => b.age - a.age); // 年上の子から順にカウント

    if (activeChildren.length === 0) return 0;

    let totalYearly = 0;
    activeChildren.forEach((child, index) => {
        const age = child.age;
        const ordinal = index + 1; // 第何子か
        let monthly = 0;

        if (age <= 2) {
            monthly = 15000;
        } else if (age <= 12) { // 小学校修了前
            if (ordinal >= 3) {
                monthly = 15000;
            } else {
                monthly = 10000;
            }
        } else if (age <= 18) { // 高校生含む
            monthly = 10000;
        } else {
            monthly = 0;
        }

        totalYearly += (monthly * 12) / 10000; // 万円単位に変換
    });

    return totalYearly;
};

// 遺族年金の計算 (簡易版)
const calculateSurvivorPension = (year: number, _deceasedPerson: Person, children: Person[], deceasedPreviousIncome: number): number => {
    // 1. 遺族基礎年金 (子どもが18歳年度末まで)
    const activeChildren = children.filter(c => (year - c.birthYear) <= 18);
    let basicPension = 0;
    if (activeChildren.length > 0) {
        basicPension = 81.6; // 基本額 (2024年概算)
        if (activeChildren.length >= 1) basicPension += 23.5; // 第1子加算
        if (activeChildren.length >= 2) basicPension += 23.5; // 第2子加算
        if (activeChildren.length >= 3) basicPension += (activeChildren.length - 2) * 7.8; // 第3子以降
    }

    // 2. 遺族厚生年金 (簡易的に現役時年収の概ね10-15%程度とする。本来は報酬比例部分の3/4)
    // 年収800万程度の場合、月給50万程度 -> 概算で年間約80-100万程度を想定
    // ここでは簡易的に (額面年収 * 0.005481 * 300ヶ月 / 1000 * 0.75) のようなイメージで計算
    const emlpoyeesPension = (deceasedPreviousIncome * 0.12);

    // 中高齢寡婦加算などは今回は省略
    return basicPension + emlpoyeesPension;
};

const getSpouseDeductionYen = (spouseIncomeManYen: number, taxpayerIncomeManYen: number): number => {
    if (taxpayerIncomeManYen > 1220) return 0;
    if (spouseIncomeManYen <= 150) return 380000;
    if (spouseIncomeManYen <= 155) return 360000;
    if (spouseIncomeManYen <= 160) return 310000;
    if (spouseIncomeManYen <= 167) return 260000;
    if (spouseIncomeManYen <= 175) return 210000;
    if (spouseIncomeManYen <= 183) return 160000;
    if (spouseIncomeManYen <= 190) return 110000;
    if (spouseIncomeManYen <= 197) return 60000;
    if (spouseIncomeManYen <= 201) return 30000;
    return 0;
};

const getSpecifiedRelativeSpecialDeductionYen = (age: number, totalIncomeManYen: number): number => {
    if (age < 19 || age > 22) return 0;
    if (totalIncomeManYen <= 58 || totalIncomeManYen > 123) return 0;
    if (totalIncomeManYen <= 85) return 630000;
    if (totalIncomeManYen <= 90) return 610000;
    if (totalIncomeManYen <= 95) return 510000;
    if (totalIncomeManYen <= 100) return 410000;
    if (totalIncomeManYen <= 105) return 310000;
    if (totalIncomeManYen <= 110) return 210000;
    if (totalIncomeManYen <= 115) return 110000;
    if (totalIncomeManYen <= 120) return 60000;
    if (totalIncomeManYen <= 123) return 30000;
    return 0;
};

const getDependentDeductionYen = (age: number, totalIncomeManYen: number): number => {
    if (totalIncomeManYen <= 58) {
        if (age >= 19 && age <= 22) return 630000;
        if (age >= 16) return 380000;
        return 0;
    }
    return getSpecifiedRelativeSpecialDeductionYen(age, totalIncomeManYen);
};

const resolveIncomeAmountForPersonAge = (inc: ProjectData['incomes'][number], personAge: number): number => {
    let gross = inc.amount;

    if (inc.peakAmount && inc.peakAge) {
        if (personAge <= inc.peakAge) {
            const totalYears = inc.peakAge - inc.startAge;
            const elapsed = personAge - inc.startAge;
            const ratio = totalYears > 0 ? elapsed / totalYears : 1;
            gross = inc.amount + (inc.peakAmount - inc.amount) * (1 - Math.pow(1 - ratio, 1.4));
        } else {
            const elapsedSincePeak = personAge - inc.peakAge;
            const plateauYears = 2;
            if (elapsedSincePeak <= plateauYears) {
                gross = inc.peakAmount;
            } else {
                const decayElapsed = elapsedSincePeak - plateauYears;
                gross = inc.peakAmount * Math.pow(1 - (inc.annualDecayRate || 0.005), decayElapsed);
            }
        }
    } else if (inc.annualGrowthRate) {
        const elapsed = personAge - inc.startAge;
        gross = gross * Math.pow(1 + inc.annualGrowthRate, elapsed);
    }

    return gross;
};

const estimateEmployeeCoverageMonths = (person: Person, incomes: ProjectData['incomes']): number => {
    const salaryIncomes = incomes.filter((inc) => inc.personId === person.id && inc.category === 'salary');
    const coveredAges = new Set<number>();

    salaryIncomes.forEach((inc) => {
        for (let targetAge = Math.max(20, inc.startAge); targetAge <= Math.min(69, inc.endAge); targetAge += 1) {
            coveredAges.add(targetAge);
        }
    });

    return Math.min(480, coveredAges.size * 12);
};

const estimateNationalCoverageMonths = (policyContext: PolicyContext): number => {
    const startAge = Math.max(20, Math.floor(policyContext.nationalPensionStartAge ?? 20));
    const endAge = Math.max(startAge, Math.floor(policyContext.nationalPensionEndAge ?? 59));
    return Math.min(480, Math.max(0, (endAge - startAge + 1) * 12));
};

const estimateBasicPensionForPerson = (params: {
    person: Person;
    incomes: ProjectData['incomes'];
    policyContext: PolicyContext;
}): number => {
    const claimAge = Math.max(60, Math.floor(params.policyContext.publicPensionClaimAge ?? 65));
    const coverageMonths = params.policyContext.socialInsuranceModel === 'national'
        ? estimateNationalCoverageMonths(params.policyContext)
        : estimateEmployeeCoverageMonths(params.person, params.incomes);

    return estimateBasicPensionAnnualManYen({
        claimAge,
        coverageMonths
    });
};

const estimateEmployeePensionForPerson = (params: {
    person: Person;
    incomes: ProjectData['incomes'];
    policyContext: PolicyContext;
}): number => {
    if (params.policyContext.socialInsuranceModel === 'national') return 0;

    const claimAge = Math.max(60, Math.floor(params.policyContext.publicPensionClaimAge ?? 65));
    const salaryIncomes = params.incomes.filter((inc) => inc.personId === params.person.id && inc.category === 'salary');
    const salaryHistoryAnnualManYen: number[] = [];

    salaryIncomes.forEach((inc) => {
        for (let targetAge = Math.max(20, inc.startAge); targetAge <= Math.min(69, inc.endAge); targetAge += 1) {
            salaryHistoryAnnualManYen.push(resolveIncomeAmountForPersonAge(inc, targetAge));
        }
    });

    return estimateEmployeePensionAnnualManYen({
        claimAge,
        salaryHistoryAnnualManYen
    });
};

const addIncomeToBuckets = (params: {
    gross: number;
    category: string;
    person: Person | undefined;
    personAge: number;
    income: {
        total: number;
        self: { salary: number; publicPension: number; privatePension: number; individualPension: number };
        spouse: { salary: number; publicPension: number; privatePension: number; individualPension: number };
        assetWithdrawal: number;
        childAllowance: number;
    };
    totalIncomeRef: { value: number };
    personPolicyTaxInputs: Record<string, { age: number; salary: number; publicPension: number; retirement: number }>;
    policyEnabled: boolean;
}) => {
    const { gross, category, person, personAge, income, totalIncomeRef, personPolicyTaxInputs, policyEnabled } = params;
    const isSelf = person?.relation === 'self';
    const isSpouse = person?.relation === 'spouse';

    totalIncomeRef.value += gross;

    if (category === 'salary' || category === 'other') {
        if (isSelf) income.self.salary += gross;
        else if (isSpouse) income.spouse.salary += gross;
    } else if (category === 'public_pension') {
        if (isSelf) income.self.publicPension += gross;
        else if (isSpouse) income.spouse.publicPension += gross;
    } else if (category === 'private_pension') {
        if (isSelf) income.self.privatePension += gross;
        else if (isSpouse) income.spouse.privatePension += gross;
    } else if (category === 'individual_pension') {
        if (isSelf) income.self.individualPension += gross;
        else if (isSpouse) income.spouse.individualPension += gross;
    } else if (category === 'child_allowance') {
        income.childAllowance += gross;
    }

    if (policyEnabled && (category === 'salary' || category === 'public_pension' || category === 'retirement') && person) {
        const entry = personPolicyTaxInputs[person.id] || { age: personAge, salary: 0, publicPension: 0, retirement: 0 };
        entry.age = personAge;
        if (category === 'salary') entry.salary += gross;
        if (category === 'public_pension') entry.publicPension += gross;
        if (category === 'retirement') entry.retirement += gross;
        personPolicyTaxInputs[person.id] = entry;
    }
};

export const calculateSimulation = (data: ProjectData): AnnualResult[] => {
    const results: AnnualResult[] = [];
    const { people, incomes, assets, contributions, livingCostSteps, events, housing, personalFixedCosts, settings, educationPlans } = data;

    // Find self (Husband)
    const self = people.find(p => p.relation === 'self');
    if (!self) throw new Error("Self not found");

    // Determine Base Year from settings or calculate from birthYear and startAge.
    const baseYear = settings.baseYear || (self.birthYear + settings.startAge);

    // Clone initial assets to track balances
    const currentAssets = assets.map(a => ({ ...a, balance: a.initialAmount }));
    const transferAges = {
        investment: data.settings.assetTransferAges?.investment ?? 65,
        dc: data.settings.assetTransferAges?.dc ?? 65,
    };
    const retirementWithdrawalEnabled = data.settings.retirementWithdrawalStrategy?.enabled === true;
    const retirementWithdrawalStartAge = data.settings.retirementWithdrawalStrategy?.startAge ?? 65;
    const includeTransfersInIncomeTotal = data.settings.glipCompatibility?.includeTransfersInIncomeTotal === true;
    const investmentTaxRate = Math.max(0, settings.policy?.investmentTaxRate ?? 0.20315);
    const nisaLifetimeLimitManYen = Math.max(0, settings.policy?.nisaLifetimeLimitManYen ?? (investmentRules.nisa.lifetime_limits.total / 10000));
    let nisaLifetimeUsedManYen = Math.max(0, settings.policy?.nisaLifetimeUsedManYen ?? 0);
    const transferredByType: Record<'investment' | 'dc', boolean> = {
        investment: false,
        dc: false,
    };
    const investmentNisaBalance: Record<string, number> = {};
    const investmentTaxableBalance: Record<string, number> = {};
    currentAssets.forEach(asset => {
        if (asset.type === 'investment') {
            investmentNisaBalance[asset.id] = 0;
            investmentTaxableBalance[asset.id] = asset.balance;
        }
    });

    const reduceInvestmentBuckets = (assetId: string, amount: number): number => {
        const nisa = investmentNisaBalance[assetId] || 0;
        const taxable = investmentTaxableBalance[assetId] || 0;
        const total = nisa + taxable;
        if (total <= 0 || amount <= 0) return 0;
        const taken = Math.min(total, amount);
        const nisaTake = taken * (nisa / total);
        const taxableTake = taken - nisaTake;
        investmentNisaBalance[assetId] = Math.max(0, nisa - nisaTake);
        investmentTaxableBalance[assetId] = Math.max(0, taxable - taxableTake);
        return taken;
    };

    // --- Pre-calculation for Housing Loan with Variable Rates ---
    const loanRepaymentsByAge: Record<number, number> = {};
    const loanYearEndBalancesByAge: Record<number, number> = {};
    const loanPrepaymentsByAge = (housing.prepayments || []).reduce<Record<number, number>>((acc, item) => {
        acc[item.age] = (acc[item.age] || 0) + Math.max(0, item.amount || 0);
        return acc;
    }, {});
    let remainingPrincipal = housing.loanAmount;
    let loanCurrentAge = housing.purchaseAge;

    if (housing.loanAmount > 0 && housing.loanTerm > 0) {
        let elapsedYears = 0;
        while (elapsedYears < housing.loanTerm && remainingPrincipal > 0.01) {
            // Find current interest rate based on interestPeriods
            let currentRate = housing.interestRate;
            let yearsAcc = 0;
            for (const period of housing.interestPeriods) {
                yearsAcc += period.years;
                if (elapsedYears < yearsAcc) {
                    currentRate = period.rate;
                    break;
                }
            }
            // Add Danshin Rate and All-Disease Rate
            currentRate += (housing.danshinRate || 0);
            currentRate += (housing.allDiseaseRate || 0);

            const remainingTerm = housing.loanTerm - elapsedYears;
            const monthlyPayment = calculateMonthlyPayment(remainingPrincipal, currentRate, remainingTerm);
            let yearlyPayment = monthlyPayment * 12;

            // Update principal for next year
            // Annuity repayment: Payment = Interest + Principal
            for (let m = 0; m < 12; m++) {
                const monthlyInterest = remainingPrincipal * (currentRate / 100 / 12);
                const principalRepayment = monthlyPayment - monthlyInterest;
                remainingPrincipal -= principalRepayment;
            }

            const extraPrepayment = Math.min(
                Math.max(0, loanPrepaymentsByAge[loanCurrentAge] || 0),
                Math.max(0, remainingPrincipal)
            );
            if (extraPrepayment > 0) {
                remainingPrincipal -= extraPrepayment;
                yearlyPayment += extraPrepayment;
            }

            loanRepaymentsByAge[loanCurrentAge] = yearlyPayment;
            loanYearEndBalancesByAge[loanCurrentAge] = Math.max(0, remainingPrincipal);

            loanCurrentAge++;
            elapsedYears++;
        }
    }
    const loanEndAge = housing.purchaseAge + housing.loanTerm;

    // Pre-calculation for Education
    const educationTemplates: Record<string, EducationTemplate> = {
        // DEFAULT TEMPLATES (Can be moved to constant)
        'default': {
            name: 'default',
            yearlyCosts: [
                { age: 4, amount: 40 }, { age: 5, amount: 40 }, // Kindergarten
                { age: 7, amount: 30 }, { age: 8, amount: 30 }, { age: 9, amount: 30 }, { age: 10, amount: 30 }, { age: 11, amount: 30 }, { age: 12, amount: 30 }, // Elementary
                { age: 13, amount: 50 }, { age: 14, amount: 50 }, { age: 15, amount: 80 }, // Junior High (+ Exam)
                { age: 16, amount: 60 }, { age: 17, amount: 60 }, { age: 18, amount: 100 }, // High (+ Exam)
                { age: 19, amount: 150 }, { age: 20, amount: 150 }, { age: 21, amount: 150 }, { age: 22, amount: 150 } // University
            ]
        }
    };

    const educationCostsByYear = calculateEducationCosts(educationPlans, educationTemplates, people);

    // Let's handle death scenario
    const isDeathScenario = !!settings.deathAge;

    for (let age = settings.startAge; age <= settings.endAge; age++) {
        const yearIndex = age - settings.startAge;
        const currentYear = baseYear + yearIndex;

        // Death Logic
        const isDead = isDeathScenario && age >= settings.deathAge!;
        const isDeathYear = isDeathScenario && age === settings.deathAge!;

        // --- Income & Expenses Preparation ---
        const policyEnabled = true;
        const policyContext: PolicyContext = settings.policy || {};
        const publicPensionAutoEnabled = policyContext.publicPensionAutoCalculationEnabled !== false;

        let totalIncome = 0;
        const totalIncomeRef = { value: 0 };
        const income = {
            total: 0,
            self: { salary: 0, publicPension: 0, privatePension: 0, individualPension: 0 },
            spouse: { salary: 0, publicPension: 0, privatePension: 0, individualPension: 0 },
            assetWithdrawal: 0,
            childAllowance: 0,
        };
        const financing = {
            assetLiquidation: 0,
            assetTransfer: 0,
            total: 0,
        };
        const personPolicyTaxInputs: Record<string, { age: number; salary: number; publicPension: number; retirement: number }> = {};

        const expense = {
            total: 0,
            living: 0,
            housing: 0,
            education: 0,
            futurePlan: 0,
            selfSpecific: 0,
            spouseSpecific: 0,
            familySpecific: 0,
            repayment: 0,
            investment: 0,
            insurance: 0,
            tax: 0,
            socialInsurance: 0,
        };

        let irregularExpense = 0;
        let educationFundMaturity = 0;
        let surrenderValueReceived = 0;

        // 児童手当の自動計算
        const children = people.filter(p => p.relation === 'child');
        // Treat automatically calculated child allowance as real yearly inflow.
        income.childAllowance += calculateChildAllowance(currentYear, children);
        totalIncomeRef.value += income.childAllowance;

        incomes.forEach(inc => {
            const person = people.find(p => p.id === inc.personId);
            if (isDead && person?.relation === 'self') return;

            const personAge = age - (person ? (person.birthYear - self.birthYear) : 0);

            if (personAge >= inc.startAge && personAge <= inc.endAge) {
                if (policyEnabled && publicPensionAutoEnabled && inc.category === 'public_pension' && person) {
                    return;
                }

                let gross = resolveIncomeAmountForPersonAge(inc, personAge);

                if (policyEnabled && publicPensionAutoEnabled && inc.category === 'public_pension' && person) {
                    if (inc.name.includes('基礎年金')) {
                        gross = estimateBasicPensionForPerson({
                            person,
                            incomes,
                            policyContext
                        });
                    } else if (inc.name.includes('厚生年金')) {
                        gross = estimateEmployeePensionForPerson({
                            person,
                            incomes,
                            policyContext
                        });
                    }
                } else if (policyEnabled && inc.category === 'public_pension' && inc.name.includes('基礎年金')) {
                    gross = getAdjustedBasicPensionAnnualManYen(inc.startAge);
                }

                // カテゴリの特定（未設定時のフォールバック）
                let category = inc.category;
                if (!category) {
                    const name = inc.name;
                    if (name.includes('給与') || name.includes('賞与')) category = 'salary';
                    else if (name.includes('公的年金')) category = 'public_pension';
                    else if (name.includes('私の年金')) category = 'private_pension';
                    else if (name.includes('個人年金')) category = 'individual_pension';
                    else if (name.includes('手当')) category = 'child_allowance';
                    else if (name.includes('退職')) category = 'retirement';
                    else category = 'other';
                }

                addIncomeToBuckets({
                    gross,
                    category,
                    person,
                    personAge,
                    income,
                    totalIncomeRef,
                    personPolicyTaxInputs,
                    policyEnabled
                });
            }
        });

        if (policyEnabled && publicPensionAutoEnabled) {
            people
                .filter((person) => person.relation === 'self' || person.relation === 'spouse')
                .forEach((person) => {
                    if (isDead && person.relation === 'self') return;

                    const personAge = age - (person.birthYear - self.birthYear);
                    const claimAge = Math.max(60, Math.floor(policyContext.publicPensionClaimAge ?? 65));
                    if (personAge < claimAge) return;

                    const basicPension = estimateBasicPensionForPerson({
                        person,
                        incomes,
                        policyContext
                    });
                    const employeePension = estimateEmployeePensionForPerson({
                        person,
                        incomes,
                        policyContext
                    });

                    [basicPension, employeePension].forEach((gross) => {
                        if (gross <= 0) return;
                        addIncomeToBuckets({
                            gross,
                            category: 'public_pension',
                            person,
                            personAge,
                            income,
                            totalIncomeRef,
                            personPolicyTaxInputs,
                            policyEnabled
                        });
                    });
                });
        }
        totalIncome = totalIncomeRef.value;

        // --- Expenses Calculation ---

        // 1. Living Cost
        let currentLivingStep = livingCostSteps[0];
        if (!currentLivingStep) {
            // Fallback if steps are empty
            results.push({
                year: currentYear,
                age,
                income,
                financing: {
                    assetLiquidation: 0,
                    assetTransfer: 0,
                    total: 0,
                },
                cashflow: {
                    recurringIncome: 0,
                    recurringExpense: 0,
                    recurringBalance: 0,
                    oneTimeIncome: 0,
                    oneTimeExpense: 0,
                    oneTimeNet: 0,
                    financingIn: 0,
                    finalNet: 0,
                },
                expense,
                balance: 0,
                irregularExpense: 0,
                netSavings: 0,
                educationFundMaturity: 0,
                surrenderValue: 0,
                assets: { total: 0, shortTerm: 0, mediumTerm: 0, longTerm: 0, byCategory: {} },
                events: []
            });
            continue;
        }

        for (const step of livingCostSteps) {
            if (age >= step.startAge) currentLivingStep = step;
        }

        const b = currentLivingStep.breakdown || { food: 0, communication: 0, dailyGoods: 0, utilities: 0, hobby: 0, other: 0 };
        const stepAmount = (b.food || 0) + (b.communication || 0) + (b.dailyGoods || 0) +
            (b.utilities || 0) + (b.housing || 0) + (b.hobby || 0) + (b.other || 0);

        let baseLivingCost = stepAmount * 12;
        const livingRate = getRate(settings.rates, 'living');
        const inflationFactor = Math.pow(1 + livingRate, yearIndex);
        let adjustableLivingCost = baseLivingCost * inflationFactor;

        if (isDead && settings.deathSettings) {
            adjustableLivingCost *= settings.deathSettings.livingCostFactor;
            if (settings.deathSettings.independentAge > 0) {
                const children = people.filter(p => p.relation === 'child');
                const allIndependent = children.every(c => {
                    const cAge = currentYear - c.birthYear;
                    return cAge >= settings.deathSettings!.independentAge;
                });
                if (allIndependent) {
                    adjustableLivingCost *= settings.deathSettings.independentChildFactor;
                }
            }
        }
        expense.living = adjustableLivingCost;

        // 1.1 Survivor Pension (if self is dead and has incomes defined previously)
        if (isDead) {
            const selfPerson = people.find(p => p.relation === 'self');
            if (selfPerson) {
                // 世帯主の本来の年収（ピーク設定など考慮した前年の想定年収などを使いたいが、
                // ここでは簡易的に現在の入力をベースに遺族年金を算出）
                const selfSalaryIncome = incomes.find(inc => inc.personId === selfPerson.id && inc.category === 'salary');
                const survivorPension = calculateSurvivorPension(currentYear, selfPerson, children, selfSalaryIncome?.amount || 0);
                // 遺族年金をその他の収入として合算
                income.spouse.publicPension += survivorPension;
                totalIncome += survivorPension;
                if (policyEnabled) {
                    const spousePerson = people.find(p => p.relation === 'spouse');
                    if (spousePerson) {
                        const spouseAge = age - (spousePerson.birthYear - self.birthYear);
                        const entry = personPolicyTaxInputs[spousePerson.id] || { age: spouseAge, salary: 0, publicPension: 0, retirement: 0 };
                        entry.age = spouseAge;
                        entry.publicPension += survivorPension;
                        personPolicyTaxInputs[spousePerson.id] = entry;
                    }
                }
            }
        }

        if (policyEnabled) {
            if (policyContext.socialInsuranceModel === 'national') {
                people.forEach(person => {
                    if (person.relation !== 'self' && person.relation !== 'spouse') return;
                    if (isDead && person.relation === 'self') return;
                    const personAge = age - (person.birthYear - self.birthYear);
                    if (!personPolicyTaxInputs[person.id]) {
                        personPolicyTaxInputs[person.id] = { age: personAge, salary: 0, publicPension: 0, retirement: 0 };
                    }
                });
            }
            const selfPerson = people.find(p => p.relation === 'self');
            const spousePerson = people.find(p => p.relation === 'spouse');
            const primaryTaxpayerId = (!isDead && selfPerson)
                ? selfPerson.id
                : (spousePerson?.id || selfPerson?.id || null);
            const additionalDeductionsByPersonYen: Record<string, number> = {};
            if (primaryTaxpayerId) {
                additionalDeductionsByPersonYen[primaryTaxpayerId] =
                    Math.max(0, policyContext.deductionSpouseYen ?? 0) +
                    Math.max(0, policyContext.deductionMedicalYen ?? 0) +
                    Math.max(0, policyContext.deductionOtherYen ?? 0);
            }

            if (policyContext.autoSpouseDeductionEnabled !== false && selfPerson && spousePerson) {
                if (!isDead) {
                    const selfInput = personPolicyTaxInputs[selfPerson.id];
                    const spouseInput = personPolicyTaxInputs[spousePerson.id];
                    if (selfInput && spouseInput) {
                        const spouseDeductionForSelf = getSpouseDeductionYen(
                            spouseInput.salary + spouseInput.publicPension,
                            selfInput.salary + selfInput.publicPension
                        );
                        if (spouseDeductionForSelf > 0) {
                            additionalDeductionsByPersonYen[selfPerson.id] =
                                (additionalDeductionsByPersonYen[selfPerson.id] || 0) + spouseDeductionForSelf;
                        }
                        const spouseDeductionForSpouse = getSpouseDeductionYen(
                            selfInput.salary + selfInput.publicPension,
                            spouseInput.salary + spouseInput.publicPension
                        );
                        if (spouseDeductionForSpouse > 0) {
                            additionalDeductionsByPersonYen[spousePerson.id] =
                                (additionalDeductionsByPersonYen[spousePerson.id] || 0) + spouseDeductionForSpouse;
                        }
                    }
                }
            }

            if (policyContext.autoDependentDeductionEnabled !== false) {
                const dependentDeductionYen = people.reduce((sum, person) => {
                    if (person.relation !== 'child') return sum;
                    const childInput = personPolicyTaxInputs[person.id];
                    const childAge = currentYear - person.birthYear;
                    const childIncomeManYen = estimateIncomeAmountManYen({
                        annualSalaryIncomeManYen: childInput?.salary || 0,
                        annualPublicPensionIncomeManYen: childInput?.publicPension || 0,
                        age: childInput?.age ?? childAge
                    });
                    return sum + getDependentDeductionYen(childAge, childIncomeManYen);
                }, 0);
                if (dependentDeductionYen > 0 && primaryTaxpayerId) {
                    additionalDeductionsByPersonYen[primaryTaxpayerId] =
                        (additionalDeductionsByPersonYen[primaryTaxpayerId] || 0) + dependentDeductionYen;
                }
            }

            Object.entries(personPolicyTaxInputs).forEach(([personId, input]) => {
                const mortgageTaxCredit = (() => {
                    if (personId !== primaryTaxpayerId) return undefined;
                    if (housing.mortgageTaxCreditEnabled === false) return undefined;
                    const creditYears = Math.max(0, Math.floor(housing.mortgageTaxCreditYears ?? 13));
                    if (creditYears === 0) return undefined;
                    if (age < housing.purchaseAge || age >= housing.purchaseAge + creditYears) return undefined;
                    const yearEndLoanBalanceManYen = Math.max(0, loanYearEndBalancesByAge[age] ?? 0);
                    if (yearEndLoanBalanceManYen <= 0) return undefined;
                    return {
                        yearEndLoanBalanceManYen,
                        creditRatePercent: housing.mortgageTaxCreditRate ?? 0.7,
                        maxLoanBalanceManYen: housing.mortgageTaxCreditMaxLoanBalance ?? 3000,
                        residentTaxCapYen: housing.mortgageTaxCreditResidentTaxCapYen ?? 97500
                    };
                })();

                const estimated = estimateAnnualTaxAndSocialInsurance({
                    annualSalaryIncomeManYen: input.salary,
                    annualPublicPensionIncomeManYen: input.publicPension,
                    annualRetirementIncomeManYen: input.retirement,
                    age: input.age,
                    additionalDeductionYen: Math.max(0, additionalDeductionsByPersonYen[personId] || 0),
                    retirementYearsOfService: Math.max(1, Math.floor(policyContext.retirementYearsOfService ?? 30)),
                    mortgageTaxCredit,
                    additionalTaxCreditYen:
                        personId === primaryTaxpayerId
                            ? Math.max(0, (policyContext.hometownDonationYen ?? 0) - 2000)
                            : 0,
                    context: policyContext
                });
                expense.tax += estimated.annualTaxManYen;
                expense.socialInsurance += estimated.annualSocialInsuranceManYen;
            });
            if (policyContext.socialInsuranceModel === 'national') {
                const householdBaseYen = Math.max(0, policyContext.nationalHealthInsuranceHouseholdBaseYen ?? 0);
                const perMemberYen = Math.max(
                    0,
                    policyContext.nationalHealthInsurancePerMemberYen
                    ?? policyContext.nationalHealthInsuranceAnnualYen
                    ?? 0
                );
                const coveredCount = people.filter(person => {
                    if (person.relation !== 'self' && person.relation !== 'spouse') return false;
                    if (isDead && person.relation === 'self') return false;
                    return true;
                }).length;
                const nationalHealthInsuranceYen = householdBaseYen + (perMemberYen * coveredCount);
                expense.socialInsurance += nationalHealthInsuranceYen / 10000;
            }
        }

        // 2. Housing
        const inflationRate = getRate(settings.rates, 'inflation');
        if (age < housing.purchaseAge) {
            expense.housing = applyAnnualRate(housing.rentalCost * 12, inflationRate, yearIndex);
        } else {
            expense.housing = applyAnnualRate(housing.maintenanceCost, inflationRate, yearIndex);
            if (age < loanEndAge) {
                expense.repayment = loanRepaymentsByAge[age] || 0;
            }
            if (age === housing.purchaseAge) {
                expense.housing += applyAnnualRate(housing.downPayment, inflationRate, yearIndex);
            }
        }

        // 3. Personal Fixed (Insurance is often here)
        const fixedRate = getRate(settings.rates, 'fixed');
        personalFixedCosts.forEach(pfc => {
            const target = pfc.target || 'person';
            const person = pfc.personId ? people.find(p => p.id === pfc.personId) : undefined;
            if (target === 'person' && !person) return;
            if (target === 'person' && isDead && person?.relation === 'self') return;

            const targetAge = target === 'family'
                ? age
                : age - (person ? (person.birthYear - self.birthYear) : 0);
            if (pfc.startAge && targetAge < pfc.startAge) return;
            if (pfc.endAge && targetAge > pfc.endAge) return;

            const cost = applyAnnualRate(pfc.amount * 12, fixedRate, yearIndex);
            if (pfc.name.includes('保険')) {
                expense.insurance += cost;
            } else if (target === 'family') {
                expense.familySpecific += cost;
            } else if (person?.relation === 'self') {
                expense.selfSpecific += cost;
            } else if (person?.relation === 'spouse') {
                expense.spouseSpecific += cost;
            } else {
                expense.familySpecific += cost;
            }
        });

        // 4. Events
        events.forEach(evt => {
            let isHit = false;
            if (evt.type === 'one_time') {
                if (evt.startAge === age) isHit = true;
            } else {
                if (age >= evt.startAge && (!evt.endAge || age <= evt.endAge)) {
                    if (evt.interval) {
                        if ((age - evt.startAge) % evt.interval === 0) isHit = true;
                    } else {
                        isHit = true;
                    }
                }
            }

            if (isHit) {
                const eventRate = getRate(settings.rates, evt.rateCategory);
                const amt = applyAnnualRate(evt.amount, eventRate, yearIndex);
                if (evt.category === 'future_plan') {
                    expense.futurePlan += amt;
                } else if (evt.category === 'other') {
                    // "other" life events (travel, car replacement, etc.) are treated as planned spending.
                    expense.futurePlan += amt;
                } else if (evt.category === 'irregular') {
                    irregularExpense += amt;
                } else if (evt.category === 'education_fund') {
                    educationFundMaturity += amt;
                } else if (evt.category === 'surrender_value') {
                    surrenderValueReceived += amt;
                }
            }
        });

        // 5. Education
        const educationRate = getRate(settings.rates, 'education');
        expense.education = applyAnnualRate(educationCostsByYear[currentYear] || 0, educationRate, yearIndex);

        // 6. Death Costs
        if (isDeathYear && settings.deathSettings) {
            const d = settings.deathSettings;
            expense.futurePlan += d.funeralCost + d.emergencyFund + d.recoveryFund;
        }

        // Sum expenses
        expense.total = expense.living + expense.housing + expense.education + expense.futurePlan +
            expense.selfSpecific + expense.spouseSpecific + expense.familySpecific +
            expense.repayment + expense.investment + expense.insurance + expense.tax + expense.socialInsurance;
        // --- Balance ---
        // Assets Management

        // --- Assets Management ---
        const yearContributions: Record<string, number> = {};
        const yearNisaContributions: Record<string, number> = {};
        const yearTaxableContributions: Record<string, number> = {};
        contributions.forEach(c => {
            if (age >= c.startAge && age <= c.endAge) {
                const annualAmount = (c.amount * (c.frequency === 'monthly' ? 12 : 1));
                const asset = currentAssets.find(a => a.id === c.assetId);
                const amount = policyEnabled
                    ? capContributionByPolicyRules({
                        contributionName: c.name,
                        annualContributionManYen: annualAmount,
                        isDcAsset: asset?.type === 'dc',
                        context: policyContext
                    })
                    : annualAmount;
                yearContributions[c.assetId] = (yearContributions[c.assetId] || 0) + amount;
                if (asset?.type === 'investment') {
                    const isNisaContribution = c.name.toLowerCase().includes('nisa');
                    if (isNisaContribution) {
                        const remainingNisaLifetime = Math.max(0, nisaLifetimeLimitManYen - nisaLifetimeUsedManYen);
                        const nisaAmount = Math.min(amount, remainingNisaLifetime);
                        const taxableAmount = amount - nisaAmount;
                        yearNisaContributions[c.assetId] = (yearNisaContributions[c.assetId] || 0) + nisaAmount;
                        yearTaxableContributions[c.assetId] = (yearTaxableContributions[c.assetId] || 0) + taxableAmount;
                        nisaLifetimeUsedManYen += nisaAmount;
                    } else {
                        yearTaxableContributions[c.assetId] = (yearTaxableContributions[c.assetId] || 0) + amount;
                    }
                }
                expense.investment += amount;
            }
        });

        // Recalculate total expense after contribution
        expense.total = expense.living + expense.housing + expense.education + expense.futurePlan +
            expense.selfSpecific + expense.spouseSpecific + expense.familySpecific +
            expense.repayment + expense.investment + expense.insurance + expense.tax + expense.socialInsurance;

        const recurringBalance = totalIncome - expense.total; // ①

        // Apply Interest & Contributions
        currentAssets.forEach(asset => {
            if (asset.type === 'investment') {
                const nisaBalance = investmentNisaBalance[asset.id] || 0;
                const taxableBalance = investmentTaxableBalance[asset.id] || 0;
                const nisaGain = nisaBalance * (asset.rate / 100);
                const taxableGainGross = taxableBalance * (asset.rate / 100);
                const taxableGainTax = taxableGainGross > 0 ? taxableGainGross * investmentTaxRate : 0;
                const taxableGainNet = taxableGainGross - taxableGainTax;
                expense.tax += taxableGainTax;

                const nisaContrib = yearNisaContributions[asset.id] || 0;
                const taxableContrib = yearTaxableContributions[asset.id] || 0;
                investmentNisaBalance[asset.id] = nisaBalance + nisaGain + nisaContrib;
                investmentTaxableBalance[asset.id] = taxableBalance + taxableGainNet + taxableContrib;
                asset.balance = investmentNisaBalance[asset.id] + investmentTaxableBalance[asset.id];
                return;
            }
            const interest = asset.balance * (asset.rate / 100);
            asset.balance += interest;
            const contrib = yearContributions[asset.id] || 0;
            asset.balance += contrib;
        });

        // Apply Balance
        const cashAsset = currentAssets.find(a => a.type === 'cash');
        // Single source of truth for yearly asset delta before withdrawals.
        const oneTimeNet = -irregularExpense + educationFundMaturity + surrenderValueReceived;
        let balanceToApply = recurringBalance + oneTimeNet;

        if (balanceToApply >= 0) {
            if (cashAsset) cashAsset.balance += balanceToApply;
        } else {
            let deficit = -balanceToApply;
            const withdrawFromInvestments = () => {
                if (deficit <= 0) return;
                const investments = currentAssets.filter(a => a.type === 'investment');
                let investmentWithdrawalTotal = 0;
                for (const inv of investments) {
                    if (deficit <= 0) break;
                    const taken = reduceInvestmentBuckets(inv.id, deficit);
                    if (taken > 0) {
                        inv.balance = (investmentNisaBalance[inv.id] || 0) + (investmentTaxableBalance[inv.id] || 0);
                        deficit -= taken;
                        investmentWithdrawalTotal += taken;
                    }
                }
                if (investmentWithdrawalTotal > 0) {
                    income.assetWithdrawal += investmentWithdrawalTotal;
                    financing.assetLiquidation += investmentWithdrawalTotal;
                }
            };
            const withdrawFromCash = () => {
                if (!cashAsset || deficit <= 0) return;
                const taken = Math.min(cashAsset.balance, deficit);
                cashAsset.balance -= taken;
                deficit -= taken;
            };
            // Cash-first: use investment only for the remaining shortfall.
            withdrawFromCash();
            withdrawFromInvestments();
            if (deficit > 0 && cashAsset) {
                cashAsset.balance -= deficit;
            }
        }

        // Asset Transfer Logic (type-specific transfer age, one-time per type).
        if (cashAsset) {
            (['investment', 'dc'] as const).forEach((type) => {
                if (type === 'investment' && retirementWithdrawalEnabled && age >= retirementWithdrawalStartAge) return;
                if (transferredByType[type]) return;
                if (age < transferAges[type]) return;

                const transferAssets = currentAssets.filter(a => a.type === type);
                transferAssets.forEach(ta => {
                    const amount = ta.balance;
                    if (amount > 0) {
                        cashAsset.balance += amount;
                        if (type === 'investment') {
                            reduceInvestmentBuckets(ta.id, amount);
                            ta.balance = (investmentNisaBalance[ta.id] || 0) + (investmentTaxableBalance[ta.id] || 0);
                        } else {
                            ta.balance = 0;
                        }
                        income.assetWithdrawal += amount;
                        financing.assetTransfer += amount;
                    }
                });
                transferredByType[type] = true;
            });
        }

        financing.total = financing.assetLiquidation + financing.assetTransfer;

        // Asset Classification
        let shortTerm = 0, mediumTerm = 0, longTerm = 0;
        const byCategory: Record<string, number> = {};
        currentAssets.forEach(a => {
            byCategory[a.id] = a.balance;
            const term = a.term || 'short';
            if (term === 'short') shortTerm += a.balance;
            else if (term === 'medium') mediumTerm += a.balance;
            else if (term === 'long') longTerm += a.balance;
        });

        // Compatibility mode can optionally add transfer amount to displayed income total.
        income.total = totalIncome + (includeTransfersInIncomeTotal ? financing.assetTransfer : 0);
        const oneTimeIncome = educationFundMaturity + surrenderValueReceived;
        const oneTimeExpense = irregularExpense;

        results.push({
            year: currentYear,
            age,
            income,
            financing,
            cashflow: {
                recurringIncome: totalIncome,
                recurringExpense: expense.total,
                recurringBalance,
                oneTimeIncome,
                oneTimeExpense,
                oneTimeNet,
                financingIn: financing.total,
                finalNet: recurringBalance + oneTimeNet + financing.total,
            },
            expense,
            balance: recurringBalance,
            irregularExpense,
            netSavings: recurringBalance + oneTimeNet,
            educationFundMaturity,
            surrenderValue: surrenderValueReceived,
            assets: {
                total: shortTerm + mediumTerm + longTerm,
                shortTerm,
                mediumTerm,
                longTerm,
                byCategory
            },
            events: isDeathYear ? ['Death'] : []
        });
    }

    return results;
};
