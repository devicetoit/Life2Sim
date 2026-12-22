// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it } from 'vitest';
import { useStore } from '../store';
import { initialData } from '../store/initialData';
import { DRAFT_KEY, keepDraft } from './draft';
import { starterPlan } from './planEdits';

let stop = () => {};
const app = useStore.getState;
const reload = () => {
    stop();
    useStore.setState(useStore.getInitialState(), true);
    stop = keepDraft();
};

beforeEach(() => {
    sessionStorage.clear();
    reload();
});
afterEach(() => stop());

it('restores an edited plan after a reload and marks it unsaved', () => {
    app().setData(starterPlan(40, 500, 100, 10, 5, 2026), 'plan');
    app().updateData(d => ({ ...d, assets: d.assets.map(a => ({ ...a, initialAmount: 777 })) }));
    const edited = app().data;
    reload();
    expect(app().data).toEqual(edited);
    expect(app()).toMatchObject({ source: 'plan', dirty: true });
});

it('keeps the last valid plan while an entry is invalid', () => {
    app().setData(starterPlan(40, 500, 100, 10, 5, 2026), 'plan');
    app().updateData(d => ({ ...d, settings: { ...d.settings, endAge: 10 } }));
    expect(app().error).toBeTruthy();
    reload();
    expect(app().error).toBeNull();
    expect(app().data.settings.endAge).toBe(95);
});

it('keeps a saved plan as saved, and forgets everything on returning to the sample', () => {
    app().setData(starterPlan(40, 500, 100, 10, 5, 2026), 'file');
    reload();
    expect(app()).toMatchObject({ source: 'file', dirty: false });
    app().reset();
    expect(sessionStorage.length).toBe(0);
    expect(localStorage.length).toBe(0);
});

it('ignores a broken draft', () => {
    sessionStorage.setItem(DRAFT_KEY, '{"data":{}}');
    reload();
    expect(app().data).toEqual(useStore.getInitialState().data);
    expect(app().data.people).toHaveLength(initialData.people.length);
    expect(sessionStorage.length).toBe(0);
});
