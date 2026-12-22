import type { EducationStage } from '../../types';

export const HEALTH_INSURANCE_REGION_OPTIONS: Array<{ value: string; label: string }> = [
    { value: 'hokkaido', label: '北海道（協会けんぽ）' },
    { value: 'aomori', label: '青森（協会けんぽ）' },
    { value: 'iwate', label: '岩手（協会けんぽ）' },
    { value: 'miyagi', label: '宮城（協会けんぽ）' },
    { value: 'akita', label: '秋田（協会けんぽ）' },
    { value: 'yamagata', label: '山形（協会けんぽ）' },
    { value: 'fukushima', label: '福島（協会けんぽ）' },
    { value: 'ibaraki', label: '茨城（協会けんぽ）' },
    { value: 'tochigi', label: '栃木（協会けんぽ）' },
    { value: 'gunma', label: '群馬（協会けんぽ）' },
    { value: 'saitama', label: '埼玉（協会けんぽ）' },
    { value: 'chiba', label: '千葉（協会けんぽ）' },
    { value: 'tokyo', label: '東京（協会けんぽ）' },
    { value: 'kanagawa', label: '神奈川（協会けんぽ）' },
    { value: 'niigata', label: '新潟（協会けんぽ）' },
    { value: 'toyama', label: '富山（協会けんぽ）' },
    { value: 'ishikawa', label: '石川（協会けんぽ）' },
    { value: 'fukui', label: '福井（協会けんぽ）' },
    { value: 'yamanashi', label: '山梨（協会けんぽ）' },
    { value: 'nagano', label: '長野（協会けんぽ）' },
    { value: 'gifu', label: '岐阜（協会けんぽ）' },
    { value: 'shizuoka', label: '静岡（協会けんぽ）' },
    { value: 'aichi', label: '愛知（協会けんぽ）' },
    { value: 'mie', label: '三重（協会けんぽ）' },
    { value: 'shiga', label: '滋賀（協会けんぽ）' },
    { value: 'kyoto', label: '京都（協会けんぽ）' },
    { value: 'osaka', label: '大阪（協会けんぽ）' },
    { value: 'hyogo', label: '兵庫（協会けんぽ）' },
    { value: 'nara', label: '奈良（協会けんぽ）' },
    { value: 'wakayama', label: '和歌山（協会けんぽ）' },
    { value: 'tottori', label: '鳥取（協会けんぽ）' },
    { value: 'shimane', label: '島根（協会けんぽ）' },
    { value: 'okayama', label: '岡山（協会けんぽ）' },
    { value: 'hiroshima', label: '広島（協会けんぽ）' },
    { value: 'yamaguchi', label: '山口（協会けんぽ）' },
    { value: 'tokushima', label: '徳島（協会けんぽ）' },
    { value: 'kagawa', label: '香川（協会けんぽ）' },
    { value: 'ehime', label: '愛媛（協会けんぽ）' },
    { value: 'kochi', label: '高知（協会けんぽ）' },
    { value: 'fukuoka', label: '福岡（協会けんぽ）' },
    { value: 'saga', label: '佐賀（協会けんぽ）' },
    { value: 'nagasaki', label: '長崎（協会けんぽ）' },
    { value: 'kumamoto', label: '熊本（協会けんぽ）' },
    { value: 'oita', label: '大分（協会けんぽ）' },
    { value: 'miyazaki', label: '宮崎（協会けんぽ）' },
    { value: 'kagoshima', label: '鹿児島（協会けんぽ）' },
    { value: 'okinawa', label: '沖縄（協会けんぽ）' }
];

export const EDUCATION_STAGE_CATEGORY_OPTIONS: Record<string, string[]> = {
    preschool_0_3: ['認可', '認可外', '幼稚園', 'その他'],
    preschool_4_6: ['認可', '認可外', '幼稚園', 'その他'],
    elementary: ['公立', '私立'],
    junior_high: ['公立', '私立'],
    high_school: ['公立', '私立(支援考慮)', '私立(満額負担寄り)'],
    university: ['国公立', '私立文系', '私立理系', 'その他'],
    university_commute: ['自宅', '下宿', 'その他']
};

export const EDUCATION_STAGE_PRESET_TOTALS: Record<string, Record<string, number>> = {
    preschool_0_3: {
        '認可': 180,
        '認可外': 360,
        '幼稚園': 180,
        'その他': 180
    },
    preschool_4_6: {
        '認可': 78,
        '認可外': 180,
        '幼稚園': 120,
        'その他': 78
    },
    elementary: {
        '公立': 180,
        '私立': 610
    },
    junior_high: {
        '公立': 180,
        '私立': 304
    },
    high_school: {
        '公立': 150,
        '私立(支援考慮)': 150,
        '私立(満額負担寄り)': 311
    },
    university: {
        '国公立': 600,
        '私立文系': 629,
        '私立理系': 800,
        'その他': 629
    },
    university_commute: {
        '自宅': 144,
        '下宿': 480,
        'その他': 144
    }
};

export const getEducationStagePresetTotal = (stageId: string, category: string): number => {
    const preset = EDUCATION_STAGE_PRESET_TOTALS[stageId]?.[category];
    return typeof preset === 'number' ? preset : 0;
};

export const DEFAULT_EDUCATION_STAGES: EducationStage[] = [
    { id: 'preschool_0_3', name: '保育園/幼稚園', category: '認可', startAge: 0, endAge: 3, totalAmount: undefined },
    { id: 'preschool_4_6', name: '保育園/幼稚園', category: '認可', startAge: 4, endAge: 6, totalAmount: undefined },
    { id: 'elementary', name: '小学校', category: '公立', startAge: 7, endAge: 12, totalAmount: undefined },
    { id: 'junior_high', name: '中学校', category: '公立', startAge: 13, endAge: 15, totalAmount: undefined },
    { id: 'high_school', name: '高校', category: '公立', startAge: 16, endAge: 18, totalAmount: undefined },
    { id: 'university', name: '大学', category: '国公立', startAge: 19, endAge: 22, totalAmount: undefined },
    { id: 'university_commute', name: '通学区分', category: '自宅', startAge: 19, endAge: 22, totalAmount: undefined }
];

export const cloneDefaultEducationStages = (): EducationStage[] =>
    DEFAULT_EDUCATION_STAGES.map((stage) => ({ ...stage, totalAmount: getEducationStagePresetTotal(stage.id, stage.category ?? "") }));
