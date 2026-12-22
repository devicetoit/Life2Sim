// Parts loaded after the first screen.
export const loadEditor = () => import('./editor/DataEditor');
export const loadTable = () => import('./table/AnnualTable');

// Fetches them while the browser is idle, so that opening one does not wait for the network.
export function preload() {
    const load = () => {
        // A failure is reported when the part is opened.
        loadEditor().catch(() => {});
        loadTable().catch(() => {});
    };
    if ('requestIdleCallback' in window) window.requestIdleCallback(load, { timeout: 3000 });
    else setTimeout(load, 1000);
}
