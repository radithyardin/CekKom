import { avg, groupBy } from './utils'

/** Bobot per jenis penilaian untuk sebuah mapel: bobot khusus mapel bila ada, jika tidak bobot default jenis. */
export function weightsFor(subjectId, m) {
  const custom = m.weightsBySubject.get(subjectId)
  const w = new Map()
  for (const t of m.assessmentTypes) w.set(t.id, Number(custom ? custom.get(t.id) ?? 0 : t.default_weight))
  return w
}

/**
 * Nilai akhir akademik dari baris nilai {score, assessment:{assessment_type_id}}.
 * Rata-rata tiap jenis × bobot; jenis tanpa nilai tidak dihitung. Jika semua bobot 0 → rata-rata biasa.
 */
export function computeFinal(rows, weights) {
  const byType = new Map()
  for (const r of rows) {
    if (r.score == null) continue
    const t = r.assessment.assessment_type_id
    if (!byType.has(t)) byType.set(t, [])
    byType.get(t).push(Number(r.score))
  }
  let total = 0
  let wsum = 0
  const typeAvg = {}
  for (const [t, arr] of byType) {
    const a = avg(arr)
    typeAvg[t] = a
    const w = weights.get(t) ?? 0
    if (w > 0) {
      total += a * w
      wsum += w
    }
  }
  const final = wsum > 0 ? total / wsum : avg(rows.map((r) => r.score))
  return { final, typeAvg, count: rows.length }
}

/**
 * Rekap nilai akhir per siswa per mapel per semester.
 * Hanya penilaian akademik yang sudah dipublikasikan.
 * @returns Map key `${student}|${subject}|${semester}` -> {student_id, subject_id, semester_id, final, typeAvg, count, kkm}
 */
export function buildFinals(details, m, { includeDraft = false } = {}) {
  const rows = details.filter((d) => d.assessment.kind === 'akademik' && (includeDraft || d.assessment.status === 'published'))
  const g = groupBy(rows, (d) => `${d.student_id}|${d.assessment.subject_id}|${d.assessment.semester_id}`)
  const out = new Map()
  for (const [k, list] of g) {
    const [student_id, subject_id, semester_id] = k.split('|')
    const subj = m.subjectById.get(subject_id)
    const r = computeFinal(list, weightsFor(subject_id, m))
    out.set(k, { student_id, subject_id, semester_id, ...r, kkm: Number(subj?.kkm ?? 75), class_id: list[0].assessment.class_id })
  }
  return out
}

/** Ringkasan per siswa dari Map finals. */
export function summarizeStudents(finals) {
  const g = groupBy([...finals.values()], (f) => f.student_id)
  const out = new Map()
  for (const [sid, list] of g) {
    const below = list.filter((f) => f.final != null && f.final < f.kkm)
    out.set(sid, {
      student_id: sid,
      avg: avg(list.map((f) => f.final)),
      subjects: list.length,
      below: below.length,
      belowList: below,
    })
  }
  return out
}

/** Kompetensi target siswa: mapel diikuti programnya, sesuai tingkat, tidak diarsipkan. */
export function targetCompetencies(m, student, grade) {
  if (!student?.department_id) return []
  return m.competencies.filter((c) => {
    if (c.is_archived) return false
    const depts = m.subjectDepts.get(c.subject_id)
    if (!depts?.has(student.department_id)) return false
    if (c.department_id && c.department_id !== student.department_id) return false
    const subj = m.subjectById.get(c.subject_id)
    if (grade && subj && !subj.grades.includes(grade)) return false
    if (c.grade && grade && c.grade !== grade) return false
    return true
  })
}

/** Status nilai terhadap KKM untuk badge. */
export const isTuntas = (score, kkm) => score != null && Number(score) >= Number(kkm)
