-- Role & kelas hanya boleh berasal dari app_metadata (hanya bisa diisi server/service role),
-- bukan user_metadata yang bisa diisi siapa pun saat sign up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_role text := coalesce(new.raw_app_meta_data->>'role', 'murid');
begin
  if v_role not in ('admin','guru','murid') then v_role := 'murid'; end if;
  insert into public.profiles (id, nama_lengkap, email, role, nisn_atau_nip, kelas_id)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'nama_lengkap', split_part(new.email, '@', 1)),
    new.email,
    v_role,
    new.raw_user_meta_data->>'nisn_atau_nip',
    nullif(new.raw_app_meta_data->>'kelas_id', '')::uuid
  )
  on conflict (id) do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.set_level_from_skor() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
