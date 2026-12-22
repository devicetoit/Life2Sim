import { create } from 'zustand';
import type { ProjectData, AnnualResult } from '../types';
import { calculateSimulation } from '../logic/engine';
import { initialData } from './initialData';
import { normalizeProjectData } from '../lib/projectDataNormalizer';
import { parseProject } from '../lib/projectSchema';

interface Snapshot {
    data: ProjectData;
    results: AnnualResult[];
}

type Source = 'sample' | 'plan' | 'file' | 'device' | 'cloud';

type Destination = 'file' | 'device' | 'cloud';

interface PlanState extends Snapshot {
    source: Source;
    copies: Destination[];
    dirty: boolean;
}

interface AppState extends PlanState {
    // Identifies a loaded plan, never an edit or an exported field.
    planId: number;
    error: string | null;
    comparison: (PlanState & { external: boolean }) | null;
    setData: (data: unknown, source?: AppState['source']) => void;
    updateData: (updater: (prev: ProjectData) => ProjectData) => void;
    recalc: () => void;
    importData: (json: string) => void;
    reset: () => void;
    markSaved: (data: ProjectData, destination: Destination) => void;
    forgetSaved: (destination: 'device' | 'cloud') => void;
    pin: () => void;
    compareWith: (input: unknown, source?: 'file' | 'plan') => void;
    restore: () => void;
    unpin: () => void;
}

export const STORAGE_KEY = 'life-plan-storage-v1.10';

function prepare(input: unknown): Snapshot {
    const data = normalizeProjectData(input);
    return { data, results: calculateSimulation(data) };
}

export function parseFile(json: string): unknown {
    try {
        return JSON.parse(json.trim());
    } catch {
        throw new Error('JSONの形式が正しくありません。Life2Simで保存したファイルを選んでください。');
    }
}

function evaluate(data: ProjectData) {
    try {
        const validated = parseProject(data);
        return { data, results: calculateSimulation(validated), error: null };
    } catch (error) {
        return { data, results: [], error: error instanceof Error ? error.message : '入力を確認してください。' };
    }
}

function planState(input: unknown, source: Source): PlanState {
    const copies: Destination[] = source === 'sample' || source === 'plan' ? [] : [source];
    return { ...prepare(input), source, copies, dirty: source === 'plan' };
}

// Device and cloud each have one slot. A write can replace a pinned copy as well.
function syncCopies(state: AppState, destination: Destination, saved?: ProjectData) {
    const update = (plan: PlanState) => {
        const copies = plan.copies.filter(c => c !== destination || c === 'file');
        if (plan.data === saved && !copies.includes(destination)) copies.push(destination);
        return { copies, dirty: plan.source !== 'sample' && !copies.length };
    };
    const { comparison } = state;
    return { ...update(state), comparison: comparison && { ...comparison, ...update(comparison) } };
}

export const useStore = create<AppState>((set, get) => ({
    ...planState(initialData, 'sample'),
    planId: 0,
    error: null, comparison: null,
    setData: (input, source = 'file') => {
        // External data is committed only after both validation and simulation succeed.
        set({ ...planState(input, source), planId: get().planId + 1, error: null, comparison: null });
    },
    updateData: updater => {
        const data = updater(get().data);
        if (data !== get().data) {
            const source = get().source === 'sample' ? 'plan' : get().source;
            set({ ...evaluate(data), source, dirty: true, copies: [] });
        }
    },
    recalc: () => set(evaluate(get().data)),
    importData: json => get().setData(parseFile(json)),
    reset: () => get().setData(initialData, 'sample'),
    markSaved: (data, destination) => set(state => syncCopies(state, destination, data)),
    forgetSaved: destination => set(state => syncCopies(state, destination)),
    pin: () => {
        const { data, results, error, copies, dirty, source } = get();
        if (!error) set({ comparison: { data, results, copies, dirty, source, external: false } });
    },
    compareWith: (input, source = 'file') => {
        set({ comparison: { ...planState(input, source), external: true } });
    },
    restore: () => {
        const { comparison } = get();
        if (comparison) {
            const { data, results, copies, dirty, source } = comparison;
            const planId = comparison.external ? get().planId + 1 : get().planId;
            set({ data, results, copies, source, planId, error: null, dirty, comparison: null });
        }
    },
    unpin: () => set({ comparison: null })
}));
