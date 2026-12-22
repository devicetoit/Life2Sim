function clientKey(key: string) {
    if (/^sb_publishable_[\w-]+$/.test(key)) return true;
    // Sanity check only. Authentication and authorization stay with Supabase.
    const parts = key.split('.');
    if (parts.length !== 3) return false;
    try {
        const claims = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
        return claims?.role === 'anon';
    } catch {
        return false;
    }
}

export function cloudConfig(env: Record<string, string | undefined>) {
    const url = env.VITE_SUPABASE_URL?.trim();
    const keys = [env.VITE_SUPABASE_PUBLISHABLE_KEY, env.VITE_SUPABASE_ANON_KEY]
        .map(key => key?.trim() ?? '').filter(Boolean);
    if (!url && !keys.length) return null;
    if (!url || !keys.length || !keys.every(clientKey)) {
        throw new Error('Supabase のURLと公開用の publishable キーを設定するか、両方とも空にしてください。');
    }
    const invalid = new Error('Supabase の接続先にはHTTPSのプロジェクトURLを指定してください。');
    let target: URL;
    try {
        target = new URL(url);
    } catch {
        throw invalid;
    }
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname) && target.protocol === 'http:';
    if ((!local && target.protocol !== 'https:') || target.username || target.password || target.search || target.hash) {
        throw invalid;
    }
    return { url, key: keys[0] };
}
