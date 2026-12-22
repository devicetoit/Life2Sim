import { ArrowUpRight, ChartNoAxesCombined, CircleAlert, CircleCheck, Landmark } from 'lucide-react';
import type { AnnualResult } from '../../types';
import { difference, type projection, type Comparison } from '../../lib/projection';
import { formatAmount, formatSigned } from '../../lib/format';

interface SummaryProps {
    summary: ReturnType<typeof projection>;
    baseline: Comparison;
    jump: (year: number) => void;
}

export function SummaryCards({ summary, baseline, jump }: SummaryProps) {
    const { retirement, last, lowest, availableLimit, assetLimit } = summary;
    const goal = availableLimit ?? lowest;

    function balance(label: string, result?: AnnualResult, highlight = false) {
        const gap = result && difference(result, baseline);
        const delta = gap == null ? '該当年なし' : <><span>差額</span><span>{formatSigned(gap)}万円</span></>;
        return <button className={'metric' + (highlight ? ' emphasis' : '')} disabled={!result}
            onClick={() => result && jump(result.year)}>
            <span className="metric-title">{highlight ? <ChartNoAxesCombined /> : <Landmark />}{label}<ArrowUpRight /></span>
            {result ? <>
                <strong className={result.assets.total < 0 ? 'negative' : ''}>
                    {formatAmount(result.assets.total)}<small>万円</small>
                </strong>
                <span className="metric-sub">{baseline.size ? delta : result.year + '年末の金融資産'}</span>
            </> : <>
                <strong className="no-value">試算対象外</strong>
                <span className="metric-sub">期間に65歳を含めると表示します</span>
            </>}
        </button>;
    }

    return <section aria-label="試算の要点" className="summary">
        {balance(last.age === 65 ? '開始年の資産' : '65歳の資産', last.age === 65 ? summary.first : retirement)}
        {balance(last.age + '歳の資産', last, true)}
        <button className={'metric ' + (availableLimit ? 'caution' : 'liquidity')} onClick={() => jump(goal.year)}>
            <span className="metric-title">
                {availableLimit ? <CircleAlert /> : <CircleCheck />}
                利用可能額が初めて0以下
                <ArrowUpRight />
            </span>
            <strong className="verdict">{availableLimit ? goal.age + '歳' : '期間内なし'}</strong>
            <span className="metric-sub">{availableLimit
                ? assetLimit ? '資産合計も' + assetLimit.age + '歳で0以下' : '資産合計は全期間プラス'
                : '最低 ' + formatAmount(lowest.assets.available) + '万円（' + lowest.age + '歳）'}</span>
        </button>
    </section>;
}
