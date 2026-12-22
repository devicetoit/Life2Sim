import { Plus, Trash2 } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import type { ProjectData } from '../../types';

export interface EditorProps {
    data: ProjectData;
    year?: number;
    update: (updater: (data: ProjectData) => ProjectData) => void;
}

interface NumberProps {
    label: string;
    value?: number;
    unit?: string;
    min?: number;
    max?: number;
    step?: number;
    disabled?: boolean;
    placeholder?: string;
    onChange: (value: number) => void;
    onClear?: () => void;
}

export function Numeric({ label, value, unit, min = 0, max, step, disabled, onChange, onClear, placeholder }: NumberProps) {
    const unitId = useId();
    const [blank, setBlank] = useState(false);
    return <label className="field">
        <span>{label}</span>
        <span className="number-box">
            <input aria-label={label} type="number" min={min} max={max} step={step ?? 'any'} disabled={disabled}
                aria-describedby={unit ? unitId : undefined} inputMode={min >= 0 ? 'decimal' : undefined}
                onBlur={() => setBlank(false)} placeholder={placeholder}
                value={blank && value === 0 ? '' : value ?? ''} onChange={event => {
                    const v = event.currentTarget.value;
                    setBlank(v === '');
                    if (v === '' && onClear) onClear();
                    else onChange(Number(v));
                }} />
            {unit && <small id={unitId}>{unit}</small>}
        </span>
    </label>;
}

export function TextField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
    return <label className="field"><span>{label}</span>
        <input type="text" maxLength={200} value={value} onChange={event => onChange(event.currentTarget.value)} />
    </label>;
}

interface ChoiceProps<T extends string> {
    label: string;
    value: T;
    options: Partial<Record<T, string>>;
    disabled?: boolean;
    onChange: (value: T) => void;
}

export function Choice<T extends string>({ label, value, options, onChange, disabled }: ChoiceProps<T>) {
    return <label className="field"><span>{label}</span>
        <select disabled={disabled} value={value} onChange={event => onChange(event.currentTarget.value as T)}>
            {(Object.keys(options) as T[]).map(key => <option key={key} value={key}>{options[key]}</option>)}
        </select>
    </label>;
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (next: boolean) => void }) {
    return <label className="check-field">
        <input type="checkbox" checked={checked} onChange={event => onChange(event.currentTarget.checked)} />
        {label}
    </label>;
}

export function Group({ title, children, onRemove, open = true }: {
    title: string; children: ReactNode; onRemove?: () => void; open?: boolean;
}) {
    return <details open={open} className="edit-group">
        <summary>{title}</summary>
        <div className="edit-grid">
            {children}
            {onRemove && <button className="remove-item wide" type="button" onClick={onRemove} aria-label={title + 'を削除'}>
                <Trash2 size={14} />削除
            </button>}
        </div>
    </details>;
}

export function Add({ children, onClick }: { children: ReactNode; onClick: () => void }) {
    return <button type="button" className="add-item" onClick={onClick}><Plus size={16} />{children}</button>;
}

export function replaceRow<T>(rows: T[], row: T, patch: Partial<T>) {
    return rows.map(item => item === row ? { ...row, ...patch } : item);
}
