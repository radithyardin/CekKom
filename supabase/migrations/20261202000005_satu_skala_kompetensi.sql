-- Rubrik tidak lagi dikelola admin: semua kompetensi memakai skala 0–100.
-- Indikator pada rubrik level (standar = level 3 dari 4) dipetakan ke standar 75.
update public.indicators i set passing_score = 75,
  criteria = '{"0-59":"Belum mampu","60-74":"Mulai berkembang","75-89":"Kompeten","90-100":"Sangat kompeten"}'::jsonb
where i.competency_id in (select c.id from public.competencies c join public.assessment_rubrics r on r.id = c.rubric_id where r.scale_type = 'level');

update public.competencies set rubric_id = (select id from public.assessment_rubrics where scale_type = 'numeric' order by created_at limit 1)
where rubric_id in (select id from public.assessment_rubrics where scale_type = 'level');
