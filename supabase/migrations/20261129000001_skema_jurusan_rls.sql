-- CekKom: perluasan skema (jurusan, KKM, tanggal penilaian, wali kelas) + RLS per role

-- ===== KELAS =====
alter table public.kelas add column if not exists jurusan text;
update public.kelas set jurusan = 'RPL' where jurusan is null;
alter table public.kelas alter column jurusan set not null;
alter table public.kelas add constraint kelas_jurusan_check check (jurusan in ('AKL','MP','BR','DKV','RPL'));
alter table public.kelas add constraint kelas_tingkat_check check (tingkat in ('X','XI','XII'));
alter table public.kelas add constraint kelas_nama_tahun_unique unique (nama_kelas, tahun_ajaran);
alter table public.kelas add column if not exists wali_kelas_id uuid references public.profiles(id) on delete set null;

-- ===== MATA PELAJARAN (jurusan null = mapel umum) =====
alter table public.mata_pelajaran add column if not exists jurusan text
  check (jurusan in ('AKL','MP','BR','DKV','RPL'));
update public.mata_pelajaran set jurusan = 'RPL' where kode_mapel like 'RPL-%' and jurusan is null;

-- ===== KOMPETENSI =====
alter table public.kompetensi add column if not exists kkm integer not null default 75
  check (kkm between 1 and 100);

-- ===== PENILAIAN =====
alter table public.penilaian_kompetensi add column if not exists tanggal date not null default current_date;
alter table public.penilaian_kompetensi add column if not exists created_at timestamptz not null default now();

-- Perilaku hapus pada foreign key
alter table public.penilaian_kompetensi
  drop constraint penilaian_kompetensi_murid_id_fkey,
  add constraint penilaian_kompetensi_murid_id_fkey foreign key (murid_id) references public.profiles(id) on delete cascade,
  drop constraint penilaian_kompetensi_kompetensi_id_fkey,
  add constraint penilaian_kompetensi_kompetensi_id_fkey foreign key (kompetensi_id) references public.kompetensi(id) on delete cascade,
  drop constraint penilaian_kompetensi_guru_id_fkey,
  add constraint penilaian_kompetensi_guru_id_fkey foreign key (guru_id) references public.profiles(id) on delete set null;
alter table public.kompetensi
  drop constraint kompetensi_mapel_id_fkey,
  add constraint kompetensi_mapel_id_fkey foreign key (mapel_id) references public.mata_pelajaran(id) on delete cascade;
alter table public.mata_pelajaran
  drop constraint mata_pelajaran_guru_id_fkey,
  add constraint mata_pelajaran_guru_id_fkey foreign key (guru_id) references public.profiles(id) on delete set null;
alter table public.profiles
  drop constraint profiles_kelas_id_fkey,
  add constraint profiles_kelas_id_fkey foreign key (kelas_id) references public.kelas(id) on delete set null,
  drop constraint profiles_id_fkey,
  add constraint profiles_id_fkey foreign key (id) references auth.users(id) on delete cascade;

-- Indeks untuk foreign key & filter umum
create index if not exists idx_penilaian_murid on public.penilaian_kompetensi (murid_id);
create index if not exists idx_penilaian_kompetensi on public.penilaian_kompetensi (kompetensi_id);
create index if not exists idx_penilaian_guru on public.penilaian_kompetensi (guru_id);
create index if not exists idx_profiles_kelas on public.profiles (kelas_id);
create index if not exists idx_profiles_role on public.profiles (role);
create index if not exists idx_kompetensi_mapel on public.kompetensi (mapel_id);
create index if not exists idx_mapel_guru on public.mata_pelajaran (guru_id);
create index if not exists idx_kelas_wali on public.kelas (wali_kelas_id);

-- Level otomatis dari skor
create or replace function public.set_level_from_skor()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.level := case
    when new.skor_numerik >= 90 then 'mahir'
    when new.skor_numerik >= 75 then 'cakap'
    when new.skor_numerik >= 60 then 'cukup'
    else 'perlu_bimbingan' end;
  return new;
end $$;
drop trigger if exists trg_penilaian_level on public.penilaian_kompetensi;
create trigger trg_penilaian_level before insert or update of skor_numerik on public.penilaian_kompetensi
  for each row execute function public.set_level_from_skor();

