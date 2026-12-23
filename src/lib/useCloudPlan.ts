import { useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from './supabaseClient';
import { deleteUserSettings, fetchUserSettings, saveUserSettings } from './userSettingsRepository';
import { usePlanNotice } from './usePlanNotice';
import { describeRepairs } from './repairPlan';
import { useStore } from '../store';

export function useCloudPlan() {
    const [user, setUser] = useState<User | null>(null);
    const [busy, setBusy] = useState(!!supabase);
    const [notice, setNotice] = usePlanNotice();
    const session = useRef({ id: '', version: undefined as string | null | undefined });

    useEffect(() => {
        if (!supabase) return;
        const { data } = supabase.auth.onAuthStateChange((event, current) => {
            const id = current?.user.id ?? '';
            if (session.current.id !== id) {
                session.current = { id, version: undefined };
                setNotice({ text: '', failed: false });
                setBusy(false);
            }
            setUser(current?.user ?? null);
            if (event === 'INITIAL_SESSION') setBusy(false);
        });
        return () => data.subscription.unsubscribe();
    }, [setNotice]);

    async function run(action: 'login' | 'logout' | 'load' | 'save' | 'remove') {
        if (!supabase || busy) return;
        const start = useStore.getState();
        const owner = session.current;
        const active = () => session.current === owner;
        setBusy(true);
        setNotice({ text: '', failed: false });
        try {
            if (action === 'login') {
                if (start.dirty || start.comparison) throw new Error('ログインで画面が切り替わります。先にJSONなどで保存し、比較を終了してください。');
                const { error } = await supabase.auth.signInWithOAuth({
                    provider: 'google', options: { redirectTo: window.location.origin + window.location.pathname }
                });
                if (error) throw new Error('ログイン画面を開けませんでした。');
                return;
            }
            if (action === 'logout') {
                const { error } = await supabase.auth.signOut({ scope: 'local' });
                if (error) throw new Error('ログアウトできませんでした。');
                return;
            }
            if (!owner.id || owner.id !== user?.id) throw new Error('もう一度ログインしてください。');
            if (action === 'save' && start.error) throw new Error(start.error);
            const stored = await fetchUserSettings(owner.id);
            if (!active() || useStore.getState().planId !== start.planId) return;
            if (useStore.getState().data !== start.data || useStore.getState().comparison !== start.comparison) {
                throw new Error('操作中にプランが変更されました。内容を確認してやり直してください。');
            }
            const version = stored?.updated_at ?? null;
            const label = version ? new Date(version).toLocaleString('ja-JP') + 'のプラン' : '';
            if (action === 'load') {
                if (!stored) throw new Error('クラウドにはまだプランがありません。');
                if (!window.confirm('現在の入力と比較を破棄して、クラウドの' + label + 'を読み込みますか？')) return;
                const notes = start.setData(stored.settings, 'cloud');
                owner.version = version;
                setNotice({ text: 'クラウドから読み込みました。' + describeRepairs(notes), failed: false });
                return;
            }
            if (owner.version !== undefined && owner.version !== version) {
                throw new Error('ほかの画面で変更されています。手元のプランをJSONで保存し、読み込み直してください。');
            }
            if (action === 'remove') {
                if (!version) throw new Error('クラウドに削除するプランはありません。');
                if (!window.confirm('クラウドの' + label + 'を削除しますか？ この操作は元に戻せません。')) return;
                await deleteUserSettings(owner.id, version);
                if (active()) {
                    owner.version = null;
                    start.forgetSaved('cloud');
                    setNotice({ text: 'クラウドから削除しました。画面の入力は残ります。', failed: false }, start.planId);
                }
                return;
            }
            const question = stored ? label + 'を上書きしますか？' : '家族・家計の情報を含む現在のプランをクラウドに保存しますか？';
            if (!window.confirm(question)) return;
            const saved = await saveUserSettings(owner.id, start.data, version);
            if (!active()) return;
            owner.version = saved;
            start.markSaved(start.data, 'cloud');
            setNotice({ text: '保存ボタンを押した時点のプランを保存しました。', failed: false }, start.planId);
        } catch (e) {
            if (active()) setNotice({ text: e instanceof Error ? e.message : 'クラウドの操作に失敗しました。', failed: true }, start.planId);
        } finally {
            if (active()) setBusy(false);
        }
    }
    return { available: !!supabase, user, busy, notice, run };
}

export type CloudPlan = ReturnType<typeof useCloudPlan>;
