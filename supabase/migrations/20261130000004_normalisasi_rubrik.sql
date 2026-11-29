-- Persentase capaian indikator = skor ÷ skor maksimum rubrik × 100
-- (rubrik 4 level: Kompeten 3/4 = 75%, sejajar KKM 75; skala 0–100 tidak berubah)

create or replace function private.refresh_detail_score(p_detail uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('app.skip_detail_history', 'on', true);
  update public.assessment_details d set score = s.pct
  from (select round(sum((isc.score / r.max_score * 100) * i.weight) / sum(i.weight), 2) pct
        from public.indicator_scores isc
        join public.indicators i on i.id = isc.indicator_id
        join public.competencies c on c.id = i.competency_id
        join public.assessment_rubrics r on r.id = c.rubric_id
        where isc.detail_id = p_detail) s
  where d.id = p_detail;
  perform set_config('app.skip_detail_history', 'off', true);
end $$;

create or replace function private.recompute_progress(p_student uuid, p_competency uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_max numeric;
  v_total int; v_scored int; v_req int; v_req_met int; v_all_met int;
  v_pct numeric; v_unmet uuid[]; v_last date; v_sem uuid; v_status text;
begin
  select r.max_score into v_max
  from public.competencies c join public.assessment_rubrics r on r.id = c.rubric_id where c.id = p_competency;
  if v_max is null then return; end if;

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
         round(sum(score / v_max * 100 * weight) filter (where score is not null)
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

  insert into public.competency_progress (student_id, competency_id, status, indicators_total, indicators_scored,
      required_total, required_met, avg_percent, unmet_indicator_ids, last_assessed_on, semester_id, updated_at)
  values (p_student, p_competency, v_status, v_total, v_scored, v_req, v_req_met, v_pct, v_unmet, v_last, v_sem, now())
  on conflict (student_id, competency_id) do update set
    status = excluded.status, indicators_total = excluded.indicators_total, indicators_scored = excluded.indicators_scored,
    required_total = excluded.required_total, required_met = excluded.required_met, avg_percent = excluded.avg_percent,
    unmet_indicator_ids = excluded.unmet_indicator_ids, last_assessed_on = excluded.last_assessed_on,
    semester_id = excluded.semester_id, updated_at = now();
end $$;

-- Hitung ulang skor detail kompetensi berskala level & progresnya
do $$
declare r record;
begin
  perform set_config('app.skip_detail_history', 'on', true);
  update public.assessment_details d set score = s.pct
  from (select isc.detail_id, round(sum((isc.score / ru.max_score * 100) * i.weight) / sum(i.weight), 2) pct
        from public.indicator_scores isc
        join public.indicators i on i.id = isc.indicator_id
        join public.competencies c on c.id = i.competency_id
        join public.assessment_rubrics ru on ru.id = c.rubric_id
        where ru.scale_type = 'level'
        group by isc.detail_id) s
  where d.id = s.detail_id;
  perform set_config('app.skip_detail_history', 'off', true);
  for r in select distinct d.student_id, a.competency_id from public.assessment_details d
           join public.assessments a on a.id = d.assessment_id
           join public.competencies c on c.id = a.competency_id
           join public.assessment_rubrics ru on ru.id = c.rubric_id
           where a.status = 'published' and ru.scale_type = 'level' loop
    perform private.recompute_progress(r.student_id, r.competency_id);
  end loop;
end $$;
