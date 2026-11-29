-- =====================================================================
-- Skema sistem monitoring nilai & kompetensi (3 role: admin, guru, siswa)
-- =====================================================================

-- ---------- PROFIL & ROLE ----------
alter table public.profiles rename column nama_lengkap to full_name;
alter table public.profiles drop constraint if exists profiles_role_check;
update public.profiles set role = 'siswa' where role = 'murid';
alter table public.profiles add constraint profiles_role_check check (role in ('admin','guru','siswa'));
alter table public.profiles
  add column if not exists phone text,
  add column if not exists address text,
  add column if not exists bio text,
  add column if not exists is_active boolean not null default true,
  add column if not exists updated_at timestamptz not null default now();

-- ---------- PROGRAM KEAHLIAN ----------
create table public.departments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- TAHUN AJARAN & SEMESTER ----------
create table public.academic_years (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  start_date date not null,
  end_date date not null,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date > start_date)
);
create unique index uq_academic_year_active on public.academic_years (is_active) where is_active;

create table public.semesters (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  term text not null check (term in ('ganjil','genap')),
  start_date date,
  end_date date,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (academic_year_id, term)
);
create unique index uq_semester_active on public.semesters (is_active) where is_active;

-- ---------- GURU ----------
create table public.teachers (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  nip text unique,
  gender text check (gender in ('L','P')),
  specialization text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- KELAS ----------
create table public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  grade text not null check (grade in ('X','XI','XII')),
  department_id uuid not null references public.departments(id) on delete restrict,
  academic_year_id uuid not null references public.academic_years(id) on delete restrict,
  homeroom_teacher_id uuid references public.teachers(profile_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (name, academic_year_id)
);
create index idx_classes_dept on public.classes (department_id);
create index idx_classes_year on public.classes (academic_year_id);
create index idx_classes_homeroom on public.classes (homeroom_teacher_id);

-- ---------- SISWA ----------
create table public.students (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  nis text unique,
  nisn text unique,
  department_id uuid references public.departments(id) on delete set null,
  current_class_id uuid references public.classes(id) on delete set null,
  entry_year integer check (entry_year between 2000 and 2100),
  status text not null default 'aktif' check (status in ('aktif','lulus','pindah','keluar','cuti')),
  gender text check (gender in ('L','P')),
  birth_place text,
  birth_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_students_dept on public.students (department_id);
create index idx_students_class on public.students (current_class_id);
create index idx_students_status on public.students (status);

create table public.class_members (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.students(profile_id) on delete cascade,
  joined_at date not null default current_date,
  left_at date,
  is_active boolean not null default true,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (class_id, student_id)
);
create unique index uq_class_member_active on public.class_members (student_id) where is_active;
create index idx_class_members_class on public.class_members (class_id);

-- ---------- MATA PELAJARAN ----------
create table public.subject_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  group_type text not null default 'umum' check (group_type in ('umum','kejuruan','lainnya')),
  description text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  category_id uuid not null references public.subject_categories(id) on delete restrict,
  description text,
  kkm numeric(5,2) not null default 75 check (kkm between 0 and 100),
  grades text[] not null default '{X,XI,XII}',
  terms text[] not null default '{ganjil,genap}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_subjects_category on public.subjects (category_id);

create table public.subject_departments (
  subject_id uuid not null references public.subjects(id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (subject_id, department_id)
);
create index idx_subject_departments_dept on public.subject_departments (department_id);

-- ---------- JENIS PENILAIAN & BOBOT ----------
create table public.assessment_types (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  group_label text not null,
  default_weight numeric(6,2) not null default 0 check (default_weight >= 0),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.subject_weights (
  subject_id uuid not null references public.subjects(id) on delete cascade,
  assessment_type_id uuid not null references public.assessment_types(id) on delete cascade,
  weight numeric(6,2) not null check (weight >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (subject_id, assessment_type_id)
);
create index idx_subject_weights_type on public.subject_weights (assessment_type_id);

-- ---------- PENUGASAN GURU ----------
create table public.teacher_assignments (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(profile_id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  semester_id uuid not null references public.semesters(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (teacher_id, subject_id, class_id, semester_id)
);
create index idx_ta_subject on public.teacher_assignments (subject_id);
create index idx_ta_class on public.teacher_assignments (class_id);
create index idx_ta_semester on public.teacher_assignments (semester_id);

-- ---------- RUBRIK, KOMPETENSI, INDIKATOR ----------
create table public.assessment_rubrics (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  scale_type text not null check (scale_type in ('level','numeric')),
  min_score numeric(6,2) not null default 0,
  max_score numeric(6,2) not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (max_score > min_score)
);

create table public.rubric_levels (
  id uuid primary key default gen_random_uuid(),
  rubric_id uuid not null references public.assessment_rubrics(id) on delete cascade,
  level_order integer not null,
  label text not null,
  score numeric(6,2) not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (rubric_id, level_order)
);

create table public.competencies (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  department_id uuid references public.departments(id) on delete set null,
  code text not null,
  name text not null,
  description text,
  category text,
  grade text check (grade in ('X','XI','XII')),
  term text check (term in ('ganjil','genap')),
  rubric_id uuid not null references public.assessment_rubrics(id) on delete restrict,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (subject_id, code)
);
create index idx_competencies_dept on public.competencies (department_id);
create index idx_competencies_rubric on public.competencies (rubric_id);

create table public.indicators (
  id uuid primary key default gen_random_uuid(),
  competency_id uuid not null references public.competencies(id) on delete cascade,
  code text not null,
  description text not null,
  weight numeric(6,2) not null default 1 check (weight > 0),
  is_required boolean not null default true,
  passing_score numeric(6,2) not null,
  criteria jsonb not null default '{}'::jsonb,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (competency_id, code)
);

-- ---------- PENILAIAN ----------
create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('akademik','kompetensi')),
  title text not null,
  teacher_id uuid references public.teachers(profile_id) on delete set null,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  class_id uuid not null references public.classes(id) on delete restrict,
  semester_id uuid not null references public.semesters(id) on delete restrict,
  assessment_type_id uuid not null references public.assessment_types(id) on delete restrict,
  competency_id uuid references public.competencies(id) on delete restrict,
  assessed_on date not null default current_date,
  description text,
  status text not null default 'draft' check (status in ('draft','published')),
  published_at timestamptz,
  published_by uuid references public.profiles(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'kompetensi') = (competency_id is not null))
);
create index idx_assessments_filter on public.assessments (semester_id, class_id, subject_id);
create index idx_assessments_teacher on public.assessments (teacher_id);
create index idx_assessments_type on public.assessments (assessment_type_id);
create index idx_assessments_competency on public.assessments (competency_id);
create index idx_assessments_status on public.assessments (status);
create index idx_assessments_subject on public.assessments (subject_id);
create index idx_assessments_class on public.assessments (class_id);
create index idx_assessments_published_by on public.assessments (published_by);
create index idx_assessments_created_by on public.assessments (created_by);

create table public.assessment_details (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  student_id uuid not null references public.students(profile_id) on delete cascade,
  score numeric(5,2) check (score between 0 and 100),
  feedback text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (assessment_id, student_id)
);
create index idx_details_student on public.assessment_details (student_id);

create table public.indicator_scores (
  id uuid primary key default gen_random_uuid(),
  detail_id uuid not null references public.assessment_details(id) on delete cascade,
  indicator_id uuid not null references public.indicators(id) on delete cascade,
  rubric_level_id uuid references public.rubric_levels(id) on delete set null,
  score numeric(6,2) not null,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (detail_id, indicator_id)
);
create index idx_indicator_scores_indicator on public.indicator_scores (indicator_id);
create index idx_indicator_scores_level on public.indicator_scores (rubric_level_id);

create table public.assessment_evidence (
  id uuid primary key default gen_random_uuid(),
  detail_id uuid not null references public.assessment_details(id) on delete cascade,
  file_path text not null,
  file_name text not null,
  mime_type text,
  size_bytes bigint,
  uploaded_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index idx_evidence_detail on public.assessment_evidence (detail_id);
create index idx_evidence_uploader on public.assessment_evidence (uploaded_by);

create table public.assessment_publications (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  action text not null check (action in ('publish','unpublish')),
  actor_id uuid references public.profiles(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index idx_publications_assessment on public.assessment_publications (assessment_id);
create index idx_publications_actor on public.assessment_publications (actor_id);

create table public.assessment_corrections (
  id uuid primary key default gen_random_uuid(),
  detail_id uuid not null references public.assessment_details(id) on delete cascade,
  requested_by uuid references public.profiles(id) on delete set null default auth.uid(),
  reason text not null,
  old_score numeric(5,2),
  new_score numeric(5,2) check (new_score between 0 and 100),
  old_feedback text,
  new_feedback text,
  old_indicator_scores jsonb,
  new_indicator_scores jsonb,
  status text not null default 'diajukan' check (status in ('diajukan','disetujui','ditolak')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_corrections_detail on public.assessment_corrections (detail_id);
create index idx_corrections_requested on public.assessment_corrections (requested_by);
create index idx_corrections_reviewed on public.assessment_corrections (reviewed_by);
create index idx_corrections_status on public.assessment_corrections (status);

create table public.grade_history (
  id uuid primary key default gen_random_uuid(),
  detail_id uuid not null references public.assessment_details(id) on delete cascade,
  indicator_id uuid references public.indicators(id) on delete set null,
  change_type text not null check (change_type in ('input','ubah','koreksi','hapus')),
  old_score numeric(6,2),
  new_score numeric(6,2),
  old_feedback text,
  new_feedback text,
  reason text,
  changed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index idx_history_detail on public.grade_history (detail_id);
create index idx_history_indicator on public.grade_history (indicator_id);
create index idx_history_changed_by on public.grade_history (changed_by);

create table public.competency_progress (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(profile_id) on delete cascade,
  competency_id uuid not null references public.competencies(id) on delete cascade,
  status text not null check (status in ('tercapai','belum')),
  indicators_total integer not null default 0,
  indicators_scored integer not null default 0,
  required_total integer not null default 0,
  required_met integer not null default 0,
  avg_percent numeric(5,2),
  unmet_indicator_ids uuid[] not null default '{}',
  last_assessed_on date,
  semester_id uuid references public.semesters(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (student_id, competency_id)
);
create index idx_progress_competency on public.competency_progress (competency_id);
create index idx_progress_semester on public.competency_progress (semester_id);

-- ---------- PORTOFOLIO, CATATAN, NOTIFIKASI, LOG ----------
create table public.portfolios (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(profile_id) on delete cascade,
  title text not null,
  description text,
  subject_id uuid references public.subjects(id) on delete set null,
  competency_id uuid references public.competencies(id) on delete set null,
  file_path text,
  file_name text,
  mime_type text,
  link_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_portfolios_student on public.portfolios (student_id);
create index idx_portfolios_subject on public.portfolios (subject_id);
create index idx_portfolios_competency on public.portfolios (competency_id);

create table public.portfolio_feedback (
  id uuid primary key default gen_random_uuid(),
  portfolio_id uuid not null references public.portfolios(id) on delete cascade,
  teacher_id uuid references public.profiles(id) on delete set null default auth.uid(),
  competency_id uuid references public.competencies(id) on delete set null,
  feedback text not null,
  created_at timestamptz not null default now()
);
create index idx_pf_portfolio on public.portfolio_feedback (portfolio_id);
create index idx_pf_teacher on public.portfolio_feedback (teacher_id);
create index idx_pf_competency on public.portfolio_feedback (competency_id);

create table public.student_notes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(profile_id) on delete cascade,
  teacher_id uuid references public.profiles(id) on delete set null default auth.uid(),
  subject_id uuid references public.subjects(id) on delete set null,
  note_type text not null default 'evaluasi' check (note_type in ('evaluasi','saran','rekomendasi')),
  content text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_notes_student on public.student_notes (student_id);
create index idx_notes_teacher on public.student_notes (teacher_id);
create index idx_notes_subject on public.student_notes (subject_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text,
  link text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index idx_notifications_user on public.notifications (user_id, is_read, created_at desc);

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  description text,
  created_at timestamptz not null default now()
);
create index idx_activity_created on public.activity_logs (created_at desc);
create index idx_activity_actor on public.activity_logs (actor_id);
