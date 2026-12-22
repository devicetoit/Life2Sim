import type { AnnualResult, Asset } from '../../types';
import { spendingGroups, type Comparison } from '../../lib/projection';

export type ChartMode = 'assets' | 'balance' | 'breakdown';
interface Line {
    label: string;
    color: string;
    dash?: string;
    values: (number | undefined)[];
}

export interface Layer {
    label: string;
    color: string;
    values: number[];
    start: number[];
    end: number[];
}

const palette = ['#11877c', '#6895ce', '#efb04c', '#8c73aa', '#e18c74', '#9ab37c', '#365d77'];
const primary = '#007e72';
const compare = '#965c32';

export function series(mode: ChartMode, results: AnnualResult[], assets: Asset[], baseline: Comparison) {
    const upper = results.map(() => 0);
    const lower = results.map(() => 0);
    const stack = (label: string, color: string, values: number[]): Layer => {
        const start = values.map((v, i) => (v < 0 ? lower : upper)[i]);
        const end = values.map((v, i) => (v < 0 ? lower : upper)[i] += v);
        return { label, color, values, start, end };
    };
    const lines: Line[] = [];
    let layers: Layer[] = [];
    if (mode === 'balance') {
        layers = spendingGroups.map(g => stack(g.label, g.color, results.map(g.value)));
        lines.push(
            { label: '経常収入', color: '#1a3647', values: results.map(r => r.cashflow.recurringIncome) },
            { label: '経常収支', color: '#ab3e47', values: results.map(r => r.cashflow.recurringBalance), dash: '4 3' }
        );
    } else {
        if (mode === 'breakdown') {
            layers = assets.map((asset, i) => stack(asset.name, palette[i % palette.length],
                results.map(r => r.assets.byCategory[asset.id] ?? 0)));
        }
        lines.push({ label: '資産合計', color: mode === 'assets' ? primary : '#1d3847', values: results.map(r => r.assets.total) });
        if (mode === 'assets') lines.push({ label: '利用可能額', color: '#577cb4', dash: '4 4', values: results.map(r => r.assets.available) });
    }
    const previous = results.map(r => {
        const ref = baseline.get(r.year);
        return mode === 'balance' ? ref?.cashflow.recurringBalance : ref?.assets.total;
    });
    if (previous.some(v => v !== undefined)) {
        lines.push({ label: mode === 'balance' ? '比較元の収支' : '比較元の資産', color: compare, dash: '8 5', values: previous });
    }
    const values = [...lower, ...upper, ...lines.flatMap(line => line.values.filter((v): v is number => v != null))];
    return { lines, layers, min: Math.min(...values), max: Math.max(...values) };
}

export function scale(min: number, max: number, width: number, size: number) {
    const step = Math.max((max - min) / 5, 0.1);
    const magnitude = Math.pow(10, Math.floor(Math.log10(step)));
    const unit = ([1, 2, 2.5, 5, 10].find(v => magnitude * v >= step) ?? 10) * magnitude;
    const bottom = Math.floor(min / unit);
    const top = Math.max(bottom + 1, Math.ceil(max / unit));
    const ticks = Array.from({ length: top - bottom + 1 }, (_, i) => (i + bottom) * unit);
    const height = width < 500 ? 240 : 280;
    const left = width < 500 ? 49 : 65;
    const right = width - (width < 500 ? 19 : 26);
    const span = height - 44;
    const pitch = (right - left) / Math.max(1, size - 1);
    const x = (i: number) => size > 1 ? left + pitch * i : (right + left) / 2;
    const y = (n: number) => 12 + (top - n / unit) / (top - bottom) * span;
    const index = (x: number) => Math.min(size - 1, Math.max(0, Math.round((x - left) / pitch)));
    return { x, y, width, height, ticks, left, right, pitch, index, span };
}

export type Plot = ReturnType<typeof scale>;

export function linePath(plot: Plot, values: (number | undefined)[]) {
    return values.map((v, i) => v == null ? '' : (i === 0 || values[i - 1] == null ? 'M' : 'L')
        + plot.x(i) + ' ' + plot.y(v)).join(' ');
}
