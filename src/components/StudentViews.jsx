import { Fragment, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, CheckCircle2, XCircle, CircleDashed } from 'lucide-react'
import { supabase, fetchAll, fetchDetails } from '../lib/supabase'
import { useMaster } from '../context/MasterContext'
import { DeptTag, Empty, Progress, StatusBadge, ToneBadge } from './ui'
import { computeFinal, weightsFor, targetCompetencies } from '../lib/grading'
import { avg, fmt, fmtTanggal, groupBy, pct } from '../lib/utils'

/** Muat seluruh data akademik seorang siswa (RLS membatasi sesuai role yang melihat). */
export async function loadStudentData(studentId) {
  const [details, comp, progress, notes, members] = await Promise.all([
    fetchDetails({ studentId }),
    fetchAll(() => supabase.from('assessment_details')
      .select('id, score, feedback, assessment:assessments!inner(id, title, kind, competency_id, assessed_on, status, semester_id, subject_id, teacher_id), scores:indicator_scores(indicator_id, score, rubric_level_id)')
      .eq('student_id', studentId).eq('assessment.kind', 'kompetensi').order('id')),
    fetchAll(() => supabase.from('competency_progress').select('*').eq('student_id', studentId).order('id')),
    fetchAll(() => supabase.from('student_notes').select('*, teacher:profiles(full_name)').eq('student_id', studentId).order('created_at', { ascending: false }).order('id')),
    fetchAll(() => supabase.from('class_members').select('*').eq('student_id', studentId).order('joined_at').order('id')),
  ])
  return { details, comp, progress, notes, members }
}

/** Pengelompokan mapel untuk siswa: wajib (umum) → jurusan (kejuruan) → muatan lokal */
export const SUBJECT_GROUPS = [
  { key: 'umum', label: 'Mapel Wajib', hint: 'Mata pelajaran umum untuk semua jurusan' },
  { key: 'kejuruan', label: 'Mapel Jurusan', hint: 'Mata pelajaran program keahlian' },
  { key: 'lainnya', label: 'Muatan Lokal', hint: 'Mata pelajaran muatan lokal sekolah' },
]
export const subjectGroupOf = (m, subjectId) => m.catById.get(m.subjectById.get(subjectId)?.category_id)?.group_type ?? 'lainnya'

/** Pisahkan daftar ke kelompok mapel; hanya kelompok yang berisi yang dikembalikan. */
export function splitBySubjectGroup(m, items, getSubjectId) {
  return SUBJECT_GROUPS
    .map((g) => ({ ...g, items: items.filter((x) => subjectGroupOf(m, getSubjectId(x)) === g.key) }))
    .filter((g) => g.items.length)
}

/** Kelompok tampilan jenis penilaian (Tugas & Kuis, UTS & UAS, …) */
export function useTypeGroups() {
  const { master: m } = useMaster()
  return useMemo(() => {
    const g = []
    for (const t of m.assessmentTypes) if (!g.includes(t.group_label)) g.push(t.group_label)
    return g
  }, [m])
}

