import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import { preload } from './components/deferred'
import { keepDraft } from './lib/draft'
import './index.css'
import './components/dashboard/report.css'
import './components/editor/editor.css'

keepDraft();
ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>,
)
preload();
