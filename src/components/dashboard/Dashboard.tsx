import { lazy, Suspense, useCallback, useDeferredValue, useMemo, useState, useSyncExternalStore } from 'react';
import { ArrowLeftRight, CalendarDays, FolderOpen, LayoutDashboard, PanelRightOpen, Plus, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { projection } from '../../lib/projection';
import { useStore } from '../../store';
import type { CloudPlan } from '../../lib/useCloudPlan';
import type { Section } from '../../lib/sections';
import { Modal } from '../Modal';
import { NewPlan } from '../editor/NewPlan';
import { Report } from './Report';
import { Guide } from './Guide';
import { RecoveryBoundary } from '../RecoveryBoundary';
import { loadEditor } from '../deferred';

const DataEditor = lazy(loadEditor);
const desktop = () => window.matchMedia('(min-width: 1200px)');
const subscribe = (callback: () => void) => {
    const query = desktop();
    query.addEventListener('change', callback);
    return () => query.removeEventListener('change', callback);
};
const labels = { sample: 'サンプル', plan: 'マイプラン', file: 'JSONから読込', device: '端末から読込', cloud: 'クラウドから読込' };

export function Dashboard({ cloud }: { cloud: CloudPlan }) {
    const plan = useStore();
    const { data, dirty, source, error, results, comparison, pin, unpin, restore } = plan;
    // An entry appears at once. The report follows, and a newer entry interrupts its rendering.
    const shown = useDeferredValue(plan);
    // While an entry has an error, the last valid result stays in place.
    const valid = shown.stale ?? shown;
    const [newPlan, setNewPlan] = useState(false);
    const [section, select] = useState<Section>('household');
    const [expanded, setExpanded] = useState(false);
    const wide = useSyncExternalStore(subscribe, () => desktop().matches);
    const [overview, setOverview] = useState(false);
    const [selection, setSelection] = useState<{ planId: number; year: number }>();
    const year = selection?.planId === shown.planId ? selection.year : undefined;
    const summary = useMemo(() => projection(valid.results, year), [valid.results, year]);
    const choose = useCallback((year: number) => setSelection({ planId: shown.planId, year }), [shown.planId]);
    const sidebar = wide && !overview;
    const edit = useCallback((key: Section) => {
        select(key);
        if (!sidebar) setExpanded(true);
    }, [sidebar]);
    const review = useCallback(() => setExpanded(true), []);
    const { startAge, endAge, baseYear, deathAge } = data.settings;
    const overlap = comparison && results.length > 0 && comparison.results[0].year <= results[results.length - 1].year
        && comparison.results[comparison.results.length - 1].year >= results[0].year;
    const panel = <RecoveryBoundary name="編集画面" close={expanded ? () => setExpanded(false) : undefined}>
        <Suspense fallback={<p role="status">編集画面を準備しています…</p>}>
            <DataEditor section={section} select={select} toggle={() => setExpanded(!expanded)}
                cloud={cloud} expanded={expanded} year={summary.selected.year} />
        </Suspense>
    </RecoveryBoundary>;

    return <>
        <header className="app-header">
            <div className="header-content">
                <div className="brand"><img src="/mark.svg" width={35} height={35} alt="" />Life2Sim</div>
                <span className="brand-description">ライフプランシミュレーター</span>
                <div className="header-actions">
                    {dirty && <span className="unsaved">未保存</span>}
                    <button className="layout-toggle" aria-pressed={overview} onClick={() => setOverview(!overview)}
                        aria-label={overview ? '通常表示に戻す' : '全体表示'}
                        title={overview ? '通常表示に戻す' : '試算条件を一覧にし、結果を横幅いっぱいに表示'}>
                        {overview ? <PanelRightOpen size={17} /> : <LayoutDashboard size={17} />}
                        {overview ? '通常' : '全体'}<span className="optional">表示</span>
                    </button>
                    <button onClick={() => setNewPlan(true)} aria-label="新しいプランを作る">
                        <Plus size={17} />新規<span className="optional">プラン</span>
                    </button>
                    <button onClick={() => edit('storage')} aria-label="保存・読込を開く" className={dirty ? 'save-dirty' : ''}>
                        <FolderOpen size={17} />保存<span className="optional">・読込</span>
                    </button>
                    {!sidebar && <button className="primary" onClick={() => edit(section)} aria-label="試算条件を編集">
                        <SlidersHorizontal size={17} />編集
                    </button>}
                </div>
            </div>
        </header>
        <div className={overview ? 'layout overview' : 'layout'}>
            <main className={shown.stale ? 'workspace stale' : 'workspace'}>
                <div className="report-header">
                    <div>
                        <div className="title">
                            <h1>ライフプラン</h1>
                            <span className="source">{labels[source]}</span>
                        </div>
                        <p className={error ? 'period negative' : 'period'}><CalendarDays size={15} />
                            {error ? '入力を確認してください。直前の結果を表示しています。' : startAge + '〜' + endAge + '歳 ' + baseYear + '〜' + results[results.length - 1].year + '年'}
                        </p>
                    </div>
                    {!comparison && <button onClick={pin} disabled={!!error} className="pin">
                        <ArrowLeftRight size={17} />比較を始める
                    </button>}
                </div>
                {error && !sidebar && <div className="error entry-error">
                    <span>{error}</span><button onClick={review}>入力内容を確認</button>
                </div>}
                {source === 'sample' && !dirty && !comparison && <div className="sample-banner">
                    <span>3人家族のサンプルを表示中です。</span>
                    <button className="text-action" onClick={() => setNewPlan(true)}>自分の条件で始める<span aria-hidden>→</span></button>
                </div>}
                {!!deathAge && <button className="scenario" onClick={() => edit('events')}>もしもの試算 本人が{deathAge}歳で死亡する想定 変更</button>}
                {comparison && <div className="comparison">
                    <div>
                        <strong><ArrowLeftRight size={16} />{comparison.external ? '別のプランと比較中' : '変更前と比較中'}</strong>
                        <p>{!overlap && !error ? '試算期間に重なりがありません。「家族・期間」で開始年と終了年齢を確認してください。'
                            : '同じ西暦の差額を表示します。比較元はこの画面でのみ保持します。'}</p>
                        {comparison.external && <p>比較元の期間 {comparison.results[0].year}〜{comparison.results[comparison.results.length - 1].year}年</p>}
                    </div>
                    <div className="button-row">
                        <button onClick={() => {
                            if (comparison.data === data || window.confirm('現在の入力を破棄し、比較元の条件を適用しますか？')) restore();
                        }}><RotateCcw size={15} />{comparison.external ? '比較元を採用' : '元に戻す'}</button>
                        <button onClick={unpin}><X size={15} />比較を終了</button>
                    </div>
                </div>}
                <RecoveryBoundary key={shown.planId} name="試算結果">
                    <Report data={valid.data} results={valid.results} comparison={shown.comparison} stale={!!shown.stale}
                        edit={edit} summary={summary} choose={choose} overview={overview} />
                </RecoveryBoundary>
                <Guide cloud={cloud.available} />
            </main>
            {sidebar && !expanded && <aside className="sidebar" aria-label="試算条件">{panel}</aside>}
        </div>
        {expanded && <Modal title="試算条件" close={() => setExpanded(false)} className="editor-modal">{panel}</Modal>}
        {newPlan && <NewPlan close={() => setNewPlan(false)} />}
    </>;
}
