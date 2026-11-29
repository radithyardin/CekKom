-- Riwayat penilaian: penilaian_kompetensi menyimpan nilai terkini (unik per murid+kompetensi),
-- setiap insert/update dicatat otomatis ke riwayat_penilaian untuk grafik perkembangan.
create table if not exists public.riwayat_penilaian (
  id uuid primary key default gen_random_uuid(),
  penilaian_id uuid references public.penilaian_kompetensi(id) on delete set null,
  murid_id uuid not null references public.profiles(id) on delete cascade,
  kompetensi_id uuid not null references public.kompetensi(id) on delete cascade,
  guru_id uuid references public.profiles(id) on delete set null,
  skor_numerik integer not null check (skor_numerik between 1 and 100),
  level text not null,
  tanggal date not null,
  catatan text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_riwayat_murid on public.riwayat_penilaian (murid_id, tanggal);
create index if not exists idx_riwayat_kompetensi on public.riwayat_penilaian (kompetensi_id);
create index if not exists idx_riwayat_guru on public.riwayat_penilaian (guru_id);
create index if not exists idx_riwayat_penilaian on public.riwayat_penilaian (penilaian_id);

alter table public.riwayat_penilaian enable row level security;
create policy riwayat_select on public.riwayat_penilaian for select to authenticated
  using (murid_id = (select auth.uid()) or (select private.my_role()) in ('admin','guru'));
-- tidak ada policy tulis: hanya trigger (security definer) yang menulis

create or replace function public.catat_riwayat_penilaian()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE'
     and new.skor_numerik = old.skor_numerik
     and new.tanggal = old.tanggal
     and new.catatan_umpan_balik is not distinct from old.catatan_umpan_balik then
    return new;
  end if;
  insert into public.riwayat_penilaian (penilaian_id, murid_id, kompetensi_id, guru_id, skor_numerik, level, tanggal, catatan)
  values (new.id, new.murid_id, new.kompetensi_id, new.guru_id, new.skor_numerik, new.level, new.tanggal,
          coalesce(new.catatan_umpan_balik, ''));
  return new;
end $$;
revoke execute on function public.catat_riwayat_penilaian() from public, anon, authenticated;

drop trigger if exists trg_catat_riwayat on public.penilaian_kompetensi;
create trigger trg_catat_riwayat after insert or update on public.penilaian_kompetensi
  for each row execute function public.catat_riwayat_penilaian();
