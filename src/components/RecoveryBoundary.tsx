import { Component, type ReactNode } from 'react';
import { downloadText } from '../lib/download';
import { useStore } from '../store';

interface Props {
    children: ReactNode;
    name: string;
    close?: () => void;
}

function Recovery({ name, close }: Omit<Props, 'children'>) {
    const { data, error } = useStore();
    return <div role="alert" className="invalid">
        <h2>{name}を表示できませんでした</h2>
        <p>通信状態を確認してください。再読み込みしても最後の正しい入力は残りますが、比較は終了します。</p>
        {error ? <p>{error}</p>
            : <button onClick={() => downloadText('life-plan', 'json', JSON.stringify(data, null, 2))}>入力条件をJSONで退避</button>}
        {close && <button onClick={close}>編集を閉じる</button>}
        <button onClick={() => window.location.reload()}>ページを再読み込み</button>
    </div>;
}

export class RecoveryBoundary extends Component<Props, { failed: boolean }> {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    render() {
        return this.state.failed ? <Recovery name={this.props.name} close={this.props.close} /> : this.props.children;
    }
}
