import type { LivingCostBreakdown, PersonalFixedCost } from '../../types';
import { newId } from '../../lib/planEdits';
import { Add, Choice, EditorProps, Group, Numeric, TextField, replaceRow } from './Fields';
import { formatMan } from '../../lib/format';
import { monthlyLiving } from '../../logic/expenses';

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
            const edit = (patch: Partial<typeof step>) => update(d => ({
                ...d, livingCostSteps: replaceRow(d.livingCostSteps, step, patch)
            }));
            return <Group key={step.id} title={step.startAge + '歳から 月' + formatMan(monthlyLiving(step))}
                onRemove={() => update(d => ({ ...d, livingCostSteps: d.livingCostSteps.filter(s => s !== step) }), step.startAge + '歳からの生活費')}>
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
            return <Group key={row.id} title={row.name + ' 月' + formatMan(row.amount)}
                onRemove={() => update(d => ({ ...d, personalFixedCosts: d.personalFixedCosts.filter(c => c !== row) }), row.name)}>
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
