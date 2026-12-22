import { useCallback, useState } from 'react';
import { useStore } from '../store';

export interface Notice {
    text: string;
    failed: boolean;
}

const empty: Notice = { text: '', failed: false };

export function usePlanNotice() {
    const planId = useStore(state => state.planId);
    const [current, setCurrent] = useState<{ planId: number; notice: Notice }>();
    // A successful load replaces the plan before its confirmation is shown.
    const show = useCallback((notice: Notice, id = useStore.getState().planId) => {
        setCurrent({ planId: id, notice });
    }, []);
    return [current?.planId === planId ? current.notice : empty, show] as const;
}
