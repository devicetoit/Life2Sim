import { useStore } from '../store';

// Keeps the open plan through a reload of this tab. The browser drops it when the tab closes.
export const DRAFT_KEY = 'life2sim-draft';

function storage() {
    try {
        return window.sessionStorage;
    } catch {
        return undefined; // Storage can be blocked entirely.
    }
}

function restore(store: Storage) {
    try {
        const text = store.getItem(DRAFT_KEY);
        if (!text) return;
        const { data, source, dirty } = JSON.parse(text);
        const saved = ['file', 'device', 'cloud'].find(s => s === source) as 'file' | 'device' | 'cloud' | undefined;
        useStore.getState().setData(data, dirty || !saved ? 'plan' : saved);
    } catch {
        store.removeItem(DRAFT_KEY);
    }
}

export function keepDraft() {
    const store = storage();
    if (!store) return () => {};
    restore(store);
    return useStore.subscribe((state, previous) => {
        if (state.data === previous.data && state.dirty === previous.dirty && state.source === previous.source) return;
        // An invalid entry could not be restored, so the last valid plan stays.
        if (state.error) return;
        try {
            if (state.source === 'sample') store.removeItem(DRAFT_KEY);
            else store.setItem(DRAFT_KEY, JSON.stringify({ data: state.data, source: state.source, dirty: state.dirty }));
        } catch {
            // The plan stays usable without a draft when the storage is full.
        }
    });
}