/** Tabel nilai per mapel untuk satu semester (hanya nilai akademik). */
export function SubjectScores({ details, semId, category = '', typeId = '', showDraft = false, subjectIds = [] }) {
  const { master: m } = useMaster()
  const groups = useTypeGroups()
  const [open, setOpen] = useState(null)

  const rows = useMemo(() => {
    const list = details.filter((d) => d.assessment.kind === 'akademik' && d.assessment.semester_id === semId && (showDraft || d.assessment.status === 'published'))
    const bySubj = groupBy(list, (d) => d.assessment.subject_id)
    // Mapel kelas yang belum punya nilai tetap ditampilkan (kecuali saat memfilter jenis penilaian)
    if (!typeId) for (const sid of subjectIds) if (!bySubj.has(sid)) bySubj.set(sid, [])
    return [...bySubj].map(([sid, l]) => {
      const subj = m.subjectById.get(sid)
      const pub = l.filter((d) => d.assessment.status === 'published')
      const r = computeFinal(pub, weightsFor(sid, m))
      const groupAvg = {}
      for (const gname of groups) {
        const vals = pub.filter((d) => m.typeById.get(d.assessment.assessment_type_id)?.group_label === gname).map((d) => d.score)
        groupAvg[gname] = avg(vals)
      }
      return { subj, cat: m.catById.get(subj?.category_id), list: l.sort((a, b) => a.assessment.assessed_on.localeCompare(b.assessment.assessed_on)), final: r.final, groupAvg }
    })
      .filter((r) => r.subj && (!category || r.cat?.group_type === category))
      .filter((r) => !typeId || r.list.some((d) => d.assessment.assessment_type_id === typeId))
      .sort((a, b) => (a.cat?.sort_order ?? 0) - (b.cat?.sort_order ?? 0) || a.subj.name.localeCompare(b.subj.name))
  }, [details, semId, m, groups, category, typeId, showDraft, subjectIds])

  const usedGroups = groups.filter((g) => rows.some((r) => r.groupAvg[g] != null))
  if (!rows.length) return <Empty title="Belum ada nilai pada semester ini" />

  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr><th /><th>Mata pelajaran</th>{usedGroups.map((g) => <th key={g} className="num">{g}</th>)}<th className="num">Nilai akhir</th><th className="num">KKM</th><th>Status</th></tr>
        </thead>
        <tbody>
          {splitBySubjectGroup(m, rows, (r) => r.subj.id).map((sec) => (
            <Fragment key={sec.key}>
              <tr className="group-row">
                <td colSpan={usedGroups.length + 5}>
                  <b>{sec.label}</b><span>{sec.items.length} mapel · rata-rata {fmt(avg(sec.items.map((r) => r.final)))}</span>
                </td>
              </tr>
          {sec.items.map((r) => {
            const isOpen = open === r.subj.id
            const shown = typeId ? r.list.filter((d) => d.assessment.assessment_type_id === typeId) : r.list
            return (
              <Fragment key={r.subj.id}>
                <tr className={r.list.length ? 'clickable' : ''} onClick={() => r.list.length && setOpen(isOpen ? null : r.subj.id)}>
                  <td style={{ width: 28 }}>{r.list.length ? (isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />) : null}</td>
                  <td><b style={{ fontWeight: 500 }}>{r.subj.name}</b><div className="small muted">{r.subj.code}</div></td>
                  {usedGroups.map((g) => <td key={g} className="num">{fmt(r.groupAvg[g])}</td>)}
                  <td className="num strong">{fmt(r.final)}</td>
                  <td className="num">{Number(r.subj.kkm)}</td>
                  <td><ToneBadge score={r.final} kkm={Number(r.subj.kkm)} /></td>
                </tr>
                {isOpen && (
                  <tr className="subrow">
                    <td />
                    <td colSpan={usedGroups.length + 4}>
                      <table className="table inner">
                        <thead><tr><th>Tanggal</th><th>Penilaian</th><th>Jenis</th><th className="num">Nilai</th><th>Feedback guru</th>{showDraft && <th>Status</th>}</tr></thead>
                        <tbody>
                          {shown.map((d) => (
                            <tr key={d.id}>
                              <td className="small">{fmtTanggal(d.assessment.assessed_on)}</td>
                              <td>{d.assessment.title}</td>
                              <td className="small">{m.typeById.get(d.assessment.assessment_type_id)?.name}</td>
                              <td className="num strong">{fmt(d.score, 0)}</td>
                              <td className="small">{d.feedback ?? <span className="muted">–</span>}</td>
                              {showDraft && <td><StatusBadge status={d.assessment.status} /></td>}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Indikator terakhir (dipublikasikan) per indikator dari detail kompetensi. */
export function latestIndicatorScores(compDetails) {
  const map = new Map()
  const pub = compDetails.filter((d) => d.assessment.status === 'published')
    .sort((a, b) => a.assessment.assessed_on.localeCompare(b.assessment.assessed_on))
  for (const d of pub) for (const s of d.scores ?? []) map.set(s.indicator_id, { ...s, assessed_on: d.assessment.assessed_on, title: d.assessment.title })
  return map
}

/** Ringkasan progres kompetensi siswa terhadap kompetensi target. */
export function competencySummary(m, student, grade, progress) {
  const targets = targetCompetencies(m, student, grade)
  const pr = new Map(progress.map((p) => [p.competency_id, p]))
  const tercapai = targets.filter((c) => pr.get(c.id)?.status === 'tercapai').length
  const dinilai = targets.filter((c) => pr.has(c.id)).length
  return { targets, pr, tercapai, belum: targets.length - tercapai, dinilai, persen: pct(tercapai, targets.length) }
}

/** Daftar kompetensi per mapel beserta status & indikator. */
export function CompetencyList({ student, grade, progress, compDetails, subjectFilter = '', statusFilter = '' }) {
  const { master: m } = useMaster()
  const { targets, pr } = competencySummary(m, student, grade, progress)
  const latest = useMemo(() => latestIndicatorScores(compDetails), [compDetails])
  const [open, setOpen] = useState(null)

  const list = targets.filter((c) => (!subjectFilter || c.subject_id === subjectFilter)
    && (!statusFilter || (statusFilter === 'belum_dinilai' ? !pr.has(c.id) : pr.get(c.id)?.status === statusFilter)))
  const bySubj = groupBy(list, (c) => c.subject_id)
  if (!list.length) return <Empty title="Tidak ada kompetensi yang cocok" />

  return (
    <div className="stack" style={{ gap: 22 }}>
      {splitBySubjectGroup(m, [...bySubj], ([sid]) => sid).map((sec) => (
        <section key={sec.key} className="stack" style={{ gap: 12 }}>
          <div className="subject-group-head">
            <b>{sec.label}</b>
            <span>{sec.items.length} mapel · {sec.items.reduce((n, [, cs]) => n + cs.filter((c) => pr.get(c.id)?.status === 'tercapai').length, 0)}/{sec.items.reduce((n, [, cs]) => n + cs.length, 0)} kompetensi tercapai</span>
          </div>
      {sec.items.map(([sid, comps]) => {
        const subj = m.subjectById.get(sid)
        const done = comps.filter((c) => pr.get(c.id)?.status === 'tercapai').length
        return (
          <div key={sid} className="comp-group">
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <div className="row"><b style={{ fontWeight: 600 }}>{subj?.name}</b>{comps[0]?.department_id && <DeptTag code={m.deptById.get(comps[0].department_id)?.code} />}</div>
              <span className="small muted">{done}/{comps.length} tercapai</span>
            </div>
            {comps.map((c) => {
              const p = pr.get(c.id)
              const inds = m.indicatorsByComp.get(c.id) ?? []
              const rub = m.rubricById.get(c.rubric_id)
              const levels = m.levelsByRubric.get(c.rubric_id) ?? []
              const isOpen = open === c.id
              return (
                <div key={c.id} className="komp-item col">
                  <button className="komp-head" onClick={() => setOpen(isOpen ? null : c.id)} aria-expanded={isOpen}>
                    <div style={{ minWidth: 0, textAlign: 'left' }}>
                      <div className="row wrap" style={{ gap: 6 }}><span className="code">{c.code}</span><span className="small muted">{c.category}</span></div>
                      <h4 style={{ marginTop: 4 }}>{c.name}</h4>
                    </div>
                    <div className="row" style={{ gap: 10 }}>
                      {p ? <span className="small muted">{p.required_met}/{p.required_total} wajib · {fmt(p.avg_percent, 0)}%</span> : null}
                      <StatusBadge status={p ? p.status : 'belum_dinilai'} />
                      {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                    </div>
                  </button>
                  {isOpen && (
                    <div className="indicators">
                      {c.description && <p className="small muted" style={{ marginBottom: 8 }}>{c.description}</p>}
                      {inds.map((i) => {
                        const s = latest.get(i.id)
                        const ok = s && Number(s.score) >= Number(i.passing_score)
                        const lbl = rub?.scale_type === 'level' ? levels.find((l) => Number(l.score) === Number(s?.score))?.label : null
                        const std = rub?.scale_type === 'level' ? levels.find((l) => Number(l.score) === Number(i.passing_score))?.label : fmt(i.passing_score, 0)
                        return (
                          <div key={i.id} className={`indicator ${s ? (ok ? 'ok' : 'no') : ''}`}>
                            {s ? (ok ? <CheckCircle2 size={16} color="#14a39a" /> : <XCircle size={16} color="#e05563" />) : <CircleDashed size={16} color="#9bb" />}
                            <div style={{ flex: 1 }}>
                              <div>{i.description} {i.is_required ? <span className="badge lv-cakap no-dot">Wajib</span> : <span className="badge lv-none no-dot">Pendukung</span>}</div>
                              <div className="small muted">Standar: {std} · {s ? `Skor terakhir: ${lbl ?? fmt(s.score, 0)} (${fmtTanggal(s.assessed_on)})` : 'Belum dinilai'}</div>
                              {s && !ok && i.criteria && (
                                <div className="small" style={{ color: '#b23a49' }}>Perlu ditingkatkan → target: {i.criteria[String(levels.find((l) => Number(l.score) === Number(i.passing_score))?.level_order)] ?? `skor ≥ ${fmt(i.passing_score, 0)}`}</div>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )
      })}
        </section>
      ))}
    </div>
  )
}

/** Data perbandingan antarsemester: [{label, rata, tuntas}] */
export function semesterComparison(details, m) {
  const pub = details.filter((d) => d.assessment.kind === 'akademik' && d.assessment.status === 'published')
  const bySem = groupBy(pub, (d) => d.assessment.semester_id)
  return [...bySem].map(([semId, list]) => {
    const bySubj = groupBy(list, (d) => d.assessment.subject_id)
    const finals = [...bySubj].map(([sid, l]) => ({ final: computeFinal(l, weightsFor(sid, m)).final, kkm: Number(m.subjectById.get(sid)?.kkm ?? 75), sid }))
    const sem = m.semById.get(semId)
    return {
      semId, start: sem?.start_date ?? '', label: sem?.label ?? '–',
      rata: avg(finals.map((f) => f.final)),
      tuntas: pct(finals.filter((f) => f.final >= f.kkm).length, finals.length),
      finals,
    }
  }).sort((a, b) => a.start.localeCompare(b.start))
}

export function MiniProgress({ value, label }) {
  return (
    <div>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}><span className="small">{label}</span><b>{fmt(value, 0)}%</b></div>
      <Progress value={value} color="linear-gradient(90deg,#26aaa4,#157a7c)" />
    </div>
  )
}
