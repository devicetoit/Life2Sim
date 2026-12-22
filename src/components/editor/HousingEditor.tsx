import type { Housing } from '../../types';
import { homeBudget, newId } from '../../lib/planEdits';
import { mortgagePreset } from '../../rules/housing';
import { Add, Choice, EditorProps, Group, Numeric, TextField, Toggle, replaceRow } from './Fields';

export function HousingEditor({ data, update }: EditorProps) {
    const h = data.housing;
    const patch = (next: Partial<Housing>) => update(d => ({ ...d, housing: { ...d.housing, ...next } }));
    const { year, bonus, supported, preset } = mortgagePreset(data);
    const periods = h.interestPeriods;
    const prepayments = h.prepayments ?? [];
    return <>
        <Group title="住まいの予定">
            <Toggle label="賃貸を続ける" checked={!!h.rentOnly} onChange={rentOnly => patch({ rentOnly })} />
            {!h.rentOnly && <Toggle label="すでに持ち家" checked={!!h.owned} onChange={owned => patch(owned
                ? { owned, purchaseAge: data.settings.startAge, downPayment: 0, price: h.loanAmount } : { owned })} />}
            {(h.rentOnly || !h.owned) && <Numeric label={h.rentOnly ? '家賃（月額）' : '購入前の家賃（月額）'} value={h.rentalCost} unit="万円" onChange={rentalCost => patch({ rentalCost })} />}
            {!h.rentOnly && h.owned && <>
                <Numeric label="住宅ローン残高" value={h.loanAmount} unit="万円" onChange={v => patch(homeBudget(h, 'loanAmount', v))} />
                <Numeric label="年間維持費" value={h.maintenanceCost} unit="万円" onChange={maintenanceCost => patch({ maintenanceCost })} />
                <p className="wide hint">試算開始時点の残高です。ローンがなければ0円にしてください。</p>
            </>}
            {!h.rentOnly && !h.owned && <>
                <Numeric label="購入年齢" value={h.purchaseAge} unit="歳" onChange={purchaseAge => patch({ purchaseAge })} />
                <Numeric label="購入価格" value={h.price} unit="万円" onChange={v => patch(homeBudget(h, 'price', v))} />
                <Numeric label="頭金" value={h.downPayment} unit="万円" onChange={v => patch(homeBudget(h, 'downPayment', v))} />
                <Numeric label="借入金額" value={h.loanAmount} unit="万円" onChange={v => patch(homeBudget(h, 'loanAmount', v))} />
                <Numeric label="年間維持費" value={h.maintenanceCost} unit="万円" onChange={maintenanceCost => patch({ maintenanceCost })} />
                <p className="wide hint">購入時点の金額です。購入価格から頭金を引いて借入金額を計算します。借入金額を直接変更すると購入価格が変わります。</p>
            </>}
        </Group>
        {!h.rentOnly && h.loanAmount > 0 && <>
            <Group title="ローンと段階金利">
                <Numeric label={h.owned ? '残りの返済期間' : '返済期間'} unit="年" value={h.loanTerm} onChange={loanTerm => patch({ loanTerm })} />
                <Numeric label="基本金利" unit="%" value={h.interestRate} onChange={interestRate => patch({ interestRate })} />
                <p className="wide hint">上から順に指定年数だけ段階金利を適用し、残りの期間は基本金利を使います。全期間固定なら段階金利を削除してください。</p>
                {periods.map((row, i) => <div className="inner-row wide" key={i}>
                    <Numeric label={'第' + (i + 1) + '期の長さ'} value={row.years} unit="年"
                        onChange={years => patch({ interestPeriods: replaceRow(periods, row, { years }) })} />
                    <Numeric label="金利" value={row.rate} unit="%"
                        onChange={rate => patch({ interestPeriods: replaceRow(periods, row, { rate }) })} />
                    <button className="remove-item" aria-label="金利期間を削除" onClick={() => patch({ interestPeriods: periods.filter(r => r !== row) })}>削除</button>
                </div>)}
                <Add onClick={() => patch({ interestPeriods: [...periods, { years: 5, rate: h.interestRate }] })}>金利期間を追加</Add>
            </Group>
            <Group title="繰上返済・保障" open={prepayments.length > 0}>
                {prepayments.map(row => <div className="inner-row wide" key={row.id}>
                    <Numeric label="繰上返済年齢" unit="歳" value={row.age}
                        onChange={age => patch({ prepayments: replaceRow(prepayments, row, { age }) })} />
                    <Numeric label="金額" unit="万円" value={row.amount}
                        onChange={amount => patch({ prepayments: replaceRow(prepayments, row, { amount }) })} />
                    <button className="remove-item" aria-label="繰上返済を削除" onClick={() => patch({ prepayments: prepayments.filter(p => p !== row) })}>削除</button>
                </div>)}
                <Add onClick={() => patch({ prepayments: [...prepayments, {
                    id: newId(), age: h.purchaseAge + Math.min(10, h.loanTerm - 1), amount: 0
                }] })}>繰上返済を追加</Add>
                <TextField label="団信の種類" value={h.danshinType} onChange={danshinType => patch({ danshinType })} />
                <Numeric label="団信上乗せ" value={h.danshinRate} unit="%" onChange={danshinRate => patch({ danshinRate })} />
                <TextField label="全疾病保障" value={h.allDiseaseType} onChange={allDiseaseType => patch({ allDiseaseType })} />
                <Numeric label="保障上乗せ" value={h.allDiseaseRate} unit="%" onChange={allDiseaseRate => patch({ allDiseaseRate })} />
                <Toggle label="購入後の本人死亡時に団信で残債を完済" checked={!!h.cancelLoanOnDeath}
                    onChange={cancelLoanOnDeath => patch({ cancelLoanOnDeath })} />
            </Group>
            <Group title="住宅ローン減税">
                <Toggle label="減税を試算する" checked={h.mortgageTaxCreditEnabled !== false} onChange={mortgageTaxCreditEnabled => patch({ mortgageTaxCreditEnabled })} />
                {h.loanTerm < 10 && <p className="hint wide">返済期間が10年未満のため、減税は適用しません。</p>}
                {h.mortgageTaxCreditEnabled !== false && h.loanTerm >= 10 && <>
                    <Choice label="住宅性能区分" value={h.mortgageTaxCreditHousingCategory ?? 'energy_saving'}
                        options={{ certified: '長期優良・低炭素', zeh: 'ZEH水準', energy_saving: '省エネ基準適合', other: 'その他' }}
                        onChange={mortgageTaxCreditHousingCategory => patch({ mortgageTaxCreditHousingCategory })} />
                    {!h.owned && <><button className="secondary" disabled={!supported} onClick={() => patch(preset)}>新築の目安を反映</button>
                    <p className="wide hint">{year}年入居・{bonus ? '子育て世帯等' : '一般世帯'}。
                        {supported ? '新築の参考上限は' + preset.mortgageTaxCreditMaxLoanBalance + '万円。' : '自動設定の対象外です。'}
                        経過措置や建築確認日などは個別に確認し、下記の値を調整してください。</p></>}
                    {h.owned && <p className="wide hint">控除期間には残りの年数を入れてください。</p>}
                    <Numeric label="控除率" unit="%" value={h.mortgageTaxCreditRate ?? 0.7} onChange={mortgageTaxCreditRate => patch({ mortgageTaxCreditRate })} />
                    <Numeric label="控除期間" unit="年" value={h.mortgageTaxCreditYears ?? 13} onChange={mortgageTaxCreditYears => patch({ mortgageTaxCreditYears })} />
                    <Numeric label="年末残高上限" unit="万円" value={h.mortgageTaxCreditMaxLoanBalance ?? 3000}
                        onChange={mortgageTaxCreditMaxLoanBalance => patch({ mortgageTaxCreditMaxLoanBalance })} />
                    <Numeric label="住民税控除上限" unit="円" value={h.mortgageTaxCreditResidentTaxCapYen ?? 97500}
                        onChange={mortgageTaxCreditResidentTaxCapYen => patch({ mortgageTaxCreditResidentTaxCapYen })} />
                </>}
            </Group>
        </>}
    </>;
}
