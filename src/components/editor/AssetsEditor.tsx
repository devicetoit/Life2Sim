import { newId, updateAsset } from '../../lib/planEdits';
import { formatAmount } from '../../lib/format';
import type { Asset, Contribution } from '../../types';
import { accountType } from '../../logic/portfolio';
import { Add, Choice, EditorProps, Group, Numeric, TextField, Toggle, replaceRow } from './Fields';

export function AssetsEditor({ data, update }: EditorProps) {
    const { assets, settings } = data;
    const cashCount = assets.filter(asset => asset.type === 'cash').length;
    const strategy = settings.retirementWithdrawalStrategy;
    const transfer = settings.assetTransferAges;
    return <>
        <p className="hint">最初の現金口座に毎年の収支を反映します。資金不足時はほかの現金、投資の順に取り崩します。DCは移管まで使えません。</p>
        {assets.map(asset => {
            const edit = (patch: Partial<Asset>) => update(d => updateAsset(d, asset.id, { ...asset, ...patch }));
            const lastCash = asset.type === 'cash' && cashCount === 1;
            const remove = () => {
                const count = data.contributions.filter(c => c.assetId === asset.id).length;
                if (!count || window.confirm('この資産と関連する積立' + count + '件を削除しますか？')) {
                    update(d => updateAsset(d, asset.id));
                }
            };
            return <Group key={asset.id} title={asset.name + ' ' + formatAmount(asset.initialAmount) + '万円'}
                onRemove={lastCash ? undefined : remove}>
                <TextField label="資産名" value={asset.name} onChange={name => edit({ name })} />
                <Choice label="運用タイプ" value={asset.type} disabled={lastCash}
                    options={{ cash: '現金', investment: '投資', dc: 'DC・iDeCo' }} onChange={type => edit({ type })} />
                <Numeric label="現在の金額" value={asset.initialAmount} unit="万円" onChange={initialAmount => edit({ initialAmount })} />
                <Numeric label="年利" min={-100} value={asset.rate} unit="%" onChange={rate => edit({ rate })} />
                <Choice label="期間区分" value={asset.term} options={{ short: '短期', medium: '中期', long: '長期' }}
                    onChange={term => edit({ term })} />
                {lastCash && <p className="hint">現金口座は最低1件必要です。</p>}
            </Group>;
        })}
        <Add onClick={() => update(d => ({ ...d, assets: [...d.assets, {
            id: newId(), name: '新しい資産', type: 'investment', term: 'medium', initialAmount: 0, rate: 0
        }] }))}>資産を追加</Add>

        <h3>積立設定</h3>
        <p className="hint">本人の年齢を基準に年末に積み立てます。NISAは世帯で1人分の合算枠を使い、超過分は課税口座へ回します。DCは本人のiDeCo掛金とみなし、移管・死亡・60歳以降の公的年金受給や加入年齢の上限で止めます。</p>
        {data.contributions.map(row => {
            const account = assets.find(a => a.id === row.assetId)!;
            const edit = (patch: Partial<Contribution>) => update(d => ({
                ...d, contributions: replaceRow(d.contributions, row, patch)
            }));
            return <Group key={row.id} title={row.name + ' ' + (row.frequency === 'monthly' ? '月' : '年') + formatAmount(row.amount) + '万円'}
                onRemove={() => update(d => ({ ...d, contributions: d.contributions.filter(c => c !== row) }))}>
                <TextField label="積立名" value={row.name} onChange={name => edit({ name })} />
                <Choice<string> label="対象資産" value={row.assetId} options={Object.fromEntries(assets.map(a => [a.id, a.name]))}
                    onChange={assetId => edit({ assetId, account: accountType(row, assets.find(a => a.id === assetId)!) })} />
                {account.type === 'investment' && <Choice<'standard' | 'nisa'> label="口座区分"
                    value={row.account === 'nisa' ? 'nisa' : 'standard'} options={{ standard: '課税口座', nisa: 'NISA' }}
                    onChange={value => edit({ account: value })} />}
                <Numeric label="積立額" value={row.amount} unit="万円" onChange={amount => edit({ amount })} />
                <Choice label="頻度" value={row.frequency} options={{ monthly: '毎月', yearly: '毎年' }}
                    onChange={frequency => edit({ frequency })} />
                <Numeric label="積立開始年齢" value={row.startAge} unit="歳" onChange={startAge => edit({ startAge })} />
                <Numeric label="積立終了年齢" value={row.endAge} unit="歳" onChange={endAge => edit({ endAge })} />
            </Group>;
        })}
        <Add onClick={() => update(d => ({ ...d, contributions: [...d.contributions, {
            id: newId(), name: '積立', assetId: (assets.find(a => a.type === 'investment') ?? assets[0]).id,
            account: 'standard', amount: 0, frequency: 'monthly', startAge: settings.startAge,
            endAge: Math.max(settings.startAge, 60)
        }] }))}>積立を追加</Add>
        <Group title="現金への移管と取り崩し">
            <Numeric label="投資移管年齢" value={transfer?.investment ?? 65} unit="歳" onChange={investment =>
                update(d => ({ ...d, settings: { ...settings, assetTransferAges: { ...transfer, investment } } }))} />
            <Numeric label="DC移管年齢" value={transfer?.dc ?? 65} unit="歳" onChange={dc =>
                update(d => ({ ...d, settings: { ...settings, assetTransferAges: { ...transfer, dc } } }))} />
            {assets.some(a => a.type === 'dc') && <>
                <Numeric label="DCのこれまでの加入年数" value={settings.policy?.dcPastYears} unit="年" max={60} onChange={dcPastYears =>
                    update(d => ({ ...d, settings: { ...d.settings, policy: { ...d.settings.policy, dcPastYears } } }))} />
                <p className="hint">移管時に一時金として受け取り、退職所得として税金を引きます。加入年数が長いほど税金が減ります。</p>
            </>}
            <Toggle label="投資を一括移管せず、不足分だけ取り崩す" checked={!!strategy?.enabled}
                onChange={enabled => update(d => ({ ...d, settings: { ...settings,
                    retirementWithdrawalStrategy: { ...strategy, enabled } } }))} />
            {strategy?.enabled && <>
                <Numeric label="取り崩し開始年齢" value={strategy.startAge ?? 65} unit="歳"
                    onChange={startAge => update(d => ({ ...d, settings: { ...settings,
                        retirementWithdrawalStrategy: { ...strategy, startAge } } }))} />
                <p className="hint">投資移管年齢以前に設定してください。積立中も現金が不足すると投資を取り崩します。</p>
            </>}
        </Group>
    </>;
}
