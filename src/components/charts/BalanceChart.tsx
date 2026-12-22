import type { Layer, Plot } from './plot';

export function BalanceChart({ plot, layers }: { plot: Plot; layers: Layer[] }) {
    const width = Math.max(1, Math.min(38, plot.pitch * 0.72));
    return <>
        {layers.map(({ values, start, end, color }, index) =>
            <g key={index} fill={color}>
                {values.map((value, i) => value !== 0 && <rect key={i}
                    x={plot.x(i) - width / 2} y={plot.y(Math.max(start[i], end[i]))} width={width}
                    height={Math.abs(plot.y(start[i]) - plot.y(end[i]))} />)}
            </g>)}
    </>;
}
