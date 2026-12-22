import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { RotateCcw } from 'lucide-react';
import { formatAmount, formatInteger } from '../../lib/format';
import type { AnnualResult, Asset } from '../../types';
import type { Comparison } from '../../lib/projection';
import { linePath, scale, series, type ChartMode, type Plot } from './plot';
import { AssetChart } from './AssetChart';
import { BalanceChart } from './BalanceChart';

interface ChartProps {
    mode: ChartMode;
    results: AnnualResult[];
    assets: Asset[];
    baseline: Comparison;
    selected: AnnualResult;
    choose: (year: number) => void;
    range: [number, number] | null;
    setRange: (range: [number, number] | null) => void;
}

function Grid({ plot, rows }: { plot: Plot; rows: AnnualResult[] }) {
    const { x, y, ticks, width, height, left, right } = plot;
    const spacing = Math.ceil((width < 500 ? 33 : 48) / plot.pitch);
    const interval = [1, 2, 5, 10, 15, 20, 25, 30, 50].find(n => n >= spacing) ?? 100;
    const tick = (n: number) => Math.abs(n) > 1e6 ? n.toExponential(1) : n % 1 === 0 ? formatInteger(n) : formatAmount(n);
    return <g className="chart-grid">
        {ticks.map(v => <g key={v}>
            <line x1={left} y1={y(v)} x2={right} y2={y(v)} stroke={v === 0 ? '#a5b7b9' : '#dfe7e8'}
                strokeDasharray={v === 0 ? undefined : '3 4'} />
            <text x={left - 9} y={y(v) + 4} textAnchor="end">{tick(v)}</text>
        </g>)}
        {rows.map(({ age }, i) => {
            const first = i === 0;
            const last = i === rows.length - 1;
            if (!first && !last && (i % interval !== 0 || i < spacing || i > rows.length - 1 - spacing)) return null;
            return <text key={age} x={x(i)} y={height - 7} textAnchor="middle">{age}{width > 480 || last ? '歳' : ''}</text>;
        })}
    </g>;
}

