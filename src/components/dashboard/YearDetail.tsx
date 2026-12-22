import { ChevronLeft, ChevronRight, Crosshair } from 'lucide-react';
import type { AnnualResult, Asset } from '../../types';
import { difference, spendingGroups, type Comparison } from '../../lib/projection';
import { formatAmount, formatSigned } from '../../lib/format';

interface DetailProps {
    results: AnnualResult[];
    assets: Asset[];
    baseline: Comparison;
    selected: AnnualResult;
    choose: (year: number) => void;
}

function Amount({ label, value, signed = false }: { label: string; value: number; signed?: boolean }) {
    return <div><dt>{label}</dt>
        <dd className={value < 0 ? 'negative' : ''}>{signed ? formatSigned(value) : formatAmount(value)}</dd>
    </div>;
}

export function YearDetail({ results, selected: r, choose, baseline, assets }: DetailProps) {
    const { cashflow: flow, expense, income, financing } = r;
    const gap = difference(r, baseline);
    const previous = baseline.get(r.year);
    const privatePensions = income.self.privatePension + income.self.individualPension
        + income.spouse.privatePension + income.spouse.individualPension;

    return <section aria-label="選択年の内訳" className="year-detail">
        <div className="year-heading">
            <h2><Crosshair size={17} />年ごとの内訳<small>万円</small></h2>
            <div className="year-step">
                <button aria-label="前年" disabled={r === results[0]} className="icon-button" onClick={() => choose(r.year - 1)}><ChevronLeft size={18} /></button>
                <select aria-label="内訳を表示する年" value={r.year} onChange={e => choose(+e.currentTarget.value)}>
                    {results.map(year => <option value={year.year} key={year.year}>{year.age}歳（{year.year}年）</option>)}
                </select>
                <button aria-label="翌年" disabled={r === results[results.length - 1]} className="icon-button" onClick={() => choose(r.year + 1)}><ChevronRight size={18} /></button>
            </div>
        </div>
        {r.events.length > 0 && <div className="event-list">{r.events.map((event, i) => <span key={i}>{event}</span>)}</div>}
        <dl className="quick-values">
            <Amount label="経常収入" value={flow.recurringIncome} />
            <Amount label="経常支出" value={flow.recurringExpense} />
            <Amount label="臨時収支" value={flow.oneTimeNet} signed />
            <Amount label="資産増減" value={flow.assetChange} signed />
            <Amount label="年末資産" value={r.assets.total} />
        </dl>
        {(r.loanBalance > 0 || expense.repayment > 0) && <p className="hint">
            年末の住宅ローン残高 {formatAmount(r.loanBalance)}万円。年末資産に住宅の時価やローン残高は含みません。
        </p>}
        {gap != null && previous && <p className="notice">
            比較元の年末資産 {formatAmount(previous.assets.total)}万円 差額 {formatSigned(gap)}万円
        </p>}
        <details className="details">
            <summary>収支と資産増減の計算を見る</summary>
            <div className="detail-columns">
                <dl>
                    <Amount label="本人給与" value={income.self.salary} />
                    <Amount label="配偶者給与" value={income.spouse.salary} />
                    <Amount label="公的年金" value={income.self.publicPension + income.spouse.publicPension} />
                    <Amount label="私的・個人年金" value={privatePensions} />
                    <Amount label="児童・追加手当" value={income.childAllowance} />
                    <Amount label="遺族年金" value={income.survivorPension} />
                    <Amount label="退職金" value={income.retirement} />
                    <Amount label="その他収入" value={income.other} />
                    <Amount label="臨時収入" value={flow.oneTimeIncome} />
                </dl>
                <dl>
                    {spendingGroups.map(g => <Amount key={g.label} label={g.label} value={g.value(r)} />)}
                    <Amount label="臨時支出" value={flow.oneTimeExpense} />
                </dl>
                <dl>
                    <Amount label="積立後の収支" value={r.netSavings} signed />
                    <Amount label="税引後の運用損益" value={flow.netReturn} signed />
                    <Amount label="運用課税（控除済）" value={flow.investmentTax} />
                    <Amount label="現金への移管" value={financing.assetTransfer} />
                    <Amount label="投資取り崩し" value={financing.assetLiquidation} />
                    <Amount label="現金増減" value={flow.finalNet} signed />
                    <Amount label="利用可能額" value={r.assets.available} />
                    {assets.map(asset => <Amount key={asset.id} label={asset.name} value={r.assets.byCategory[asset.id]} />)}
                </dl>
            </div>
            <p className="hint">資産増減は、積立後の収支 {formatAmount(r.netSavings)} ＋ 積立 {formatAmount(expense.investment)} ＋ 税引後の運用損益 {formatAmount(flow.netReturn)}。現金への移管や取り崩しは資産合計を変えません。表示額は小数第1位で丸めています。</p>
        </details>
    </section>;
}
