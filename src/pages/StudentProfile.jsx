import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Plus, Printer, Trash2 } from 'lucide-react'
import { supabase, q } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useMaster } from '../context/MasterContext'
import { Avatar, ConfirmModal, DeptTag, Empty, ErrorBox, Field, FormModal, Loading, StatCard, StatusBadge, Tabs, useAsync, useToast } from '../components/ui'
import { GroupBars } from '../components/Charts'
import { CompetencyList, SubjectScores, competencySummary, loadStudentData, semesterComparison } from '../components/StudentViews'
import { Gauge, Target, BookOpen, AlertTriangle } from 'lucide-react'
import { NOTE_TYPE, fmt, fmtTanggal, GENDER } from '../lib/utils'

export default function StudentProfile() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { profile: me } = useAuth()
  const { master: m } = useMaster()
  const [tab, setTab] = useState('nilai')
  const [semId, setSemId] = useState(m.activeSemester?.id)
  const [note, setNote] = useState(false)
  const [hapusNote, setHapusNote] = useState(null)

  const { data, loading, error, reload } = useAsync(async () => {
    const [st, d] = await Promise.all([
      q(supabase.from('students').select('*, profile:profiles(full_name, email, phone, address)').eq('profile_id', id).maybeSingle()),
      loadStudentData(id),
    ])
    if (!st) throw new Error('Siswa tidak ditemukan atau Anda tidak memiliki akses.')
    return { st, ...d }
  }, [id])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const { st } = data
  const cls = m.classById.get(st.current_class_id)
  const dept = m.deptById.get(st.department_id)
  const sems = semesterComparison(data.details, m)
  const cur = sems.find((s) => s.semId === semId)
  const comp = competencySummary(m, st, cls?.grade, data.progress)

  const addNote = async (v) => {
    const { error } = await supabase.from('student_notes').insert({ student_id: id, teacher_id: me.id, subject_id: v.subject_id || null, note_type: v.note_type, content: v.content.trim() })
    if (error) throw error
    toast('Catatan disimpan & siswa diberi notifikasi')
    reload()
  }
  const doHapusNote = async () => {
    const { error } = await supabase.from('student_notes').delete().eq('id', hapusNote.id)
    if (error) throw error
    toast('Catatan dihapus')
    reload()
  }

  return (
    <>
      <div className="card">
        <div className="profile-head">
          <Avatar name={st.profile?.full_name} size="lg" />
          <div style={{ flex: 1, minWidth: 220 }}>
            <h2>{st.profile?.full_name}</h2>
            <div className="meta">
              <span>NIS {st.nis ?? '–'}</span>·<span>NISN {st.nisn ?? '–'}</span>·<span>{cls?.name ?? 'Belum ada kelas'}</span>
              {dept && <DeptTag code={dept.code} />}·<span>Masuk {st.entry_year ?? '–'}</span>·<StatusBadge status={st.status} />
            </div>
            <div className="meta">{st.profile?.email} · {GENDER[st.gender] ?? '–'} · Wali kelas: {m.teacherById.get(cls?.homeroom_teacher_id)?.full_name ?? '–'}</div>
          </div>
          <div className="row no-print">
            <button className="btn btn-ghost btn-sm" onClick={() => navigate(-1)}><ArrowLeft size={15} /> Kembali</button>
            <button className="btn btn-ghost btn-sm" onClick={() => window.print()}><Printer size={15} /> Cetak</button>
          </div>
        </div>
        {me.role === 'guru' && <p className="small muted" style={{ marginTop: 10 }}>Anda hanya melihat nilai pada mata pelajaran yang Anda ampu.</p>}
      </div>

      <div className="grid grid-4">
        <StatCard icon={Gauge} tone="violet" label="Rata-rata semester" value={fmt(cur?.rata)} hint={m.semById.get(semId)?.label} />
        <StatCard icon={BookOpen} tone="teal" label="Mapel tuntas" value={cur ? cur.finals.filter((f) => f.final >= f.kkm).length : 0} unit={`/${cur?.finals.length ?? 0}`} />
        <StatCard icon={Target} tone="pink" label="Progress kompetensi" value={fmt(comp.persen, 0)} unit="%" hint={`${comp.tercapai}/${comp.targets.length} tercapai`} />
        <StatCard icon={AlertTriangle} tone="amber" label="Kompetensi belum tercapai" value={comp.belum} hint={`${comp.targets.length - comp.dinilai} belum dinilai`} />
      </div>

      <div className="card">
        <div className="card-head" style={{ flexWrap: 'wrap' }}>
          <Tabs value={tab} onChange={setTab} items={[['nilai', 'Nilai'], ['kompetensi', 'Kompetensi'], ['perkembangan', 'Perkembangan'], ['catatan', `Catatan guru (${data.notes.length})`], ['kelas', 'Riwayat kelas']]} />
          {tab === 'nilai' && (
            <select className="select select-sm" style={{ width: 'auto' }} value={semId} onChange={(e) => setSemId(e.target.value)} aria-label="Semester">
              {m.semesters.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          )}
          {tab === 'catatan' && me.role === 'guru' && <button className="btn btn-primary btn-sm" onClick={() => setNote(true)}><Plus size={14} /> Tambah catatan</button>}
        </div>

        {tab === 'nilai' && <SubjectScores details={data.details} semId={semId} showDraft={me.role !== 'siswa'} />}
        {tab === 'kompetensi' && <CompetencyList student={st} grade={cls?.grade} progress={data.progress} compDetails={data.comp} />}
        {tab === 'perkembangan' && (sems.length ? (
          <>
            <GroupBars data={sems} xKey="label" bars={[{ key: 'rata', name: 'Rata-rata nilai akhir' }, { key: 'tuntas', name: '% Mapel tuntas' }]} />
            <p className="small muted">Riwayat nilai tetap tersimpan walaupun siswa naik/pindah kelas.</p>
          </>
        ) : <Empty />)}
        {tab === 'catatan' && (data.notes.length === 0 ? <Empty title="Belum ada catatan" /> : (
          <div className="stack" style={{ gap: 10 }}>
            {data.notes.map((n) => (
              <div key={n.id} className="feedback">
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <span className="badge lv-cakap no-dot">{NOTE_TYPE[n.note_type]}{n.subject_id ? ` · ${m.subjectById.get(n.subject_id)?.name}` : ''}</span>
                  {n.teacher_id === me.id && <button className="btn btn-ghost btn-icon" onClick={() => setHapusNote(n)} aria-label="Hapus catatan"><Trash2 size={13} /></button>}
                </div>
                <span>{n.content}</span>
                <small>{n.teacher?.full_name} · {fmtTanggal(n.created_at)}</small>
              </div>
            ))}
          </div>
        ))}
        {tab === 'kelas' && (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Kelas</th><th>Tahun ajaran</th><th>Bergabung</th><th>Keluar</th><th>Status</th><th>Catatan</th></tr></thead>
              <tbody>
                {data.members.map((x) => {
                  const c = m.classById.get(x.class_id)
                  return (
                    <tr key={x.id}>
                      <td className="strong">{c?.name}</td><td>{m.yearById.get(c?.academic_year_id)?.name}</td>
                      <td className="small">{fmtTanggal(x.joined_at)}</td><td className="small">{x.left_at ? fmtTanggal(x.left_at) : '–'}</td>
                      <td><StatusBadge status={x.is_active ? 'aktif' : 'nonaktif'} /></td><td className="small muted">{x.note ?? '–'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <FormModal open={note} title="Catatan evaluasi untuk siswa" onClose={() => setNote(false)} onSubmit={addNote}>
        <div className="form-grid">
          <Field label="Jenis">
            <select className="select" name="note_type">{Object.entries(NOTE_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </Field>
          <Field label="Mata pelajaran (opsional)">
            <select className="select" name="subject_id"><option value="">Umum</option>{m.subjectsForClass(cls).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          </Field>
          <Field label="Isi catatan" full><textarea className="textarea" name="content" required placeholder="Kekuatan, hal yang perlu ditingkatkan, dan langkah yang disarankan…" /></Field>
        </div>
        <p className="small muted">Catatan dapat dilihat oleh siswa di menu Feedback Guru.</p>
      </FormModal>
      <ConfirmModal open={!!hapusNote} onClose={() => setHapusNote(null)} onConfirm={doHapusNote} title="Hapus catatan?" message="Catatan akan dihapus permanen." />
    </>
  )
}
