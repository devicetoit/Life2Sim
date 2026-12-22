import { useEffect } from 'react';
import { Dashboard } from './components/dashboard/Dashboard';
import { useCloudPlan } from './lib/useCloudPlan';
import { useStore } from './store';

function App() {
    const cloud = useCloudPlan();
    const warnBeforeLeaving = useStore(s => s.dirty || !!s.comparison);
    useEffect(() => {
        if (!warnBeforeLeaving) return;
        const warn = (event: BeforeUnloadEvent) => {
            event.preventDefault();
            event.returnValue = true;
        };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [warnBeforeLeaving]);
    return <Dashboard cloud={cloud} />;
}

export default App;
