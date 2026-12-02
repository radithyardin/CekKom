-- Fitur wajib ganti password dibatalkan: hapus trigger, fungsi, izin, dan kolom penanda.
drop trigger if exists trg_password_changed on auth.users;
drop function if exists private.tg_password_changed();
revoke usage on schema private from supabase_auth_admin;
alter table public.profiles drop column if exists must_change_password;
