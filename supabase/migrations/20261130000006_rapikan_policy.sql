-- Pecah kebijakan "for all" agar SELECT tidak dievaluasi dua kali (saran performance advisor)
drop policy if exists class_members_write on public.class_members;
create policy class_members_insert on public.class_members for insert to authenticated with check ((select private.is_admin()));
create policy class_members_update on public.class_members for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy class_members_delete on public.class_members for delete to authenticated using ((select private.is_admin()));

drop policy if exists iscores_write on public.indicator_scores;
create policy iscores_insert on public.indicator_scores for insert to authenticated with check (
  (select private.is_admin()) or exists (select 1 from public.assessment_details d
    where d.id = detail_id and d.assessment_id in (select private.editable_assessment_ids())));
create policy iscores_update on public.indicator_scores for update to authenticated
  using ((select private.is_admin()) or exists (select 1 from public.assessment_details d
    where d.id = detail_id and d.assessment_id in (select private.editable_assessment_ids())))
  with check ((select private.is_admin()) or exists (select 1 from public.assessment_details d
    where d.id = detail_id and d.assessment_id in (select private.editable_assessment_ids())));
create policy iscores_delete on public.indicator_scores for delete to authenticated using (
  (select private.is_admin()) or exists (select 1 from public.assessment_details d
    where d.id = detail_id and d.assessment_id in (select private.editable_assessment_ids())));
