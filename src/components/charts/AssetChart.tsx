import { useId } from 'react';
import { linePath, type Layer, type Plot } from './plot';

interface Props {
    plot: Plot;
    layers: Layer[];
    totals: (number | undefined)[];
}

export function AssetChart({ plot, layers, totals }: Props) {
    const gradient = useId();
    const { x, y, height } = plot;
    if (layers.length) return <>
        {layers.map(({ end, start, color }, i) => {
            const points = start.map((v, i) => x(i) + ' ' + y(v)).reverse();
            return <path key={i} fill={color} fillOpacity={0.83} d={linePath(plot, end) + ' L' + points.join(' L') + ' Z'} />;
        })}
    </>;
    const zero = y(0) / height;
    return <>
        <defs>
            <linearGradient id={gradient} x1="0" x2="0" y1="0" y2={height} gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor="#15ad95" stopOpacity={0.33} />
                <stop offset={zero} stopColor="#15ad95" stopOpacity={0.025} />
                <stop offset={zero} stopColor="#c65b47" stopOpacity={0.04} />
                <stop offset="1" stopColor="#c65b47" stopOpacity={0.3} />
            </linearGradient>
        </defs>
        <path fill={'url(#' + gradient + ')'} d={linePath(plot, totals)
            + ' L' + x(totals.length - 1) + ' ' + y(0) + ' L' + x(0) + ' ' + y(0) + ' Z'} />
    </>;
}
