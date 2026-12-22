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
        onCancel={event => { event.preventDefault(); close(); }}>
        {children}
    </dialog>;
}
