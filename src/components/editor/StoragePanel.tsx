import { useEffect, useRef, useState } from 'react';
import { Cloud, Download, FileText, HardDrive, Upload } from 'lucide-react';
import { useStore, parseFile } from '../../store';
import type { CloudPlan } from '../../lib/useCloudPlan';
import { loadDevice, removeDevice, saveDevice, deviceHasPlan, readPlanFile } from '../../lib/settingsAdapter';
import { usePlanNotice } from '../../lib/usePlanNotice';
import { downloadText } from '../../lib/download';
import { parameterText, consultationText } from '../../lib/exportPlan';

function CloudStorage({ cloud }: { cloud: CloudPlan }) {
    const { available, user, run, busy, notice } = cloud;
    const error = useStore(s => s.error);
    if (!available) return <p className="hint">クラウド連携はこの環境では未設定です。ログインなしで利用できます。</p>;
    return <section>
        <h3><Cloud size={17} />クラウド</h3>
        {user ? <>
            <p className="hint">ログイン中 {user.email ?? 'Googleアカウント'}<br />
                このアカウントに1件保存できます。ログアウト後も画面の入力と端末保存は残ります。</p>
            <div className="button-row">
                <button disabled={busy || !!error} onClick={() => run('save')}>クラウドに保存</button>
                <button disabled={busy} onClick={() => run('load')}>読み込む</button>
                <button className="text-action danger" disabled={busy} onClick={() => run('remove')}>保存データを削除</button>
                <button className="text-action" disabled={busy} onClick={() => run('logout')}>ログアウト</button>
            </div>
        </> : <>
            <p className="hint">ログインするとページが切り替わります。必要なプランを先に保存してください。家計情報は保存を選んだときに送信します。</p>
            <button disabled={busy} onClick={() => run('login')}>Googleでログイン</button>
        </>}
        {busy && <p role="status">通信中…</p>}
        {notice.text && <p className={notice.failed ? 'error' : 'notice'} role={notice.failed ? 'alert' : 'status'}>{notice.text}</p>}
    </section>;
}

