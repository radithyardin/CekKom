import { useState } from 'react'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { supabase, fetchAll } from '../../lib/supabase'
import { useMaster } from '../../context/MasterContext'
import { ConfirmModal, DataTable, DeptTag, ErrorBox, Field, FormModal, Loading, StatusBadge, useAsync, useToast } from '../../components/ui'
import { groupBy } from '../../lib/utils'

export default function Program() {
  const toast = useToast()
  const { master: m } = useMaster()
  const [form, setForm] = useState(null)
  const [hapus, setHapus] = useState(null)
  const { data, loading, error, reload } = useAsync(
    () => fetchAll(() => supabase.from('students').select('profile_id, department_id').eq('status', 'aktif').order('profile_id')), [])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const byDept = groupBy(data, (s) => s.department_id)
  const rows = m.departments.map((d) => ({
    ...d,
    siswa: byDept.get(d.id)?.length ?? 0,
    kelas: m.classes.filter((c) => c.department_id === d.id && c.academic_year_id === m.activeYear?.id).length,
    mapel: m.subjects.filter((s) => m.subjectDepts.get(s.id)?.has(d.id) && m.catById.get(s.category_id)?.group_type === 'kejuruan').length,
    kompetensi: m.competencies.filter((c) => c.department_id === d.id && !c.is_archived).length,
  }))

  const simpan = async (f) => {
    const row = { code: f.code.trim().toUpperCase(), name: f.name.trim(), description: f.description || null, is_active: f.is_active === 'on' }
    const res = form.id ? await supabase.from('departments').update(row).eq('id', form.id) : await supabase.from('departments').insert(row)
    if (res.error) throw new Error(res.error.code === '23505' ? 'Kode program sudah dipakai.' : res.error.message)
    toast('Program keahlian disimpan')
    await m.reload()
  }
  const doHapus = async () => {
    const { error } = await supabase.from('departments').delete().eq('id', hapus.id)
    if (error) throw new Error(error.code === '23503' ? 'Program masih dipakai kelas. Nonaktifkan saja.' : error.message)
    toast('Program dihapus')
    await m.reload()
  }

  return (
    <div className="card">
      <div className="card-head">
        <div><div className="card-title">Program keahlian</div><div className="card-sub">Jumlah kelas mengikuti tahun ajaran aktif</div></div>
        <button className="btn btn-primary" onClick={() => setForm({ is_active: true })}><Plus size={16} /> Tambah program</button>
      </div>
      <DataTable rows={rows} columns={[
        { key: 'code', label: 'Kode', render: (d) => <DeptTag code={d.code} /> },
        { key: 'name', label: 'Nama program', render: (d) => <div><b style={{ fontWeight: 500 }}>{d.name}</b><div className="small muted">{d.description}</div></div> },
        { key: 'siswa', label: 'Siswa aktif', className: 'num', render: (d) => d.siswa },
        { key: 'kelas', label: 'Kelas', className: 'num', render: (d) => d.kelas },
        { key: 'mapel', label: 'Mapel kejuruan', className: 'num', render: (d) => d.mapel },
        { key: 'komp', label: 'Kompetensi khusus', className: 'num', render: (d) => d.kompetensi },
        { key: 'st', label: 'Status', render: (d) => <StatusBadge status={d.is_active ? 'aktif' : 'nonaktif'} /> },
        { key: 'act', label: '', render: (d) => (
          <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
            <button className="btn btn-ghost btn-icon" title="Ubah" onClick={() => setForm(d)}><Pencil size={14} /></button>
            <button className="btn btn-danger btn-icon" title="Hapus" onClick={() => setHapus(d)}><Trash2 size={14} /></button>
          </div>
        ) },
      ]} />

      <FormModal open={!!form} title={form?.id ? 'Ubah program keahlian' : 'Tambah program keahlian'} onClose={() => setForm(null)} onSubmit={simpan}>
        {form && (
          <div className="form-grid">
            <Field label="Kode"><input className="input" name="code" defaultValue={form.code} required maxLength={10} placeholder="RPL" /></Field>
            <Field label="Status"><label className="check"><input type="checkbox" name="is_active" defaultChecked={form.is_active} /> Aktif</label></Field>
            <Field label="Nama program" full><input className="input" name="name" defaultValue={form.name} required /></Field>
            <Field label="Deskripsi" full><textarea className="textarea" name="description" defaultValue={form.description ?? ''} /></Field>
          </div>
        )}
      </FormModal>
      <ConfirmModal open={!!hapus} onClose={() => setHapus(null)} onConfirm={doHapus} title="Hapus program keahlian?"
        message={`Program ${hapus?.code} hanya bisa dihapus jika tidak ada kelas yang memakainya.`} />
    </div>
  )
}
