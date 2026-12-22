import { lazy, memo, Suspense, useMemo, useRef, useState } from 'react';
import { CircleAlert, ChartColumn, ChartNoAxesCombined, Layers, Table, TrendingDown } from 'lucide-react';
import { useStore, type PlanStore } from '../../store';
import type { AnnualGroup } from '../../lib/annualColumns';
import { byYear, type projection } from '../../lib/projection';
import { formatSigned } from '../../lib/format';
import type { Section } from '../../lib/sections';
import { RecoveryBoundary } from '../RecoveryBoundary';
import { ConditionsOverview } from './ConditionsOverview';
import { SummaryCards } from './SummaryCards';
import { YearDetail } from './YearDetail';
import { Assumptions } from './Assumptions';
import { Insights } from './Insights';
import { loadTable } from '../deferred';
import Timeline from '../charts/Timeline';

const AnnualTable = lazy(loadTable);
const views = {
    assets: { name: '資産推移', icon: ChartNoAxesCombined },
    breakdown: { name: '資産内訳', icon: Layers },
    balance: { name: '年間収支', icon: ChartColumn },
    table: { name: '年次表', icon: Table }
};
type View = keyof typeof views;

interface ReportProps extends Pick<PlanStore, 'data' | 'results' | 'comparison' | 'error'> {
    edit: (section: Section) => void;
    summary?: ReturnType<typeof projection>;
    choose: (year: number) => void;
    overview: boolean;
    review: () => void;
}

export const Report = memo(function Report({ data, results, comparison, error, edit, summary, choose, overview, review }: ReportProps) {
    const [view, setView] = useState<View>('assets');
    const [group, setGroup] = useState<AnnualGroup>('概要');
    const [range, setRange] = useState<[number, number] | null>(null);
    const details = useRef<HTMLDivElement>(null);
    const baseline = useMemo(() => byYear(comparison?.results), [comparison]);

    if (!summary) return <section className="invalid" role="alert">
        <CircleAlert size={28} />
        <h2>条件を修正すると試算を再開します</h2>
        <p>{error}</p>
        <button onClick={review}>入力内容を確認</button>
    </section>;

    const { largestDrop, last, selected } = summary;
    const jump = (y: number) => {
        choose(y);
        details.current?.scrollIntoView({ block: 'nearest' });
    };
    const graphKey = [results[0].year, results[0].age, last.age].join('-');
    const change = largestDrop.cashflow.assetChange;
    return <>
        {overview && <ConditionsOverview data={data} selected={selected} edit={edit} />}
        <SummaryCards summary={summary} baseline={baseline} jump={jump} />
        <div className="report-surface">
            <div className="view-bar">
                <div className="view-switch" role="group" aria-label="結果の表示方法">
                    {(Object.keys(views) as View[]).map(id => {
                        const { name, icon: Icon } = views[id];
                        return <button key={id} aria-pressed={id === view} onClick={() => setView(id)}>
                            <Icon size={17} aria-hidden />{name}
                        </button>;
                    })}
                </div>
                <small>単位 万円</small>
            </div>
            {view === 'table'
                ? <RecoveryBoundary name="年次表">
                    <Suspense fallback={<p>年次表を準備しています…</p>}>
                        <AnnualTable results={results} selected={selected} choose={choose} baseline={baseline}
                            group={group} setGroup={setGroup} overview={overview} jump={jump} />
                    </Suspense>
                </RecoveryBoundary>
                : <Timeline key={graphKey} mode={view} results={results} assets={data.assets}
                    baseline={baseline} selected={selected} choose={choose} range={range} setRange={setRange} />}
            <div ref={details} className="details-anchor">
                <YearDetail results={results} selected={selected} choose={choose} baseline={baseline} assets={data.assets} />
            </div>
        </div>
        <Insights data={data} results={results} comparing={!!comparison} tryIdea={idea => {
            const plan = useStore.getState();
            if (!plan.comparison) plan.pin();
            plan.updateData(idea.apply);
            window.scrollTo?.({ top: 0, behavior: 'smooth' });
        }} />
        {change < 0 && <button className="largest-drop" onClick={() => jump(largestDrop.year)}>
            <TrendingDown size={19} />
            <span>資産が最も減る年は<strong>{largestDrop.age}歳</strong>（{largestDrop.year}年） {formatSigned(change)}万円</span>
            <span>内訳を見る</span>
        </button>}
        <Assumptions data={data} results={results} edit={edit} />
        <p className="disclaimer">入力した条件に基づく概算です。年金加入歴や退職後の保険料など、計算の前提をご確認ください。</p>
    </>;
});