export function StoragePanel({ cloud }: { cloud: CloudPlan }) {
    const { planId, data, results, error, setData, markSaved, dirty, comparison, reset } = useStore();
    const [notice, setNotice] = usePlanNotice();
    const [loading, setLoading] = useState(false);
    const [draft, setDraft] = useState<{ planId: number; value: string }>();
    const text = draft?.planId === planId ? draft.value : '';
    const setText = (value: string) => setDraft(value ? { planId, value } : undefined);
    const input = useRef<HTMLInputElement>(null);
    const compareInput = useRef<HTMLInputElement>(null);
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);
    const success = (text: string) => setNotice({ text, failed: false });
    const fail = (e: unknown) => setNotice({
        text: e instanceof Error && !(e instanceof DOMException) ? e.message : '処理できませんでした。ブラウザーの保存設定や空き容量を確認してください。',
        failed: true
    }, planId);
    const replace = () => (!dirty && !comparison) || window.confirm('現在の変更と比較用のプランを破棄して読み込みますか？');

    const compare = (candidate: unknown, source: 'file' | 'plan' = 'file') => {
        if (comparison && !window.confirm('現在の比較元を別のプランに置き換えますか？')) return;
        useStore.getState().compareWith(candidate, source);
        success('比較元に設定しました。現在の入力内容はそのままです。');
    };
    const read = async (file?: File, compareOnly = false) => {
        if (!file || loading) return;
        setLoading(true);
        setNotice({ text: '', failed: false });
        try {
            const next = await readPlanFile(file);
            if (!mounted.current) return;
            const state = useStore.getState();
            if (state.planId !== planId) return;
            if (data !== state.data || comparison !== state.comparison) throw new Error('編集中の内容が変わりました。もう一度読み込んでください。');
            if (compareOnly) return compare(next);
            if (!replace()) return;
            setData(next, 'file');
            success('JSONからプランを読み込みました。');
        } catch (e) {
            if (mounted.current && useStore.getState().planId === planId) fail(e);
        } finally {
            if (mounted.current) setLoading(false);
        }
    };
    const device = (action: 'save' | 'load' | 'remove') => {
        try {
            if (action === 'load') {
                const plan = loadDevice();
                if (!replace()) return;
                setData(plan, 'device');
                success('この端末から読み込みました。');
            } else if (action === 'save') {
                if (deviceHasPlan() && !window.confirm('この端末に保存済みのプランを上書きしますか？')) return;
                saveDevice(data);
                markSaved(data, 'device');
                success('このブラウザーに保存しました。');
            } else {
                if (!deviceHasPlan()) throw new Error('端末に削除するプランはありません。');
                if (!window.confirm('この端末に保存したプランを削除しますか？ 画面の入力は残ります。')) return;
                removeDevice();
                useStore.getState().forgetSaved('device');
                success('このブラウザーの保存データを削除しました。');
            }
        } catch (e) {
            fail(e);
        }
    };
    const download = (format: 'json' | 'txt' | 'md') => {
        try {
            if (format === 'json') {
                downloadText('life-plan', format, JSON.stringify(data, null, 2));
                markSaved(data, 'file');
            } else if (format === 'txt') downloadText('life-plan-params', format, parameterText(data));
            else downloadText('life-plan-ai-review', format, consultationText(data, results, __LIFE2SIM_PROMPT__));
            success('ダウンロードを開始しました。保存先を確認してください。');
        } catch (e) {
            fail(e);
        }
    };

    return <div className="storage">
        <p className="hint">再読み込みでは入力が残りますが、タブを閉じると消えます。残すプランは保存してください。保存対象は現在の入力条件です。比較用のプランは含まれません。</p>
        {notice.text && <p role={notice.failed ? 'alert' : 'status'} className={notice.failed ? 'error' : 'notice'}>{notice.text}</p>}
        <section>
            <h3><Download size={17} />ファイル</h3>
            <p className="hint">家族や資産の情報が含まれます。再編集にはJSONを使います。</p>
            <button className="primary" onClick={() => download('json')} disabled={!!error}>JSONで保存</button>
            <input type="file" ref={input} accept=".json,application/json" hidden aria-label="JSONファイルを選択"
                onChange={event => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = '';
                    void read(file);
                }} />
            <button className="drop-zone" disabled={loading} onClick={() => input.current?.click()}
                onDragOver={e => e.preventDefault()} onDrop={event => {
                    event.preventDefault();
                    void read(event.dataTransfer.files[0]);
                }}><Upload size={16} />{loading ? '読み込み中…' : 'JSONを選択 / ドロップして読込'}</button>
            <input type="file" ref={compareInput} accept=".json,application/json" hidden aria-label="比較元JSONファイルを選択"
                onChange={event => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = '';
                    void read(file, true);
                }} />
            <button disabled={loading || !!error} onClick={() => compareInput.current?.click()}>別のJSONと比較する</button>
        </section>
        <details className="sub-fields">
            <summary>JSONテキストで受け渡す</summary>
            <p className="hint">ファイルを選べない端末では、設定を表示してコピーするか、保存しておいたJSONを貼り付けて読み込めます。</p>
            <textarea rows={6} aria-label="設定JSON" spellCheck={false} autoComplete="off" value={text}
                onChange={e => setText(e.target.value)} onFocus={e => e.target.select()} />
            <div className="button-row">
                <button disabled={!!error} onClick={() => {
                    if (!text || window.confirm('テキスト欄を現在の設定で置き換えますか？')) setText(JSON.stringify(data, null, 2));
                }}>現在の設定を表示</button>
                <button disabled={!text.trim()} onClick={() => {
                    try {
                        const next = parseFile(text);
                        if (!replace()) return;
                        setData(next, 'plan');
                        setText('');
                        success('貼り付けたJSONを読み込みました。');
                    } catch (e) { fail(e); }
                }}>テキストから読込</button>
                <button disabled={!text.trim() || !!error} onClick={() => {
                    try { compare(parseFile(text), 'plan'); } catch (e) { fail(e); }
                }}>比較元に設定</button>
            </div>
        </details>
        <section>
            <h3><HardDrive size={17} />この端末</h3>
            <p className="hint">このブラウザーに1件保存します。共有端末ではほかの人にも内容が見える場合があります。</p>
            <div className="button-row">
                <button disabled={!!error} onClick={() => device('save')}>端末に保存</button>
                <button onClick={() => device('load')}>端末から読込</button>
                <button className="text-action danger" onClick={() => device('remove')}>端末の保存データを削除</button>
            </div>
        </section>
        <CloudStorage cloud={cloud} />
        <section>
            <h3><FileText size={17} />確認・相談用</h3>
            <p className="hint">相談用は氏名・口座名・イベント名などを置き換えます。生年・収支・資産額は残ります。共有前に内容を確認してください。AIへの自動送信はありません。</p>
            <div className="button-row">
                <button disabled={!!error} onClick={() => download('txt')}>設定一覧 TXT</button>
                <button disabled={!!error} onClick={() => download('md')}>AI相談用 MD</button>
            </div>
        </section>
        <button className="text-action" onClick={() => {
            if (replace()) {
                reset();
                success('サンプルに戻しました。');
            }
        }}>サンプルに戻す</button>
    </div>;
}
