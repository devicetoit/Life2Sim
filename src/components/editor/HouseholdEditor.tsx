import type { Income, Person } from '../../types';
import { formatAmount } from '../../lib/format';
import { grossAtAge } from '../../logic/salary';
import { changePeriod, newId, removePerson } from '../../lib/planEdits';
import { Add, Choice, EditorProps, Group, Numeric, TextField, Toggle, replaceRow } from './Fields';
import { cloneDefaultEducationStages } from './options';

const incomeCategories = {
    salary: '給与', public_pension: '公的年金', private_pension: '私的年金', individual_pension: '個人年金',
    retirement: '退職金', child_allowance: '追加手当', other: 'その他'
};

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
            educationPlans: child ? [...d.educationPlans, { childId: id, stages: cloneDefaultEducationStages() }] : d.educationPlans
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
            const edit = (patch: Partial<Person>) => update(d => ({ ...d, people: replaceRow(d.people, person, patch) }));
            const remove = () => {
                const message = (person.name || 'この家族') + 'と、関連する収入・個人固定費・教育費を削除しますか？';
                if (window.confirm(message)) update(d => removePerson(d, person.id));
            };
            const changeRelation = (relation: Person['relation']) => {
                if (person.relation === 'child' && !window.confirm('この子の教育費設定を外して続柄を変更しますか？')) return;
                update(d => ({
                    ...d, people: replaceRow(d.people, person, { relation }),
                    educationPlans: relation === 'child'
                        ? [...d.educationPlans, { childId: person.id, stages: cloneDefaultEducationStages() }]
                        : d.educationPlans.filter(plan => plan.childId !== person.id)
                }));
            };
            const role = { self: '本人', spouse: '配偶者', child: '子', other: 'その他' }[person.relation];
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

export function IncomeEditor({ data, update, year }: EditorProps) {
    const { settings, people } = data;
    const auto = settings.policy?.publicPensionAutoCalculationEnabled !== false;
    const self = people.find(p => p.relation === 'self')!;
    const add = () => update(d => ({
        ...d, incomes: [...d.incomes, {
            id: newId(), personId: self.id, name: '給与', category: 'salary', amount: 0,
            startAge: settings.startAge, endAge: Math.max(settings.startAge, 64)
        }]
    }));
    return <>
        <p className="hint">金額は税引き前の年額です。開始・終了は対象者の年齢です。児童手当は自動加算するため、追加手当には含めません。</p>
        <Toggle label="公的年金を自動計算" checked={auto} onChange={enabled => update(d => ({
            ...d, settings: { ...settings, policy: { ...settings.policy, publicPensionAutoCalculationEnabled: enabled } }
        }))} />
        {auto && <p className="hint">本人と配偶者の公的年金の手入力は休止中です。「税・年金」で過去の加入歴も入力できます。</p>}
        {data.incomes.map(row => {
            const person = people.find(p => p.id === row.personId);
            const inactive = auto && row.category === 'public_pension' && ['self','spouse'].includes(person?.relation ?? '');
            const edit = (patch: Partial<Income>) => update(d => ({ ...d, incomes: replaceRow(d.incomes, row, patch) }));
            const remove = () => update(d => ({ ...d, incomes: d.incomes.filter(i => i !== row) }));
            const peaked = row.peakAge != null && row.peakAmount != null;
            const age = year != null && person ? year - person.birthYear : undefined;
            return <Group key={row.id} open={!inactive} title={person?.name + ' ' + row.name + (inactive ? '（休止中）' : '')} onRemove={remove}>
                <Choice<string> label="対象者" value={row.personId} options={Object.fromEntries(people.map(p => [p.id, p.name]))}
                    onChange={personId => edit({ personId })} />
                <Choice label="収入区分" value={row.category} options={incomeCategories} onChange={category => edit({ category })} />
                <TextField label="収入名" value={row.name} onChange={name => edit({ name })} />
                <Numeric label={peaked ? '開始時の収入金額' : '収入金額'} value={row.amount} unit="万円" disabled={inactive} onChange={amount => edit({ amount })} />
                <Numeric label="収入開始年齢" value={row.startAge} unit="歳" disabled={inactive} onChange={startAge => edit({ startAge })} />
                <Numeric label="収入終了年齢" value={row.endAge} unit="歳" disabled={inactive} onChange={endAge => edit({ endAge })} />
                {!inactive && peaked && <div className="wide peak-note">
                    <p className="hint">{row.peakAge}歳で{formatAmount(row.peakAmount!)}万円になる設定です。開始額を変えても{row.peakAge}歳の金額は変わりません。</p>
                    <button type="button" className="text-action"
                        onClick={() => edit({ peakAmount: undefined, peakAge: undefined })}>ピーク設定を解除</button>
                </div>}
                {!inactive && age != null && <output className="wide income-preview" aria-label={person?.name + ' ' + row.name + 'の選択年の金額'}>
                    <span>{year}年（{age}歳）の金額</span>
                    <strong>{age >= row.startAge && age <= row.endAge ? formatAmount(grossAtAge(row, age)) + '万円' : '対象期間外'}</strong>
                </output>}
                {!inactive && <details className="wide sub-fields">
                    <summary>昇給・ピークの設定</summary>
                    <div className="edit-grid">
                        <Numeric label="年成長率" min={-100} unit="%" value={row.annualGrowthRate == null ? undefined : +(row.annualGrowthRate * 100).toFixed(5)}
                            onChange={v => edit({ annualGrowthRate: v / 100 })} onClear={() => edit({ annualGrowthRate: undefined })} />
                        <Numeric label="ピーク金額" unit="万円" value={row.peakAmount}
                            onChange={peakAmount => edit({ peakAmount })} onClear={() => edit({ peakAmount: undefined })} />
                        <Numeric label="ピーク年齢" unit="歳" value={row.peakAge}
                            onChange={peakAge => edit({ peakAge })} onClear={() => edit({ peakAge: undefined })} />
                        <Numeric label="減衰率" unit="%" value={row.annualDecayRate == null ? undefined : +(row.annualDecayRate * 100).toFixed(5)}
                            placeholder="0.5" onChange={v => edit({ annualDecayRate: v / 100 })} onClear={() => edit({ annualDecayRate: undefined })} />
                        <p className="hint wide">金額と年齢の両方を設定するとピークを優先し、2年間横ばいの後に減衰します。</p>
                    </div>
                </details>}
            </Group>;
        })}
        <Add onClick={add}>収入を追加</Add>
    </>;
}
