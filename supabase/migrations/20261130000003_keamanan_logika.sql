-- =====================================================================
-- Helper akses, trigger, RPC, RLS, storage, & pembersihan tabel lama
-- =====================================================================

-- ---------- Bersihkan skema lama ----------
drop table if exists public.riwayat_penilaian cascade;
drop table if exists public.penilaian_kompetensi cascade;
drop table if exists public.kompetensi cascade;
drop table if exists public.mata_pelajaran cascade;
alter table public.profiles drop column if exists kelas_id, drop column if exists nisn_atau_nip;
drop table if exists public.kelas cascade;
drop function if exists public.set_level_from_skor() cascade;
drop function if exists public.catat_riwayat_penilaian() cascade;
drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_insert on public.profiles;
drop policy if exists profiles_update on public.profiles;
drop policy if exists profiles_delete on public.profiles;
drop index if exists public.idx_profiles_kelas;

-- ---------- Helper akses (schema private, tidak terekspos API) ----------
create or replace function private.my_role()
returns text language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = (select auth.uid()) and is_active
$$;

create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.my_role()) = 'admin', false)
$$;

create or replace function private.teaches(p_subject uuid, p_class uuid, p_semester uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select private.my_role()) = 'guru' and exists (
    select 1 from public.teacher_assignments ta
    where ta.teacher_id = (select auth.uid()) and ta.subject_id = p_subject
      and ta.class_id = p_class and ta.semester_id = p_semester)
$$;

create or replace function private.guru_class_ids()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select class_id from public.teacher_assignments
    where teacher_id = (select auth.uid()) and (select private.my_role()) = 'guru'
  union
  select id from public.classes
    where homeroom_teacher_id = (select auth.uid()) and (select private.my_role()) = 'guru'
$$;

create or replace function private.guru_student_ids()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select distinct cm.student_id from public.class_members cm
  where cm.class_id in (select private.guru_class_ids())
$$;

create or replace function private.guru_assessment_ids()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select a.id from public.assessments a
  where (select private.my_role()) = 'guru'
    and (a.teacher_id = (select auth.uid()) or exists (
      select 1 from public.teacher_assignments ta
      where ta.teacher_id = (select auth.uid()) and ta.subject_id = a.subject_id
        and ta.class_id = a.class_id and ta.semester_id = a.semester_id))
$$;

create or replace function private.editable_assessment_ids()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select a.id from public.assessments a
  where (select private.my_role()) = 'guru' and a.status = 'draft'
    and exists (select 1 from public.teacher_assignments ta
      where ta.teacher_id = (select auth.uid()) and ta.subject_id = a.subject_id
        and ta.class_id = a.class_id and ta.semester_id = a.semester_id)
$$;

create or replace function private.siswa_assessment_ids()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select d.assessment_id from public.assessment_details d
  join public.assessments a on a.id = d.assessment_id
  where d.student_id = (select auth.uid()) and a.status = 'published'
    and (select private.my_role()) = 'siswa'
$$;

create or replace function private.in_assessment_class(p_assessment uuid, p_student uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.assessments a
    join public.class_members cm on cm.class_id = a.class_id
    where a.id = p_assessment and cm.student_id = p_student)
$$;

create or replace function private.log_activity(p_action text, p_entity text, p_entity_id uuid, p_desc text)
returns void language sql security definer set search_path = '' as $$
  insert into public.activity_logs (actor_id, action, entity, entity_id, description)
  values ((select auth.uid()), p_action, p_entity, p_entity_id, p_desc)
$$;

grant usage on schema private to authenticated;
grant execute on all functions in schema private to authenticated;

