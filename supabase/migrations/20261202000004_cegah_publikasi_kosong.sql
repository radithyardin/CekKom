-- Penilaian tidak boleh dipublikasikan tanpa nilai siswa: setelah dipublikasikan guru tidak bisa
-- lagi menambah nilai, sehingga siswa tidak akan pernah melihat penilaian tersebut.
create or replace function private.tg_assessment_before()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status = 'draft') then
    if tg_op = 'UPDATE' and not exists (select 1 from public.assessment_details d where d.assessment_id = new.id) then
      raise exception 'Belum ada nilai siswa pada penilaian ini. Isi nilai minimal satu siswa sebelum mempublikasikan.';
    end if;
    new.published_at := now();
    new.published_by := coalesce((select auth.uid()), new.teacher_id);
  elsif new.status = 'draft' then
    new.published_at := null;
    new.published_by := null;
  end if;
  return new;
end $$;

-- Penilaian yang terlanjur dipublikasikan tanpa nilai dikembalikan ke draft agar guru bisa mengisinya
update public.assessments a set status = 'draft'
  where a.status = 'published' and not exists (select 1 from public.assessment_details d where d.assessment_id = a.id);
