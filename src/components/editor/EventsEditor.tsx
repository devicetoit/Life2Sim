import type { LifeEvent } from '../../types';
import { newId } from '../../lib/planEdits';
import { Add, Choice, EditorProps, Group, Numeric, TextField, replaceRow } from './Fields';
import { rateLabels } from './options';

export function EventsEditor({ data, update }: EditorProps) {
    return <>
        <p className="hint">車の買替や満期金など、大きな支出と収入を設定します。年齢は本人が基準です。</p>
        {data.events.map(row => {
            const edit = (patch: Partial<LifeEvent>) => update(d => ({ ...d, events: replaceRow(d.events, row, patch) }));
            return <Group key={row.id} title={row.name + ' ' + row.startAge + '歳'}
                onRemove={() => update(d => ({ ...d, events: d.events.filter(e => e !== row) }), row.name)}>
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
