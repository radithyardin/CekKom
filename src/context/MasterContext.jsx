import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { supabase, q } from '../lib/supabase'
import { TERM_LABEL, sortClasses, byName } from '../lib/utils'

const MasterContext = createContext(null)

/** Data master (dibaca semua role aktif via RLS) dimuat sekali dan dibagikan ke seluruh halaman. */
export function MasterProvider({ children }) {
  const [raw, setRaw] = useState(null)
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    try {
      const [departments, years, semesters, classes, categories, subjects, subjectDepartments, types, weights,
        rubrics, levels, competencies, indicators, teachers] = await Promise.all([
        q(supabase.from('departments').select('*').order('code')),
        q(supabase.from('academic_years').select('*').order('start_date', { ascending: false })),
        q(supabase.from('semesters').select('*').order('start_date', { ascending: false })),
        q(supabase.from('classes').select('*')),
        q(supabase.from('subject_categories').select('*').order('sort_order')),
        q(supabase.from('subjects').select('*').order('code')),
        q(supabase.from('subject_departments').select('*')),
        q(supabase.from('assessment_types').select('*').order('sort_order')),
        q(supabase.from('subject_weights').select('*')),
        q(supabase.from('assessment_rubrics').select('*').order('name')),
        q(supabase.from('rubric_levels').select('*').order('level_order')),
        q(supabase.from('competencies').select('*').order('code')),
        q(supabase.from('indicators').select('*').order('sort_order')),
        q(supabase.from('teachers').select('*, profile:profiles(full_name, email, phone, is_active)')),
      ])
      setRaw({ departments, years, semesters, classes, categories, subjects, subjectDepartments, types, weights,
        rubrics, levels, competencies, indicators, teachers })
      setError(null)
    } catch (e) {
      setError(e)
    }
  }, [])

  useEffect(() => { load() }, [load])

  // Muat ulang otomatis saat pengguna kembali ke tab (data bisa diubah dari perangkat/akun lain)
  useEffect(() => {
    let last = Date.now()
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 30_000) return
      last = Date.now()
      load()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [load])

  const value = useMemo(() => {
    if (!raw) return null
    const map = (arr, k = 'id') => new Map(arr.map((x) => [x[k], x]))
    const yearById = map(raw.years)
    const semesters = raw.semesters.map((s) => ({
      ...s, year: yearById.get(s.academic_year_id),
      label: `${yearById.get(s.academic_year_id)?.name ?? ''} · ${TERM_LABEL[s.term]}`,
    }))
    const subjectDepts = new Map()
    for (const sd of raw.subjectDepartments) {
      if (!subjectDepts.has(sd.subject_id)) subjectDepts.set(sd.subject_id, new Set())
      subjectDepts.get(sd.subject_id).add(sd.department_id)
    }
    const weightsBySubject = new Map()
    for (const w of raw.weights) {
      if (!weightsBySubject.has(w.subject_id)) weightsBySubject.set(w.subject_id, new Map())
      weightsBySubject.get(w.subject_id).set(w.assessment_type_id, Number(w.weight))
    }
    const levelsByRubric = new Map()
    for (const l of raw.levels) {
      if (!levelsByRubric.has(l.rubric_id)) levelsByRubric.set(l.rubric_id, [])
      levelsByRubric.get(l.rubric_id).push(l)
    }
    const indicatorsByComp = new Map()
    for (const i of raw.indicators) {
      if (!indicatorsByComp.has(i.competency_id)) indicatorsByComp.set(i.competency_id, [])
      indicatorsByComp.get(i.competency_id).push(i)
    }
    const teachers = raw.teachers
      .map((t) => ({ ...t, id: t.profile_id, full_name: t.profile?.full_name ?? '–' }))
      .sort(byName)
    const activeSemester = semesters.find((s) => s.is_active) ?? semesters[0] ?? null
    const classes = [...raw.classes].sort(sortClasses)

    return {
      ...raw,
      classes,
      semesters,
      teachers,
      assessmentTypes: raw.types,
      deptById: map(raw.departments),
      yearById,
      semById: map(semesters),
      classById: map(classes),
      catById: map(raw.categories),
      subjectById: map(raw.subjects),
      typeById: map(raw.types),
      rubricById: map(raw.rubrics),
      compById: map(raw.competencies),
      indicatorById: map(raw.indicators),
      teacherById: map(teachers),
      subjectDepts,
      weightsBySubject,
      levelsByRubric,
      indicatorsByComp,
      activeSemester,
      activeYear: activeSemester ? yearById.get(activeSemester.academic_year_id) : null,
      isUmum: (subjectId) => {
        const s = raw.subjects.find((x) => x.id === subjectId)
        return raw.categories.find((c) => c.id === s?.category_id)?.group_type === 'umum'
      },
      subjectsForClass: (cls) =>
        cls ? raw.subjects.filter((s) => s.is_active && subjectDepts.get(s.id)?.has(cls.department_id) && s.grades.includes(cls.grade)) : [],
      reload: load,
    }
  }, [raw, load])

  return <MasterContext.Provider value={{ master: value, error, reload: load }}>{children}</MasterContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useMaster = () => useContext(MasterContext)
