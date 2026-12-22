import { useEffect, useRef } from 'react';
import { Download } from 'lucide-react';
import type { AnnualResult } from '../../types';
import { annualColumns, annualCsv, type AnnualGroup } from '../../lib/annualColumns';
import { downloadText } from '../../lib/download';
import { formatAmount } from '../../lib/format';
import type { Comparison } from '../../lib/projection';

interface Props {
    results: AnnualResult[];
    baseline: Comparison;
    selected: AnnualResult;
    choose: (year: number) => void;
    group: AnnualGroup;
    setGroup: (group: AnnualGroup) => void;
    overview: boolean;
    jump: (year: number) => void;
}

export default function AnnualTable({ results, selected, choose, baseline, group, setGroup, overview, jump }: Props) {
    const groups = annualColumns(baseline);
    const columns = groups[group];
    const wrap = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (wrap.current) wrap.current.scrollLeft = 0;
    }, [group]);
    useEffect(() => {
        const active = wrap.current?.querySelector('tr[aria-current="true"]');
        const el = wrap.current;
        if (active instanceof HTMLElement && el) {
            const top = active.offsetTop - 44;
            if (top < el.scrollTop || top + 88 > el.scrollTop + el.clientHeight) {
                el.scrollTop = Math.max(0, top - el.clientHeight / 2 + 44);
            }
        }
    }, [selected.year, overview]);

    return <section aria-label="年次表">
        <div className="table-controls">
            <label>表示項目
                <select aria-label="年次表の表示項目" value={group} onChange={e => setGroup(e.currentTarget.value as AnnualGroup)}>
                    {Object.keys(groups).map(key => <option key={key}>{key}</option>)}
                </select>
            </label>
            <button onClick={() => downloadText('life-plan-annual', 'csv', annualCsv(results, baseline))}>
                <Download size={16} />全項目CSV
            </button>
        </div>
        <div ref={wrap} tabIndex={0} className={overview ? 'table-scroll tall' : 'table-scroll'} role="region" aria-label="年次表をスクロール">
            <table>
                <caption className="sr-only">各年末の{group} 単位は万円</caption>
                <thead><tr><th scope="col">年齢 / 西暦</th>
                    {columns.map(c => <th key={c.label} scope="col">{c.label}</th>)}
                </tr></thead>
                <tbody>
                    {results.map(r => <tr key={r.year} aria-current={selected.year === r.year}>
                        <th scope="row"><button onClick={() => (overview ? jump : choose)(r.year)}>{r.age}歳 <small>{r.year}</small></button></th>
                        {columns.map(({ label, get }) => {
                            const value = get(r);
                            return <td key={label} className={value != null && value < 0 ? 'negative' : ''}>
                                {value == null ? '—' : formatAmount(value)}
                            </td>;
                        })}
                    </tr>)}
                </tbody>
            </table>
        </div>
        <p className="hint">年齢を選ぶと下の内訳が変わります。左右にスクロールして全列を確認できます。金額は万円単位です。</p>
    </section>;
}
