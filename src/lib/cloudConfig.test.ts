import { expect, it } from 'vitest';
import { cloudConfig } from './cloudConfig';

const url = 'https://example.test';
const publicKey = 'sb_publishable_example';
const legacy = (role: string) => 'test.' + btoa(JSON.stringify({ role })) + '.test';

it('allows a local-only build with both settings blank', () => {
    expect(cloudConfig({})).toBeNull();
    expect(cloudConfig({ VITE_SUPABASE_URL: ' ' })).toBeNull();
});

it('prefers the new public key and supports existing anon projects', () => {
    expect(cloudConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: publicKey }))
        .toEqual({ url, key: publicKey });
    expect(cloudConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: legacy('anon') })?.key)
        .toBe(legacy('anon'));
});

it('stops configuration errors before client code is built, without printing credentials', () => {
    for (const key of ['sb_secret_no', legacy('service_role'), 'invalid', '']) {
        const build = () => cloudConfig({ VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key });
        expect(build).toThrow(/Supabase/);
        if (key) expect(build).not.toThrow(key);
    }
    expect(() => cloudConfig({ VITE_SUPABASE_URL: 'bad-url', VITE_SUPABASE_PUBLISHABLE_KEY: publicKey })).toThrow();
    expect(() => cloudConfig({ VITE_SUPABASE_URL: 'http://example.test', VITE_SUPABASE_PUBLISHABLE_KEY: publicKey })).toThrow();
});
