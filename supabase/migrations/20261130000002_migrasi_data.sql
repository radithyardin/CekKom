-- =====================================================================
-- Migrasi data lama -> skema baru + data demo pelengkap
-- Semua akun demo berpassword: cekkom123
-- =====================================================================

-- Trigger pembuat profil mengikuti kolom & role baru
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_role text := coalesce(new.raw_app_meta_data->>'role', 'siswa');
begin
  if v_role not in ('admin','guru','siswa') then v_role := 'siswa'; end if;
  insert into public.profiles (id, full_name, email, role)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'nama_lengkap', split_part(new.email, '@', 1)),
          new.email, v_role)
  on conflict (id) do nothing;
  if v_role = 'guru' then
    insert into public.teachers (profile_id) values (new.id) on conflict do nothing;
  elsif v_role = 'siswa' then
    insert into public.students (profile_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Hapus branding dari email demo
update auth.users set email = replace(replace(email, 'murid.rpl@', 'siswa.rpl@'), 'cekkom.sch.id', 'sekolah.sch.id')
  where email like '%cekkom.sch.id';
update auth.identities i set identity_data = jsonb_set(i.identity_data, '{email}', to_jsonb(u.email))
  from auth.users u where u.id = i.user_id and i.provider = 'email';
update public.profiles p set email = u.email from auth.users u where u.id = p.id;

create or replace function private.seed_user(p_email text, p_nama text, p_role text)
returns uuid language plpgsql set search_path = '' as $$
declare v uuid;
begin
  select id into v from auth.users where email = p_email;
  if v is not null then return v; end if;
  v := gen_random_uuid();
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new)
  values ('00000000-0000-0000-0000-000000000000', v, 'authenticated', 'authenticated', p_email,
    extensions.crypt('cekkom123', extensions.gen_salt('bf')), now(),
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'role', p_role),
    jsonb_build_object('full_name', p_nama), now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v, v::text,
    jsonb_build_object('sub', v::text, 'email', p_email, 'email_verified', true), 'email', now(), now(), now());
  return v;
end $$;

do $$
declare
  ay_old uuid; ay_new uuid; sem_old_genap uuid; sem_new_ganjil uuid;
  cat_umum uuid; cat_kej uuid;
  r_level uuid; r_num uuid;
  t_tgs uuid; t_kuis uuid; t_uh uuid; t_uts uuid; t_uas uuid; t_praktik uuid; t_proyek uuid; t_ukk uuid;
  g_rpl uuid; g_umum uuid; g_agama uuid; g_pp uuid; g_bing uuid; g_pjok uuid;
