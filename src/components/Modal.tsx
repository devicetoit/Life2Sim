import { useEffect, useRef, type ReactNode } from 'react';

export function Modal({ title, close, children, className = '' }: {
    title: string; close: () => void; children: ReactNode; className?: string;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const el = ref.current!;
        el.showModal();
        return () => el.close();
    }, []);
    return <dialog ref={ref} className={className} aria-label={title}
        onKeyDown={event => {
            // Handled here because the browser stops asking when Escape is pressed repeatedly.
            if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (!event.repeat) close();
        }}
        onCancel={event => { event.preventDefault(); close(); }}
        onClose={() => {
            // The back gesture can also close it without asking when repeated.
            if (ref.current?.open !== false) return;
            close();
            queueMicrotask(() => {
                if (ref.current && !ref.current.open) ref.current.showModal();
            });
        }}>
        {children}
    </dialog>;
}
