import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, afterAll, beforeEach, afterEach, expect, it } from 'vitest';

// Isolated, in-memory PostgreSQL. Only the Supabase identity provider is simulated.
const first = '11111111-1111-4111-8111-111111111111';
const second = '22222222-2222-4222-8222-222222222222';
let db: PGlite;

async function signIn(id: string) {
    await db.exec('set local role authenticated');
    await db.query("select set_config('test.account', $1, true)", [id]);
}

beforeAll(async () => {
    db = await PGlite.create();
    await db.exec(`
        create role anon;
        create role authenticated;
        create schema auth;
        grant usage on schema auth to authenticated;
        create table auth.users (id uuid primary key);
        create function auth.uid() returns uuid language sql stable as
            $$ select nullif(current_setting('test.account', true), '')::uuid $$;
        insert into auth.users values ('${first}'), ('${second}');
    `);
    await db.exec(readFileSync(new URL('./user_settings.sql', import.meta.url), 'utf-8'));
}, 60000);

beforeEach(async () => {
    await db.exec('begin');
    await signIn(first);
    await db.query("insert into public.user_settings (user_id,settings) values ($1,'{}')", [first]);
});

afterEach(async () => { await db.exec('rollback'); });
afterAll(async () => { await db?.close(); });

it('allows an owner to create, read, update and delete their own plan and detects a stale update', async () => {
    const current = await db.query<{ version: string }>('select updated_at::text as version from public.user_settings');
    expect(current.rows).toHaveLength(1);
    const update = () => db.query(`update public.user_settings set settings = '{"changed":true}'
        where user_id = $1 and updated_at = $2 returning settings`, [first, current.rows[0].version]);
    expect((await update()).rows).toEqual([{ settings: { changed: true } }]);
    expect((await update()).rows).toHaveLength(0);
    expect((await db.query('delete from public.user_settings returning user_id')).rows).toEqual([{ user_id: first }]);
});

it('keeps the second account isolated on select, update and delete', async () => {
    await signIn(second);
    expect((await db.query('select * from public.user_settings')).rows).toHaveLength(0);
    await db.query("insert into public.user_settings (user_id,settings) values ($1,'{}')", [second]);
    const own = [{ user_id: second }];
    expect((await db.query('select user_id from public.user_settings')).rows).toEqual(own);
    expect((await db.query('update public.user_settings set settings = settings returning user_id')).rows).toEqual(own);
    expect((await db.query('delete from public.user_settings returning user_id')).rows).toEqual(own);
    await signIn(first);
    expect((await db.query('select user_id from public.user_settings')).rows).toEqual([{ user_id: first }]);
});

it('rejects creation of a plan for a different account', async () => {
    await expect(db.query("insert into public.user_settings (user_id,settings) values ($1,'{}')", [second]))
        .rejects.toMatchObject({ code: '42501' });
});

it('rejects anonymous reads', async () => {
    await db.exec('set local role anon');
    await expect(db.query('select settings from public.user_settings')).rejects.toMatchObject({ code: '42501' });
});

it('prevents moving a plan to another owner', async () => {
    await expect(db.query('update public.user_settings set user_id = $1', [second]))
        .rejects.toMatchObject({ code: '42501' });
});

it('accepts a plan up to 256 KiB and rejects a larger one', async () => {
    const fits = JSON.stringify({ note: 'x'.repeat(200000) });
    expect((await db.query('update public.user_settings set settings = $1::jsonb where user_id = $2 returning user_id',
        [fits, first])).rows).toEqual([{ user_id: first }]);
    // A failed statement aborts the test transaction, so this check comes last.
    const big = JSON.stringify({ note: 'x'.repeat(262144) });
    await expect(db.query('update public.user_settings set settings = $1::jsonb where user_id = $2', [big, first]))
        .rejects.toMatchObject({ code: '23514' });
});
