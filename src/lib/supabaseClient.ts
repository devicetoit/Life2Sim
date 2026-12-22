import { createClient } from '@supabase/supabase-js';

export const supabase = __LIFE2SIM_CLOUD__
    ? createClient(__LIFE2SIM_CLOUD__.url, __LIFE2SIM_CLOUD__.key, {
        auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
    })
    : null;