-- ---------- Progres kompetensi (indikator wajib harus tuntas) ----------
create or replace function private.recompute_progress(p_student uuid, p_competency uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_min numeric; v_max numeric;
  v_total int; v_scored int; v_req int; v_req_met int; v_all_met int;
  v_pct numeric; v_unmet uuid[]; v_last date; v_sem uuid; v_status text;
begin
  select r.min_score, r.max_score into v_min, v_max
  from public.competencies c join public.assessment_rubrics r on r.id = c.rubric_id where c.id = p_competency;
  if v_min is null then return; end if;

  with ind as (
    select i.id, i.is_required, i.passing_score, i.weight from public.indicators i where i.competency_id = p_competency
  ), lat as (
    select ind.*, s.score, s.assessed_on, s.semester_id from ind
    left join lateral (
      select isc.score, a.assessed_on, a.semester_id
      from public.indicator_scores isc
      join public.assessment_details d on d.id = isc.detail_id
      join public.assessments a on a.id = d.assessment_id
      where isc.indicator_id = ind.id and d.student_id = p_student and a.status = 'published'
      order by a.assessed_on desc, a.published_at desc nulls last, isc.updated_at desc
      limit 1) s on true
  )
  select count(*), count(score),
         count(*) filter (where is_required),
         count(*) filter (where is_required and score >= passing_score),
         count(*) filter (where score >= passing_score),
         round(sum((score - v_min) / (v_max - v_min) * 100 * weight) filter (where score is not null)
               / nullif(sum(weight) filter (where score is not null), 0), 2),
         coalesce(array_agg(id) filter (where (is_required or not exists (select 1 from ind where ind.is_required))
                                         and (score is null or score < passing_score)), '{}'),
         max(assessed_on),
         (array_agg(semester_id order by assessed_on desc nulls last))[1]
  into v_total, v_scored, v_req, v_req_met, v_all_met, v_pct, v_unmet, v_last, v_sem
  from lat;

  if coalesce(v_scored, 0) = 0 then
    delete from public.competency_progress where student_id = p_student and competency_id = p_competency;
    return;
  end if;

  v_status := case
    when v_req > 0 and v_req_met = v_req then 'tercapai'
    when v_req = 0 and v_all_met = v_total then 'tercapai'
    else 'belum' end;

  insert into public.competency_progress as cp (student_id, competency_id, status, indicators_total, indicators_scored,
      required_total, required_met, avg_percent, unmet_indicator_ids, last_assessed_on, semester_id, updated_at)
  values (p_student, p_competency, v_status, v_total, v_scored, v_req, v_req_met, v_pct, v_unmet, v_last, v_sem, now())
  on conflict (student_id, competency_id) do update set
    status = excluded.status, indicators_total = excluded.indicators_total, indicators_scored = excluded.indicators_scored,
    required_total = excluded.required_total, required_met = excluded.required_met, avg_percent = excluded.avg_percent,
    unmet_indicator_ids = excluded.unmet_indicator_ids, last_assessed_on = excluded.last_assessed_on,
    semester_id = excluded.semester_id, updated_at = now();
end $$;

create or replace function private.recompute_assessment(p_assessment uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select d.student_id, a.competency_id from public.assessment_details d
           join public.assessments a on a.id = d.assessment_id
           where a.id = p_assessment and a.competency_id is not null loop
    perform private.recompute_progress(r.student_id, r.competency_id);
  end loop;
end $$;

-- Skor detail kompetensi = rata-rata tertimbang persentase indikator
create or replace function private.refresh_detail_score(p_detail uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('app.skip_detail_history', 'on', true);
  update public.assessment_details d set score = s.pct
  from (select round(sum(((isc.score - r.min_score) / (r.max_score - r.min_score) * 100) * i.weight) / sum(i.weight), 2) pct
        from public.indicator_scores isc
        join public.indicators i on i.id = isc.indicator_id
        join public.competencies c on c.id = i.competency_id
        join public.assessment_rubrics r on r.id = c.rubric_id
        where isc.detail_id = p_detail) s
  where d.id = p_detail;
  perform set_config('app.skip_detail_history', 'off', true);
end $$;

-- ---------- Trigger: updated_at ----------
do $$
declare t text;
begin
  foreach t in array array['profiles','departments','academic_years','semesters','teachers','classes','students',
    'class_members','subject_categories','subjects','assessment_types','subject_weights','teacher_assignments',
    'assessment_rubrics','rubric_levels','competencies','indicators','assessments','assessment_details',
    'indicator_scores','assessment_corrections','portfolios','student_notes'] loop
    execute format('drop trigger if exists trg_%1$s_updated on public.%1$I', t);
    execute format('create trigger trg_%1$s_updated before update on public.%1$I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ---------- Trigger: status publikasi ----------
create or replace function private.tg_assessment_before()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status = 'draft') then
    new.published_at := now();
    new.published_by := coalesce((select auth.uid()), new.teacher_id);
  elsif new.status = 'draft' then
    new.published_at := null;
    new.published_by := null;
  end if;
  return new;
end $$;
create trigger trg_assessment_before before insert or update of status on public.assessments
  for each row execute function private.tg_assessment_before();

create or replace function private.tg_assessment_after()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_subject text; v_class text;
begin
  select s.name into v_subject from public.subjects s where s.id = new.subject_id;
  select c.name into v_class from public.classes c where c.id = new.class_id;
  if tg_op = 'INSERT' then
    perform private.log_activity('create', 'assessment', new.id,
      'Membuat penilaian ' || new.title || ' · ' || v_subject || ' · ' || v_class);
  end if;
  if new.status = 'published' and (tg_op = 'INSERT' or old.status = 'draft') then
    insert into public.assessment_publications (assessment_id, action, actor_id) values (new.id, 'publish', (select auth.uid()));
    perform private.log_activity('publish', 'assessment', new.id,
      'Mempublikasikan ' || new.title || ' · ' || v_subject || ' · ' || v_class);
    insert into public.notifications (user_id, title, body, link)
      select d.student_id, 'Nilai baru dipublikasikan', new.title || ' — ' || v_subject,
             case when new.kind = 'kompetensi' then '/kompetensi' else '/nilai' end
      from public.assessment_details d where d.assessment_id = new.id;
    perform private.recompute_assessment(new.id);
  elsif tg_op = 'UPDATE' and old.status = 'published' and new.status = 'draft' then
    insert into public.assessment_publications (assessment_id, action, actor_id) values (new.id, 'unpublish', (select auth.uid()));
    perform private.log_activity('unpublish', 'assessment', new.id,
      'Membatalkan publikasi ' || new.title || ' · ' || v_subject || ' · ' || v_class);
    perform private.recompute_assessment(new.id);
  end if;
  return new;
end $$;
create trigger trg_assessment_after after insert or update of status on public.assessments
  for each row execute function private.tg_assessment_after();

-- ---------- Trigger: riwayat perubahan nilai ----------
create or replace function private.tg_detail_history()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.score is not null or new.feedback is not null then
      insert into public.grade_history (detail_id, change_type, new_score, new_feedback, changed_by)
      values (new.id, 'input', new.score, new.feedback, (select auth.uid()));
    end if;
  elsif coalesce(current_setting('app.skip_detail_history', true), 'off') <> 'on'
    and (new.score is distinct from old.score or new.feedback is distinct from old.feedback) then
    insert into public.grade_history (detail_id, change_type, old_score, new_score, old_feedback, new_feedback, reason, changed_by)
    values (new.id, coalesce(nullif(current_setting('app.change_type', true), ''), 'ubah'),
            old.score, new.score, old.feedback, new.feedback,
            nullif(current_setting('app.change_reason', true), ''), (select auth.uid()));
  end if;
  return new;
end $$;
create trigger trg_detail_history after insert or update of score, feedback on public.assessment_details
  for each row execute function private.tg_detail_history();

create or replace function private.tg_indicator_score()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_detail uuid := coalesce(new.detail_id, old.detail_id); v_student uuid; v_comp uuid; v_status text;
begin
  if tg_op = 'UPDATE' and new.score is distinct from old.score then
    insert into public.grade_history (detail_id, indicator_id, change_type, old_score, new_score, reason, changed_by)
    values (new.detail_id, new.indicator_id, coalesce(nullif(current_setting('app.change_type', true), ''), 'ubah'),
            old.score, new.score, nullif(current_setting('app.change_reason', true), ''), (select auth.uid()));
  end if;
  perform private.refresh_detail_score(v_detail);
  select d.student_id, a.competency_id, a.status into v_student, v_comp, v_status
    from public.assessment_details d join public.assessments a on a.id = d.assessment_id where d.id = v_detail;
  if v_status = 'published' and v_comp is not null then
    perform private.recompute_progress(v_student, v_comp);
  end if;
  return null;
end $$;
create trigger trg_indicator_score after insert or update or delete on public.indicator_scores
  for each row execute function private.tg_indicator_score();

-- ---------- Trigger: notifikasi & log lain ----------
create or replace function private.tg_correction_after()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.log_activity('request_correction', 'assessment_correction', new.id, 'Mengajukan koreksi nilai: ' || new.reason);
    insert into public.notifications (user_id, title, body, link)
      select p.id, 'Pengajuan koreksi nilai', new.reason, '/koreksi' from public.profiles p where p.role = 'admin' and p.is_active;
  end if;
  return new;
end $$;
create trigger trg_correction_after after insert on public.assessment_corrections
  for each row execute function private.tg_correction_after();

create or replace function private.tg_portfolio_feedback()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, title, body, link)
    select p.student_id, 'Feedback portofolio', 'Guru memberi feedback pada "' || p.title || '"', '/portofolio'
    from public.portfolios p where p.id = new.portfolio_id;
  perform private.log_activity('feedback', 'portfolio', new.portfolio_id, 'Memberi feedback portofolio');
  return new;
end $$;
create trigger trg_portfolio_feedback after insert on public.portfolio_feedback
  for each row execute function private.tg_portfolio_feedback();

create or replace function private.tg_student_note()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, title, body, link)
    values (new.student_id, 'Catatan baru dari guru', left(new.content, 120), '/feedback');
  return new;
end $$;
create trigger trg_student_note after insert on public.student_notes
  for each row execute function private.tg_student_note();

create or replace function private.tg_portfolio_log()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.log_activity('upload', 'portfolio', new.id, 'Mengunggah portofolio "' || new.title || '"');
  return new;
end $$;
create trigger trg_portfolio_log after insert on public.portfolios
  for each row execute function private.tg_portfolio_log();

-- Log perubahan data master oleh admin
create or replace function private.tg_master_log()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v jsonb := to_jsonb(coalesce(new, old)); v_label text;
begin
  v_label := coalesce(v->>'name', v->>'code', v->>'description', v->>'id');
  perform private.log_activity(lower(tg_op), tg_table_name, nullif(v->>'id', '')::uuid,
    case tg_op when 'INSERT' then 'Menambah ' when 'UPDATE' then 'Mengubah ' else 'Menghapus ' end
    || replace(tg_table_name, '_', ' ') || ': ' || left(v_label, 80));
  return null;
end $$;
do $$
declare t text;
begin
  foreach t in array array['departments','academic_years','semesters','classes','subject_categories','subjects',
    'assessment_types','teacher_assignments','assessment_rubrics','competencies','indicators'] loop
    execute format('create trigger trg_%1$s_log after insert or update or delete on public.%1$I for each row execute function private.tg_master_log()', t);
  end loop;
end $$;

-- ---------- RPC ----------
create or replace function public.review_correction(p_id uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.assessment_corrections; k text; v_level uuid;
begin
  if not private.is_admin() then raise exception 'Hanya admin yang dapat meninjau koreksi.'; end if;
  select * into c from public.assessment_corrections where id = p_id for update;
  if c.id is null then raise exception 'Pengajuan tidak ditemukan.'; end if;
  if c.status <> 'diajukan' then raise exception 'Pengajuan sudah ditinjau.'; end if;

  if p_approve then
    perform set_config('app.change_type', 'koreksi', true);
    perform set_config('app.change_reason', c.reason, true);
    if c.new_indicator_scores is not null then
      for k in select jsonb_object_keys(c.new_indicator_scores) loop
        select rl.id into v_level from public.rubric_levels rl
          join public.competencies co on co.rubric_id = rl.rubric_id
          join public.indicators i on i.competency_id = co.id
          where i.id = k::uuid and rl.score = (c.new_indicator_scores->>k)::numeric limit 1;
        update public.indicator_scores set score = (c.new_indicator_scores->>k)::numeric, rubric_level_id = v_level
          where detail_id = c.detail_id and indicator_id = k::uuid;
      end loop;
    end if;
    if c.new_score is not null or c.new_feedback is not null then
      update public.assessment_details set
        score = case when c.new_indicator_scores is null then coalesce(c.new_score, score) else score end,
        feedback = coalesce(c.new_feedback, feedback)
      where id = c.detail_id;
    end if;
    perform set_config('app.change_type', '', true);
    perform set_config('app.change_reason', '', true);
  end if;

  update public.assessment_corrections set status = case when p_approve then 'disetujui' else 'ditolak' end,
    reviewed_by = (select auth.uid()), reviewed_at = now(), review_note = p_note where id = p_id;
  insert into public.notifications (user_id, title, body, link)
    values (c.requested_by, case when p_approve then 'Koreksi nilai disetujui' else 'Koreksi nilai ditolak' end,
            coalesce(p_note, c.reason), '/riwayat-penilaian');
  perform private.log_activity(case when p_approve then 'approve_correction' else 'reject_correction' end,
    'assessment_correction', p_id, (case when p_approve then 'Menyetujui' else 'Menolak' end) || ' koreksi nilai: ' || c.reason);
end $$;

create or replace function public.move_student_class(p_student uuid, p_class uuid, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_dept uuid; v_name text; v_student text;
begin
  if not private.is_admin() then raise exception 'Hanya admin yang dapat memindahkan siswa.'; end if;
  select department_id, name into v_dept, v_name from public.classes where id = p_class;
  if v_dept is null then raise exception 'Kelas tidak ditemukan.'; end if;
  update public.class_members set is_active = false, left_at = current_date, note = coalesce(p_note, note)
    where student_id = p_student and is_active and class_id <> p_class;
  insert into public.class_members (class_id, student_id, joined_at, is_active, note)
    values (p_class, p_student, current_date, true, p_note)
    on conflict (class_id, student_id) do update set is_active = true, left_at = null, note = excluded.note;
  update public.students set current_class_id = p_class, department_id = v_dept where profile_id = p_student;
  select full_name into v_student from public.profiles where id = p_student;
  perform private.log_activity('move_class', 'student', p_student, 'Memindahkan ' || v_student || ' ke ' || v_name);
end $$;

create or replace function public.remove_student_from_class(p_student uuid, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Hanya admin.'; end if;
  update public.class_members set is_active = false, left_at = current_date, note = coalesce(p_note, note)
    where student_id = p_student and is_active;
  update public.students set current_class_id = null where profile_id = p_student;
end $$;

create or replace function public.set_active_semester(p_semester uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_year uuid;
begin
  if not private.is_admin() then raise exception 'Hanya admin.'; end if;
  select academic_year_id into v_year from public.semesters where id = p_semester;
  if v_year is null then raise exception 'Semester tidak ditemukan.'; end if;
  update public.semesters set is_active = false where is_active and id <> p_semester;
  update public.academic_years set is_active = false where is_active and id <> v_year;
  update public.academic_years set is_active = true where id = v_year;
  update public.semesters set is_active = true where id = p_semester;
end $$;

create or replace function public.update_my_profile(p_phone text, p_address text, p_bio text)
returns void language sql security definer set search_path = '' as $$
  update public.profiles set phone = nullif(trim(p_phone), ''), address = nullif(trim(p_address), ''), bio = nullif(trim(p_bio), '')
  where id = (select auth.uid())
$$;

create or replace function public.mark_notifications_read()
returns void language sql security definer set search_path = '' as $$
  update public.notifications set is_read = true where user_id = (select auth.uid()) and not is_read
$$;

revoke execute on function public.review_correction(uuid, boolean, text) from public, anon;
revoke execute on function public.move_student_class(uuid, uuid, text) from public, anon;
revoke execute on function public.remove_student_from_class(uuid, text) from public, anon;
revoke execute on function public.set_active_semester(uuid) from public, anon;
revoke execute on function public.update_my_profile(text, text, text) from public, anon;
revoke execute on function public.mark_notifications_read() from public, anon;
grant execute on function public.review_correction(uuid, boolean, text), public.move_student_class(uuid, uuid, text),
  public.remove_student_from_class(uuid, text), public.set_active_semester(uuid),
  public.update_my_profile(text, text, text), public.mark_notifications_read() to authenticated;

-- ---------- RLS ----------
do $$
declare t text;
begin
  foreach t in array array['departments','academic_years','semesters','teachers','classes','students','class_members',
    'subject_categories','subjects','subject_departments','assessment_types','subject_weights','teacher_assignments',
    'assessment_rubrics','rubric_levels','competencies','indicators','assessments','assessment_details','indicator_scores',
    'assessment_evidence','assessment_publications','assessment_corrections','grade_history','competency_progress',
    'portfolios','portfolio_feedback','student_notes','notifications','activity_logs'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;

  -- Data master: semua pengguna aktif boleh baca, hanya admin yang menulis
  foreach t in array array['departments','academic_years','semesters','classes','subject_categories','subjects',
    'subject_departments','assessment_types','subject_weights','assessment_rubrics','rubric_levels','competencies',
    'indicators','teachers'] loop
    execute format('create policy %1$s_select on public.%1$I for select to authenticated using ((select private.my_role()) is not null)', t);
    execute format('create policy %1$s_insert on public.%1$I for insert to authenticated with check ((select private.is_admin()))', t);
    execute format('create policy %1$s_update on public.%1$I for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t);
    execute format('create policy %1$s_delete on public.%1$I for delete to authenticated using ((select private.is_admin()))', t);
  end loop;
end $$;

-- profiles
create policy profiles_select on public.profiles for select to authenticated using (
  id = (select auth.uid())
  or (select private.is_admin())
  or ((select private.my_role()) is not null and role in ('admin','guru'))
  or id in (select private.guru_student_ids()));
create policy profiles_insert on public.profiles for insert to authenticated with check ((select private.is_admin()));
create policy profiles_update on public.profiles for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy profiles_delete on public.profiles for delete to authenticated using ((select private.is_admin()));

-- students
create policy students_select on public.students for select to authenticated using (
  profile_id = (select auth.uid()) or (select private.is_admin()) or profile_id in (select private.guru_student_ids()));
create policy students_insert on public.students for insert to authenticated with check ((select private.is_admin()));
create policy students_update on public.students for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy students_delete on public.students for delete to authenticated using ((select private.is_admin()));

-- class_members
create policy class_members_select on public.class_members for select to authenticated using (
  student_id = (select auth.uid()) or (select private.is_admin()) or class_id in (select private.guru_class_ids()));
create policy class_members_write on public.class_members for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- teacher_assignments
create policy ta_select on public.teacher_assignments for select to authenticated using (
  (select private.is_admin()) or teacher_id = (select auth.uid())
  or ((select private.my_role()) = 'siswa' and class_id in (select cm.class_id from public.class_members cm where cm.student_id = (select auth.uid()))));
create policy ta_insert on public.teacher_assignments for insert to authenticated with check ((select private.is_admin()));
create policy ta_update on public.teacher_assignments for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy ta_delete on public.teacher_assignments for delete to authenticated using ((select private.is_admin()));

-- assessments
create policy assessments_select on public.assessments for select to authenticated using (
  (select private.is_admin())
  or id in (select private.guru_assessment_ids())
  or id in (select private.siswa_assessment_ids()));
create policy assessments_insert on public.assessments for insert to authenticated with check (
  (select private.is_admin())
  or (teacher_id = (select auth.uid()) and private.teaches(subject_id, class_id, semester_id)));
create policy assessments_update on public.assessments for update to authenticated
  using ((select private.is_admin()) or id in (select private.editable_assessment_ids()))
  with check ((select private.is_admin()) or (teacher_id = (select auth.uid()) and private.teaches(subject_id, class_id, semester_id)));
create policy assessments_delete on public.assessments for delete to authenticated
  using ((select private.is_admin()) or id in (select private.editable_assessment_ids()));

-- assessment_details
create policy details_select on public.assessment_details for select to authenticated using (
  (select private.is_admin())
  or assessment_id in (select private.guru_assessment_ids())
  or (student_id = (select auth.uid()) and assessment_id in (select private.siswa_assessment_ids())));
create policy details_insert on public.assessment_details for insert to authenticated with check (
  ((select private.is_admin()) or assessment_id in (select private.editable_assessment_ids()))
  and private.in_assessment_class(assessment_id, student_id));
create policy details_update on public.assessment_details for update to authenticated
  using ((select private.is_admin()) or assessment_id in (select private.editable_assessment_ids()))
  with check ((select private.is_admin()) or assessment_id in (select private.editable_assessment_ids()));
create policy details_delete on public.assessment_details for delete to authenticated
  using ((select private.is_admin()) or assessment_id in (select private.editable_assessment_ids()));

-- indicator_scores (mengikuti visibilitas detail)
create policy iscores_select on public.indicator_scores for select to authenticated using (
  exists (select 1 from public.assessment_details d where d.id = detail_id));
create policy iscores_write on public.indicator_scores for all to authenticated
  using ((select private.is_admin()) or exists (select 1 from public.assessment_details d
    where d.id = detail_id and d.assessment_id in (select private.editable_assessment_ids())))
  with check ((select private.is_admin()) or exists (select 1 from public.assessment_details d
    where d.id = detail_id and d.assessment_id in (select private.editable_assessment_ids())));

-- assessment_evidence
create policy evidence_select on public.assessment_evidence for select to authenticated using (
  exists (select 1 from public.assessment_details d where d.id = detail_id));
create policy evidence_insert on public.assessment_evidence for insert to authenticated with check (
  (select private.is_admin()) or exists (select 1 from public.assessment_details d
    where d.id = detail_id and d.assessment_id in (select private.editable_assessment_ids())));
create policy evidence_delete on public.assessment_evidence for delete to authenticated using (
  (select private.is_admin()) or (uploaded_by = (select auth.uid()) and exists (select 1 from public.assessment_details d
    where d.id = detail_id and d.assessment_id in (select private.editable_assessment_ids()))));

-- publikasi & riwayat (dibaca guru/admin; ditulis trigger)
create policy publications_select on public.assessment_publications for select to authenticated using (
  (select private.is_admin()) or assessment_id in (select private.guru_assessment_ids()));
create policy history_select on public.grade_history for select to authenticated using (
  (select private.is_admin()) or exists (select 1 from public.assessment_details d
    where d.id = detail_id and d.assessment_id in (select private.guru_assessment_ids())));

-- koreksi
create policy corrections_select on public.assessment_corrections for select to authenticated using (
  (select private.is_admin()) or requested_by = (select auth.uid()));
create policy corrections_insert on public.assessment_corrections for insert to authenticated with check (
  (select private.my_role()) = 'guru' and requested_by = (select auth.uid())
  and exists (select 1 from public.assessment_details d join public.assessments a on a.id = d.assessment_id
    where d.id = detail_id and a.status = 'published' and a.id in (select private.guru_assessment_ids())));
create policy corrections_delete on public.assessment_corrections for delete to authenticated using (
  requested_by = (select auth.uid()) and status = 'diajukan');

-- progres kompetensi
create policy progress_select on public.competency_progress for select to authenticated using (
  student_id = (select auth.uid()) or (select private.is_admin()) or student_id in (select private.guru_student_ids()));

-- portofolio
create policy portfolios_select on public.portfolios for select to authenticated using (
  student_id = (select auth.uid()) or (select private.is_admin()) or student_id in (select private.guru_student_ids()));
create policy portfolios_insert on public.portfolios for insert to authenticated with check (
  student_id = (select auth.uid()) and (select private.my_role()) = 'siswa');
create policy portfolios_update on public.portfolios for update to authenticated
  using (student_id = (select auth.uid()) and (select private.my_role()) = 'siswa')
  with check (student_id = (select auth.uid()));
create policy portfolios_delete on public.portfolios for delete to authenticated using (
  (student_id = (select auth.uid()) and (select private.my_role()) = 'siswa') or (select private.is_admin()));

create policy pf_select on public.portfolio_feedback for select to authenticated using (
  exists (select 1 from public.portfolios p where p.id = portfolio_id));
create policy pf_insert on public.portfolio_feedback for insert to authenticated with check (
  (select private.my_role()) = 'guru' and teacher_id = (select auth.uid())
  and exists (select 1 from public.portfolios p where p.id = portfolio_id and p.student_id in (select private.guru_student_ids())));
create policy pf_delete on public.portfolio_feedback for delete to authenticated using (
  teacher_id = (select auth.uid()) or (select private.is_admin()));

-- catatan guru
create policy notes_select on public.student_notes for select to authenticated using (
  student_id = (select auth.uid()) or (select private.is_admin()) or student_id in (select private.guru_student_ids()));
create policy notes_insert on public.student_notes for insert to authenticated with check (
  (select private.my_role()) = 'guru' and teacher_id = (select auth.uid())
  and student_id in (select private.guru_student_ids()));
create policy notes_update on public.student_notes for update to authenticated
  using (teacher_id = (select auth.uid()) or (select private.is_admin()))
  with check (teacher_id = (select auth.uid()) or (select private.is_admin()));
create policy notes_delete on public.student_notes for delete to authenticated using (
  teacher_id = (select auth.uid()) or (select private.is_admin()));

-- notifikasi & log
create policy notifications_select on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete on public.notifications for delete to authenticated using (user_id = (select auth.uid()));
create policy activity_select on public.activity_logs for select to authenticated using ((select private.is_admin()));

-- ---------- Storage: bukti penilaian & portofolio ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('evidence', 'evidence', false, 10485760), ('portfolios', 'portfolios', false, 10485760)
on conflict (id) do nothing;

-- evidence/{assessment_id}/{student_id}/{file}
create policy evidence_obj_select on storage.objects for select to authenticated using (
  bucket_id = 'evidence' and (
    (select private.is_admin())
    or (storage.foldername(name))[1] in (select x::text from private.guru_assessment_ids() x)
    or ((storage.foldername(name))[2] = (select auth.uid())::text
        and (storage.foldername(name))[1] in (select x::text from private.siswa_assessment_ids() x))));
create policy evidence_obj_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'evidence' and ((select private.is_admin())
    or (storage.foldername(name))[1] in (select x::text from private.editable_assessment_ids() x)));
create policy evidence_obj_delete on storage.objects for delete to authenticated using (
  bucket_id = 'evidence' and ((select private.is_admin())
    or (storage.foldername(name))[1] in (select x::text from private.editable_assessment_ids() x)));

-- portfolios/{student_id}/{file}
create policy portfolio_obj_select on storage.objects for select to authenticated using (
  bucket_id = 'portfolios' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or (select private.is_admin())
    or (storage.foldername(name))[1] in (select x::text from private.guru_student_ids() x)));
create policy portfolio_obj_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'portfolios' and (storage.foldername(name))[1] = (select auth.uid())::text
  and (select private.my_role()) = 'siswa');
create policy portfolio_obj_delete on storage.objects for delete to authenticated using (
  bucket_id = 'portfolios' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_admin())));

-- ---------- Hitung progres awal ----------
do $$
declare r record;
begin
  for r in select distinct d.student_id, a.competency_id from public.assessment_details d
           join public.assessments a on a.id = d.assessment_id
           where a.competency_id is not null and a.status = 'published' loop
    perform private.recompute_progress(r.student_id, r.competency_id);
  end loop;
end $$;
