import { beforeEach, expect, it, vi } from 'vitest';
import type { ProjectData } from '../types';

const maybeSingle = vi.fn();
const chain = {
    insert: vi.fn(() => chain),
    update: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    select: vi.fn(() => chain),
    maybeSingle,
};
const from = vi.fn(() => chain);
vi.mock('./supabaseClient', () => ({ supabase: { from } }));

const { MAX_SETTINGS_BYTES, saveUserSettings, settingsByteLength } = await import('./userSettingsRepository');

beforeEach(() => {
    vi.clearAllMocks();
});

const plan = (note: string) => ({ note } as unknown as ProjectData);

it('refuses to upload a plan over the size limit without calling the database', async () => {
    const big = plan('x'.repeat(MAX_SETTINGS_BYTES));
    expect(settingsByteLength(big)).toBeGreaterThan(MAX_SETTINGS_BYTES);
    await expect(saveUserSettings('user', big, 'v1')).rejects.toThrow('大きすぎる');
    expect(from).not.toHaveBeenCalled();
});

it('counts bytes, not characters, for Japanese text', () => {
    expect(settingsByteLength('あ')).toBe(5);
});

it('reports the database size check as a size error', async () => {
    maybeSingle.mockResolvedValueOnce({ data: null, error: { code: '23514' } });
    await expect(saveUserSettings('user', plan('small'), 'v1')).rejects.toThrow('大きすぎる');
});

it('saves a normal plan and returns the new version', async () => {
    maybeSingle.mockResolvedValueOnce({ data: { updated_at: 'v2' }, error: null });
    await expect(saveUserSettings('user', plan('small'), null)).resolves.toBe('v2');
    expect(chain.insert).toHaveBeenCalledOnce();
});
