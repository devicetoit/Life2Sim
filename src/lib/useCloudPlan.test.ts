// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useStore } from '../store';
import { useCloudPlan } from './useCloudPlan';
import type { StoredPlan } from './userSettingsRepository';

type AuthListener = (event: string, session: null | { user: { id: string } }) => void;
const remote = vi.hoisted(() => ({
    listen: vi.fn<(listener: AuthListener) => unknown>(),
    fetch: vi.fn<() => Promise<StoredPlan | null>>(),
    save: vi.fn<() => Promise<string>>(),
    remove: vi.fn(),
    unsubscribe: vi.fn()
}));

vi.mock('./supabaseClient', () => ({
    supabase: { auth: { onAuthStateChange: remote.listen } }
}));
vi.mock('./userSettingsRepository', () => ({
    fetchUserSettings: remote.fetch, saveUserSettings: remote.save, deleteUserSettings: remote.remove
}));

const app = useStore.getState;
const version = '2026-12-10T00:00:00.000Z';

beforeEach(() => {
    app().reset();
    remote.listen.mockImplementation(listener => {
        listener('INITIAL_SESSION', { user: { id: 'first' } });
        return { data: { subscription: { unsubscribe: remote.unsubscribe } } };
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.resetAllMocks();
});

it('never fetches or creates on login, or replaces an edited plan on session changes', () => {
    const { result, unmount } = renderHook(useCloudPlan);
    const start = app().data;
    expect(result.current.user?.id).toBe('first');
    act(() => remote.listen.mock.calls[0][0]('SIGNED_IN', { user: { id: 'second' } }));
    expect(app().data).toBe(start);
    expect(remote.fetch).not.toHaveBeenCalled();
    expect(remote.save).not.toHaveBeenCalled();
    unmount();
    expect(remote.unsubscribe).toHaveBeenCalledOnce();
});

it('refuses to overwrite a different version or delete it after another writer saves', async () => {
    const { result } = renderHook(useCloudPlan);
    remote.fetch.mockResolvedValue({ settings: app().data, updated_at: version });
    await act(() => result.current.run('load'));
    expect(app().source).toBe('cloud');
    remote.fetch.mockResolvedValue({ settings: app().data, updated_at: '2026-12-11T00:00:00.000Z' });
    await act(() => result.current.run('save'));
    expect(result.current.notice.failed).toBe(true);
    await act(() => result.current.run('remove'));
    expect(remote.save).not.toHaveBeenCalled();
    expect(remote.remove).not.toHaveBeenCalled();
});

it('keeps pending edits if either the session or working data changes in flight', async () => {
    const { result } = renderHook(useCloudPlan);
    const before = app().data;
    let resolve!: (value: StoredPlan) => void;
    remote.fetch.mockImplementation(() => new Promise(done => { resolve = done; }));
    await act(async () => {
        const pending = result.current.run('load');
        remote.listen.mock.calls[0][0]('SIGNED_IN', { user: { id: 'second' } });
        resolve({ settings: { ...before, incomes: [] }, updated_at: version });
        await pending;
    });
    expect(app().data).toBe(before);
    await act(async () => {
        const pending = result.current.run('load');
        app().updateData(d => ({ ...d, events: [] }));
        resolve({ settings: before, updated_at: version });
        await pending;
    });
    expect(result.current.notice.failed).toBe(true);
    expect(app().data.events).toHaveLength(0);
    expect(app().dirty).toBe(true);
});

it('does not mark newer edits as saved and keeps data on invalid server responses', async () => {
    const { result } = renderHook(useCloudPlan);
    remote.fetch.mockResolvedValue(null);
    const before = app().data;
    remote.save.mockImplementation(async () => {
        app().updateData(d => ({ ...d, events: [] }));
        return version;
    });
    await act(() => result.current.run('save'));
    expect(remote.save).toHaveBeenCalledWith('first', before, null);
    expect(app().dirty).toBe(true);
    const edited = app().data;
    remote.fetch.mockResolvedValue({ settings: {}, updated_at: version });
    await act(() => result.current.run('load'));
    expect(result.current.notice.failed).toBe(true);
    expect(app().data).toBe(edited);
});
