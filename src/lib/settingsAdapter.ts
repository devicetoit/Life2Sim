import type { ProjectData } from '../types';
import { parseFile, STORAGE_KEY } from '../store';
import { normalizeProjectData } from './projectDataNormalizer';

export const deviceHasPlan = () => localStorage.getItem(STORAGE_KEY) !== null;

export function saveDevice(data: ProjectData) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeProjectData(data)));
}

export function loadDevice() {
    const text = localStorage.getItem(STORAGE_KEY);
    if (text == null) throw new Error('このブラウザーに保存したプランはありません。');
    return normalizeProjectData(parseFile(text));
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
    return normalizeProjectData(parseFile(text.replace(/^\uFEFF/, '')));
}
