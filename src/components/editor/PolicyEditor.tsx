import type { PolicyContext } from '../../rules/policyRules';
import type { RateCategory } from '../../types';
import { Choice, EditorProps, Group, Numeric, Toggle, replaceRow } from './Fields';
import { HEALTH_INSURANCE_REGION_OPTIONS } from './options';
import { rateLabels } from './SpendingEditor';

const regions = Object.fromEntries(HEALTH_INSURANCE_REGION_OPTIONS.map(r => [r.value, r.label]));
const deductions = {
    deductionSpouseYen: '配偶者控除（手動）', deductionMedicalYen: '医療費控除', deductionOtherYen: 'その他控除',
    lifeInsuranceGeneralPremiumYen: '一般生命保険料', lifeInsuranceMedicalPremiumYen: '介護医療保険料',
    lifeInsurancePensionPremiumYen: '個人年金保険料', earthquakeInsurancePremiumYen: '地震保険料',
    hometownDonationYen: 'ふるさと納税'
};

export function PolicyEditor({ data, update }: EditorProps) {
    const { settings } = data;
    const policy = settings.policy ?? {};
    const set = (patch: Partial<PolicyContext>) => update(d => ({
        ...d, settings: { ...settings, policy: { ...policy, ...patch } }
    }));
    return <>
        <p className="hint">税・社会保険は常時試算します。年単位の概算で、地域・加入先や将来の制度変更で実額は変わります。</p>
        <Group title="公的年金">
            <Toggle label="公的年金を自動計算" checked={policy.publicPensionAutoCalculationEnabled !== false}
                onChange={publicPensionAutoCalculationEnabled => set({ publicPensionAutoCalculationEnabled })} />
            {policy.publicPensionAutoCalculationEnabled !== false ? <>
                <Numeric label="年金受給開始年齢" unit="歳" min={60} max={75} value={policy.publicPensionClaimAge}
                    onChange={publicPensionClaimAge => set({ publicPensionClaimAge })} />
                <p className="hint">受給開始は60〜75歳。入力済みの給与期間から概算します。</p>
                <p className="hint wide">開始前年までの実績を入力すると、過去分の推計に代えて使います。空欄の場合、給与履歴にない期間は被用者の加入月数に含みません。受給資格は加入10年で簡易判定します。</p>
                {data.people.filter(p => ['self', 'spouse'].includes(p.relation)).map(p =>
                    <div key={p.id} className="wide edit-grid">
                        <Numeric label={p.name + 'の加入月数'} unit="月" value={p.pastCoverageMonths} max={480} placeholder="自動"
                            onClear={() => update(d => ({ ...d, people: replaceRow(d.people, p, { pastCoverageMonths: undefined }) }))}
                            onChange={pastCoverageMonths => update(d => ({ ...d, people: replaceRow(d.people, p, { pastCoverageMonths }) }))} />
                        <Numeric label={p.name + 'の厚生年金（年額）'} unit="万円" value={p.pastEmployeePension} placeholder="自動"
                            onClear={() => update(d => ({ ...d, people: replaceRow(d.people, p, { pastEmployeePension: undefined }) }))}
                            onChange={pastEmployeePension => update(d => ({ ...d, people: replaceRow(d.people, p, { pastEmployeePension }) }))} />
                    </div>)}
            </> : <p className="hint wide">「収入」で公的年金の年額と受給年齢を設定してください。</p>}
        </Group>
        <Group title="社会保険">
            <div className="wide"><Choice label="世帯の社会保険モデル" value={policy.socialInsuranceModel ?? 'employee'}
                options={{ employee: '被用者保険（協会けんぽ・厚生年金）', national: '国保・国民年金' }}
                onChange={socialInsuranceModel => set({ socialInsuranceModel })} /></div>
            <Toggle label="勤務先の保険以外の保険料を自動計算" checked={!!policy.autoNonEmployeeInsuranceEnabled}
                onChange={autoNonEmployeeInsuranceEnabled => set({ autoNonEmployeeInsuranceEnabled })} />
            <p className="wide hint">{policy.autoNonEmployeeInsuranceEnabled
                ? '国保・国民年金・介護保険（65歳以上）・後期高齢者医療（75歳以上）を所得から概算します。国保は東京23区、ほかは全国平均の2026年度の料率です。会社員に扶養される年収130万円（60歳以上は180万円）未満の配偶者には保険料がかかりません。'
                : '退職後や無職期間の保険料は、下の入力額だけを使います。'}</p>
            {policy.socialInsuranceModel === 'national' ? <>
                {!policy.autoNonEmployeeInsuranceEnabled && <>
                <Numeric label="国保料・世帯年額" unit="円" value={policy.nationalHealthInsuranceHouseholdBaseYen}
                    onChange={nationalHealthInsuranceHouseholdBaseYen => set({ nationalHealthInsuranceHouseholdBaseYen })} />
                <Numeric label="国保料・大人1人年額" unit="円" value={policy.nationalHealthInsurancePerMemberYen}
                    onChange={nationalHealthInsurancePerMemberYen => set({ nationalHealthInsurancePerMemberYen })} />
                <Numeric label="国民年金・1人月額" unit="円" value={policy.nationalPensionMonthlyYen}
                    onChange={nationalPensionMonthlyYen => set({ nationalPensionMonthlyYen })} />
                </>}
                <Numeric label="国民年金開始年齢" unit="歳" value={policy.nationalPensionStartAge}
                    onChange={nationalPensionStartAge => set({ nationalPensionStartAge })} />
                <Numeric label="国民年金終了年齢" unit="歳" value={policy.nationalPensionEndAge}
                    onChange={nationalPensionEndAge => set({ nationalPensionEndAge })} />
                {!policy.autoNonEmployeeInsuranceEnabled && <p className="wide hint">国保の所得割や子ども分は世帯年額に含めてください。0円の項目は支出に含まれません。</p>}
            </> : <>
                <Choice<string> label="健康保険料率地域" value={policy.healthInsuranceRegion ?? 'tokyo'} options={regions}
                    onChange={healthInsuranceRegion => set({ healthInsuranceRegion })} />
                <Choice label="雇用保険の事業区分" value={policy.employmentInsuranceBusinessType ?? 'general'}
                    options={{ general: '一般', agriculture_forestry_fisheries_sake: '農林水産・清酒製造', construction: '建設' }}
                    onChange={employmentInsuranceBusinessType => set({ employmentInsuranceBusinessType })} />
                <Numeric label="給与中の賞与比率" unit="%" max={90} value={+((policy.salaryBonusRatio ?? 0) * 100).toFixed(4)}
                    onChange={v => set({ salaryBonusRatio: v / 100 })} />
                <Numeric label="年間賞与回数" unit="回" value={policy.bonusPaymentsPerYear} onChange={bonusPaymentsPerYear => set({ bonusPaymentsPerYear })} />
            </>}
            <Numeric label="65歳以降の追加保険料" unit="円" value={policy.retirementInsuranceAnnualYen ?? 0}
                onChange={retirementInsuranceAnnualYen => set({ retirementInsuranceAnnualYen })} />
            <p className="hint">本人・配偶者それぞれの年額です。{policy.autoNonEmployeeInsuranceEnabled ? '自動計算の額に上乗せします。お住まいの地域との差の調整に使えます。' : '医療・介護保険料の合計を入力してください。'}</p>
        </Group>
        <Group title="所得控除・寄附" open={false}>
            <Toggle label="配偶者控除を自動判定" checked={!!policy.autoSpouseDeductionEnabled}
                onChange={autoSpouseDeductionEnabled => set({ autoSpouseDeductionEnabled })} />
            <Toggle label="扶養控除を自動判定" checked={!!policy.autoDependentDeductionEnabled}
                onChange={autoDependentDeductionEnabled => set({ autoDependentDeductionEnabled })} />
            <p className="hint wide">年額を円で入力します。配偶者控除は手動額を優先します。保険料の支払いは「生活費」の固定費にも登録してください。寄附は支出にも自動計上します。</p>
            {(Object.keys(deductions) as (keyof typeof deductions)[]).map(key =>
                <Numeric key={key} label={deductions[key]} unit="円" value={policy[key] ?? 0} onChange={v => set({ [key]: v })} />)}
            <Numeric label="退職時の勤続年数" value={policy.retirementYearsOfService} unit="年"
                onChange={retirementYearsOfService => set({ retirementYearsOfService })} />
            <Numeric label="住民税均等割等" unit="円" value={policy.residentTaxPerCapitaYen} onChange={residentTaxPerCapitaYen => set({ residentTaxPerCapitaYen })} />
            <Numeric label="均等割上乗せ" unit="円" value={policy.residentTaxPerCapitaExtraYen} onChange={residentTaxPerCapitaExtraYen => set({ residentTaxPerCapitaExtraYen })} />
        </Group>
        <Group title="投資・iDeCo" open={false}>
            <Numeric label="運用益課税率" unit="%" value={+((policy.investmentTaxRate ?? 0.20315) * 100).toFixed(5)} onChange={v => set({ investmentTaxRate: v / 100 })} />
            <Numeric label="NISA生涯枠" unit="万円" value={policy.nisaLifetimeLimitManYen} onChange={nisaLifetimeLimitManYen => set({ nisaLifetimeLimitManYen })} />
            <Numeric label="NISA既使用枠" unit="万円" value={policy.nisaLifetimeUsedManYen} onChange={nisaLifetimeUsedManYen => set({ nisaLifetimeUsedManYen })} />
            <Numeric label="企業年金等の掛金月額" unit="円" value={policy.otherPensionMonthlyYen ?? 0} onChange={otherPensionMonthlyYen => set({ otherPensionMonthlyYen })} />
            <div className="wide"><Choice label="iDeCo区分" value={policy.idecoCategory ?? 'company_employee_no_corporate_pension'}
                options={{ company_employee_no_corporate_pension: '会社員（企業年金なし）',
                    company_employee_with_corporate_pension: '会社員（企業年金あり）', public_servant: '公務員',
                    self_employed: '自営業', dependent_spouse: '扶養されている配偶者' }}
                onChange={idecoCategory => set({ idecoCategory })} /></div>
        </Group>
        <Group title="物価・支出の年間変化率" open={false}>
            {(Object.keys(rateLabels) as RateCategory[]).filter(k => k !== 'none').map(key =>
                <Numeric key={key} label={rateLabels[key]} unit="%" min={-100} value={settings.rates[key]}
                    onChange={value => update(d => ({ ...d, settings: { ...settings, rates: { ...settings.rates, [key]: value } } }))} />)}
            <Toggle label="互換用の収入合計に移管額を含める" checked={!!settings.glipCompatibility?.includeTransfersInIncomeTotal}
                onChange={includeTransfersInIncomeTotal => update(d => ({ ...d, settings: {
                    ...settings, glipCompatibility: { includeTransfersInIncomeTotal }
                } }))} />
        </Group>
    </>;
}
