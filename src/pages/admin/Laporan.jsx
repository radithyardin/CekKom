import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase, fetchAll, fetchDetails, fetchAssessments } from '../../lib/supabase'
import { useMaster } from '../../context/MasterContext'
import { DataTable, ErrorBox, ExportButtons, Loading, useAsync } from '../../components/ui'
import { Filters } from './Monitoring'
import { buildFinals, summarizeStudents, targetCompetencies } from '../../lib/grading'
import { avg, groupBy, pct, singkatMapel } from '../../lib/utils'
import { exportExcel, exportPDF } from '../../lib/exporter'

const JENIS = [
  ['siswa', 'Nilai seluruh siswa'],
  ['mapel', 'Nilai per mata pelajaran'],
  ['kelas', 'Nilai per kelas'],
  ['program', 'Nilai per program keahlian'],
  ['kompetensi', 'Perkembangan kompetensi'],
  ['perhatian', 'Siswa yang membutuhkan perhatian'],
  ['guru', 'Laporan penilaian guru'],
]
const f1 = (n) => (n == null ? '' : Number(n).toFixed(1))

export default function Laporan() {
  const { master: m } = useMaster()
  const [params, setParams] = useSearchParams()
  const jenis = params.get('jenis') ?? 'siswa'
  const setJenis = (j) => { const p = new URLSearchParams(params); p.set('jenis', j); setParams(p, { replace: true }) }
  const [f, setFState] = useState({ sem: m.activeSemester?.id, dept: '', kelas: '', guru: '', mapel: '' })
  const set = (patch) => setFState((s) => ({ ...s, ...patch }))

  const { data, loading, error, reload } = useAsync(async () => {
    const [details, students, progress, assessments, members, assignments] = await Promise.all([
      fetchDetails({ semesterId: f.sem, lite: true }),
      fetchAll(() => supabase.from('students').select('profile_id, nis, department_id, current_class_id, status, profile:profiles(full_name)').order('profile_id')),
      fetchAll(() => supabase.from('competency_progress').select('student_id, competency_id, status, unmet_indicator_ids').order('id')),
      fetchAssessments({ semesterId: f.sem }),
      fetchAll(() => supabase.from('class_members').select('class_id, student_id, is_active').order('id')),
      fetchAll(() => supabase.from('teacher_assignments').select('*').eq('semester_id', f.sem).order('id')),
    ])
    return { details, students, progress, assessments, members, assignments }
  }, [f.sem])

  const report = useMemo(() => (data ? buildReport(jenis, data, m, f) : null), [data, jenis, m, f])

  const sem = m.semById.get(f.sem)
  const title = JENIS.find(([k]) => k === jenis)?.[1]
  const meta = [
    `Semester ${sem?.label ?? ''}`,
    [f.dept && `Program ${m.deptById.get(f.dept)?.code}`, f.kelas && `Kelas ${m.classById.get(f.kelas)?.name}`, f.mapel && m.subjectById.get(f.mapel)?.name, f.guru && m.teacherById.get(f.guru)?.full_name].filter(Boolean).join(' · ') || 'Semua data',
    'Nilai akhir = rata-rata tertimbang per jenis penilaian (hanya nilai dipublikasikan). Kompetensi tercapai = seluruh indikator wajib tuntas.',
  ]

  return (
    <>
      <div className="card">
        <div className="report-types">
          {JENIS.map(([k, l]) => <button key={k} className={`report-type ${jenis === k ? 'active' : ''}`} onClick={() => setJenis(k)}>{l}</button>)}
        </div>
      </div>
      <div className="card">
        <div className="card-head" style={{ flexWrap: 'wrap' }}>
          <div><div className="card-title">{title}</div><div className="card-sub">{meta[0]} · {meta[1]}</div></div>
          {report && <ExportButtons
            onExcel={() => exportExcel(`laporan-${jenis}`, [{ name: title, columns: report.columns, rows: report.rows }])}
            onPdf={() => exportPDF(`laporan-${jenis}`, { title: `Laporan ${title}`, meta, columns: report.columns, rows: report.rows })} />}
        </div>
        <Filters f={f} set={set} show={jenis === 'guru' ? ['sem', 'guru'] : jenis === 'mapel' ? ['sem', 'dept', 'kelas', 'mapel'] : ['sem', 'dept', 'kelas']} />
        {loading ? <Loading /> : error ? <ErrorBox error={error} onRetry={reload} /> : (
          <DataTable
            rows={report.rows.map((r, i) => ({ id: i, r }))}
            search={(x) => x.r.join(' ')}
            pageSize={20}
            columns={report.columns.map((c, i) => ({
              key: String(i), label: c, className: report.numeric?.includes(i) ? 'num' : undefined,
              sort: (x) => (report.numeric?.includes(i) ? Number(x.r[i]) || 0 : String(x.r[i] ?? '')),
              render: (x) => x.r[i],
            }))}
          />
        )}
      </div>
    </>
  )
}

