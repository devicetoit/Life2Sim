import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { cloudConfig } from './src/lib/cloudConfig.ts';

export default defineConfig(({ mode }) => {
    const config = mode === 'test' ? null : cloudConfig(loadEnv(mode, import.meta.dirname, 'VITE_SUPABASE_'));
    return {
        plugins: [react()],
        define: {
            __LIFE2SIM_CLOUD__: JSON.stringify(config),
            __LIFE2SIM_PROMPT__: JSON.stringify(readFileSync(path.resolve(import.meta.dirname, 'public/ai_prompt_template.md'), 'utf8'))
        },
        resolve: {
            alias: { '@': path.resolve(import.meta.dirname, './src') }
        }
    };
});
