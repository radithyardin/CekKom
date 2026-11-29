import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, Trash2, Copy } from 'lucide-react'
import { supabase, fetchAll } from '../../lib/supabase'
import { useMaster } from '../../context/MasterContext'
import { Avatar, ConfirmModal, DataTable, DeptTag, ErrorBox, Field, FormModal, Loading, useAsync, useToast } from '../../components/ui'

export default function Penugasan() {
  const toast = useToast()
  const { master: m } = useMaster()
  const [params, setParams] = useSearchParams()
  const [semId, setSemId] = useState(m.activeSemester?.id)
  const [add, setAdd] = useState(false)
  const [copy, setCopy] = useState(false)
  const [hapus, setHapus] = useState(null)
  const guru = params.get('guru') ?? ''
  const mapel = params.get('mapel') ?? ''
  const kelas = params.get('kelas') ?? ''
  const setP = (k, v) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }) }

  const { data, loading, error, reload } = useAsync(
    () => fetchAll(() => supabase.from('teacher_assignments').select('*').eq('semester_id', semId).order('id')), [semId])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const sem = m.semById.get(semId)
  const kelasSem = m.classes.filter((c) => c.academic_year_id === sem?.academic_year_id)
  const rows = data
    .filter((a) => (!guru || a.teacher_id === guru) && (!mapel || a.subject_id === mapel) && (!kelas || a.class_id === kelas))
    .map((a) => ({ ...a, t: m.teacherById.get(a.teacher_id), s: m.subjectById.get(a.subject_id), c: m.classById.get(a.class_id) }))

  const doHapus = async () => {
    const { error } = await supabase.from('teacher_assignments').delete().eq('id', hapus.id)
    if (error) throw error
    toast('Penugasan dihapus')
    reload()
  }
  const doCopy = async (v) => {
    const src = await fetchAll(() => supabase.from('teacher_assignments').select('teacher_id, subject_id, class_id').eq('semester_id', v.from).order('id'))
    const yearClasses = new Set(kelasSem.map((c) => c.id))
    const rowsIns = src.filter((a) => yearClasses.has(a.class_id) && m.subjectById.get(a.subject_id)?.terms.includes(sem.term))
      .map((a) => ({ ...a, semester_id: semId }))
    if (!rowsIns.length) throw new Error('Tidak ada penugasan yang cocok untuk disalin (kelas harus berada di tahun ajaran yang sama).')
    const { error } = await supabase.from('teacher_assignments').upsert(rowsIns, { onConflict: 'teacher_id,subject_id,class_id,semester_id', ignoreDuplicates: true })
    if (error) throw error
    toast(`${rowsIns.length} penugasan disalin`)
    reload()
  }

  return (
    <div className="card">
      <div className="card-head" style={{ flexWrap: 'wrap' }}>
        <div className="row wrap">
          <select className="select select-sm" style={{ width: 'auto' }} value={semId} onChange={(e) => setSemId(e.target.value)} aria-label="Semester">
            {m.semesters.map((s) => <option key={s.id} value={s.id}>{s.label}{s.is_active ? ' (aktif)' : ''}</option>)}
          </select>
          <span className="small muted">{rows.length} penugasan</span>
        </div>
        <div className="row">
          <button className="btn btn-ghost btn-sm" onClick={() => setCopy(true)}><Copy size={15} /> Salin dari semester lain</button>
          <button className="btn btn-primary" onClick={() => setAdd(true)}><Plus size={16} /> Tambah penugasan</button>
        </div>
      </div>
      <p className="small muted" style={{ marginBottom: 12 }}>Guru hanya dapat melihat dan menilai kelas & mata pelajaran yang ditugaskan di sini (dijaga di database).</p>
      <DataTable
        rows={rows}
        search={(a) => `${a.t?.full_name} ${a.s?.name} ${a.c?.name}`}
        searchPlaceholder="Cari guru, mapel, kelas…"
        toolbar={<>
          <select className="select select-sm" value={guru} onChange={(e) => setP('guru', e.target.value)} aria-label="Guru">
            <option value="">Semua guru</option>{m.teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
          </select>
          <select className="select select-sm" value={mapel} onChange={(e) => setP('mapel', e.target.value)} aria-label="Mapel">
            <option value="">Semua mapel</option>{m.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select className="select select-sm" value={kelas} onChange={(e) => setP('kelas', e.target.value)} aria-label="Kelas">
            <option value="">Semua kelas</option>{kelasSem.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </>}
        columns={[
          { key: 't', label: 'Guru', sort: (a) => a.t?.full_name, render: (a) => <div className="cell-user"><Avatar name={a.t?.full_name} size="sm" />{a.t?.full_name}</div> },
          { key: 's', label: 'Mata pelajaran', sort: (a) => a.s?.name, render: (a) => a.s?.name },
          { key: 'c', label: 'Kelas', sort: (a) => a.c?.name, render: (a) => <div className="row">{a.c?.name}<DeptTag code={m.deptById.get(a.c?.department_id)?.code} /></div> },
          { key: 'act', label: '', render: (a) => <button className="btn btn-danger btn-icon" title="Hapus penugasan" onClick={() => setHapus(a)}><Trash2 size={14} /></button> },
        ]}
      />

      {add && <TambahModal sem={sem} kelasSem={kelasSem} existing={data} defaultTeacher={guru} defaultSubject={mapel}
        onClose={() => setAdd(false)} onSaved={(n) => { toast(`${n} penugasan ditambahkan`); reload() }} />}
      <FormModal open={copy} title={`Salin penugasan ke ${sem?.label}`} onClose={() => setCopy(false)} onSubmit={doCopy} submitLabel="Salin">
        <Field label="Salin dari semester">
          <select className="select" name="from">{m.semesters.filter((s) => s.id !== semId).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
        </Field>
        <p className="small muted">Hanya penugasan untuk kelas di tahun ajaran yang sama & mapel yang berlaku di semester tujuan. Penugasan yang sudah ada dilewati.</p>
      </FormModal>
      <ConfirmModal open={!!hapus} onClose={() => setHapus(null)} onConfirm={doHapus} title="Hapus penugasan?"
        message={`${hapus?.t?.full_name} tidak lagi dapat mengakses ${hapus?.s?.name} di ${hapus?.c?.name}. Nilai yang sudah ada tetap tersimpan dan terlihat oleh admin.`} />
    </div>
  )
}

function TambahModal({ sem, kelasSem, existing, defaultTeacher, defaultSubject, onClose, onSaved }) {
  const { master: m } = useMaster()
  const [subject, setSubject] = useState(defaultSubject || m.subjects[0]?.id)
  const [teacher, setTeacher] = useState(defaultTeacher || m.teachers[0]?.id)
  const subj = m.subjectById.get(subject)
  const cocok = kelasSem.filter((c) => m.subjectDepts.get(subject)?.has(c.department_id) && subj?.grades.includes(c.grade))
  const sudah = new Set(existing.filter((a) => a.teacher_id === teacher && a.subject_id === subject).map((a) => a.class_id))

  const simpan = async (v) => {
    const ids = [].concat(v.classes ?? [])
    if (!ids.length) throw new Error('Pilih minimal satu kelas.')
    const { error } = await supabase.from('teacher_assignments').insert(ids.map((c) => ({ teacher_id: teacher, subject_id: subject, class_id: c, semester_id: sem.id })))
    if (error) throw error
    onSaved(ids.length)
  }

  return (
    <FormModal open title={`Tambah penugasan — ${sem?.label}`} onClose={onClose} onSubmit={simpan} size="lg">
      <div className="form-grid">
        <Field label="Guru">
          <select className="select" value={teacher} onChange={(e) => setTeacher(e.target.value)}>{m.teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}</select>
        </Field>
        <Field label="Mata pelajaran">
          <select className="select" value={subject} onChange={(e) => setSubject(e.target.value)}>{m.subjects.filter((s) => s.is_active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        </Field>
      </div>
      {subj && !subj.terms.includes(sem.term) && <div className="alert alert-error">Mapel ini tidak diatur untuk semester {sem.term}.</div>}
      <Field label={`Kelas yang diajar (${cocok.length} kelas mengikuti mapel ini)`}>
        <div className="check-group cols">
          {cocok.map((c) => (
            <label key={c.id} className="check">
              <input type="checkbox" name="classes" value={c.id} disabled={sudah.has(c.id)} /> {c.name}{sudah.has(c.id) && <span className="small muted"> (sudah)</span>}
            </label>
          ))}
          {cocok.length === 0 && <span className="small muted">Tidak ada kelas yang mengikuti mapel ini pada tahun ajaran tersebut.</span>}
        </div>
      </Field>
    </FormModal>
  )
}
