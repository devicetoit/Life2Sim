import type { ProjectData } from '../types';
import { normalizeProjectData } from './projectDataNormalizer';
import { repairPlan } from './repairPlan';

const STORAGE_KEY = 'life-plan-storage-v1.10';

export function parseFile(json: string): unknown {
    try {
        return JSON.parse(json.trim());
    } catch {
        throw new Error('JSONの形式が正しくありません。Life2Simで保存したファイルを選んでください。');
    }
}

// Reports a file that cannot be used now. The store settles the differences when it takes the plan.
function parseUsable(json: string) {
    const input = parseFile(json);
    normalizeProjectData(repairPlan(input).plan);
    return input;
}

export const deviceHasPlan = () => localStorage.getItem(STORAGE_KEY) !== null;

export function saveDevice(data: ProjectData) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeProjectData(data)));
}

export function loadDevice() {
    const text = localStorage.getItem(STORAGE_KEY);
    if (text == null) throw new Error('このブラウザーに保存したプランはありません。');
    return parseUsable(text);
}

export function removeDevice() {
    localStorage.removeItem(STORAGE_KEY);
}

export async function readPlanFile(file: File) {
    if (!/\.json$/i.test(file.name) && file.type !== 'application/json') {
        throw new Error('JSONファイルを選択してください。');
    }
    if (file.size > 16 * 1024 * 1024) throw new Error('16MB以下のファイルを選択してください。');
    const text = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reader.onabort = () => reject(new Error('ファイルを読み取れませんでした。'));
        reader.readAsText(file);
    });
    return parseUsable(text.replace(/^\uFEFF/, ''));
}
