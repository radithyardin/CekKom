-- INSERT ... RETURNING memeriksa kebijakan SELECT memakai snapshot sebelum insert,
-- sehingga subquery ke tabel assessments belum melihat baris baru. Izinkan guru melihat
-- penilaian miliknya secara langsung (tanpa subquery) agar penyimpanan baru berhasil.
drop policy if exists assessments_select on public.assessments;
create policy assessments_select on public.assessments for select to authenticated using (
  (select private.is_admin())
  or (teacher_id = (select auth.uid()) and (select private.my_role()) = 'guru')
  or id in (select private.guru_assessment_ids())
  or id in (select private.siswa_assessment_ids()));
