import type { Income } from '../../types';
import { formatMan } from '../../lib/format';
import { newId, patchPolicy } from '../../lib/planEdits';
import { estimatesPension, ignoresIncome } from '../../logic/coverage';
import { grossAtAge } from '../../logic/salary';
import { Add, Choice, EditorProps, Group, Numeric, TextField, Toggle, replaceRow } from './Fields';

const incomeCategories = {
    salary: '給与', public_pension: '公的年金', private_pension: '私的年金', individual_pension: '個人年金',
    retirement: '退職金', child_allowance: '追加手当', other: 'その他'
};

export function IncomeEditor({ data, update, year }: EditorProps) {
    const { settings, people } = data;
    const auto = estimatesPension(data);
    const self = people.find(p => p.relation === 'self')!;
    const add = () => update(d => ({
        ...d, incomes: [...d.incomes, {
            id: newId(), personId: self.id, name: '給与', category: 'salary', amount: 0,
            startAge: settings.startAge, endAge: Math.max(settings.startAge, 64)
        }]
    }));
    return <>
        <p className="hint">金額は税引き前の年額です。開始・終了は対象者の年齢です。児童手当は自動加算するため、追加手当には含めません。</p>
        <Toggle label="公的年金を自動計算" checked={auto}
            onChange={publicPensionAutoCalculationEnabled => update(d => patchPolicy(d, { publicPensionAutoCalculationEnabled }))} />
        {auto && <p className="hint">本人と配偶者の公的年金の手入力は休止中です。「税・年金」で過去の加入歴も入力できます。</p>}
        {data.incomes.map(row => {
            const person = people.find(p => p.id === row.personId);
            const inactive = ignoresIncome(data, row);
            const edit = (patch: Partial<Income>) => update(d => ({ ...d, incomes: replaceRow(d.incomes, row, patch) }));
            const remove = () => update(d => ({ ...d, incomes: d.incomes.filter(i => i !== row) }), row.name);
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
                    <p className="hint">{row.peakAge}歳で{formatMan(row.peakAmount!)}になる設定です。開始額を変えても{row.peakAge}歳の金額は変わりません。</p>
                    <button type="button" className="text-action"
                        onClick={() => edit({ peakAmount: undefined, peakAge: undefined })}>ピーク設定を解除</button>
                </div>}
                {!inactive && age != null && <output className="wide income-preview" aria-label={person?.name + ' ' + row.name + 'の選択年の金額'}>
                    <span>{year}年（{age}歳）の金額</span>
                    <strong>{age >= row.startAge && age <= row.endAge ? formatMan(grossAtAge(row, age)) : '対象期間外'}</strong>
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
