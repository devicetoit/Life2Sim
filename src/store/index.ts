import { create } from 'zustand';
import type { ProjectData, AnnualResult } from '../types';
import { calculateSimulation } from '../logic/engine';
import { initialData } from './initialData';
import { normalizeProjectData } from '../lib/projectDataNormalizer';
import { parseProject } from '../lib/projectSchema';
import { repairPlan } from '../lib/repairPlan';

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

export interface PlanStore extends PlanState {
    // Identifies a loaded plan, never an edit or an exported field.
    planId: number;
    error: string | null;
    // The last valid plan, kept while the current entry has an error.
    stale: Snapshot | null;
    comparison: (PlanState & { external: boolean }) | null;
    // Both return what had to be settled in a plan from an earlier version.
    setData: (data: unknown, source?: PlanStore['source']) => string[];
    updateData: (updater: (prev: ProjectData) => ProjectData) => void;
    reset: () => void;
    markSaved: (data: ProjectData, destination: Destination) => void;
    forgetSaved: (destination: 'device' | 'cloud') => void;
    pin: () => void;
    compareWith: (input: unknown, source?: 'file' | 'plan') => string[];
    restore: () => void;
    unpin: () => void;
}

function prepare(input: unknown): Snapshot {
    const data = normalizeProjectData(input);
    return { data, results: calculateSimulation(data) };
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
function syncCopies(state: PlanStore, destination: Destination, saved?: ProjectData) {
    const update = (plan: PlanState) => {
        const copies = plan.copies.filter(c => c !== destination || c === 'file');
        if (plan.data === saved && !copies.includes(destination)) copies.push(destination);
        return { copies, dirty: plan.source !== 'sample' && !copies.length };
    };
    const { comparison } = state;
    return { ...update(state), comparison: comparison && { ...comparison, ...update(comparison) } };
}

export const useStore = create<PlanStore>((set, get) => ({
    ...planState(initialData, 'sample'),
    planId: 0,
    error: null, stale: null, comparison: null,
    setData: (input, source = 'file') => {
        // External data is committed only after both validation and simulation succeed.
        const { plan, notes } = repairPlan(input);
        set({ ...planState(plan, source), planId: get().planId + 1, error: null, stale: null, comparison: null });
        return notes;
    },
    updateData: updater => {
        const previous = get();
        const data = updater(previous.data);
        if (data !== previous.data) {
            const source = previous.source === 'sample' ? 'plan' : previous.source;
            const next = evaluate(data);
            const stale = next.error ? previous.stale ?? { data: previous.data, results: previous.results } : null;
            set({ ...next, stale, source, dirty: true, copies: [] });
        }
    },
    reset: () => { get().setData(initialData, 'sample'); },
    markSaved: (data, destination) => set(state => syncCopies(state, destination, data)),
    forgetSaved: destination => set(state => syncCopies(state, destination)),
    pin: () => {
        const { data, results, error, copies, dirty, source } = get();
        if (!error) set({ comparison: { data, results, copies, dirty, source, external: false } });
    },
    compareWith: (input, source = 'file') => {
        const { plan, notes } = repairPlan(input);
        set({ comparison: { ...planState(plan, source), external: true } });
        return notes;
    },
    restore: () => {
        const { comparison } = get();
        if (comparison) {
            const { data, results, copies, dirty, source } = comparison;
            const planId = comparison.external ? get().planId + 1 : get().planId;
            set({ data, results, copies, source, planId, error: null, stale: null, dirty, comparison: null });
        }
    },
    unpin: () => set({ comparison: null })
}));