function buildReport(jenis, data, m, f) {
  const studentById = new Map(data.students.map((s) => [s.profile_id, s]))
  const finals = [...buildFinals(data.details, m).values()]
  const inScope = (sid, classId) => {
    const s = studentById.get(sid)
    const cls = classId ?? s?.current_class_id
    return (!f.dept || s?.department_id === f.dept) && (!f.kelas || cls === f.kelas)
  }
  const fl = finals.filter((x) => inScope(x.student_id, x.class_id) && (!f.mapel || x.subject_id === f.mapel))
  const progBy = groupBy(data.progress, (p) => p.student_id)
  const className = (id) => m.classById.get(id)?.name ?? ''
  const deptCode = (id) => m.deptById.get(id)?.code ?? ''

  if (jenis === 'siswa' || jenis === 'perhatian') {
    const sum = summarizeStudents(new Map(fl.map((x) => [`${x.student_id}|${x.subject_id}`, x])))
    let list = [...sum.values()].map((s) => ({ ...s, st: studentById.get(s.student_id) }))
    if (jenis === 'perhatian') list = list.filter((s) => s.below >= 2 || s.avg < 70)
    list.sort((a, b) => (jenis === 'perhatian' ? b.below - a.below || a.avg - b.avg : className(a.st?.current_class_id).localeCompare(className(b.st?.current_class_id), 'id', { numeric: true }) || (a.st?.profile?.full_name ?? '').localeCompare(b.st?.profile?.full_name ?? '')))
    if (jenis === 'perhatian') {
      return {
        columns: ['NIS', 'Nama', 'Kelas', 'Rata-rata', 'Jml mapel < KKM', 'Mapel di bawah KKM', 'Kompetensi belum tercapai'],
        numeric: [3, 4, 6],
        rows: list.map((s) => [s.st?.nis ?? '', s.st?.profile?.full_name ?? '', className(s.st?.current_class_id), f1(s.avg), s.below,
          s.belowList.map((b) => `${singkatMapel(m.subjectById.get(b.subject_id)?.name)} (${f1(b.final)})`).join(', '),
          (progBy.get(s.student_id) ?? []).filter((p) => p.status === 'belum').length]),
      }
    }
    return {
      columns: ['NIS', 'Nama', 'Program', 'Kelas', 'Jml mapel', 'Rata-rata', 'Terendah', 'Mapel < KKM', 'Kompetensi tercapai'],
      numeric: [4, 5, 6, 7],
      rows: list.map((s) => {
        const pr = progBy.get(s.student_id) ?? []
        const mine = fl.filter((x) => x.student_id === s.student_id)
        return [s.st?.nis ?? '', s.st?.profile?.full_name ?? '', deptCode(s.st?.department_id), className(s.st?.current_class_id), s.subjects, f1(s.avg),
          f1(Math.min(...mine.map((x) => x.final))), s.below, `${pr.filter((p) => p.status === 'tercapai').length}/${pr.length}`]
      }),
    }
  }

  if (jenis === 'mapel') {
    const g = groupBy(fl, (x) => `${x.subject_id}|${x.class_id}`)
    const rows = [...g].map(([k, list]) => {
      const [sid, cid] = k.split('|')
      const vals = list.map((x) => x.final)
      return [m.subjectById.get(sid)?.name, className(cid), list.length, f1(avg(vals)), f1(Math.min(...vals)), f1(Math.max(...vals)), f1(pct(list.filter((x) => x.final >= x.kkm).length, list.length)), Number(m.subjectById.get(sid)?.kkm)]
    }).sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1], 'id', { numeric: true }))
    return { columns: ['Mata pelajaran', 'Kelas', 'Jml siswa', 'Rata-rata', 'Terendah', 'Tertinggi', '% Tuntas', 'KKM'], numeric: [2, 3, 4, 5, 6, 7], rows }
  }

  if (jenis === 'kelas' || jenis === 'program') {
    const key = (x) => (jenis === 'kelas' ? x.class_id : studentById.get(x.student_id)?.department_id)
    const g = groupBy(fl, key)
    const rows = [...g].map(([k, list]) => {
      const sum = summarizeStudents(new Map(list.map((x) => [`${x.student_id}|${x.subject_id}`, x])))
      const sids = [...sum.keys()]
      const pr = sids.flatMap((s) => progBy.get(s) ?? [])
      return [jenis === 'kelas' ? className(k) : `${deptCode(k)} — ${m.deptById.get(k)?.name}`, sids.length, f1(avg(list.map((x) => x.final))),
        f1(pct(list.filter((x) => x.final >= x.kkm).length, list.length)), [...sum.values()].filter((s) => s.below >= 2 || s.avg < 70).length,
        f1(pct(pr.filter((p) => p.status === 'tercapai').length, pr.length))]
    }).sort((a, b) => String(a[0]).localeCompare(String(b[0]), 'id', { numeric: true }))
    return { columns: [jenis === 'kelas' ? 'Kelas' : 'Program keahlian', 'Jml siswa', 'Rata-rata', '% Nilai tuntas', 'Siswa perlu perhatian', '% Kompetensi tercapai'], numeric: [1, 2, 3, 4, 5], rows }
  }

  if (jenis === 'kompetensi') {
    const students = data.students.filter((s) => s.status === 'aktif' && inScope(s.profile_id))
    const rows = students.map((s) => {
      const cls = m.classById.get(s.current_class_id)
      const target = targetCompetencies(m, s, cls?.grade)
      const pr = new Map((progBy.get(s.profile_id) ?? []).map((p) => [p.competency_id, p]))
      const tercapai = target.filter((c) => pr.get(c.id)?.status === 'tercapai').length
      const belumDinilai = target.filter((c) => !pr.has(c.id)).length
      const unmet = target.reduce((n, c) => n + (pr.get(c.id)?.unmet_indicator_ids?.length ?? 0), 0)
      return [s.nis ?? '', s.profile?.full_name ?? '', className(s.current_class_id), target.length, tercapai, target.length - tercapai - belumDinilai, belumDinilai, unmet, f1(pct(tercapai, target.length))]
    }).sort((a, b) => a[2].localeCompare(b[2], 'id', { numeric: true }) || a[1].localeCompare(b[1]))
    return { columns: ['NIS', 'Nama', 'Kelas', 'Kompetensi target', 'Tercapai', 'Belum tercapai', 'Belum dinilai', 'Indikator belum terpenuhi', '% Progress'], numeric: [3, 4, 5, 6, 7, 8], rows }
  }

  // guru
  const byClass = groupBy(data.members, (x) => x.class_id)
  const asgBy = groupBy(data.assignments, (a) => a.teacher_id)
  const assBy = groupBy(data.assessments, (a) => a.teacher_id)
  const rows = m.teachers.filter((t) => !f.guru || t.id === f.guru).map((t) => {
    const as = assBy.get(t.id) ?? []
    const missing = as.reduce((n, a) => n + Math.max(0, (byClass.get(a.class_id)?.length ?? 0) - (a.details?.[0]?.count ?? 0)), 0)
    const keyed = new Set(as.map((a) => `${a.subject_id}|${a.class_id}`))
    const kosong = (asgBy.get(t.id) ?? []).filter((x) => !keyed.has(`${x.subject_id}|${x.class_id}`)).length
    const last = as.map((a) => a.updated_at).sort().pop()
    return [t.full_name, asgBy.get(t.id)?.length ?? 0, as.length, as.filter((a) => a.status === 'published').length, as.filter((a) => a.status === 'draft').length, kosong, missing, last ? last.slice(0, 10) : '–']
  })
  return { columns: ['Guru', 'Penugasan', 'Penilaian', 'Dipublikasikan', 'Draft', 'Penugasan tanpa nilai', 'Nilai siswa belum diinput', 'Aktivitas terakhir'], numeric: [1, 2, 3, 4, 5, 6], rows }
}

