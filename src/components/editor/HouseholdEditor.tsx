import type { Person } from '../../types';
import { changePeriod, newId, removePerson } from '../../lib/planEdits';
import { Add, Choice, EditorProps, Group, Numeric, TextField, replaceRow } from './Fields';
import { defaultStages } from '../../rules/education';

export function HouseholdEditor({ data, update }: EditorProps) {
    const { people, settings } = data;
    const period = (field: Parameters<typeof changePeriod>[1]) => (v: number) => update(d => changePeriod(d, field, v));
    const add = (relation: 'spouse' | 'child' | 'other') => {
        const id = newId();
        const child = relation === 'child';
        const person: Person = {
            id, relation, name: child ? '子ども' : relation === 'spouse' ? '配偶者' : '家族',
            birthYear: settings.baseYear - (child ? 0 : settings.startAge), sex: 'female'
        };
        update(d => ({
            ...d, people: [...d.people, person],
            educationPlans: child ? [...d.educationPlans, { childId: id, stages: defaultStages() }] : d.educationPlans
        }));
    };
    return <>
        <Group title="試算期間">
            <Numeric label="開始年" unit="年" value={settings.baseYear} onChange={period('baseYear')} />
            <Numeric label="開始年齢" unit="歳" value={settings.startAge} onChange={period('startAge')} />
            <Numeric label="終了年齢" unit="歳" value={settings.endAge} onChange={period('endAge')} />
            <p className="hint">本人の生年を基に年と年齢を連動します。終了年も含めて試算します。</p>
        </Group>
        {people.map(person => {
            const self = person.relation === 'self';
            const role = { self: '本人', spouse: '配偶者', child: '子', other: 'その他' }[person.relation];
            const edit = (patch: Partial<Person>) => update(d => ({ ...d, people: replaceRow(d.people, person, patch) }));
            const remove = () => {
                const message = (person.name || 'この家族') + 'と、関連する収入・個人固定費・教育費を削除しますか？';
                if (window.confirm(message)) update(d => removePerson(d, person.id), person.name || role);
            };
            const changeRelation = (relation: Person['relation']) => {
                if (person.relation === 'child' && !window.confirm('この子の教育費設定を外して続柄を変更しますか？')) return;
                update(d => ({
                    ...d, people: replaceRow(d.people, person, { relation }),
                    educationPlans: relation === 'child'
                        ? [...d.educationPlans, { childId: person.id, stages: defaultStages() }]
                        : d.educationPlans.filter(plan => plan.childId !== person.id)
                }));
            };
            return <Group key={person.id} title={role + ' ' + (person.name === role ? '' : person.name)}
                onRemove={self ? undefined : remove}>
                <TextField label="名前" value={person.name} onChange={name => edit({ name })} />
                <Numeric label="生年" value={person.birthYear} unit="年"
                    onChange={self ? period('birthYear') : birthYear => edit({ birthYear })} />
                {!self && <Choice label="続柄" value={person.relation} options={
                    people.some(p => p !== person && p.relation === 'spouse')
                        ? { child: '子', other: 'その他' } : { spouse: '配偶者', child: '子', other: 'その他' }
                } onChange={changeRelation} />}
                <Choice label="性別" value={person.sex} options={{ female: '女性', male: '男性' }} onChange={sex => edit({ sex })} />
                {person.relation === 'child' && <Numeric label="扶養する最終年齢" unit="歳" value={person.supportedUntilAge ?? 22}
                    onChange={supportedUntilAge => edit({ supportedUntilAge })} />}
            </Group>;
        })}
        {!people.some(p => p.relation === 'spouse') && <Add onClick={() => add('spouse')}>配偶者を追加</Add>}
        <Add onClick={() => add('child')}>子どもを追加</Add>
        <Add onClick={() => add('other')}>その他の家族を追加</Add>
        <p className="hint">子どもを追加すると、児童手当と教育費の参考額が試算に入ります。扶養終了年齢は税控除と児童手当の人数に使います。</p>
    </>;
}
