// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { initialData } from '../store/initialData';
import { useStore } from '../store';
import { saveDevice, loadDevice, removeDevice, readPlanFile, deviceHasPlan } from './settingsAdapter';
import { consultationText } from './exportPlan';

afterEach(() => {
    localStorage.clear();
    useStore.getState().reset();
});

describe('explicit local storage', () => {
    it('only replaces a plan after an explicit validated restore', () => {
        const { data, setData, updateData } = useStore.getState();
        expect(deviceHasPlan()).toBe(false);
        saveDevice(data);
        expect(deviceHasPlan()).toBe(true);
        updateData(d => ({ ...d, incomes: [] }));
        expect(useStore.getState().data.incomes).toHaveLength(0);
        setData(loadDevice(), 'device');
        expect(useStore.getState().data).toEqual(data);
        removeDevice();
        expect(deviceHasPlan()).toBe(false);
        expect(() => loadDevice()).toThrow();
        expect(useStore.getState().data).toEqual(data);
    });

    it('handles UTF-8 with BOM, rejects bad data, and leaves the working plan intact', async () => {
        const file = (body: string, name = 'plan.json') => new File([body], name);
        const { data } = useStore.getState();
        await expect(readPlanFile(file('\uFEFF' + JSON.stringify(data)))).resolves.toEqual(data);
        await expect(readPlanFile(file('no'))).rejects.toThrow(/JSON/);
        await expect(readPlanFile(file('{}'))).rejects.toThrow();
        await expect(readPlanFile(file('{}', 'plan.txt'))).rejects.toThrow(/JSON/);
        expect(useStore.getState().data).toBe(data);
    });

    it('masks names in the consultation and retains the project', () => {
        const { results } = useStore.getState();
        const data = structuredClone(initialData);
        data.people[0].name = 'プライベートな名前';
        expect(consultationText(data, results, '相談')).not.toContain(data.people[0].name);
        expect(data.people[0].name).toBe('プライベートな名前');
    });
});

it('masks free text and identifiers in consultation settings and results without altering the plan', () => {
    const data = structuredClone(initialData);
    data.people[0].id = 'private-person';
    data.incomes[0].personId = data.people[0].id;
    data.incomes[0].name = 'private-employer';
    data.assets[0].name = 'private-bank';
    data.assets[0].id = 'private-bank-id';
    data.housing.danshinType = 'private-lender';
    data.educationPlans[0].stages![0].category = 'private-school';
    data.personalFixedCosts[0].name = 'private-subscription';
    data.events[0].name = 'private-event';
    const results = structuredClone(useStore.getState().results);
    const last = results[results.length - 1];
    last.assets.byCategory = { 'private-bank-id': 123 };
    last.events = ['private-event'];
    const text = consultationText(data, results, '相談');
    expect(text).not.toContain('private-');
    expect(text).toContain('loan_balance');
    expect(text).toContain('利用可能額が0以下になる年齢');
    expect(text).toContain('"personId": "p1"');
    expect(last.events[0]).toBe('private-event');
    expect(data.assets[0].name).toBe('private-bank');
});
