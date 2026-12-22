import type { EducationStage } from '../../types';
import { formatAmount } from '../../lib/format';
import { Choice, EditorProps, Group, Numeric, replaceRow } from './Fields';
import { cloneDefaultEducationStages, EDUCATION_STAGE_CATEGORY_OPTIONS, getEducationStagePresetTotal } from './options';

export function EducationEditor({ data, update }: EditorProps) {
    const children = data.people.filter(p => p.relation === 'child');
    if (!children.length) return <p className="hint">「家族・期間」で子どもを追加すると、年齢ごとに教育費を設定できます。</p>;
    return <>
        <p className="hint">各区分の総額を開始から終了まで均等に分けます。種別の変更で参考額を入力します。学校ごとの費用で上書きしてください。</p>
        {children.map(child => {
            const plan = data.educationPlans.find(p => p.childId === child.id);
            const stages = plan?.stages?.length ? plan.stages : cloneDefaultEducationStages();
            const total = stages.reduce((sum, stage) => sum + (stage.totalAmount ?? 0), 0);
            const save = (next: EducationStage[]) => update(d => ({
                ...d, educationPlans: [...d.educationPlans.filter(p => p.childId !== child.id),
                    { childId: child.id, stages: next }]
            }));
            if (!plan?.stages?.length) return <div key={child.id}>
                <p>{child.name} {plan ? '旧形式の教育費を使用中' : '教育費未設定'}</p>
                <button className="add-item" onClick={() => save(stages)}>参考額で年齢別設定を始める</button>
            </div>;
            return <section key={child.id}>
                <h3>{child.name} 合計 {formatAmount(total)}万円</h3>
                {stages.map(stage => {
                    const edit = (patch: Partial<EducationStage>) => save(replaceRow(stages, stage, patch));
                    const known = EDUCATION_STAGE_CATEGORY_OPTIONS[stage.id];
                    const choices = Array.isArray(known) ? known : [];
                    const options = Object.fromEntries([...new Set([...choices, stage.category ?? ''])].map(s => [s, s || '未指定']));
                    return <Group key={stage.id} title={stage.name + ' ' + stage.startAge + '〜' + stage.endAge + '歳'}>
                        <Choice<string> label="種別" value={stage.category ?? ''} options={options}
                            onChange={category => edit({ category, totalAmount: getEducationStagePresetTotal(stage.id, category) })} />
                        <Numeric label="累計額" unit="万円" value={stage.totalAmount ?? 0}
                            onChange={totalAmount => edit({ totalAmount })} />
                        <Numeric label="開始年齢" unit="歳" value={stage.startAge} onChange={startAge => edit({ startAge })} />
                        <Numeric label="終了年齢" unit="歳" value={stage.endAge} onChange={endAge => edit({ endAge })} />
                        <button className="text-action wide" onClick={() => edit({
                            totalAmount: getEducationStagePresetTotal(stage.id, stage.category ?? '')
                        })}>この区分を参考額に戻す</button>
                    </Group>;
                })}
            </section>;
        })}
    </>;
}
