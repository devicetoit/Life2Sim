import type { DeathSettings, Housing, SimulationSettings } from '../types';

export const defaultDeathSettings: DeathSettings = {
    livingCostFactor: 0.7,
    independentChildFactor: 0.5,
    independentAge: 22,
    funeralCost: 200,
    emergencyFund: 50,
    recoveryFund: 100
};

// Assumptions shared by the sample and every new plan. Missing policy values are filled by policyDefaults.
export const defaultSettings: Omit<SimulationSettings, 'startAge' | 'endAge' | 'baseYear'> = {
    deathAge: 0,
    rates: { inflation: 1, living: 1, living_second: 1, fixed: 0, education: 0, other: 1, none: 0 },
    deathSettings: defaultDeathSettings,
    assetTransferAges: { investment: 65, dc: 65 },
    glipCompatibility: { includeTransfersInIncomeTotal: false },
    retirementWithdrawalStrategy: { enabled: true, startAge: 65 },
    policy: { autoNonEmployeeInsuranceEnabled: true }
};

// A purchase to start editing from. New plans keep it but rent until the user chooses to buy.
export const defaultHousing: Housing = {
    purchaseAge: 40,
    price: 5000,
    downPayment: 500,
    loanAmount: 4500,
    loanTerm: 35,
    interestRate: 0.6,
    interestPeriods: [
        { years: 10, rate: 0.6 },
        { years: 25, rate: 1.2 }
    ],
    prepayments: [],
    danshinRate: 0.0,
    danshinType: '一般',
    allDiseaseRate: 0.0,
    allDiseaseType: 'なし',
    maintenanceCost: 15,
    rentalCost: 10.0,
    mortgageTaxCreditEnabled: false,
    mortgageTaxCreditHousingCategory: 'energy_saving',
    mortgageTaxCreditRate: 0.7,
    mortgageTaxCreditYears: 13,
    mortgageTaxCreditMaxLoanBalance: 3000,
    mortgageTaxCreditResidentTaxCapYen: 97500
};