begin
  -- ---------- Program keahlian ----------
  insert into public.departments (code, name, description) values
    ('AKL', 'Akuntansi dan Keuangan Lembaga', 'Pengelolaan akuntansi, perpajakan, dan keuangan lembaga.'),
    ('BR',  'Bisnis Retail', 'Pemasaran, penjualan, dan pengelolaan usaha ritel.'),
    ('MP',  'Manajemen Perkantoran', 'Administrasi, kearsipan, dan layanan perkantoran.'),
    ('DKV', 'Desain Komunikasi Visual', 'Desain grafis, fotografi, videografi, dan media visual.'),
    ('RPL', 'Rekayasa Perangkat Lunak', 'Pengembangan perangkat lunak, web, dan basis data.');

  -- ---------- Tahun ajaran & semester ----------
  insert into public.academic_years (name, start_date, end_date, is_active)
    values ('2025/2026', '2025-07-14', '2026-06-30', false) returning id into ay_old;
  insert into public.academic_years (name, start_date, end_date, is_active)
    values ('2026/2027', '2026-07-13', '2027-06-30', true) returning id into ay_new;
  insert into public.semesters (academic_year_id, term, start_date, end_date, is_active) values
    (ay_old, 'ganjil', '2025-07-14', '2025-12-19', false);
  insert into public.semesters (academic_year_id, term, start_date, end_date, is_active)
    values (ay_old, 'genap', '2026-01-05', '2026-06-26', false) returning id into sem_old_genap;
  insert into public.semesters (academic_year_id, term, start_date, end_date, is_active)
    values (ay_new, 'ganjil', '2026-07-13', '2026-12-18', true) returning id into sem_new_ganjil;
  insert into public.semesters (academic_year_id, term, start_date, end_date, is_active) values
    (ay_new, 'genap', '2027-01-04', '2027-06-25', false);

  -- ---------- Guru ----------
  g_agama := private.seed_user('guru.agama@sekolah.sch.id', 'Ahmad Fauzi, S.Pd.I.', 'guru');
  g_pp    := private.seed_user('guru.pp@sekolah.sch.id',    'Sri Wahyuni, S.Pd.',   'guru');
  g_bing  := private.seed_user('guru.bing@sekolah.sch.id',  'Maria Anggraeni, S.Pd.', 'guru');
  g_pjok  := private.seed_user('guru.pjok@sekolah.sch.id',  'Bayu Prasetyo, S.Pd.', 'guru');
  insert into public.teachers (profile_id, nip)
    select id, nisn_atau_nip from public.profiles where role = 'guru'
    on conflict (profile_id) do update set nip = coalesce(public.teachers.nip, excluded.nip);
  update public.teachers set nip = '198601152010011007', specialization = 'Pendidikan Agama' where profile_id = g_agama;
  update public.teachers set nip = '198907222012012008', specialization = 'PPKn & Sejarah' where profile_id = g_pp;
  update public.teachers set nip = '199103052015032009', specialization = 'Bahasa Inggris' where profile_id = g_bing;
  update public.teachers set nip = '198712302011011010', specialization = 'Pendidikan Jasmani' where profile_id = g_pjok;
  select id into g_rpl from public.profiles where email = 'guru.rpl@sekolah.sch.id';
  select id into g_umum from public.profiles where email = 'guru.umum@sekolah.sch.id';

  -- ---------- Kelas tahun berjalan (id dipertahankan) ----------
  insert into public.classes (id, name, grade, department_id, academic_year_id, homeroom_teacher_id)
    select k.id, k.nama_kelas, k.tingkat, d.id, ay_new, k.wali_kelas_id
    from public.kelas k join public.departments d on d.code = k.jurusan;

  -- Kelas tahun lalu untuk siswa XI & XII (riwayat naik kelas)
  insert into public.classes (name, grade, department_id, academic_year_id, homeroom_teacher_id)
    select case c.grade when 'XI' then 'X' else 'XI' end || ' ' || d.code || ' ' || split_part(c.name, ' ', 3),
           case c.grade when 'XI' then 'X' else 'XI' end, c.department_id, ay_old, c.homeroom_teacher_id
    from public.classes c join public.departments d on d.id = c.department_id
    where c.academic_year_id = ay_new and c.grade in ('XI','XII');

  -- ---------- Siswa ----------
  insert into public.students (profile_id, nisn, department_id, current_class_id, entry_year, status, gender)
    select p.id, p.nisn_atau_nip, d.id, p.kelas_id,
           case k.tingkat when 'X' then 2026 when 'XI' then 2025 when 'XII' then 2024 end,
           'aktif',
           case when abs(hashtext(p.id::text)) % 2 = 0 then 'L' else 'P' end
    from public.profiles p
    left join public.kelas k on k.id = p.kelas_id
    left join public.departments d on d.code = k.jurusan
    where p.role = 'siswa'
    on conflict (profile_id) do nothing;
  update public.students s set nis = x.nis
    from (select profile_id, (entry_year % 100)::text || lpad(row_number() over (partition by entry_year order by nisn)::text, 4, '0') nis
          from public.students where entry_year is not null) x
    where x.profile_id = s.profile_id;

  insert into public.class_members (class_id, student_id, joined_at, is_active)
    select current_class_id, profile_id, '2026-07-13', true from public.students where current_class_id is not null;
  insert into public.class_members (class_id, student_id, joined_at, left_at, is_active, note)
    select pc.id, s.profile_id, '2025-07-14', '2026-06-26', false, 'Naik kelas'
    from public.students s
    join public.classes c on c.id = s.current_class_id and c.grade in ('XI','XII')
    join public.classes pc on pc.academic_year_id = ay_old and pc.department_id = c.department_id
      and pc.grade = case c.grade when 'XI' then 'X' else 'XI' end
      and split_part(pc.name, ' ', 3) = split_part(c.name, ' ', 3);

  -- ---------- Kategori & mata pelajaran ----------
  insert into public.subject_categories (name, group_type, description, sort_order)
    values ('Mata Pelajaran Umum', 'umum', 'Kelompok mata pelajaran umum untuk semua program keahlian.', 1) returning id into cat_umum;
  insert into public.subject_categories (name, group_type, description, sort_order)
    values ('Mata Pelajaran Kejuruan', 'kejuruan', 'Kelompok mata pelajaran program keahlian.', 2) returning id into cat_kej;
  insert into public.subject_categories (name, group_type, description, sort_order)
    values ('Muatan Lokal', 'lainnya', 'Mata pelajaran muatan lokal sekolah.', 3);

  insert into public.subjects (id, code, name, category_id, kkm)
    select m.id, m.kode_mapel, m.nama_mapel, case when m.jurusan is null then cat_umum else cat_kej end, 75
    from public.mata_pelajaran m;
  insert into public.subjects (code, name, category_id, kkm, grades) values
    ('UMUM-PAI',  'Pendidikan Agama dan Budi Pekerti', cat_umum, 75, '{X,XI,XII}'),
    ('UMUM-PP',   'Pendidikan Pancasila', cat_umum, 75, '{X,XI,XII}'),
    ('UMUM-BING', 'Bahasa Inggris', cat_umum, 75, '{X,XI,XII}'),
    ('UMUM-SEJ',  'Sejarah', cat_umum, 75, '{X}'),
    ('UMUM-PJOK', 'Pendidikan Jasmani, Olahraga, dan Kesehatan', cat_umum, 75, '{X,XI}'),
    ('UMUM-INF',  'Informatika', cat_umum, 75, '{X}');

  insert into public.subject_departments (subject_id, department_id)
    select s.id, d.id from public.subjects s cross join public.departments d where s.category_id = cat_umum;
  insert into public.subject_departments (subject_id, department_id)
    select m.id, d.id from public.mata_pelajaran m join public.departments d on d.code = m.jurusan;

  -- ---------- Jenis penilaian & bobot ----------
  insert into public.assessment_types (code, name, group_label, default_weight, sort_order) values
    ('TGS', 'Tugas', 'Tugas & Kuis', 20, 1),
    ('KUIS', 'Kuis', 'Tugas & Kuis', 10, 2),
    ('UH', 'Ulangan Harian', 'Ulangan Harian', 20, 3),
    ('UTS', 'Ujian Tengah Semester', 'UTS & UAS', 20, 4),
    ('UAS', 'Ujian Akhir Semester', 'UTS & UAS', 30, 5),
    ('TEORI', 'Teori', 'Teori & Praktik', 0, 6),
    ('PRAKTIK', 'Praktik', 'Teori & Praktik', 0, 7),
    ('PROYEK', 'Proyek', 'Proyek & Portofolio', 0, 8),
    ('PORTO', 'Portofolio', 'Proyek & Portofolio', 0, 9),
    ('PKL', 'Praktik Kerja Lapangan', 'PKL & Uji Kompetensi', 0, 10),
    ('UKK', 'Uji Kompetensi / Sertifikasi', 'PKL & Uji Kompetensi', 0, 11);
  select id into t_tgs from public.assessment_types where code = 'TGS';
  select id into t_kuis from public.assessment_types where code = 'KUIS';
  select id into t_uh from public.assessment_types where code = 'UH';
  select id into t_uts from public.assessment_types where code = 'UTS';
  select id into t_uas from public.assessment_types where code = 'UAS';
  select id into t_praktik from public.assessment_types where code = 'PRAKTIK';
  select id into t_proyek from public.assessment_types where code = 'PROYEK';
  select id into t_ukk from public.assessment_types where code = 'UKK';

  -- Mapel kejuruan: bobot khusus (praktik & proyek lebih besar)
  insert into public.subject_weights (subject_id, assessment_type_id, weight)
    select s.id, w.t, w.b from public.subjects s
    cross join (values (t_tgs, 15), (t_praktik, 25), (t_proyek, 20), (t_uts, 15), (t_uas, 25)) w(t, b)
    where s.category_id = cat_kej;

  -- ---------- Penugasan guru ----------
  create temp table tmp_pengampu (subject_id uuid, teacher_id uuid) on commit drop;
  insert into tmp_pengampu select id, guru_id from public.mata_pelajaran where guru_id is not null;
  insert into tmp_pengampu select id, case code
      when 'UMUM-PAI' then g_agama when 'UMUM-PP' then g_pp when 'UMUM-SEJ' then g_pp
      when 'UMUM-BING' then g_bing when 'UMUM-PJOK' then g_pjok when 'UMUM-INF' then g_rpl end
    from public.subjects where code in ('UMUM-PAI','UMUM-PP','UMUM-SEJ','UMUM-BING','UMUM-PJOK','UMUM-INF');

  insert into public.teacher_assignments (teacher_id, subject_id, class_id, semester_id)
    select tp.teacher_id, s.id, c.id, sem.id
    from tmp_pengampu tp
    join public.subjects s on s.id = tp.subject_id
    join public.subject_departments sd on sd.subject_id = s.id
    join public.classes c on c.department_id = sd.department_id and c.grade = any (s.grades)
    join public.semesters sem on sem.academic_year_id = c.academic_year_id
      and sem.id in (sem_new_ganjil, sem_old_genap) and sem.term = any (s.terms);

  -- ---------- Rubrik ----------
  insert into public.assessment_rubrics (name, description, scale_type, min_score, max_score)
    values ('Rubrik 4 Level Kompetensi', 'Belum Mampu, Mulai Berkembang, Kompeten, Sangat Kompeten.', 'level', 1, 4) returning id into r_level;
  insert into public.rubric_levels (rubric_id, level_order, label, score, description) values
    (r_level, 1, 'Belum Mampu', 1, 'Belum menunjukkan kemampuan sesuai indikator.'),
    (r_level, 2, 'Mulai Berkembang', 2, 'Menunjukkan sebagian kemampuan dengan bantuan.'),
    (r_level, 3, 'Kompeten', 3, 'Menunjukkan kemampuan sesuai indikator secara mandiri.'),
    (r_level, 4, 'Sangat Kompeten', 4, 'Melampaui indikator dan mampu membimbing orang lain.');
  insert into public.assessment_rubrics (name, description, scale_type, min_score, max_score)
    values ('Skala 0–100', 'Skor numerik 0–100 dengan standar ketuntasan per indikator.', 'numeric', 0, 100) returning id into r_num;

  -- ---------- Kompetensi lama (skala 0–100) + 3 indikator ----------
  insert into public.competencies (id, subject_id, department_id, code, name, description, category, rubric_id)
    select k.id, k.mapel_id, d.id, k.kode_cp, k.nama_kompetensi, k.deskripsi, k.kategori, r_num
    from public.kompetensi k join public.mata_pelajaran m on m.id = k.mapel_id
    left join public.departments d on d.code = m.jurusan;

  insert into public.indicators (competency_id, code, description, weight, is_required, passing_score, criteria, sort_order)
    select k.id, v.code, v.descr || ' ' || lower(k.nama_kompetensi), v.w, v.req, k.kkm,
      '{"0-59":"Belum mampu","60-74":"Mulai berkembang","75-89":"Kompeten","90-100":"Sangat kompeten"}'::jsonb, v.ord
    from public.kompetensi k
    cross join (values
      ('IND-1', 'Memahami konsep dan prosedur', 1, true, 1),
      ('IND-2', 'Menerapkan dalam praktik/tugas:', 2, true, 2),
      ('IND-3', 'Menyajikan dan merefleksikan hasil kerja terkait', 1, false, 3)) v(code, descr, w, req, ord);

  -- ---------- Kompetensi baru (rubrik 4 level) ----------
  insert into public.competencies (subject_id, code, name, description, category, rubric_id, grade)
    select s.id, v.code, v.nama, v.des, v.kat, r_level, v.grade
    from (values
      ('UMUM-BING', 'BING-K1', 'Berkomunikasi lisan dalam konteks kerja', 'Menggunakan bahasa Inggris lisan untuk situasi kerja sederhana.', 'Komunikasi', null),
      ('UMUM-BING', 'BING-K2', 'Memahami teks fungsional', 'Memahami instruksi, email, dan dokumen kerja berbahasa Inggris.', 'Analisis', null),
      ('UMUM-PAI',  'PAI-K1',  'Menerapkan akhlak mulia di lingkungan sekolah', 'Menunjukkan sikap jujur, disiplin, dan santun.', 'Kolaborasi', null),
      ('UMUM-PP',   'PP-K1',   'Menganalisis penerapan nilai Pancasila', 'Menganalisis kasus kehidupan bermasyarakat berdasarkan nilai Pancasila.', 'Analisis', null),
      ('UMUM-SEJ',  'SEJ-K1',  'Menganalisis peristiwa sejarah Indonesia', 'Menjelaskan sebab-akibat peristiwa sejarah dengan sumber yang kredibel.', 'Analisis', 'X'),
      ('UMUM-PJOK', 'PJOK-K1', 'Mempraktikkan keterampilan permainan bola besar', 'Mempraktikkan teknik dasar dan kerja sama tim.', 'Praktik', null),
      ('UMUM-INF',  'INF-K1',  'Menerapkan berpikir komputasional', 'Memecahkan masalah dengan dekomposisi, pola, abstraksi, dan algoritma.', 'Logika', 'X')
    ) v(subj, code, nama, des, kat, grade)
    join public.subjects s on s.code = v.subj;

  insert into public.indicators (competency_id, code, description, weight, is_required, passing_score, criteria, sort_order)
    select c.id, v.code, v.descr, v.w, v.req, 3,
      jsonb_build_object('1', 'Belum mampu ' || lower(v.descr), '2', 'Mampu dengan bantuan guru',
                         '3', 'Mampu secara mandiri sesuai indikator', '4', 'Mampu secara mandiri dan konsisten melampaui indikator'),
      v.ord
    from public.competencies c
    cross join (values
      ('IND-1', 'Menjelaskan konsep utama dengan tepat', 1, true, 1),
      ('IND-2', 'Menerapkan keterampilan pada tugas nyata', 2, true, 2),
      ('IND-3', 'Menunjukkan sikap dan kerja sama selama kegiatan', 1, false, 3)) v(code, descr, w, req, ord)
    where c.rubric_id = r_level;

  -- ---------- Migrasi nilai kompetensi lama (riwayat) -> penilaian kompetensi terpublikasi ----------
  create temp table tmp_hdr on commit drop as
    select gen_random_uuid() as id, r.kompetensi_id, p.kelas_id as class_id, r.tanggal,
           (array_agg(r.guru_id order by r.created_at desc))[1] as guru_id
    from public.riwayat_penilaian r join public.profiles p on p.id = r.murid_id
    where p.kelas_id is not null
    group by r.kompetensi_id, p.kelas_id, r.tanggal;

  insert into public.assessments (id, kind, title, teacher_id, subject_id, class_id, semester_id, assessment_type_id,
      competency_id, assessed_on, status, published_at, published_by, created_by, created_at)
    select h.id, 'kompetensi', 'Asesmen ' || k.kode_cp, h.guru_id, k.mapel_id, h.class_id, sem_new_ganjil, t_praktik,
      h.kompetensi_id, h.tanggal, 'published', h.tanggal + time '15:00', h.guru_id, h.guru_id, h.tanggal + time '08:00'
    from tmp_hdr h join public.kompetensi k on k.id = h.kompetensi_id;

  insert into public.assessment_details (assessment_id, student_id, score, feedback, created_at)
    select distinct on (h.id, r.murid_id) h.id, r.murid_id, r.skor_numerik, nullif(r.catatan, ''), r.created_at
    from public.riwayat_penilaian r
    join public.profiles p on p.id = r.murid_id
    join tmp_hdr h on h.kompetensi_id = r.kompetensi_id and h.class_id = p.kelas_id and h.tanggal = r.tanggal
    order by h.id, r.murid_id, r.created_at desc;

  insert into public.indicator_scores (detail_id, indicator_id, score)
    select d.id, i.id, greatest(0, least(100, d.score + (abs(hashtext(d.id::text || i.code)) % 9) - 4))
    from public.assessment_details d
    join public.assessments a on a.id = d.assessment_id and a.kind = 'kompetensi'
    join public.indicators i on i.competency_id = a.competency_id;

  -- ---------- Kemampuan dasar siswa (untuk nilai demo) ----------
  create temp table tmp_ability on commit drop as
    select s.profile_id, coalesce(avg(r.skor_numerik), 75)::numeric as ab
    from public.students s left join public.riwayat_penilaian r on r.murid_id = s.profile_id
    group by s.profile_id;

  -- ---------- Penilaian akademik semester berjalan ----------
  create temp table tmp_tpl (title text, type_id uuid, tgl date, utk text, st text) on commit drop;
  insert into tmp_tpl values
    ('Tugas 1', t_tgs, '2026-08-20', 'all', 'published'),
    ('Kuis 1', t_kuis, '2026-08-27', 'umum', 'published'),
    ('Praktik 1', t_praktik, '2026-08-27', 'kejuruan', 'published'),
    ('Ulangan Harian 1', t_uh, '2026-09-10', 'umum', 'published'),
    ('Tugas 2', t_tgs, '2026-10-01', 'all', 'published'),
    ('UTS Ganjil', t_uts, '2026-10-12', 'all', 'published'),
    ('Proyek 1', t_proyek, '2026-11-05', 'kejuruan', 'published'),
    ('Tugas 3', t_tgs, '2026-11-20', 'all', 'draft');

  create temp table tmp_acad on commit drop as
    select gen_random_uuid() as id, ta.teacher_id, ta.subject_id, ta.class_id, ta.semester_id, t.*
    from public.teacher_assignments ta
    join public.subjects s on s.id = ta.subject_id
    join tmp_tpl t on t.utk = 'all' or (t.utk = 'umum' and s.category_id = cat_umum) or (t.utk = 'kejuruan' and s.category_id = cat_kej)
    where ta.semester_id = sem_new_ganjil
      and (t.st = 'published' or abs(hashtext(ta.id::text)) % 2 = 0);

  -- Semester genap tahun lalu
  insert into tmp_acad
    select gen_random_uuid(), ta.teacher_id, ta.subject_id, ta.class_id, ta.semester_id, t.*
    from public.teacher_assignments ta
    join public.subjects s on s.id = ta.subject_id
    join (values ('Tugas 1', t_tgs, date '2026-02-10', 'all', 'published'),
                 ('UTS Genap', t_uts, date '2026-03-23', 'all', 'published'),
                 ('Praktik 1', t_praktik, date '2026-04-20', 'kejuruan', 'published'),
                 ('UAS Genap', t_uas, date '2026-06-08', 'all', 'published')) t(title, type_id, tgl, utk, st)
      on t.utk = 'all' or (t.utk = 'kejuruan' and s.category_id = cat_kej)
    where ta.semester_id = sem_old_genap;

  insert into public.assessments (id, kind, title, teacher_id, subject_id, class_id, semester_id, assessment_type_id,
      assessed_on, status, published_at, published_by, created_by, created_at)
    select id, 'akademik', title, teacher_id, subject_id, class_id, semester_id, type_id, tgl, st,
      case when st = 'published' then tgl + time '15:00' end,
      case when st = 'published' then teacher_id end, teacher_id, tgl + time '08:00'
    from tmp_acad;

  insert into public.assessment_details (assessment_id, student_id, score, feedback, created_at)
    select a.id, cm.student_id, x.sc,
      case when x.sc < 65 then 'Perlu remedial dan latihan tambahan pada materi ini.'
           when x.sc >= 92 then 'Sangat baik, pertahankan!' end,
      a.tgl + time '14:00'
    from tmp_acad a
    join public.class_members cm on cm.class_id = a.class_id
    join tmp_ability ab on ab.profile_id = cm.student_id
    cross join lateral (select greatest(30, least(100, round(
        ab.ab + (case when a.semester_id = sem_old_genap then -3 else 0 end)
        + (abs(hashtext(a.subject_id::text || cm.student_id::text)) % 15) - 7
        + (abs(hashtext(a.id::text || cm.student_id::text)) % 11) - 5)))::numeric as sc) x
    where abs(hashtext(a.id::text || cm.student_id::text)) % 29 <> 0;  -- sebagian kecil belum diinput

  -- ---------- Penilaian kompetensi baru (rubrik level) ----------
  create temp table tmp_kh on commit drop as
    select gen_random_uuid() as id, ta.teacher_id, ta.subject_id, ta.class_id, ta.semester_id, c.id as competency_id, c.code,
      case when c.code = 'INF-K1' then 'draft' else 'published' end as st
    from public.teacher_assignments ta
    join public.competencies c on c.subject_id = ta.subject_id and c.code in ('BING-K1','PJOK-K1','INF-K1')
    where ta.semester_id = sem_new_ganjil;

  insert into public.assessments (id, kind, title, teacher_id, subject_id, class_id, semester_id, assessment_type_id,
      competency_id, assessed_on, status, published_at, published_by, created_by, created_at)
    select id, 'kompetensi', 'Asesmen ' || code, teacher_id, subject_id, class_id, semester_id, t_praktik, competency_id,
      '2026-11-10', st, case when st = 'published' then timestamptz '2026-11-10 15:00+07' end,
      case when st = 'published' then teacher_id end, teacher_id, timestamptz '2026-11-10 08:00+07'
    from tmp_kh;

  insert into public.assessment_details (assessment_id, student_id, created_at)
    select h.id, cm.student_id, timestamptz '2026-11-10 14:00+07'
    from tmp_kh h join public.class_members cm on cm.class_id = h.class_id;

  insert into public.indicator_scores (detail_id, indicator_id, rubric_level_id, score)
    select d.id, i.id, rl.id, rl.score
    from public.assessment_details d
    join tmp_kh h on h.id = d.assessment_id
    join public.indicators i on i.competency_id = h.competency_id
    join tmp_ability ab on ab.profile_id = d.student_id
    cross join lateral (select case
        when ab.ab + (abs(hashtext(d.id::text || i.code)) % 13) - 6 >= 88 then 4
        when ab.ab + (abs(hashtext(d.id::text || i.code)) % 13) - 6 >= 74 then 3
        when ab.ab + (abs(hashtext(d.id::text || i.code)) % 13) - 6 >= 64 then 2
        else 1 end as lv) x
    join public.rubric_levels rl on rl.rubric_id = r_level and rl.level_order = x.lv;

  -- Skor detail kompetensi = rata-rata tertimbang persen indikator
  update public.assessment_details d set score = s.pct
    from (select isc.detail_id,
            round(sum(((isc.score - r.min_score) / (r.max_score - r.min_score) * 100) * i.weight) / sum(i.weight), 2) as pct
          from public.indicator_scores isc
          join public.indicators i on i.id = isc.indicator_id
          join public.competencies c on c.id = i.competency_id
          join public.assessment_rubrics r on r.id = c.rubric_id
          group by isc.detail_id) s
    where s.detail_id = d.id;

  -- ---------- Catatan guru untuk siswa yang perlu perhatian ----------
  insert into public.student_notes (student_id, teacher_id, note_type, content, created_at)
    select s.profile_id, c.homeroom_teacher_id, 'evaluasi',
      'Nilai beberapa mata pelajaran masih di bawah KKM. Disarankan mengikuti kelas remedial dan konsultasi rutin dengan wali kelas.',
      timestamptz '2026-11-18 10:00+07'
    from public.students s join tmp_ability ab on ab.profile_id = s.profile_id
    join public.classes c on c.id = s.current_class_id
    where ab.ab < 72 and c.homeroom_teacher_id is not null;

  -- ---------- Log aktivitas & notifikasi awal ----------
  insert into public.assessment_publications (assessment_id, action, actor_id, created_at)
    select id, 'publish', published_by, published_at from public.assessments where status = 'published';
  insert into public.activity_logs (actor_id, action, entity, entity_id, description, created_at)
    select a.published_by, 'publish', 'assessment', a.id,
      'Mempublikasikan ' || a.title || ' · ' || s.name || ' · ' || c.name, a.published_at
    from public.assessments a join public.subjects s on s.id = a.subject_id join public.classes c on c.id = a.class_id
    where a.status = 'published' and a.published_at >= '2026-10-01';
  insert into public.notifications (user_id, title, body, link, created_at)
    select d.student_id, 'Nilai baru dipublikasikan', a.title || ' — ' || s.name, '/nilai', a.published_at
    from public.assessments a
    join public.assessment_details d on d.assessment_id = a.id
    join public.subjects s on s.id = a.subject_id
    where a.status = 'published' and a.published_at >= '2026-11-01';
end $$;

drop function private.seed_user(text, text, text);