export default function Timeline({ mode, results, assets, baseline, selected, choose, range, setRange }: ChartProps) {
    const ref = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(700);
    const [hover, setHover] = useState<number | null>(null);
    const [drag, setDrag] = useState<number | null>(null);
    useEffect(() => {
        const container = ref.current!;
        const observe = new ResizeObserver(([entry]) => setWidth(Math.max(210, entry.contentRect.width)));
        observe.observe(container);
        return () => observe.disconnect();
    }, []);
    const inRange = !range || (selected.age >= range[0] && selected.age <= range[1]);
    const rows = useMemo(() => range && inRange ? results.filter(r => r.age >= range[0] && r.age <= range[1]) : results, [range, inRange, results]);
    const start = rows[0].age;
    const end = rows[rows.length - 1].age;
    const { lines, layers, min, max } = useMemo(() => series(mode, rows, assets, baseline), [assets, baseline, mode, rows]);
    const plot = useMemo(() => scale(min, max, width, rows.length), [min, max, width, rows.length]);
    const { x, y, height } = plot;
    const index = (event: PointerEvent<SVGSVGElement>) => {
        const rect = event.currentTarget.getBoundingClientRect();
        return plot.index((event.clientX - rect.left) * width / rect.width);
    };
    const dragging = drag != null && hover != null && Math.abs(drag - hover) >= 2;
    const changeRange = (a: number, b: number) => {
        setHover(null);
        setDrag(null);
        setRange([a, b]);
        if (selected.age < a || selected.age > b) choose(results.find(r => r.age === a)!.year);
    };
    const finish = (event: PointerEvent<SVGSVGElement>) => {
        if (!event.isPrimary || event.button !== 0) return;
        const i = index(event);
        if (drag != null && Math.abs(drag - i) >= 2) {
            changeRange(rows[Math.min(drag, i)].age, rows[Math.max(drag, i)].age);
        } else {
            choose(rows[i].year);
            setDrag(null);
            if (event.pointerType !== 'mouse') setHover(null);
        }
    };
    const focus = hover ?? selected.age - start;
    const point = rows[focus];
    const marker = (v: number | undefined, color: string) => v != null &&
        <circle cx={x(focus)} cy={y(v)} r="4.5" fill={color} stroke="white" strokeWidth={2} />;
    const overlay = mode === 'balance'
        ? [...lines, { label: '経常支出', color: '#516673', values: rows.map(r => r.expense.total) }]
        : [...lines, ...layers];

    // Kept between renders because the pointer changes only the marker and the tooltip.
    const drawing = useMemo(() => <>
        <Grid plot={plot} rows={rows} />
        {mode === 'balance' || rows.length === 1 && mode === 'breakdown'
            ? <BalanceChart layers={layers} plot={plot} />
            : <AssetChart plot={plot} layers={layers} totals={lines[0].values} />}
        {lines.map(({ label, values, color, dash }, i) => <g key={label}>
            <path d={linePath(plot, values)} fill="none" stroke={color}
                strokeWidth={i === 0 ? 3 : 2} strokeDasharray={dash} strokeLinejoin="round" strokeLinecap="round" />
            {values.map((v, index) => v != null && values[index + 1] == null && values[index - 1] == null &&
                <circle key={index} cx={plot.x(index)} cy={plot.y(v)} r={3} fill={color} />)}
        </g>)}
    </>, [layers, lines, mode, plot, rows]);
    const [starts, ends] = useMemo(() => [results.filter(r => r.age <= end), results.filter(r => r.age >= start)]
        .map(years => years.map(r => <option key={r.age} value={r.age}>{r.age}歳</option>)), [results, start, end]);

    return <>
        <div className="chart-legend">
            {lines.map(line => <span key={line.label}><i style={{ borderColor: line.color, borderTopStyle: line.dash ? 'dashed' : 'solid' }} />{line.label}</span>)}
            {layers.map((layer, index) => <span key={index}><b style={{ backgroundColor: layer.color }} />{layer.label}</span>)}
        </div>
        <div className="chart-plot" ref={ref}>
            <svg viewBox={'0 0 ' + width + ' ' + height} width="100%" height={height}
                role="img" aria-label={(mode === 'balance' ? '経常収支と支出' : '資産残高') + 'の推移。' + start + '歳から' + end + '歳。単位は万円。年次表で詳細を確認できます。'}
                onPointerMove={e => setHover(index(e))}
                onPointerLeave={() => setHover(null)}
                onPointerDown={e => {
                    if (!e.isPrimary || e.button !== 0) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setHover(index(e));
                    setDrag(index(e));
                }}
                onPointerUp={finish} onPointerCancel={() => { setHover(null); setDrag(null); }}>
                {drawing}
                {dragging && <rect x={Math.min(x(drag), x(hover))} y="8" width={Math.abs(x(drag) - x(hover))}
                    height={plot.span + 4} fill="#12766b" opacity={0.14} />}
                {point && !dragging && <g>
                    <line x1={x(focus)} x2={x(focus)} y1={8} y2={plot.span + 12} stroke="#477170" strokeDasharray="3 3" />
                    {lines.map(line => <g key={line.label}>{marker(line.values[focus], line.color)}</g>)}
                </g>}
            </svg>
            {point && hover != null && !dragging && <div className="chart-tooltip" aria-hidden
                style={x(focus) > width / 2 ? { right: Math.min(width - x(focus) + 10, width - 200) } : { left: Math.min(x(focus) + 10, width - 200) }}>
                <strong>{point.age}歳 {point.year}年</strong>
                {overlay.filter(line => line.values[focus] != null).slice(0, 8).map((line, i) => <div key={i}>
                    <span>{line.label}</span><b>{formatAmount(line.values[focus]!)}</b>
                </div>)}
            </div>}
        </div>
        <div className="plot-controls">
            <span className="hint">{mode === 'balance' ? '棒は積立を含む経常支出。臨時収支は除きます。' : '利用可能額は移管前のDCを除く金融資産です。'}</span>
            <div className="plot-range">
                <select aria-label="表示開始年齢" value={start} onChange={e => changeRange(+e.currentTarget.value, end)}>
                    {starts}
                </select>〜
                <select aria-label="表示終了年齢" value={end} onChange={e => changeRange(start, +e.currentTarget.value)}>
                    {ends}
                </select>
                <button className="icon-button" aria-label="全期間に戻す" title="全期間に戻す" disabled={!range}
                    onClick={() => setRange(null)}><RotateCcw size={16} /></button>
            </div>
        </div>
    </>;
}
