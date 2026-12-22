import type { ProjectData } from '../types';
import { defaultHousing, defaultSettings } from '../lib/planDefaults';
import { defaultStages } from '../rules/education';

export const initialData: ProjectData = {
    people: [
        { id: 'p1', name: '世帯主', birthYear: 1990, sex: 'male', relation: 'self' }, // 35歳 in 2025
        { id: 'p2', name: '配偶者', birthYear: 1992, sex: 'female', relation: 'spouse' }, // 33歳 in 2025
        { id: 'p3', name: '第1子', birthYear: 2022, sex: 'female', relation: 'child' }, // 3歳 in 2025
    ],
    incomes: [
        // --- 世帯主 ---
        { id: 'inc1-1', personId: 'p1', name: '給与', category: 'salary', amount: 700, startAge: 35, endAge: 59, peakAmount: 900, peakAge: 50 },
        { id: 'inc1-2', personId: 'p1', name: '給与(再雇用)', category: 'salary', amount: 400, startAge: 60, endAge: 64 },
        { id: 'inc3', personId: 'p1', name: '老齢厚生年金(見込)', category: 'public_pension', amount: 150, startAge: 65, endAge: 95 },
        { id: 'inc4', personId: 'p1', name: '老齢基礎年金(見込)', category: 'public_pension', amount: 80, startAge: 65, endAge: 95 },

        // --- 配偶者 ---
        { id: 'inc2-1', personId: 'p2', name: '給与', category: 'salary', amount: 400, startAge: 33, endAge: 60 },
        { id: 'inc5', personId: 'p2', name: '老齢厚生年金(見込)', category: 'public_pension', amount: 100, startAge: 65, endAge: 95 },
        { id: 'inc6', personId: 'p2', name: '老齢基礎年金(見込)', category: 'public_pension', amount: 80, startAge: 65, endAge: 95 },
    ],
    assets: [
        { id: 'a1', name: '預貯金', type: 'cash', term: 'short', initialAmount: 1000, rate: 0.0 },
        { id: 'a2', name: '投資信託', type: 'investment', term: 'medium', initialAmount: 500, rate: 3.0 },
        { id: 'a3', name: '確定拠出年金', type: 'dc', term: 'long', initialAmount: 200, rate: 5.0 },
    ],
    contributions: [
        { id: 'c1', name: 'DC積立', assetId: 'a3', amount: 2.3, frequency: 'monthly', startAge: 35, endAge: 60 },
        { id: 'c2', name: 'NISA積立', assetId: 'a2', amount: 120, frequency: 'yearly', startAge: 35, endAge: 60 },
    ],
    livingCostSteps: [
        { id: 'l1', startAge: 35, breakdown: { food: 6.0, communication: 1.0, dailyGoods: 2.0, utilities: 2.0, hobby: 2.0, other: 2.0 } },
        { id: 'l2', startAge: 45, breakdown: { food: 8.0, communication: 1.0, dailyGoods: 2.5, utilities: 2.5, hobby: 2.0, other: 2.0 } },
        { id: 'l3', startAge: 65, breakdown: { food: 5.0, communication: 1.0, dailyGoods: 2.0, utilities: 2.0, hobby: 5.0, other: 3.0 } },
    ],
    events: [
        { id: 'e1', name: '旅行/レジャー', category: 'future_plan', amount: 30, type: 'periodic', startAge: 35, endAge: 60, interval: 1, rateCategory: 'none' },
        { id: 'e2', name: '車両買替', category: 'irregular', amount: 300, type: 'periodic', startAge: 40, endAge: 80, interval: 10, rateCategory: 'none' },
        { id: 'e3', name: '住宅リフォーム', category: 'irregular', amount: 200, type: 'one_time', startAge: 65, rateCategory: 'none' },
    ],
    educationPlans: [
        {
            childId: 'p3',
            templateName: 'default',
            totalAmountOverride: 2000,
            stages: defaultStages('私立文系')
        },
    ],
    housing: defaultHousing,
    personalFixedCosts: [
        { id: 'pf1', personId: 'p1', name: '通信費', amount: 0.5, startAge: 35, endAge: 95 },
        { id: 'pf2', personId: 'p1', name: '小遣い', amount: 3.0, startAge: 35, endAge: 65 },
        { id: 'pf3', personId: 'p2', name: '通信費', amount: 0.5, startAge: 33, endAge: 95 },
        { id: 'pf4', personId: 'p2', name: '小遣い', amount: 2.0, startAge: 33, endAge: 65 },
    ],
    settings: {
        ...defaultSettings,
        startAge: 35,
        endAge: 95,
        baseYear: 2025,
        policy: { ...defaultSettings.policy, dcPastYears: 7 }
    }
};
