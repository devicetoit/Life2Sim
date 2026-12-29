import type { ProjectData } from '../types';
import { supabase } from './supabaseClient';

const table = () => {
    if (!supabase) throw new Error('クラウド保存は未設定です。');
    return supabase.from('user_settings');
};

export interface StoredPlan {
    settings: unknown;
    updated_at: string;
}

/** Upper bound checked before upload; the database rejects anything over 256 KiB (see supabase/user_settings.sql). */
export const MAX_SETTINGS_BYTES = 192 * 1024;

const tooLarge = () => new Error('保存データが大きすぎるため、クラウドに保存できません。不要な項目を減らすか、JSONで手元に保存してください。');

export const settingsByteLength = (settings: unknown) => new TextEncoder().encode(JSON.stringify(settings)).length;

const conflict = () => new Error('別の画面で保存内容が変更されました。JSONで手元に保存してから、クラウドの内容を確認してください。');

export async function fetchUserSettings(userId: string): Promise<StoredPlan | null> {
    const { data, error } = await table().select('settings, updated_at').eq('user_id', userId).maybeSingle();
    if (error) throw new Error('クラウドに接続できません。ログイン状態や通信を確認してください。');
    if (!data) return null;
    if (!data.updated_at) throw new Error('保存日時のないデータです。管理者にご確認ください。');
    return { settings: data.settings, updated_at: data.updated_at };
}

export async function saveUserSettings(userId: string, settings: ProjectData, version: string | null): Promise<string> {
    if (settingsByteLength(settings) > MAX_SETTINGS_BYTES) throw tooLarge();
    const row = { settings, updated_at: new Date().toISOString() };
    const query = version === null
        ? table().insert({ ...row, user_id: userId })
        : table().update(row).eq('user_id', userId).eq('updated_at', version);
    const { data, error } = await query.select('updated_at').maybeSingle();
    if (error?.code === '23514') throw tooLarge();
    if (error?.code === '23505' || (!error && !data)) throw conflict();
    if (error || !data?.updated_at) throw new Error('クラウドに保存できません。ログイン状態や通信を確認してください。');
    return data.updated_at;
}

export async function deleteUserSettings(userId: string, version: string) {
    const { data, error } = await table().delete().eq('user_id', userId).eq('updated_at', version)
        .select('updated_at').maybeSingle();
    if (error) throw new Error('クラウドから削除できません。ログイン状態や通信を確認してください。');
    if (!data) throw conflict();
}
