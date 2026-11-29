import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Pencil, ClipboardList } from 'lucide-react'
import { supabase, fetchAll } from '../../lib/supabase'
import { useMaster } from '../../context/MasterContext'
import AccountModal from '../../components/AccountModal'
import { Avatar, DataTable, ErrorBox, ExportButtons, Field, FormModal, Loading, StatusBadge, useAsync, useToast } from '../../components/ui'
import { GENDER, groupBy } from '../../lib/utils'
import { exportExcel, exportPDF } from '../../lib/exporter'

export default function DataGuru() {
  const navigate = useNavigate()
  const toast = useToast()
  const { master: m } = useMaster()
  const [add, setAdd] = useState(false)
  const [edit, setEdit] = useState(null)
  const sem = m.activeSemester

  const { data, loading, error, reload } = useAsync(
    () => fetchAll(() => supabase.from('teacher_assignments').select('teacher_id, subject_id, class_id').eq('semester_id', sem?.id).order('id')), [sem?.id])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const byTeacher = groupBy(data, (a) => a.teacher_id)
  const homeroom = groupBy(m.classes.filter((c) => c.academic_year_id === m.activeYear?.id && c.homeroom_teacher_id), (c) => c.homeroom_teacher_id)
  const rows = m.teachers.map((t) => {
    const asg = byTeacher.get(t.id) ?? []
    return {
      ...t,
      subjects: [...new Set(asg.map((a) => a.subject_id))].map((id) => m.subjectById.get(id)?.name).filter(Boolean),
      classes: new Set(asg.map((a) => a.class_id)).size,
      wali: (homeroom.get(t.id) ?? []).map((c) => c.name),
    }
  })

  const simpan = async (f) => {
    const [{ error: e1 }, { error: e2 }] = await Promise.all([
      supabase.from('profiles').update({ full_name: f.full_name.trim(), phone: f.phone || null }).eq('id', edit.id),
      supabase.from('teachers').update({ nip: f.nip || null, gender: f.gender || null, specialization: f.specialization || null }).eq('profile_id', edit.id),
    ])
    if (e1 || e2) throw e1 ?? e2
    toast('Data guru diperbarui')
    await m.reload()
  }

  const cols = ['Nama', 'NIP', 'Login', 'Bidang', 'Mata pelajaran diampu', 'Jumlah kelas', 'Wali kelas']
  const toRows = () => rows.map((t) => [t.full_name, t.nip ?? '', t.nip ?? '', t.specialization ?? '', t.subjects.join(', '), t.classes, t.wali.join(', ')])

  return (
    <div className="card">
      <div className="card-head" style={{ flexWrap: 'wrap' }}>
        <div><div className="card-title">Daftar guru</div><div className="card-sub">Penugasan mengikuti semester aktif: {sem?.label}</div></div>
        <div className="row">
          <ExportButtons
            onExcel={() => exportExcel('data-guru', [{ name: 'Guru', columns: cols, rows: toRows() }])}
            onPdf={() => exportPDF('data-guru', { title: 'Data Guru', meta: [`Semester ${sem?.label}`], columns: cols, rows: toRows() })} />
          <button className="btn btn-primary" onClick={() => setAdd(true)}><Plus size={16} /> Tambah guru</button>
        </div>
      </div>
      <DataTable
        rows={rows}
        search={(t) => `${t.full_name} ${t.nip ?? ''} ${t.subjects.join(' ')}`}
        searchPlaceholder="Cari nama, NIP, mapel…"
        columns={[
          { key: 'name', label: 'Guru', sort: (t) => t.full_name, render: (t) => (
            <div className="cell-user"><Avatar name={t.full_name} size="sm" /><div>{t.full_name}<small>Login: NIP {t.nip ?? '–'}</small></div></div>
          ) },
          { key: 'nip', label: 'NIP', className: 'small', render: (t) => t.nip ?? '–' },
          { key: 'subjects', label: 'Mata pelajaran diampu', render: (t) => t.subjects.length ? <span className="small">{t.subjects.join(', ')}</span> : <span className="small muted">Belum ada penugasan</span> },
          { key: 'classes', label: 'Kelas', className: 'num', sort: (t) => t.classes, render: (t) => t.classes },
          { key: 'wali', label: 'Wali kelas', className: 'small', render: (t) => t.wali.join(', ') || '–' },
          { key: 'status', label: 'Status', render: (t) => <StatusBadge status={t.profile?.is_active ? 'aktif' : 'nonaktif'} /> },
          { key: 'act', label: '', render: (t) => (
            <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost btn-icon" title="Ubah data guru" onClick={() => setEdit(t)}><Pencil size={14} /></button>
              <button className="btn btn-ghost btn-icon" title="Kelola penugasan" onClick={() => navigate(`/penugasan?guru=${t.id}`)}><ClipboardList size={14} /></button>
            </div>
          ) },
        ]}
      />

      <AccountModal open={add} onClose={() => setAdd(false)} defaultRole="guru" lockRole
        onCreated={async (a) => { toast(`Akun guru dibuat — login dengan NIP ${a.teacher?.nip}`); await m.reload(); reload() }} />

      <FormModal open={!!edit} title="Ubah data guru" onClose={() => setEdit(null)} onSubmit={simpan}>
        {edit && (
          <div className="form-grid">
            <Field label="Nama lengkap" full><input className="input" name="full_name" defaultValue={edit.full_name} required /></Field>
            <Field label="NIP / ID pegawai"><input className="input" name="nip" defaultValue={edit.nip ?? ''} /></Field>
            <Field label="Jenis kelamin">
              <select className="select" name="gender" defaultValue={edit.gender ?? ''}><option value="">–</option>{Object.entries(GENDER).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </Field>
            <Field label="Bidang / spesialisasi"><input className="input" name="specialization" defaultValue={edit.specialization ?? ''} /></Field>
            <Field label="No. telepon"><input className="input" name="phone" defaultValue={edit.profile?.phone ?? ''} /></Field>
          </div>
        )}
      </FormModal>
    </div>
  )
}
