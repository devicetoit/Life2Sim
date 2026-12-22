import { useState, type FormEvent } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { starterPlan } from '../../lib/planEdits';
import { useStore } from '../../store';
import { Modal } from '../Modal';

const fields = [
    ['age', '今年の年齢', '歳', '35'],
    ['salary', '額面年収', '万円', '500'],
    ['cash', '現在の預貯金', '万円', '300'],
    ['living', '生活費（月額・家賃を除く）', '万円', '15'],
    ['rent', '家賃（月額）', '万円', '8']
];

export function NewPlan({ close }: { close: () => void }) {
    const [error, setError] = useState('');
    const year = new Date().getFullYear();
    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const value = (key: string) => Number(values.get(key));
        const { setData, dirty, comparison } = useStore.getState();
        try {
            if ((dirty || comparison) && !window.confirm('現在の変更と比較用のプランを破棄して新しい試算を始めますか？')) return;
            setData(starterPlan(value('age'), value('salary'), value('cash'), value('living'), value('rent'), year), 'plan');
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
        <p>まずは本人1人、賃貸で{year}年から試算します。家族や住宅購入、年金の加入歴はあとで追加できます。</p>
        <form onSubmit={submit}>
            <div className="edit-grid">
                {fields.map(([key, label, unit, example]) => <label key={key} className={'field ' + (key === 'age' ? 'wide' : '')}>
                    <span>{label}</span>
                    <span className="number-box">
                        <input type="number" aria-label={label} name={key} required min={key === 'age' ? 1 : 0}
                            max={key === 'age' ? 130 : 1e8} step={key === 'age' ? 1 : 'any'} placeholder={'例 ' + example} />
                        <small>{unit}</small>
                    </span>
                </label>)}
            </div>
            <p className="hint">給与は64歳まで、65歳以上なら初年だけ計上します。生活費と家賃は年1%増。過去の年金加入歴は初期設定では含みません。</p>
            {error && <p className="error" role="alert">{error}</p>}
            <button type="submit" className="primary">試算を始める<ArrowRight size={18} /></button>
        </form>
    </Modal>;
}
