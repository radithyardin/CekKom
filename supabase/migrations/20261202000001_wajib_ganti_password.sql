-- Wajib ganti password saat login pertama / setelah password diatur admin.
-- Penanda disimpan di profiles (hanya admin yang boleh mengubah profiles lewat RLS),
-- dan otomatis dihapus ketika password akun berubah di auth.users.
-- Edge Function kelola-akun menyalakan penanda lagi setelah membuat akun atau reset password.

alter table public.profiles add column if not exists must_change_password boolean not null default false;

create or replace function private.tg_password_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password then
    update public.profiles set must_change_password = false
      where id = new.id and must_change_password;
  end if;
  return new;
end $$;
revoke all on function private.tg_password_changed() from public, anon, authenticated;
-- Trigger dijalankan oleh layanan Auth (role supabase_auth_admin)
grant usage on schema private to supabase_auth_admin;
grant execute on function private.tg_password_changed() to supabase_auth_admin;

drop trigger if exists trg_password_changed on auth.users;
create trigger trg_password_changed after update of encrypted_password on auth.users
  for each row execute function private.tg_password_changed();

-- Akun guru & siswa yang sudah ada memakai password awal bersama → wajib diganti
update public.profiles set must_change_password = true where role in ('guru', 'siswa');
