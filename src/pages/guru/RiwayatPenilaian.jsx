import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { supabase, fetchAll, fetchAssessments, q } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useMaster } from '../../context/MasterContext'
import AssessmentDetail from '../../components/AssessmentDetail'
import { ConfirmModal, DataTable, ErrorBox, Loading, StatusBadge, Tabs, useAsync, useToast } from '../../components/ui'
import { fmt, fmtTanggal, fmtWaktu, groupBy } from '../../lib/utils'

export default function RiwayatPenilaian() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { master: m } = useMaster()
  const [tab, setTab] = useState('penilaian')
  const open = params.get('buka')
  const setOpen = (id) => { const p = new URLSearchParams(params); if (id) p.set('buka', id); else p.delete('buka'); setParams(p, { replace: true }) }

  return (
    <div className="card">
      <div className="card-head" style={{ flexWrap: 'wrap' }}>
        <Tabs value={tab} onChange={setTab} items={[['penilaian', 'Penilaian saya'], ['koreksi', 'Pengajuan koreksi'], ['perubahan', 'Riwayat perubahan']]} />
        <div className="row">
          <button className="btn btn-ghost btn-sm" onClick={() => navigate('/penilaian-kompetensi')}><Plus size={14} /> Penilaian kompetensi</button>
          <button className="btn btn-primary btn-sm" onClick={() => navigate('/input-nilai')}><Plus size={14} /> Input nilai</button>
        </div>
      </div>
      {tab === 'penilaian' && <Daftar status={params.get('status') ?? ''} onOpen={setOpen} />}
      {tab === 'koreksi' && <Koreksi />}
      {tab === 'perubahan' && <Perubahan semId={m.activeSemester?.id} />}
      {open && <AssessmentDetail assessmentId={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function Daftar({ status: st0, onOpen }) {
  const toast = useToast()
  const { profile: me } = useAuth()
  const { master: m } = useMaster()
  const [f, setF] = useState({ sem: m.activeSemester?.id, kelas: '', mapel: '', status: st0, kind: '' })
  const [pub, setPub] = useState(null)
  const { data, loading, error, reload } = useAsync(async () => {
    const [list, members] = await Promise.all([
      fetchAssessments({ semesterId: f.sem }),
      fetchAll(() => supabase.from('class_members').select('class_id').order('id')),
    ])
    return { list, members: groupBy(members, (x) => x.class_id) }
  }, [f.sem])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  const rows = data.list.filter((a) => (!f.kelas || a.class_id === f.kelas) && (!f.mapel || a.subject_id === f.mapel) && (!f.status || a.status === f.status) && (!f.kind || a.kind === f.kind))
  const classes = [...new Set(data.list.map((a) => a.class_id))].map((id) => m.classById.get(id)).filter(Boolean)
  const subjects = [...new Set(data.list.map((a) => a.subject_id))].map((id) => m.subjectById.get(id)).filter(Boolean)

  const doPublish = async () => {
    const { error } = await supabase.from('assessments').update({ status: 'published' }).eq('id', pub.id)
    if (error) throw error
    toast('Nilai dipublikasikan')
    reload()
  }

  return (
    <>
      <DataTable
        rows={rows}
        search={(a) => `${a.title} ${m.subjectById.get(a.subject_id)?.name} ${m.classById.get(a.class_id)?.name}`}
        searchPlaceholder="Cari penilaian…"
        onRowClick={(a) => onOpen(a.id)}
        toolbar={<>
          <select className="select select-sm" value={f.sem} onChange={(e) => setF({ ...f, sem: e.target.value })} aria-label="Semester">{m.semesters.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
          <select className="select select-sm" value={f.kelas} onChange={(e) => setF({ ...f, kelas: e.target.value })} aria-label="Kelas"><option value="">Semua kelas</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select className="select select-sm" value={f.mapel} onChange={(e) => setF({ ...f, mapel: e.target.value })} aria-label="Mapel"><option value="">Semua mapel</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          <select className="select select-sm" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} aria-label="Jenis"><option value="">Akademik & kompetensi</option><option value="akademik">Akademik</option><option value="kompetensi">Kompetensi</option></select>
          <select className="select select-sm" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} aria-label="Status"><option value="">Semua status</option><option value="draft">Draft</option><option value="published">Dipublikasikan</option></select>
        </>}
        columns={[
          { key: 'd', label: 'Tanggal', className: 'small', sort: (a) => a.assessed_on, render: (a) => fmtTanggal(a.assessed_on) },
          { key: 't', label: 'Penilaian', sort: (a) => a.title, render: (a) => <div><b style={{ fontWeight: 500 }}>{a.title}</b><div className="small muted">{a.kind === 'kompetensi' ? `Kompetensi ${m.compById.get(a.competency_id)?.code ?? ''}` : m.typeById.get(a.assessment_type_id)?.name}</div></div> },
          { key: 's', label: 'Mapel', className: 'small', render: (a) => m.subjectById.get(a.subject_id)?.name },
          { key: 'c', label: 'Kelas', sort: (a) => m.classById.get(a.class_id)?.name, render: (a) => m.classById.get(a.class_id)?.name },
          { key: 'n', label: 'Terisi', className: 'num', render: (a) => {
            const n = a.details?.[0]?.count ?? 0
            const t = data.members.get(a.class_id)?.length ?? 0
            return <span style={{ color: n < t ? 'var(--bad)' : undefined, fontWeight: 600 }}>{n}/{t}</span>
          } },
          { key: 'st', label: 'Status', sort: (a) => a.status, render: (a) => <StatusBadge status={a.status} /> },
          { key: 'act', label: '', render: (a) => a.status === 'draft' && a.teacher_id === me.id && (
            <div className="row" style={{ gap: 4 }} onClick={(e) => e.stopPropagation()}>
              <a className="btn btn-ghost btn-sm" href={`/${a.kind === 'kompetensi' ? 'penilaian-kompetensi' : 'input-nilai'}?id=${a.id}`}>Edit</a>
              <button className="btn btn-primary btn-sm" onClick={() => setPub(a)}>Publikasikan</button>
            </div>
          ) },
        ]}
      />
      <ConfirmModal open={!!pub} onClose={() => setPub(null)} onConfirm={doPublish} danger={false} confirmLabel="Publikasikan"
        title="Publikasikan nilai?" message={`${pub?.title} akan terlihat oleh siswa dan mereka menerima notifikasi.`} />
    </>
  )
}

function Koreksi() {
  const toast = useToast()
  const { master: m } = useMaster()
  const [batal, setBatal] = useState(null)
  const { data, loading, error, reload } = useAsync(() => q(supabase.from('assessment_corrections')
    .select('*, detail:assessment_details(student:students(profile:profiles(full_name)), assessment:assessments(title, subject_id, class_id))')
    .order('created_at', { ascending: false })), [])
  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  const doBatal = async () => {
    const { error } = await supabase.from('assessment_corrections').delete().eq('id', batal.id)
    if (error) throw error
    toast('Pengajuan dibatalkan')
    reload()
  }
  return (
    <>
      <DataTable rows={data} columns={[
        { key: 'w', label: 'Diajukan', className: 'small', render: (c) => fmtWaktu(c.created_at) },
        { key: 's', label: 'Siswa', render: (c) => c.detail?.student?.profile?.full_name },
        { key: 'a', label: 'Penilaian', render: (c) => <div>{c.detail?.assessment?.title}<div className="small muted">{m.subjectById.get(c.detail?.assessment?.subject_id)?.name} · {m.classById.get(c.detail?.assessment?.class_id)?.name}</div></div> },
        { key: 'p', label: 'Perubahan', className: 'small', render: (c) => (c.new_indicator_scores ? `${Object.keys(c.new_indicator_scores).length} indikator` : c.new_score != null ? `${fmt(c.old_score)} → ${fmt(c.new_score)}` : 'Feedback') },
        { key: 'r', label: 'Alasan', className: 'small', render: (c) => c.reason },
        { key: 'st', label: 'Status', render: (c) => <div><StatusBadge status={c.status} />{c.review_note && <div className="small muted">{c.review_note}</div>}</div> },
        { key: 'act', label: '', render: (c) => c.status === 'diajukan' && <button className="btn btn-ghost btn-sm" onClick={() => setBatal(c)}>Batalkan</button> },
      ]} />
      <p className="small muted" style={{ marginTop: 8 }}>Ajukan koreksi dari detail penilaian yang sudah dipublikasikan (tab Penilaian saya → buka penilaian).</p>
      <ConfirmModal open={!!batal} onClose={() => setBatal(null)} onConfirm={doBatal} title="Batalkan pengajuan?" message="Pengajuan koreksi akan dihapus." />
    </>
  )
}

function Perubahan({ semId }) {
  const { master: m } = useMaster()
  const { data, loading, error, reload } = useAsync(() => q(supabase.from('grade_history')
    .select('*, changer:profiles(full_name), detail:assessment_details!inner(student:students(profile:profiles(full_name)), assessment:assessments!inner(title, subject_id, class_id, semester_id))')
    .eq('detail.assessment.semester_id', semId).neq('change_type', 'input')
    .order('created_at', { ascending: false }).limit(300)), [semId])
  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  return (
    <DataTable rows={data} search={(h) => `${h.detail.student?.profile?.full_name} ${h.detail.assessment.title}`} columns={[
      { key: 'w', label: 'Waktu', className: 'small', render: (h) => fmtWaktu(h.created_at) },
      { key: 's', label: 'Siswa', render: (h) => h.detail.student?.profile?.full_name },
      { key: 'a', label: 'Penilaian', render: (h) => <div>{h.detail.assessment.title}<div className="small muted">{m.classById.get(h.detail.assessment.class_id)?.name}</div></div> },
      { key: 't', label: 'Jenis', render: (h) => <span className={`badge ${h.change_type === 'koreksi' ? 'lv-cukup' : 'lv-none'}`}>{h.change_type}{h.indicator_id ? ` · ${m.indicatorById.get(h.indicator_id)?.code ?? ''}` : ''}</span> },
      { key: 'v', label: 'Lama → Baru', className: 'num', render: (h) => <span>{fmt(h.old_score)} → <b>{fmt(h.new_score)}</b></span> },
      { key: 'r', label: 'Alasan', className: 'small', render: (h) => h.reason ?? '–' },
      { key: 'b', label: 'Oleh', className: 'small', render: (h) => h.changer?.full_name ?? 'Sistem' },
    ]} />
  )
}
