import type { LifeEvent, LivingCostBreakdown, PersonalFixedCost, RateCategory } from '../../types';
import { newId } from '../../lib/planEdits';
import { Add, Choice, EditorProps, Group, Numeric, TextField, replaceRow } from './Fields';
import { formatAmount } from '../../lib/format';

const breakdownLabels = {
    food: '食費', communication: '通信費', dailyGoods: '日用品', utilities: '水道光熱費',
    hobby: '趣味・娯楽', other: 'その他', housing: '追加の住居費'
};

export function SpendingEditor({ data, update }: EditorProps) {
    const { startAge } = data.settings;
    const addStep = () => {
        const used = data.livingCostSteps.map(s => s.startAge);
        let next = startAge;
        while (used.includes(next)) next++;
        update(d => ({ ...d, livingCostSteps: [...d.livingCostSteps, {
            id: newId(), startAge: next, breakdown: { food: 0, communication: 0, dailyGoods: 0, utilities: 0, hobby: 0, other: 0 }
        }] }));
    };
    return <>
        <p className="hint">本人の年齢ごとに月額を切り替えます。家賃とローンは「住まい」で設定します。最初の区分より前は生活費が0円です。新規作成時の生活費は「その他」に入ります。</p>
        {data.livingCostSteps.map(step => {
            const total = Object.values(step.breakdown).reduce((sum, v) => sum + (v || 0), 0);
            const edit = (patch: Partial<typeof step>) => update(d => ({
                ...d, livingCostSteps: replaceRow(d.livingCostSteps, step, patch)
            }));
            return <Group key={step.id} title={step.startAge + '歳から 月' + formatAmount(total) + '万円'}
                onRemove={() => update(d => ({ ...d, livingCostSteps: d.livingCostSteps.filter(s => s !== step) }))}>
                <Numeric label="生活費の開始年齢" value={step.startAge} unit="歳" onChange={v => edit({ startAge: v })} />
                {(Object.keys(breakdownLabels) as (keyof LivingCostBreakdown)[]).map(key =>
                    <Numeric key={key} label={breakdownLabels[key]} unit="万円" value={step.breakdown[key] ?? 0}
                        onChange={v => edit({ breakdown: { ...step.breakdown, [key]: v } })} />)}
            </Group>;
        })}
        <Add onClick={addStep}>生活費の区分を追加</Add>
        <h3>個人・家族の固定費</h3>
        <p className="hint">個人は対象者の年齢、家族共通は本人の年齢で設定します。費用区分で保険料を分けて集計できます。</p>
        {data.personalFixedCosts.map(row => {
            const edit = (patch: Partial<PersonalFixedCost>) => update(d => ({
                ...d, personalFixedCosts: replaceRow(d.personalFixedCosts, row, patch)
            }));
            return <Group key={row.id} title={row.name + ' 月' + formatAmount(row.amount) + '万円'}
                onRemove={() => update(d => ({ ...d, personalFixedCosts: d.personalFixedCosts.filter(c => c !== row) }))}>
                <TextField label="固定費名" value={row.name} onChange={name => edit({ name })} />
                <Choice label="費用区分" value={row.kind ?? 'fixed'} options={{ fixed: '固定費', insurance: '保険料' }}
                    onChange={kind => edit({ kind })} />
                <Choice<string> label="負担者" value={row.target === 'family' ? '' : row.personId ?? ''}
                    options={{ '': '家族共通', ...Object.fromEntries(data.people.map(p => [p.id, p.name])) }}
                    onChange={id => edit({ target: id ? 'person' : 'family', personId: id || undefined })} />
                <Numeric label="固定費の月額" value={row.amount} unit="万円" onChange={amount => edit({ amount })} />
                <Numeric label="開始年齢" value={row.startAge} placeholder="指定なし" unit="歳"
                    onChange={v => edit({ startAge: v })} onClear={() => edit({ startAge: undefined })} />
                <Numeric label="終了年齢" value={row.endAge} placeholder="指定なし" unit="歳"
                    onChange={endAge => edit({ endAge })} onClear={() => edit({ endAge: undefined })} />
            </Group>;
        })}
        <Add onClick={() => update(d => ({ ...d, personalFixedCosts: [...d.personalFixedCosts, {
            id: newId(), name: '固定費', kind: 'fixed', target: 'family', startAge, amount: 0
        }] }))}>固定費を追加</Add>
    </>;
}

export const rateLabels: Record<RateCategory, string> = {
    none: '変動なし', inflation: '家賃・住宅維持費', living: '生活費', living_second: '生活費（予備）',
    education: '教育費', fixed: '固定費', other: 'その他'
};

export function EventsEditor({ data, update }: EditorProps) {
    return <>
        <p className="hint">車の買替や満期金など、大きな支出と収入を設定します。年齢は本人が基準です。</p>
        {data.events.map(row => {
            const edit = (patch: Partial<LifeEvent>) => update(d => ({ ...d, events: replaceRow(d.events, row, patch) }));
            return <Group key={row.id} title={row.name + ' ' + row.startAge + '歳'}
                onRemove={() => update(d => ({ ...d, events: d.events.filter(e => e !== row) }))}>
                <TextField label="イベント名" value={row.name} onChange={name => edit({ name })} />
                <Choice label="収支区分" value={row.category} options={{
                    future_plan: '予定支出', irregular: '臨時支出', education_fund: '学資・満期金', surrender_value: '解約返戻金', other: 'その他支出'
                }} onChange={category => edit({ category })} />
                <Numeric label="金額" value={row.amount} unit="万円" onChange={amount => edit({ amount })} />
                <Choice label="繰り返し" value={row.type} options={{ one_time: '一回限り', periodic: '定期' }} onChange={type => edit({ type })} />
                <Numeric label="開始年齢" value={row.startAge} unit="歳" onChange={startAge => edit({ startAge })} />
                <Choice label="増減率" value={row.rateCategory} options={rateLabels} onChange={rateCategory => edit({ rateCategory })} />
                {row.type === 'periodic' && <>
                    <Numeric label="終了年齢" value={row.endAge} unit="歳" placeholder="指定なし"
                        onChange={endAge => edit({ endAge })} onClear={() => edit({ endAge: undefined })} />
                    <Numeric label="間隔" value={row.interval ?? 1} unit="年" min={1} onChange={interval => edit({ interval })} />
                </>}
            </Group>;
        })}
        <Add onClick={() => update(d => ({ ...d, events: [...d.events, {
            id: newId(), name: 'イベント', amount: 0, type: 'one_time', category: 'irregular',
            startAge: d.settings.startAge, rateCategory: 'none'
        }] }))}>イベントを追加</Add>
    </>;
}
