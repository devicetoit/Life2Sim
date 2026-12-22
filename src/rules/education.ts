import type { EducationStage } from '../types';

// Rough reference totals in ten thousand yen, not official figures. The user can replace each one.
const stageTotals: Record<string, Record<string, number>> = {
    preschool_0_3: { 認可: 180, 認可外: 360, 幼稚園: 180, その他: 180 },
    preschool_4_6: { 認可: 78, 認可外: 180, 幼稚園: 120, その他: 78 },
    elementary: { 公立: 180, 私立: 610 },
    junior_high: { 公立: 180, 私立: 304 },
    high_school: { 公立: 150, '私立(支援考慮)': 150, '私立(満額負担寄り)': 311 },
    university: { 国公立: 600, 私立文系: 629, 私立理系: 800, その他: 629 },
    university_commute: { 自宅: 144, 下宿: 480, その他: 144 }
};

export const stageCategories = (stageId: string) => Object.keys(stageTotals[stageId] ?? {});
export const stageTotal = (stageId: string, category = '') => stageTotals[stageId]?.[category] ?? 0;

const stage = (id: string, name: string, category: string, startAge: number, endAge: number): EducationStage =>
    ({ id, name, category, startAge, endAge, totalAmount: stageTotal(id, category) });

export const defaultStages = (university = '国公立'): EducationStage[] => [
    stage('preschool_0_3', '保育園/幼稚園', '認可', 0, 3),
    stage('preschool_4_6', '保育園/幼稚園', '認可', 4, 6),
    stage('elementary', '小学校', '公立', 7, 12),
    stage('junior_high', '中学校', '公立', 13, 15),
    stage('high_school', '高校', '公立', 16, 18),
    stage('university', '大学', university, 19, 22),
    stage('university_commute', '通学区分', '自宅', 19, 22)
];

// Yearly costs by age for older files that have no stages.
export const costsWithoutStages = [
    ...[4, 5].map(age => ({ age, amount: 40 })),
    ...[7, 8, 9, 10, 11, 12].map(age => ({ age, amount: 30 })),
    { age: 13, amount: 50 }, { age: 14, amount: 50 }, { age: 15, amount: 80 },
    { age: 16, amount: 60 }, { age: 17, amount: 60 }, { age: 18, amount: 100 },
    ...[19, 20, 21, 22].map(age => ({ age, amount: 150 }))
];
