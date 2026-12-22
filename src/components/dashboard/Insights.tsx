import { useEffect, useState } from 'react';
import { CloudRain, Lightbulb, Scale } from 'lucide-react';
import type { AnnualResult, ProjectData } from '../../types';
import { explain, findImprovements, type Idea, type Improvements } from '../../lib/insights';
import { formatSigned, formatWholeMan as man } from '../../lib/format';

interface Props {
    data: ProjectData;
    results: AnnualResult[];
    disabled: boolean;
    comparing: boolean;
    tryIdea: (idea: Idea) => void;
}

function Flow({ title, items, max }: { title: string; items: { label: string; value: number }[]; max: number }) {
    const total = items.reduce((sum, i) => sum + i.value, 0);
    return <div>
        <h3>{title}<strong>{man(total)}</strong></h3>
        <dl>{items.map(({ label, value }) => <div key={label}>
            <dt>{label}</dt><dd>{man(value)}</dd>
            <span className="flow-bar" aria-hidden><i style={{ width: value / max * 100 + '%' }} /></span>
        </div>)}</dl>
    </div>;
}

function Reasons({ results }: { results: AnnualResult[] }) {
    const { incoming, outgoing, peak, last, retired } = explain(results);
    const max = Math.max(1, ...incoming.map(i => i.value), ...outgoing.map(i => i.value));
    const gap = retired && retired.income - retired.spending;
    return <section className="insight" aria-labelledby="reasons-title">
        <h2 id="reasons-title"><Scale size={18} />この結果になる理由</h2>
        <ul>
            <li>{peak === last ? '資産は' + last.age + '歳の時点で最も多くなります。'
                : '資産は' + peak.age + '歳の' + man(peak.assets.total) + 'が最も多く、' + last.age + '歳には' + man(last.assets.total) + 'になります。'}</li>
            {retired && gap != null && <li>給与がなくなる本人{retired.age}歳からは、年平均の収入{man(retired.income)}に対して支出が{man(retired.spending)}。
                {gap < 0 ? '毎年平均' + man(-gap) + 'を資産から補います。' + (retired.returns > -gap ? 'ただし運用益が年平均' + man(retired.returns) + 'あり、不足を上回ります。' : '') : '収入の範囲に収まります。'}</li>}
        </ul>
        <div className="flows">
            <Flow title="入るお金" items={incoming} max={max} />
            <Flow title="出るお金" items={outgoing} max={max} />
        </div>
        <p className="hint">全期間の合計です。入るお金から出るお金を引くと、{last.age}歳の資産{man(last.assets.total)}になります。</p>
    </section>;
}

type Found = Improvements;

function effect(now?: number, next?: number) {
    if (now == null) return '';
    if (next == null) return '・期間内の不足なし';
    return next === now ? '・不足は' + next + '歳のまま' : '・不足は' + now + '歳→' + next + '歳' + (next < now ? '（早まる）' : '');
}

function Ideas({ found, current, disabled, lastAge, comparing, tryIdea }: {
    found?: Found; current: boolean; lastAge: number;
} & Pick<Props, 'disabled' | 'comparing' | 'tryIdea'>) {
    return <section className="insight" aria-labelledby="ideas-title" aria-busy={!current}>
        <h2 id="ideas-title"><Lightbulb size={18} />条件を変えるとどうなるか</h2>
        {!found ? <p className="hint">効果を計算しています…</p> : <>
            {found.shortage != null && <p className="notice">
                {found.shortage}歳で使えるお金が足りなくなります。
                {found.cut != null ? '生活費だけで補うなら、全期間で月' + found.cut + '万円の節約が必要です。'
                    : '生活費の節約だけでは補えません。収入や住まいの条件も見直してください。'}
            </p>}
            {found.ideas.length ? <ul className="ideas">{found.ideas.map(idea => <li key={idea.id}>
                <span><strong>{idea.label}</strong>
                    <small>{lastAge}歳の資産 {formatSigned(idea.gain)}万円{effect(found.shortage, idea.shortage)}</small></span>
                <button disabled={!current || disabled} aria-label={idea.label + 'を試す'} onClick={() => tryIdea(idea)}>試す</button>
            </li>)}</ul> : <p className="hint">この条件で試せる見直し案はありません。</p>}
            <p className="hint">1つずつ変えた場合の差で、効果の大きい順です。{comparing
                ? '「試す」を押すと今の条件に重ねて反映します。' : '「試す」を押すと変更前との比較が始まり、「元に戻す」で戻せます。'}</p>
        </>}
    </section>;
}

function Risks({ found, current }: { found: Found; current: boolean }) {
    return <section className="insight risks" aria-labelledby="risks-title" aria-busy={!current}>
        <h2 id="risks-title"><CloudRain size={18} />見込みが外れた場合</h2>
        <ul className="ideas">{found.risks.map(risk => <li key={risk.id}>
            <span><strong>{risk.label}</strong>
                <small>{risk.age}歳の資産 <b className={risk.total < 0 ? 'negative' : ''}>{man(risk.total)}</b></small></span>
            <em className={risk.shortage == null ? '' : 'negative'}>{risk.shortage == null ? '不足なし' : risk.shortage + '歳で不足'}</em>
        </li>)}</ul>
        <p className="hint">1つずつ起きた場合の目安です。今の条件では{found.shortage == null ? '期間内の不足はありません' : found.shortage + '歳で不足します'}。</p>
    </section>;
}

export function Insights({ data, results, disabled, comparing, tryIdea }: Props) {
    const [found, setFound] = useState<{ results: AnnualResult[] } & Found>();
    useEffect(() => {
        // Wait for a pause in typing because every idea runs the whole projection.
        const work = findImprovements(data, results);
        const run = () => {
            const pause = performance.now() + 8;
            do {
                const step = work.next();
                if (step.done) {
                    setFound({ results, ...step.value });
                    return;
                }
            } while (performance.now() < pause);
            timer = setTimeout(run);
        };
        let timer = setTimeout(run, 300);
        return () => clearTimeout(timer);
    }, [data, results]);
    const current = found?.results === results;
    return <div className="insights">
        <Reasons results={results} />
        <Ideas found={found} current={current} disabled={disabled} lastAge={results[results.length - 1].age} comparing={comparing} tryIdea={tryIdea} />
        {found && <Risks found={found} current={current} />}
    </div>;
}