alter function public.set_updated_at() set search_path = '';
alter function public.handle_new_user() set search_path = '';

-- ===== Helper role (schema private, tidak terekspos API) =====
create schema if not exists private;
grant usage on schema private to authenticated;
create or replace function private.my_role()
returns text language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = (select auth.uid())
$$;
revoke all on function private.my_role() from public;
grant execute on function private.my_role() to authenticated;

-- ===== RLS =====
drop policy if exists "User can read own profile" on public.profiles;
drop policy if exists "Authenticated can read kelas" on public.kelas;
drop policy if exists "Authenticated can read mapel" on public.mata_pelajaran;
drop policy if exists "Authenticated can read kompetensi" on public.kompetensi;
drop policy if exists "Murid can read own penilaian" on public.penilaian_kompetensi;

-- profiles: murid hanya lihat diri sendiri + guru/admin; guru & admin lihat semua; hanya admin mengubah
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or role <> 'murid' or (select private.my_role()) in ('admin','guru'));
create policy profiles_insert on public.profiles for insert to authenticated
  with check ((select private.my_role()) = 'admin');
create policy profiles_update on public.profiles for update to authenticated
  using ((select private.my_role()) = 'admin') with check ((select private.my_role()) = 'admin');
create policy profiles_delete on public.profiles for delete to authenticated
  using ((select private.my_role()) = 'admin');

-- kelas & mapel: semua login boleh baca, admin kelola
create policy kelas_select on public.kelas for select to authenticated using (true);
create policy kelas_insert on public.kelas for insert to authenticated with check ((select private.my_role()) = 'admin');
create policy kelas_update on public.kelas for update to authenticated
  using ((select private.my_role()) = 'admin') with check ((select private.my_role()) = 'admin');
create policy kelas_delete on public.kelas for delete to authenticated using ((select private.my_role()) = 'admin');

create policy mapel_select on public.mata_pelajaran for select to authenticated using (true);
create policy mapel_insert on public.mata_pelajaran for insert to authenticated with check ((select private.my_role()) = 'admin');
create policy mapel_update on public.mata_pelajaran for update to authenticated
  using ((select private.my_role()) = 'admin') with check ((select private.my_role()) = 'admin');
create policy mapel_delete on public.mata_pelajaran for delete to authenticated using ((select private.my_role()) = 'admin');

-- kompetensi: admin, atau guru pengampu mapel tersebut
create policy kompetensi_select on public.kompetensi for select to authenticated using (true);
create policy kompetensi_insert on public.kompetensi for insert to authenticated with check (
  (select private.my_role()) = 'admin'
  or exists (select 1 from public.mata_pelajaran m where m.id = mapel_id and m.guru_id = (select auth.uid())));
create policy kompetensi_update on public.kompetensi for update to authenticated
  using ((select private.my_role()) = 'admin'
    or exists (select 1 from public.mata_pelajaran m where m.id = mapel_id and m.guru_id = (select auth.uid())))
  with check ((select private.my_role()) = 'admin'
    or exists (select 1 from public.mata_pelajaran m where m.id = mapel_id and m.guru_id = (select auth.uid())));
create policy kompetensi_delete on public.kompetensi for delete to authenticated using (
  (select private.my_role()) = 'admin'
  or exists (select 1 from public.mata_pelajaran m where m.id = mapel_id and m.guru_id = (select auth.uid())));

-- penilaian: murid lihat miliknya; guru/admin lihat semua; guru tulis atas namanya sendiri
create policy penilaian_select on public.penilaian_kompetensi for select to authenticated
  using (murid_id = (select auth.uid()) or (select private.my_role()) in ('admin','guru'));
create policy penilaian_insert on public.penilaian_kompetensi for insert to authenticated with check (
  (select private.my_role()) = 'admin'
  or ((select private.my_role()) = 'guru' and guru_id = (select auth.uid())));
create policy penilaian_update on public.penilaian_kompetensi for update to authenticated
  using ((select private.my_role()) = 'admin' or guru_id = (select auth.uid()))
  with check ((select private.my_role()) = 'admin' or guru_id = (select auth.uid()));
create policy penilaian_delete on public.penilaian_kompetensi for delete to authenticated
  using ((select private.my_role()) = 'admin' or guru_id = (select auth.uid()));
