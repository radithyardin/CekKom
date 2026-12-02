import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, PenLine } from 'lucide-react'
import { supabase, q, fetchAll, fetchDetails, fetchAssessments } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useMaster } from '../../context/MasterContext'
import AssessmentDetail from '../../components/AssessmentDetail'
import { Avatar, DataTable, DeptTag, ErrorBox, Loading, StatusBadge, Tabs, ToneBadge, useAsync } from '../../components/ui'
import { buildFinals } from '../../lib/grading'
import { avg, fmt, fmtTanggal, groupBy, singkatMapel } from '../../lib/utils'

export default function KelasDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { profile: me } = useAuth()
  const { master: m } = useMaster()
  const sem = m.activeSemester
  const cls = m.classById.get(id)
  const [tab, setTab] = useState('siswa')
  const [open, setOpen] = useState(null)

  const { data, loading, error, reload } = useAsync(async () => {
    const [asg, members, details, assessments] = await Promise.all([
      fetchAll(() => supabase.from('teacher_assignments').select('*').eq('teacher_id', me.id).eq('class_id', id).eq('semester_id', sem?.id).order('id')),
      q(supabase.from('class_members').select('student_id, student:students(nis, nisn, status, profile:profiles(full_name))').eq('class_id', id).eq('is_active', true)),
      fetchDetails({ semesterId: sem?.id, classId: id }),
      fetchAssessments({ semesterId: sem?.id, classId: id }),
    ])
    const sids = members.map((x) => x.student_id)
    const progress = sids.length ? await fetchAll(() => supabase.from('competency_progress').select('student_id, competency_id, status').in('student_id', sids).order('id')) : []
    return { asg, members, details, assessments, progress }
  }, [id, me.id, sem?.id])

  if (!cls) return <ErrorBox error="Kelas tidak ditemukan." />
  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const subjects = data.asg.map((a) => m.subjectById.get(a.subject_id)).filter(Boolean)
  const mySubj = new Set(subjects.map((s) => s.id))
  const finals = buildFinals(data.details, m)
  const myComps = new Set(m.competencies.filter((c) => mySubj.has(c.subject_id)).map((c) => c.id))
  const progBy = groupBy(data.progress.filter((p) => myComps.has(p.competency_id)), (p) => p.student_id)
  const rows = data.members.map((x) => {
    const cells = subjects.map((s) => finals.get(`${x.student_id}|${s.id}|${sem.id}`))
    const pr = progBy.get(x.student_id) ?? []
    return { id: x.student_id, st: x.student, cells, rata: avg(cells.map((c) => c?.final)), tercapai: pr.filter((p) => p.status === 'tercapai').length, dinilai: pr.length }
  })

  return (
    <>
      <div className="card">
        <div className="profile-head">
          <div style={{ flex: 1 }}>
            <div className="row"><h2>{cls.name}</h2><DeptTag code={m.deptById.get(cls.department_id)?.code} /></div>
            <div className="meta">{m.deptById.get(cls.department_id)?.name} · Wali kelas: {m.teacherById.get(cls.homeroom_teacher_id)?.full_name ?? '–'} · {data.members.length} siswa · {sem?.label}</div>
            <div className="meta">Mapel Anda: {subjects.map((s) => s.name).join(', ') || '— (wali kelas)'}</div>
          </div>
          <div className="row">
            <button className="btn btn-ghost btn-sm" onClick={() => navigate('/kelas-saya')}><ArrowLeft size={15} /> Kelas saya</button>
            {subjects[0] && <button className="btn btn-primary btn-sm" onClick={() => navigate(`/input-nilai?kelas=${id}&mapel=${subjects[0].id}`)}><PenLine size={15} /> Input nilai</button>}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head"><Tabs value={tab} onChange={setTab} items={[['siswa', `Siswa (${rows.length})`], ['penilaian', `Penilaian (${data.assessments.length})`]]} /></div>
        {tab === 'siswa' ? (
          <DataTable
            rows={rows}
            search={(r) => `${r.st?.profile?.full_name} ${r.st?.nis}`}
            searchPlaceholder="Cari siswa…"
            onRowClick={(r) => navigate(`/siswa/${r.id}`)}
            columns={[
              { key: 'n', label: 'Siswa', sort: (r) => r.st?.profile?.full_name, render: (r) => <div className="cell-user"><Avatar name={r.st?.profile?.full_name} size="sm" /><div>{r.st?.profile?.full_name}<small>NIS {r.st?.nis ?? '–'}</small></div></div> },
              ...subjects.map((s, i) => ({ key: s.id, label: singkatMapel(s.name), className: 'num', sort: (r) => r.cells[i]?.final ?? -1,
                render: (r) => (r.cells[i] ? <span style={{ color: r.cells[i].final < r.cells[i].kkm ? 'var(--bad)' : undefined, fontWeight: 600 }}>{fmt(r.cells[i].final)}</span> : '–') })),
              { key: 'k', label: 'Kompetensi tercapai', className: 'num', sort: (r) => r.tercapai, render: (r) => `${r.tercapai}/${r.dinilai}` },
              { key: 's', label: 'Status', render: (r) => <ToneBadge score={r.rata} /> },
            ]}
          />
        ) : (
          <DataTable
            rows={data.assessments}
            search={(a) => a.title}
            onRowClick={(a) => setOpen(a.id)}
            columns={[
              { key: 'd', label: 'Tanggal', className: 'small', render: (a) => fmtTanggal(a.assessed_on) },
              { key: 't', label: 'Penilaian', render: (a) => <div>{a.title}<div className="small muted">{m.subjectById.get(a.subject_id)?.name}</div></div> },
              { key: 'j', label: 'Jenis', className: 'small', render: (a) => (a.kind === 'kompetensi' ? 'Kompetensi' : m.typeById.get(a.assessment_type_id)?.name) },
              { key: 'n', label: 'Terisi', className: 'num', render: (a) => `${a.details?.[0]?.count ?? 0}/${data.members.length}` },
              { key: 's', label: 'Status', render: (a) => <StatusBadge status={a.status} /> },
            ]}
          />
        )}
      </div>
      {open && <AssessmentDetail assessmentId={open} onClose={() => setOpen(null)} onChanged={reload} />}
    </>
  )
}
