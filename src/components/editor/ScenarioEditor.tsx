import type { DeathSettings } from '../../types';
import { defaultDeathSettings } from '../../lib/planDefaults';
import { patchSettings } from '../../lib/planEdits';
import { EditorProps, Group, Numeric } from './Fields';

export function ScenarioEditor({ data, update }: EditorProps) {
    const { settings } = data;
    const death = settings.deathSettings ?? defaultDeathSettings;
    const patch = (change: Partial<DeathSettings>, deathAge = settings.deathAge) => 
        update(d => patchSettings(d, { deathAge, deathSettings: { ...death, ...change } }));
    return <Group title="もしもの試算" open={!!settings.deathAge}>
        <label className="field wide"><span>本人が亡くなる年齢</span>
            <select value={settings.deathAge || 0} onChange={e => patch({}, Number(e.target.value))}>
                <option value="0">想定しない</option>
                {Array.from({ length: 130 }, (_, i) => i + 1)
                    .filter(age => age === settings.deathAge || (age >= settings.startAge && age <= settings.endAge))
                    .map(age => <option value={age} key={age}>{age}歳</option>)}
            </select>
        </label>
        {!!settings.deathAge && <>
            <p className="wide hint">本人の収入と個人固定費を止めます。遺族年金は子や配偶者の年齢・性別と本人の加入実績から概算し、2028年4月以降の死亡には改正後の制度を使います。ローンの完済は「住まい」で選べます。</p>
            <Numeric label="死亡後の生活費割合" value={+(death.livingCostFactor * 100).toFixed(4)} unit="%"
                onChange={v => patch({ livingCostFactor: v / 100 })} />
            <Numeric label="末子独立後の追加倍率" value={+(death.independentChildFactor * 100).toFixed(4)} unit="%"
                onChange={v => patch({ independentChildFactor: v / 100 })} />
            <Numeric label="末子の独立年齢" unit="歳" value={death.independentAge} onChange={independentAge => patch({ independentAge })} />
            <Numeric label="葬儀費用" unit="万円" value={death.funeralCost} onChange={funeralCost => patch({ funeralCost })} />
            <Numeric label="予備費" unit="万円" value={death.emergencyFund} onChange={emergencyFund => patch({ emergencyFund })} />
            <Numeric label="生活立て直し資金" unit="万円" value={death.recoveryFund} onChange={recoveryFund => patch({ recoveryFund })} />
        </>}
    </Group>;
}
