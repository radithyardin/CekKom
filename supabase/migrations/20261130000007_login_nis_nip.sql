-- Login dengan NIS (siswa), NIP (guru), atau username (admin).
-- Setiap akun memakai email login internal: <identitas>@akun.sekolah.sch.id
-- (pengguna cukup mengetik identitasnya; tidak ada endpoint publik untuk mencari akun).

alter table public.profiles add column if not exists login_id text;
create unique index if not exists uq_profiles_login_id on public.profiles (lower(login_id)) where login_id is not null;

-- Sinkronkan email login di auth + profil
create or replace function private.set_login(p_user uuid, p_login text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_email text;
begin
  if p_login is null or btrim(p_login) = '' then return; end if;
  if p_login !~ '^[A-Za-z0-9._-]+$' then
    raise exception 'NIS/NIP/username hanya boleh berisi huruf, angka, titik, garis bawah, atau tanda hubung.';
  end if;
  v_email := lower(btrim(p_login)) || '@akun.sekolah.sch.id';
  if exists (select 1 from auth.users where lower(email) = v_email and id <> p_user) then
    raise exception 'NIS/NIP/username % sudah dipakai akun lain.', p_login;
  end if;
  update auth.users set email = v_email, email_confirmed_at = coalesce(email_confirmed_at, now()) where id = p_user;
  update auth.identities set identity_data = jsonb_set(identity_data, '{email}', to_jsonb(v_email))
    where user_id = p_user and provider = 'email';
  update public.profiles set email = v_email, login_id = btrim(p_login) where id = p_user;
end $$;
revoke all on function private.set_login(uuid, text) from public, anon, authenticated;

create or replace function private.tg_student_login()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.nis is not null and (tg_op = 'INSERT' or new.nis is distinct from old.nis) then
    perform private.set_login(new.profile_id, new.nis);
  end if;
  return new;
end $$;
drop trigger if exists trg_student_login on public.students;
create trigger trg_student_login after insert or update of nis on public.students
  for each row execute function private.tg_student_login();

create or replace function private.tg_teacher_login()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.nip is not null and (tg_op = 'INSERT' or new.nip is distinct from old.nip) then
    perform private.set_login(new.profile_id, new.nip);
  end if;
  return new;
end $$;
drop trigger if exists trg_teacher_login on public.teachers;
create trigger trg_teacher_login after insert or update of nip on public.teachers
  for each row execute function private.tg_teacher_login();

-- Admin mengubah username admin lain lewat RPC ini
create or replace function public.set_admin_username(p_user uuid, p_username text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Hanya admin.'; end if;
  if (select role from public.profiles where id = p_user) <> 'admin' then raise exception 'Username hanya untuk akun admin; guru memakai NIP dan siswa memakai NIS.'; end if;
  perform private.set_login(p_user, p_username);
end $$;
revoke execute on function public.set_admin_username(uuid, text) from public, anon;
grant execute on function public.set_admin_username(uuid, text) to authenticated;

-- Terapkan ke akun yang ada
do $$
declare r record; v_admin uuid;
begin
  for r in select profile_id, nip from public.teachers where nip is not null loop
    perform private.set_login(r.profile_id, r.nip);
  end loop;
  for r in select profile_id, nis from public.students where nis is not null loop
    perform private.set_login(r.profile_id, r.nis);
  end loop;
  select id into v_admin from auth.users where email = 'admin@sekolah.sch.id';
  if v_admin is not null then
    perform private.set_login(v_admin, 'adminsekolah');
    -- Password awal admin diatur terpisah (tidak disimpan di repositori).
  end if;
end $$;
