import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase, fetchAll, fetchAssessments, fetchDetails, q } from '../../lib/supabase'
import { useMaster } from '../../context/MasterContext'
import AssessmentDetail from '../../components/AssessmentDetail'
import { DataTable, DeptTag, Empty, ErrorBox, ExportButtons, Loading, StatusBadge, Tabs, ToneBadge, useAsync } from '../../components/ui'
import { buildFinals } from '../../lib/grading'
import { avg, fmt, fmtTanggal, fmtWaktu, groupBy, scoreTone, TONE_COLOR, singkatMapel } from '../../lib/utils'
import { exportExcel, exportPDF } from '../../lib/exporter'

export function Filters({ f, set, show = ['sem', 'dept', 'kelas', 'guru', 'mapel', 'jenis', 'status'] }) {
  const { master: m } = useMaster()
  const sem = m.semById.get(f.sem)
  const kelas = m.classes.filter((c) => c.academic_year_id === sem?.academic_year_id && (!f.dept || c.department_id === f.dept))
  return (
    <div className="toolbar filters">
      {show.includes('sem') && (
        <select className="select select-sm" value={f.sem} onChange={(e) => set({ sem: e.target.value, kelas: '' })} aria-label="Semester">
          {m.semesters.map((s) => <option key={s.id} value={s.id}>{s.label}{s.is_active ? ' (aktif)' : ''}</option>)}
        </select>
      )}
      {show.includes('dept') && (
        <select className="select select-sm" value={f.dept} onChange={(e) => set({ dept: e.target.value, kelas: '' })} aria-label="Program">
          <option value="">Semua program</option>{m.departments.map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}
        </select>
      )}
      {show.includes('kelas') && (
        <select className="select select-sm" value={f.kelas} onChange={(e) => set({ kelas: e.target.value })} aria-label="Kelas">
          <option value="">Semua kelas</option>{kelas.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      )}
      {show.includes('guru') && (
        <select className="select select-sm" value={f.guru} onChange={(e) => set({ guru: e.target.value })} aria-label="Guru">
          <option value="">Semua guru</option>{m.teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
        </select>
      )}
      {show.includes('mapel') && (
        <select className="select select-sm" value={f.mapel} onChange={(e) => set({ mapel: e.target.value })} aria-label="Mapel">
          <option value="">Semua mapel</option>{m.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      )}
      {show.includes('jenis') && (
        <select className="select select-sm" value={f.jenis} onChange={(e) => set({ jenis: e.target.value })} aria-label="Jenis penilaian">
          <option value="">Semua jenis</option>
          <option value="kompetensi">Penilaian kompetensi</option>
          {m.assessmentTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      )}
      {show.includes('status') && (
        <select className="select select-sm" value={f.status} onChange={(e) => set({ status: e.target.value })} aria-label="Status">
          <option value="">Semua status</option><option value="draft">Draft</option><option value="published">Dipublikasikan</option>
        </select>
      )}
    </div>
  )
}

export default function Monitoring() {
  const { master: m } = useMaster()
  const [params, setParams] = useSearchParams()
  const [f, setFState] = useState({
    sem: m.activeSemester?.id, dept: '', kelas: '', guru: '', mapel: '', jenis: '', status: params.get('status') ?? '',
  })
  const tab = params.get('tab') ?? 'penilaian'
  const setTab = (t) => { const p = new URLSearchParams(params); p.set('tab', t); setParams(p, { replace: true }) }
  const set = (patch) => setFState((s) => ({ ...s, ...patch }))

  return (
    <div className="card">
      <div className="card-head" style={{ flexWrap: 'wrap' }}>
        <Tabs value={tab} onChange={setTab} items={[['penilaian', 'Daftar penilaian'], ['rekap', 'Rekap nilai akhir'], ['belum', 'Belum diinput'], ['riwayat', 'Riwayat perubahan']]} />
      </div>
      <Filters f={f} set={set} show={tab === 'rekap' ? ['sem', 'dept', 'kelas'] : tab === 'riwayat' ? ['sem', 'kelas', 'mapel'] : undefined} />
      {tab === 'penilaian' && <DaftarPenilaian f={f} />}
      {tab === 'rekap' && <RekapNilai f={f} />}
      {tab === 'belum' && <BelumDiinput f={f} />}
      {tab === 'riwayat' && <RiwayatPerubahan f={f} />}
    </div>
  )
}

function useAssessmentRows(f) {
  const { master: m } = useMaster()
  return useAsync(async () => {
    const [list, members] = await Promise.all([
      fetchAssessments({ semesterId: f.sem, classId: f.kelas || undefined, subjectId: f.mapel || undefined, teacherId: f.guru || undefined, status: f.status || undefined }),
      fetchAll(() => supabase.from('class_members').select('class_id, student_id').order('id')),
    ])
    const sem = m.semById.get(f.sem)
    // anggota kelas pada tahun ajaran semester tsb (aktif maupun riwayat)
    const byClass = groupBy(members, (x) => x.class_id)
    return list
      .filter((a) => !f.dept || m.classById.get(a.class_id)?.department_id === f.dept)
      .filter((a) => !f.jenis || (f.jenis === 'kompetensi' ? a.kind === 'kompetensi' : a.assessment_type_id === f.jenis && a.kind === 'akademik'))
      .map((a) => ({ ...a, filled: a.details?.[0]?.count ?? 0, total: byClass.get(a.class_id)?.length ?? 0, year: sem?.academic_year_id }))
  }, [f.sem, f.kelas, f.mapel, f.guru, f.status, f.dept, f.jenis])
}

function DaftarPenilaian({ f }) {
  const { master: m } = useMaster()
  const [open, setOpen] = useState(null)
  const { data, loading, error, reload } = useAssessmentRows(f)
  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  const cols = ['Tanggal', 'Penilaian', 'Jenis', 'Mapel', 'Kelas', 'Guru', 'Status', 'Terisi']
  const toRows = () => data.map((a) => [a.assessed_on, a.title, a.kind === 'kompetensi' ? 'Kompetensi' : m.typeById.get(a.assessment_type_id)?.name,
    m.subjectById.get(a.subject_id)?.name, m.classById.get(a.class_id)?.name, m.teacherById.get(a.teacher_id)?.full_name ?? '', a.status, `${a.filled}/${a.total}`])
  return (
    <>
      <DataTable
        rows={data}
        search={(a) => `${a.title} ${m.subjectById.get(a.subject_id)?.name} ${m.classById.get(a.class_id)?.name} ${m.teacherById.get(a.teacher_id)?.full_name}`}
        searchPlaceholder="Cari penilaian, mapel, kelas, guru…"
        toolbar={<><span className="small muted">{data.length} penilaian · {data.filter((a) => a.status === 'draft').length} draft</span><span className="spacer" />
          <ExportButtons onExcel={() => exportExcel('daftar-penilaian', [{ name: 'Penilaian', columns: cols, rows: toRows() }])}
            onPdf={() => exportPDF('daftar-penilaian', { title: 'Daftar Penilaian', meta: [m.semById.get(f.sem)?.label], columns: cols, rows: toRows() })} /></>}
        onRowClick={(a) => setOpen(a.id)}
        columns={[
          { key: 'date', label: 'Tanggal', className: 'small', sort: (a) => a.assessed_on, render: (a) => fmtTanggal(a.assessed_on) },
          { key: 'title', label: 'Penilaian', sort: (a) => a.title, render: (a) => <div><b style={{ fontWeight: 500 }}>{a.title}</b><div className="small muted">{a.kind === 'kompetensi' ? `Kompetensi · ${m.compById.get(a.competency_id)?.name ?? ''}` : m.typeById.get(a.assessment_type_id)?.name}</div></div> },
          { key: 'mapel', label: 'Mapel', className: 'small', sort: (a) => m.subjectById.get(a.subject_id)?.name, render: (a) => m.subjectById.get(a.subject_id)?.name },
          { key: 'kelas', label: 'Kelas', sort: (a) => m.classById.get(a.class_id)?.name, render: (a) => m.classById.get(a.class_id)?.name },
          { key: 'guru', label: 'Guru', className: 'small', render: (a) => m.teacherById.get(a.teacher_id)?.full_name ?? '–' },
          { key: 'status', label: 'Status', sort: (a) => a.status, render: (a) => <StatusBadge status={a.status} /> },
          { key: 'fill', label: 'Terisi', className: 'num', sort: (a) => a.filled - a.total, render: (a) => <span style={{ color: a.filled < a.total ? 'var(--bad)' : undefined, fontWeight: 600 }}>{a.filled}/{a.total}</span> },
        ]}
      />
      {open && <AssessmentDetail assessmentId={open} onClose={() => setOpen(null)} onChanged={reload} />}
    </>
  )
}

function RekapNilai({ f }) {
  const { master: m } = useMaster()
  const { data, loading, error, reload } = useAsync(async () => {
    if (!f.kelas) return null
    const [details, members] = await Promise.all([
      fetchDetails({ semesterId: f.sem, classId: f.kelas, kind: 'akademik' }),
      q(supabase.from('class_members').select('student_id, is_active, student:students(nis, profile:profiles(full_name))').eq('class_id', f.kelas)),
    ])
    return { details, members }
  }, [f.sem, f.kelas])

  const v = useMemo(() => {
    if (!data) return null
    const finals = buildFinals(data.details, m)
    const subjects = [...new Set([...finals.values()].map((x) => x.subject_id))].map((id) => m.subjectById.get(id)).sort((a, b) => a.name.localeCompare(b.name))
    const rows = data.members.map((mb) => {
      const cells = subjects.map((s) => finals.get(`${mb.student_id}|${s.id}|${f.sem}`))
      return { id: mb.student_id, name: mb.student?.profile?.full_name ?? '–', nis: mb.student?.nis, cells, rata: avg(cells.map((c) => c?.final)) }
    }).sort((a, b) => (b.rata ?? -1) - (a.rata ?? -1))
    return { subjects, rows }
  }, [data, m, f.sem])

  if (!f.kelas) return <Empty title="Pilih kelas untuk melihat rekap nilai akhir">Rekap menampilkan nilai akhir tertimbang setiap mapel untuk semester terpilih.</Empty>
  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  const cls = m.classById.get(f.kelas)
  const cols = ['No', 'NIS', 'Nama', ...v.subjects.map((s) => singkatMapel(s.name)), 'Rata-rata']
  const toRows = () => v.rows.map((r, i) => [i + 1, r.nis ?? '', r.name, ...r.cells.map((c) => (c?.final != null ? c.final.toFixed(1) : '')), r.rata?.toFixed(1) ?? ''])

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', margin: '4px 0 12px' }}>
        <span className="small muted">{cls?.name} · {m.semById.get(f.sem)?.label} · hanya nilai dipublikasikan</span>
        <ExportButtons
          onExcel={() => exportExcel(`rekap-${cls?.name}`, [{ name: cls?.name ?? 'Rekap', columns: cols, rows: toRows() }])}
          onPdf={() => exportPDF(`rekap-${cls?.name}`, { title: `Rekap Nilai Akhir ${cls?.name}`, meta: [m.semById.get(f.sem)?.label, v.subjects.map((s) => `${singkatMapel(s.name)}: ${s.name}`).join(' · ')], columns: cols, rows: toRows(), landscape: true })} />
      </div>
      {v.rows.length === 0 ? <Empty /> : (
        <div className="table-wrap">
          <table className="table matrix">
            <thead><tr><th>#</th><th>Siswa</th>{v.subjects.map((s) => <th key={s.id} className="num" title={s.name}>{singkatMapel(s.name)}</th>)}<th className="num">Rata</th></tr></thead>
            <tbody>
              {v.rows.map((r, i) => (
                <tr key={r.id}>
                  <td><span className="rank">{i + 1}</span></td>
                  <td style={{ whiteSpace: 'nowrap' }}>{r.name}</td>
                  {r.cells.map((c, j) => {
                    const t = scoreTone(c?.final, c?.kkm)
                    return <td key={j} className="heat" style={t ? { background: `${TONE_COLOR[t]}22`, color: TONE_COLOR[t] } : undefined}>{c?.final != null ? fmt(c.final) : '–'}</td>
                  })}
                  <td className="num strong">{fmt(r.rata)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

function BelumDiinput({ f }) {
  const { master: m } = useMaster()
  const { data, loading, error, reload } = useAsync(async () => {
    const [assignments, list, members] = await Promise.all([
      fetchAll(() => supabase.from('teacher_assignments').select('*').eq('semester_id', f.sem).order('id')),
      fetchAssessments({ semesterId: f.sem }),
      fetchAll(() => supabase.from('class_members').select('class_id, student_id, student:students(profile:profiles(full_name))').order('id')),
    ])
    const byClass = groupBy(members, (x) => x.class_id)
    const incomplete = list.filter((a) => (a.details?.[0]?.count ?? 0) < (byClass.get(a.class_id)?.length ?? 0))
    const filledRows = incomplete.length
      ? await fetchAll(() => supabase.from('assessment_details').select('assessment_id, student_id').in('assessment_id', incomplete.map((a) => a.id)).order('id'))
      : []
    const filled = groupBy(filledRows, (x) => x.assessment_id)
    const missing = incomplete.map((a) => {
      const have = new Set((filled.get(a.id) ?? []).map((x) => x.student_id))
      return { ...a, names: (byClass.get(a.class_id) ?? []).filter((x) => !have.has(x.student_id)).map((x) => x.student?.profile?.full_name) }
    })
    const keyed = new Set(list.map((a) => `${a.teacher_id}|${a.subject_id}|${a.class_id}`))
    const kosong = assignments.filter((t) => !keyed.has(`${t.teacher_id}|${t.subject_id}|${t.class_id}`))
    return { missing, kosong }
  }, [f.sem])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  const match = (x) => (!f.kelas || x.class_id === f.kelas) && (!f.mapel || x.subject_id === f.mapel) && (!f.guru || x.teacher_id === f.guru)
    && (!f.dept || m.classById.get(x.class_id)?.department_id === f.dept)
  const missing = data.missing.filter(match)
  const kosong = data.kosong.filter(match)

  return (
    <div className="stack" style={{ gap: 18 }}>
      <div>
        <h4 style={{ margin: '6px 0 10px' }}>Penugasan tanpa penilaian sama sekali ({kosong.length})</h4>
        <DataTable rows={kosong} pageSize={8} empty={<Empty title="Semua penugasan sudah memiliki penilaian" />} columns={[
          { key: 'g', label: 'Guru', render: (a) => m.teacherById.get(a.teacher_id)?.full_name },
          { key: 's', label: 'Mapel', render: (a) => m.subjectById.get(a.subject_id)?.name },
          { key: 'c', label: 'Kelas', render: (a) => <div className="row">{m.classById.get(a.class_id)?.name}<DeptTag code={m.deptById.get(m.classById.get(a.class_id)?.department_id)?.code} /></div> },
        ]} />
      </div>
      <div>
        <h4 style={{ margin: '6px 0 10px' }}>Penilaian dengan nilai siswa belum lengkap ({missing.length})</h4>
        <DataTable rows={missing} pageSize={10} empty={<Empty title="Tidak ada nilai yang tertinggal" />}
          search={(a) => `${a.title} ${a.names.join(' ')}`}
          columns={[
            { key: 't', label: 'Penilaian', render: (a) => <div><b style={{ fontWeight: 500 }}>{a.title}</b><div className="small muted">{m.subjectById.get(a.subject_id)?.name} · {fmtTanggal(a.assessed_on)}</div></div> },
            { key: 'c', label: 'Kelas', render: (a) => m.classById.get(a.class_id)?.name },
            { key: 'g', label: 'Guru', className: 'small', render: (a) => m.teacherById.get(a.teacher_id)?.full_name },
            { key: 'st', label: 'Status', render: (a) => <StatusBadge status={a.status} /> },
            { key: 'n', label: 'Siswa belum dinilai', render: (a) => <span className="small" style={{ color: 'var(--bad)' }}>{a.names.join(', ')}</span> },
          ]} />
      </div>
    </div>
  )
}

function RiwayatPerubahan({ f }) {
  const { master: m } = useMaster()
  const [jenis, setJenis] = useState('perubahan')
  const { data, loading, error, reload } = useAsync(() => q(supabase.from('grade_history')
    .select('*, changer:profiles(full_name), detail:assessment_details!inner(student:students(profile:profiles(full_name)), assessment:assessments!inner(title, subject_id, class_id, semester_id))')
    .eq('detail.assessment.semester_id', f.sem)
    .neq('change_type', jenis === 'perubahan' ? 'input' : 'xxx')
    .order('created_at', { ascending: false }).limit(500)), [f.sem, jenis])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  const rows = data.filter((h) => (!f.kelas || h.detail.assessment.class_id === f.kelas) && (!f.mapel || h.detail.assessment.subject_id === f.mapel))

  return (
    <DataTable
      rows={rows}
      search={(h) => `${h.detail.student?.profile?.full_name} ${h.detail.assessment.title} ${h.changer?.full_name}`}
      toolbar={<select className="select select-sm" value={jenis} onChange={(e) => setJenis(e.target.value)} aria-label="Jenis riwayat">
        <option value="perubahan">Perubahan & koreksi</option><option value="semua">Termasuk input awal</option>
      </select>}
      columns={[
        { key: 'w', label: 'Waktu', className: 'small', render: (h) => fmtWaktu(h.created_at) },
        { key: 's', label: 'Siswa', render: (h) => h.detail.student?.profile?.full_name },
        { key: 'a', label: 'Penilaian', render: (h) => <div>{h.detail.assessment.title}<div className="small muted">{m.subjectById.get(h.detail.assessment.subject_id)?.name} · {m.classById.get(h.detail.assessment.class_id)?.name}</div></div> },
        { key: 't', label: 'Jenis', render: (h) => <span className={`badge ${h.change_type === 'koreksi' ? 'lv-cukup' : 'lv-none'}`}>{h.change_type}{h.indicator_id ? ` · ${m.indicatorById.get(h.indicator_id)?.code ?? ''}` : ''}</span> },
        { key: 'o', label: 'Lama → Baru', className: 'num', render: (h) => <span>{fmt(h.old_score)} → <b>{fmt(h.new_score)}</b></span> },
        { key: 'r', label: 'Alasan', className: 'small', render: (h) => h.reason ?? '–' },
        { key: 'b', label: 'Oleh', className: 'small', render: (h) => h.changer?.full_name ?? 'Sistem' },
        { key: 'tone', label: '', render: (h) => <ToneBadge score={h.new_score} /> },
      ]}
    />
  )
}
