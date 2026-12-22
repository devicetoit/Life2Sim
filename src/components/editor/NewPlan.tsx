import { useState, type FormEvent, type ReactNode } from 'react';
import { ArrowRight, Plus, X } from 'lucide-react';
import { firstPlan, type AdultInput, type FirstPlanInput } from '../../lib/firstPlan';
import { useStore } from '../../store';
import { Modal } from '../Modal';

interface EntryProps {
    name: string;
    label: string;
    unit: string;
    example?: string;
    value?: number;
    min?: number;
    max?: number;
    whole?: boolean;
    optional?: boolean;
}

function Entry({ name, label, unit, example, value, min = 0, max = 1e8, whole, optional }: EntryProps) {
    return <label className="field">
        <span>{label}</span>
        <span className="number-box">
            <input type="number" aria-label={label} name={name} required={!optional} min={min} max={max} defaultValue={value}
                step={whole ? 1 : 'any'} inputMode={whole ? 'numeric' : 'decimal'} placeholder={example && '例 ' + example} />
            <small>{unit}</small>
        </span>
    </label>;
}

function Select({ name, label, options, value }: { name: string; label: string; options: Record<string, string>; value?: string }) {
    return <label className="field"><span>{label}</span>
        <select name={name} defaultValue={value}>
            {Object.entries(options).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </select>
    </label>;
}

function Part({ title, children }: { title: string; children: ReactNode }) {
    return <fieldset><legend>{title}</legend><div className="edit-grid">{children}</div></fieldset>;
}

function Adult({ id, who, sex }: { id: string; who: string; sex: string }) {
    return <>
        <Entry name={id + 'Age'} label={who + '今年の年齢'} unit="歳" example="35" min={18} max={100} whole />
        <Select name={id + 'Sex'} label={who + '性別'} options={{ female: '女性', male: '男性' }} value={sex} />
        <Entry name={id + 'Salary'} label={who + '額面年収'} unit="万円" example={who ? '300（なければ0）' : '500'} />
        <Entry name={id + 'LastWork'} label={who + '働く最後の年齢'} unit="歳" value={64} max={100} whole />
        <Entry name={id + 'Career'} label={who + '会社員になった年齢'} unit="歳" value={22} min={15} max={100} whole />
    </>;
}

const homes = { rent: '賃貸を続ける', buy: 'これから購入する', own: 'すでに持ち家' };
type HomeType = keyof typeof homes;

export function NewPlan({ close }: { close: () => void }) {
    const [error, setError] = useState('');
    const [spouse, setSpouse] = useState(false);
    const [children, setChildren] = useState<number[]>([]);
    const [home, setHome] = useState<HomeType>('rent');
    const year = new Date().getFullYear();

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const value = (key: string) => Number(values.get(key));
        const adult = (id: string): AdultInput => ({
            age: value(id + 'Age'), sex: values.get(id + 'Sex') as AdultInput['sex'], salary: value(id + 'Salary'),
            lastWorkAge: value(id + 'LastWork'), careerStartAge: value(id + 'Career')
        });
        const loan = { loanTerm: value('loanTerm'), rate: value('rate'), maintenance: value('maintenance') };
        const { setData, dirty, comparison } = useStore.getState();
        try {
            const self = adult('self');
            if (home === 'buy' && value('purchaseAge') < self.age) throw new Error('購入する年齢は、今年の年齢以上にしてください。');
            if (home === 'buy' && value('downPayment') > value('price')) throw new Error('頭金は購入価格以下にしてください。');
            if ((dirty || comparison) && !window.confirm('現在の変更と比較用のプランを破棄して新しい試算を始めますか？')) return;
            setData(firstPlan({
                year, self, spouse: spouse ? adult('spouse') : undefined,
                childAges: children.map(id => value('child' + id)),
                university: (values.get('university') ?? '国公立') as FirstPlanInput['university'],
                cash: value('cash'), investment: value('investment'),
                monthlyInvestment: value('monthlyInvestment'), retirementPay: value('retirementPay'), living: value('living'),
                home: home === 'rent' ? { type: 'rent', rent: value('rent') }
                    : home === 'own' ? { type: 'own', loan: value('loan'), ...loan }
                    : { type: 'buy', rent: value('rent'), purchaseAge: value('purchaseAge'), price: value('price'), downPayment: value('downPayment'), ...loan }
            }), 'plan');
            close();
        } catch (e) {
            setError(e instanceof Error ? e.message : '入力を確認してください。');
        }
    };
    return <Modal title="新しいプラン" close={close} className="new-plan">
        <div className="panel-header">
            <h2>自分のプランを作る</h2>
            <button className="icon-button" aria-label="閉じる" onClick={close}><X size={20} /></button>
        </div>
        <p>{year}年から試算します。おおよその金額で始めて、あとから細かく直せます。</p>
        <form onSubmit={submit}>
            <Part title="あなた"><Adult id="self" who="" sex="male" /></Part>
            <Part title="家族">
                <label className="check-field">
                    <input type="checkbox" checked={spouse} onChange={e => setSpouse(e.currentTarget.checked)} />配偶者がいる
                </label>
                {spouse && <Adult id="spouse" who="配偶者の" sex="female" />}
                {children.map((id, i) => <div key={id} className="child-entry">
                    <Entry name={'child' + id} label={'第' + (i + 1) + '子の今年の年齢'} unit="歳" example="3" max={60} whole />
                    <button type="button" className="icon-button" aria-label={'第' + (i + 1) + '子を外す'}
                        onClick={() => setChildren(children.filter(c => c !== id))}><X size={17} /></button>
                </div>)}
                {children.length > 0 && <Select name="university" label="大学の想定"
                    options={{ 国公立: '国公立', 私立文系: '私立文系', 私立理系: '私立理系', なし: '進学費用を含めない' }} />}
                {children.length < 10 && <button type="button" className="add-item"
                    onClick={() => setChildren([...children, Math.max(0, ...children) + 1])}><Plus size={16} />子どもを追加</button>}
            </Part>
            <Part title="お金">
                <Entry name="cash" label="現在の預貯金" unit="万円" example="300" />
                <Entry name="investment" label="投資の残高（任意）" unit="万円" example="100" optional />
                <Entry name="monthlyInvestment" label="毎月の投資積立（任意）" unit="万円" example="3" optional />
                <Entry name="retirementPay" label="あなたの退職金（任意）" unit="万円" example="1000" optional />
                <Entry name="living" label="生活費（月額・住居費を除く）" unit="万円" example={spouse || children.length ? '25' : '15'} />
            </Part>
            <Part title="住まい">
                <label className="field wide"><span>住まいの予定</span>
                    <select value={home} onChange={e => setHome(e.currentTarget.value as HomeType)}>
                        {(Object.keys(homes) as HomeType[]).map(key => <option key={key} value={key}>{homes[key]}</option>)}
                    </select>
                </label>
                {home !== 'own' && <Entry key="rent" name="rent" label={home === 'buy' ? '購入までの家賃（月額）' : '家賃（月額）'} unit="万円" example="8" />}
                {home === 'buy' && <>
                    <Entry name="purchaseAge" label="購入するあなたの年齢" unit="歳" example="40" max={100} whole />
                    <Entry name="price" label="購入価格" unit="万円" example="4000" />
                    <Entry name="downPayment" label="頭金" unit="万円" example="400" />
                </>}
                {home === 'own' && <Entry name="loan" label="住宅ローンの残り（なければ0）" unit="万円" example="2500" />}
                {home !== 'rent' && <>
                    <Entry key={home + 'term'} name="loanTerm" label={home === 'own' ? '残りの返済期間' : '返済期間'} unit="年" value={home === 'own' ? 25 : 35} min={1} max={50} whole />
                    <Entry name="rate" label="ローンの金利" unit="%" value={1.5} max={20} />
                    <Entry name="maintenance" label="固定資産税・維持費（年額）" unit="万円" value={15} />
                </>}
            </Part>
            <details className="hint">
                <summary>自動で仮定する内容</summary>
                <ul>
                    <li>給与は今の額のまま続き、生活費と家賃は年1%増えます。</li>
                    <li>年金は、20歳から国民年金を納め、会社員になってから今の年収の8割で働いてきたとして概算します。年収0円の人の過去の厚生年金は含みません。</li>
                    <li>教育費は高校まで公立の参考額です。投資は年3%で増える仮定で、積立は働く最後の年齢までNISAで続けます。退職金もその年齢で受け取ります。</li>
                    <li>住宅ローン減税は含みません。どれも「試算条件」で変更できます。</li>
                </ul>
            </details>
            {error && <p className="error" role="alert">{error}</p>}
            <button type="submit" className="primary">試算を始める<ArrowRight size={18} /></button>
        </form>
    </Modal>;
}
