import { beforeEach, expect, it } from 'vitest';
import { useStore } from './index';
import { initialData } from './initialData';
import { parseFile } from '../lib/settingsAdapter';

const state = useStore.getState;
beforeEach(() => state().reset());

it('updates results in the same transaction even on delete', () => {
    state().updateData(d => ({ ...d, incomes: d.incomes.slice(1) }));
    expect(state().results[0].income.self.salary).toBe(0);
});

it('rejects bad imports before changing any data', () => {
    const existing = state();
    for (const invalid of [
        '{', '{}', JSON.stringify({ ...initialData, contributions: undefined }),
        JSON.stringify({ ...initialData, people: initialData.people.slice(1) }),
        JSON.stringify({ ...initialData, settings: { ...initialData.settings, endAge: 15 } }),
        JSON.stringify({ ...initialData, assets: initialData.assets.slice(1) })
    ]) {
        expect(() => state().setData(parseFile(invalid))).toThrow();
        expect(state().data).toBe(existing.data);
        expect(state().results).toBe(existing.results);
    }
});

it('round-trips a complete file', () => {
    const before = state();
    state().setData(parseFile(JSON.stringify(before.data)));
    expect(state().results).toEqual(before.results);
});

it('keeps invalid local edits correctable without showing the old calculation', () => {
    state().updateData(d => ({ ...d, settings: { ...d.settings, endAge: 30 } }));
    expect(state().error).toBeTruthy();
    expect(state().results).toHaveLength(0);
    expect(state().stale?.results.at(-1)?.age).toBe(95);
    state().updateData(d => ({ ...d, settings: { ...d.settings, endAge: 20 } }));
    expect(state().stale?.results.at(-1)?.age).toBe(95);
    state().updateData(d => ({ ...d, settings: { ...d.settings, endAge: 64 } }));
    expect(state().error).toBeNull();
    expect(state().results.at(-1)?.age).toBe(64);
    expect(state().stale).toBeNull();
});

it('reads a separate comparison file without replacing edits or a valid reference on failure', () => {
    state().updateData(d => ({ ...d, incomes: [] }));
    const edited = state();
    state().compareWith(initialData);
    expect(state().data).toBe(edited.data);
    expect(state().dirty).toBe(true);
    const reference = state().comparison;
    expect(reference?.results[0].income.total).toBe(1112);
    expect(() => state().compareWith({})).toThrow();
    expect(state().comparison).toBe(reference);
    state().unpin();
    expect(state().data).toBe(edited.data);
});

it('restores the original saved state when reverting temporary edits', () => {
    state().pin();
    state().updateData(d => ({ ...d, incomes: [] }));
    expect(state().dirty).toBe(true);
    state().restore();
    expect(state().dirty).toBe(false);
    expect(state().source).toBe('sample');
});

it('rejects obsolete references and impossible combinations without changing the current plan', () => {
    const current = state().data;
    const base = structuredClone(initialData);
    for (const data of [
        { ...base, people: [...base.people, base.people[0]] },
        { ...base, assets: [...base.assets, base.assets[1]] },
        { ...base, incomes: [{ ...base.incomes[0], personId: 'unknown' }] },
        { ...base, contributions: [{ ...base.contributions[0], targetAssetIdAfterEnd: 'unknown' }] },
        { ...base, educationPlans: [{ ...base.educationPlans[0], childId: 'p1' }] },
        { ...base, housing: { ...base.housing, price: base.housing.price + 1 } },
        { ...base, settings: { ...base.settings, startAge: 1000 } }
    ]) {
        expect(() => state().setData(data)).toThrow();
        expect(state().data).toBe(current);
    }
});

it('warns when the only saved copy is removed, including a pinned plan', () => {
    state().setData(initialData, 'device');
    state().pin();
    state().forgetSaved('device');
    expect(state().dirty).toBe(true);
    state().restore();
    expect(state().dirty).toBe(true);
    state().markSaved(state().data, 'device');
    state().markSaved(state().data, 'file');
    state().forgetSaved('device');
    expect(state().dirty).toBe(false);
});

it('keeps track of a pinned copy when another plan overwrites storage', () => {
    state().setData(initialData, 'device');
    state().pin();
    state().updateData(d => ({ ...d, events: [] }));
    state().markSaved(state().data, 'device');
    expect(state().dirty).toBe(false);
    state().restore();
    expect(state().dirty).toBe(true);
});

it('treats an adopted comparison from pasted text as unsaved', () => {
    state().compareWith(initialData, 'plan');
    state().restore();
    expect(state().dirty).toBe(true);
});

it('supports decreasing income down to -100% and rejects a lower rate', () => {
    const plan = structuredClone(initialData);
    plan.incomes[1].annualGrowthRate = -0.1;
    state().setData(plan);
    expect(state().results.find(r => r.age === 61)?.income.self.salary).toBeCloseTo(360);
    plan.incomes[1].annualGrowthRate = -1;
    state().setData(plan);
    expect(state().results.find(r => r.age === 61)?.income.self.salary).toBe(0);
    plan.incomes[1].annualGrowthRate = -1.01;
    expect(() => state().setData(plan)).toThrow(/-100%/);
});
