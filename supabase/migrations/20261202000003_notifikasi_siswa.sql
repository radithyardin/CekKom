-- Notifikasi siswa untuk setiap kejadian penilaian:
--  * guru membuat penilaian/tugas baru di kelas siswa
--  * nilai dipublikasikan (tautan kompetensi diperbaiki ke /kompetensi-saya)
--  * publikasi nilai dibatalkan
--  * nilai dikoreksi (koreksi disetujui admin)
--  * siswa dipindahkan ke kelas lain

create or replace function private.tg_assessment_after()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_subject text; v_class text; v_type text; v_link text;
begin
  select s.name into v_subject from public.subjects s where s.id = new.subject_id;
  select c.name into v_class from public.classes c where c.id = new.class_id;
  select t.name into v_type from public.assessment_types t where t.id = new.assessment_type_id;
  v_link := case when new.kind = 'kompetensi' then '/kompetensi-saya' else '/nilai' end;

  if tg_op = 'INSERT' then
    perform private.log_activity('create', 'assessment', new.id,
      'Membuat penilaian ' || new.title || ' · ' || v_subject || ' · ' || v_class);
    -- Beri tahu seluruh siswa aktif di kelas bahwa ada penilaian/tugas baru
    insert into public.notifications (user_id, title, body, link)
      select cm.student_id,
             coalesce(v_type, 'Penilaian') || ' baru: ' || new.title,
             v_subject || ' · ' || to_char(new.assessed_on, 'DD-MM-YYYY')
               || case when new.status = 'published' then '' else ' · nilai tampil setelah dipublikasikan guru' end,
             v_link
      from public.class_members cm
      where cm.class_id = new.class_id and cm.is_active;
  end if;

  if new.status = 'published' and (tg_op = 'INSERT' or old.status = 'draft') then
    insert into public.assessment_publications (assessment_id, action, actor_id) values (new.id, 'publish', (select auth.uid()));
    perform private.log_activity('publish', 'assessment', new.id,
      'Mempublikasikan ' || new.title || ' · ' || v_subject || ' · ' || v_class);
    insert into public.notifications (user_id, title, body, link)
      select d.student_id, 'Nilai baru dipublikasikan',
             new.title || ' — ' || v_subject
               || coalesce(case when new.kind = 'akademik' then ': ' || to_char(d.score, 'FM990.##') end, ''),
             v_link
      from public.assessment_details d where d.assessment_id = new.id;
    perform private.recompute_assessment(new.id);
  elsif tg_op = 'UPDATE' and old.status = 'published' and new.status = 'draft' then
    insert into public.assessment_publications (assessment_id, action, actor_id) values (new.id, 'unpublish', (select auth.uid()));
    perform private.log_activity('unpublish', 'assessment', new.id,
      'Membatalkan publikasi ' || new.title || ' · ' || v_subject || ' · ' || v_class);
    insert into public.notifications (user_id, title, body, link)
      select d.student_id, 'Publikasi nilai dibatalkan sementara',
             new.title || ' — ' || v_subject || ' sedang diperbaiki guru', v_link
      from public.assessment_details d where d.assessment_id = new.id;
    perform private.recompute_assessment(new.id);
  end if;
  return new;
end $$;

-- Koreksi nilai disetujui → siswa diberi tahu nilainya berubah
create or replace function private.tg_correction_after()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.log_activity('request_correction', 'assessment_correction', new.id, 'Mengajukan koreksi nilai: ' || new.reason);
    insert into public.notifications (user_id, title, body, link)
      select p.id, 'Pengajuan koreksi nilai', new.reason, '/koreksi' from public.profiles p where p.role = 'admin' and p.is_active;
  elsif tg_op = 'UPDATE' and old.status = 'diajukan' and new.status = 'disetujui' then
    insert into public.notifications (user_id, title, body, link)
      select d.student_id, 'Nilai Anda dikoreksi',
             a.title || ' — ' || s.name
               || coalesce(case when a.kind = 'akademik' then ': ' || to_char(d.score, 'FM990.##') end, '') || ' · ' || new.reason,
             case when a.kind = 'kompetensi' then '/kompetensi-saya' else '/nilai' end
      from public.assessment_details d
      join public.assessments a on a.id = d.assessment_id
      join public.subjects s on s.id = a.subject_id
      where d.id = new.detail_id and a.status = 'published';
  end if;
  return new;
end $$;

drop trigger if exists trg_correction_after on public.assessment_corrections;
create trigger trg_correction_after after insert or update of status on public.assessment_corrections
  for each row execute function private.tg_correction_after();

-- Siswa dipindah/ditambahkan ke kelas → diberi tahu
create or replace function private.tg_class_member_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.is_active and (tg_op = 'INSERT' or not old.is_active) then
    insert into public.notifications (user_id, title, body, link)
      select new.student_id, 'Kelas Anda: ' || c.name, 'Anda terdaftar di kelas ' || c.name || '.', '/'
      from public.classes c where c.id = new.class_id;
  end if;
  return new;
end $$;
revoke all on function private.tg_class_member_notify() from public, anon, authenticated;

drop trigger if exists trg_class_member_notify on public.class_members;
create trigger trg_class_member_notify after insert or update of is_active on public.class_members
  for each row execute function private.tg_class_member_notify();

-- Perbaiki tautan notifikasi lama yang mengarah ke halaman admin
update public.notifications n set link = '/kompetensi-saya'
  where n.link = '/kompetensi' and exists (select 1 from public.profiles p where p.id = n.user_id and p.role = 'siswa');
