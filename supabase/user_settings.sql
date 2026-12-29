-- New projects only. Review existing grants, policies and backups before migrating.
begin;
create table public.user_settings (
    user_id uuid primary key references auth.users(id) on delete cascade,
    settings jsonb not null check (jsonb_typeof(settings) = 'object'),
    -- Keep each plan small; the app itself stays far below this (about 5 KB for the sample plan).
    constraint user_settings_settings_size check (octet_length(settings::text) <= 262144),
    updated_at timestamptz not null default clock_timestamp()
);
alter table public.user_settings enable row level security;
revoke all on public.user_settings from anon, authenticated, public;
grant select, insert, delete on public.user_settings to authenticated;
grant update (settings, updated_at) on public.user_settings to authenticated;
create policy "owner reads their plan" on public.user_settings
    for select to authenticated using ((select auth.uid()) = user_id);
create policy "owner creates their plan" on public.user_settings
    for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "owner updates their plan" on public.user_settings
    for update to authenticated using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);
create policy "owner deletes their plan" on public.user_settings
    for delete to authenticated using ((select auth.uid()) = user_id);

create function public.touch_plan_timestamp()
returns trigger language plpgsql set search_path = '' as $$
begin
    new.updated_at := clock_timestamp();
    return new;
end;
$$;
create trigger user_settings_timestamp before insert or update on public.user_settings
    for each row execute function public.touch_plan_timestamp();
commit;
