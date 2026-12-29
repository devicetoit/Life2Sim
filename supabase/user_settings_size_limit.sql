-- For projects created before the size limit was added to user_settings.sql.
-- Run once in the Supabase SQL editor. Existing rows are not checked (not valid);
-- run the validate statement afterwards if you also want to confirm existing rows fit.
begin;
alter table public.user_settings
    add constraint user_settings_settings_size
    check (octet_length(settings::text) <= 262144) not valid;
commit;
-- alter table public.user_settings validate constraint user_settings_settings_size;
