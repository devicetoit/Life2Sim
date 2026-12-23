import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { CalendarDays, ChevronRight, CircleDollarSign, FolderOpen, GraduationCap, House,
    Maximize2, PiggyBank, Receipt, RotateCcw, SlidersHorizontal, Users, Wallet, X, type LucideIcon } from 'lucide-react';
import { useStore } from '../../store';
import { formatWholeMan } from '../../lib/format';
import { listProblems } from '../../lib/projectSchema';
import type { Section } from '../../lib/sections';
import type { CloudPlan } from '../../lib/useCloudPlan';
import type { ProjectData } from '../../types';
import { FieldError, type EditorProps } from './Fields';
import { HouseholdEditor } from './HouseholdEditor';
import { IncomeEditor } from './IncomeEditor';
import { SpendingEditor } from './SpendingEditor';
import { EventsEditor } from './EventsEditor';
import { HousingEditor } from './HousingEditor';
import { AssetsEditor } from './AssetsEditor';
import { EducationEditor } from './EducationEditor';
import { PolicyEditor } from './PolicyEditor';
import { ScenarioEditor } from './ScenarioEditor';
import { StoragePanel } from './StoragePanel';

const sections: Record<Section, { label: string; icon: LucideIcon; component: ((props: EditorProps) => ReactNode) | null }> = {
    household: { label: '家族・期間', icon: Users, component: HouseholdEditor },
    income: { label: '収入', icon: Wallet, component: IncomeEditor },
    living: { label: '生活費', icon: Receipt, component: SpendingEditor },
    housing: { label: '住まい', icon: House, component: HousingEditor },
    education: { label: '教育費', icon: GraduationCap, component: EducationEditor },
    events: { label: 'イベント', icon: CalendarDays, component: EventsEditor },
    assets: { label: '資産・積立', icon: PiggyBank, component: AssetsEditor },
    policy: { label: '税・年金', icon: CircleDollarSign, component: PolicyEditor },
    storage: { label: '保存・読込', icon: FolderOpen, component: null }
};
const keys = Object.keys(sections) as Section[];

interface EditorPanelProps {
    section: Section;
    select: (section: Section) => void;
    toggle: () => void;
    expanded: boolean;
    cloud: CloudPlan;
    year?: number;
}

export default function DataEditor({ section, select, toggle, expanded, cloud, year }: EditorPanelProps) {
    const { data, updateData, error, results } = useStore();
    const Component = sections[section].component;
    const next = keys[keys.indexOf(section) + 1];
    const last = results[results.length - 1];
    const scroll = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (scroll.current) scroll.current.scrollTop = 0;
    }, [section]);

    const messageId = useId();
    const touched = useRef('');
    // The field that brought in each problem. Several can be open while only the first is reported.
    const causes = useRef(new Map<string, string>());
    const [culprit, setCulprit] = useState('');
    const [removal, setRemoval] = useState<{ label: string; before: ProjectData; after: ProjectData }>();
    // Any later change ends the offer, because undoing would discard that change as well.
    const undoable = removal?.after === data ? removal : undefined;
    const undoButton = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        // The pressed button has gone, so the keyboard continues from here.
        if (undoable) undoButton.current?.focus({ preventScroll: true });
    }, [undoable]);
    const update: EditorProps['update'] = (updater, removed) => {
        const before = useStore.getState();
        updateData(updater);
        const after = useStore.getState();
        if (after.error) {
            const known = new Set(before.error ? listProblems(before.data) : []);
            for (const problem of listProblems(after.data)) {
                if (!known.has(problem)) causes.current.set(problem, touched.current);
            }
            setCulprit(causes.current.get(after.error) ?? '');
        }
        if (removed && after.data !== before.data) setRemoval({ label: removed, before: before.data, after: after.data });
    };
    return <div className="data-editor">
        <div className="panel-header">
            <h2><SlidersHorizontal size={18} />試算条件</h2>
            <button onClick={toggle} className="icon-button" aria-label={expanded ? '編集を閉じる' : '編集画面を広げる'}>
                {expanded ? <X size={20} /> : <Maximize2 size={16} />}
            </button>
        </div>
        <nav className="section-nav" aria-label="試算条件の項目">
            {keys.map(id => {
                const { icon: Icon, label } = sections[id];
                return <button key={id} aria-pressed={section === id} onClick={() => select(id)}>
                    <Icon size={16} aria-hidden />{label}
                </button>;
            })}
        </nav>
        <div ref={scroll} className="editor-scroll" tabIndex={0} aria-label={sections[section].label + 'の設定'} role="region"
            onClickCapture={() => { touched.current = ''; }}
            onChangeCapture={event => { touched.current = (event.target as HTMLElement).id; }}>
            <FieldError.Provider value={error ? { input: culprit, message: messageId } : null}>
            <div key={section} className="editor-fields">
                {section === 'events' && <ScenarioEditor data={data} update={update} />}
                {Component ? <Component data={data} update={update} year={year} /> : <StoragePanel cloud={cloud} />}
                {next && <button className="next-section" onClick={() => select(next)}>
                    次へ {sections[next].label}<ChevronRight size={16} /></button>}
            </div>
            </FieldError.Provider>
        </div>
        {/* Below the fields, so that a message never moves the one being edited. */}
        {error && <div role="alert" id={messageId} className="error">{error}</div>}
        {undoable && <div className="undo-bar" role="status">
            <span>「{undoable.label}」を削除しました</span>
            <button ref={undoButton} onClick={() => {
                updateData(() => undoable.before);
                scroll.current?.focus({ preventScroll: true });
            }}><RotateCcw size={15} />元に戻す</button>
        </div>}
        {expanded && <div className="editor-footer">
            <span>{last ? last.age + '歳の資産 ' + formatWholeMan(last.assets.total) : '入力を確認してください'}</span>
            <button className="primary" onClick={toggle}>結果を見る</button>
        </div>}
    </div>;
}
