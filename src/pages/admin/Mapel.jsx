import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Pencil, Trash2, ClipboardList } from 'lucide-react'
import { supabase, fetchAll } from '../../lib/supabase'
import { useMaster } from '../../context/MasterContext'
import { CheckGroup, ConfirmModal, DataTable, DeptTag, ErrorBox, Field, FormModal, Loading, StatusBadge, Tabs, useAsync, useToast } from '../../components/ui'
import { GRADES, TERM_LABEL, groupBy } from '../../lib/utils'

const GROUP_LABEL = { umum: 'Umum', kejuruan: 'Kejuruan', lainnya: 'Lainnya' }

export default function Mapel() {
  const navigate = useNavigate()
  const toast = useToast()
  const { master: m } = useMaster()
  const [tab, setTab] = useState('mapel')
  const [f, setF] = useState({ cat: '', dept: '' })
  const [form, setForm] = useState(null)
  const [catForm, setCatForm] = useState(null)
  const [hapus, setHapus] = useState(null)

  const { data, loading, error, reload } = useAsync(
    () => fetchAll(() => supabase.from('teacher_assignments').select('teacher_id, subject_id').eq('semester_id', m.activeSemester?.id).order('id')), [m.activeSemester?.id])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const pengampu = groupBy(data, (a) => a.subject_id)
  const rows = m.subjects.filter((s) => (!f.cat || s.category_id === f.cat) && (!f.dept || m.subjectDepts.get(s.id)?.has(f.dept)))

  const simpan = async (v) => {
    const arr = (x) => [].concat(x ?? [])
    const grades = arr(v.grades)
    const terms = arr(v.terms)
    const depts = arr(v.departments)
    if (!grades.length || !terms.length) throw new Error('Pilih minimal satu tingkat dan satu semester.')
    if (!depts.length) throw new Error('Hubungkan minimal satu program keahlian.')
    const row = {
      code: v.code.trim().toUpperCase(), name: v.name.trim(), category_id: v.category_id, kkm: Number(v.kkm),
      description: v.description || null, grades, terms, is_active: v.is_active === 'on',
    }
    let id = form.id
    if (id) {
      const { error } = await supabase.from('subjects').update(row).eq('id', id)
      if (error) throw error
    } else {
      const { data: d, error } = await supabase.from('subjects').insert(row).select('id').single()
      if (error) throw new Error(error.code === '23505' ? 'Kode mapel sudah dipakai.' : error.message)
      id = d.id
    }
    const { error: e1 } = await supabase.from('subject_departments').delete().eq('subject_id', id)
    if (e1) throw e1
    const { error: e2 } = await supabase.from('subject_departments').insert(depts.map((d) => ({ subject_id: id, department_id: d })))
    if (e2) throw e2
    toast('Mata pelajaran disimpan')
    await m.reload()
  }
  const simpanCat = async (v) => {
    const row = { name: v.name.trim(), group_type: v.group_type, description: v.description || null, sort_order: Number(v.sort_order) || 0 }
    const res = catForm.id ? await supabase.from('subject_categories').update(row).eq('id', catForm.id) : await supabase.from('subject_categories').insert(row)
    if (res.error) throw res.error
    toast('Kategori disimpan')
    await m.reload()
  }
  const doHapus = async () => {
    const table = hapus.type === 'cat' ? 'subject_categories' : 'subjects'
    const { error } = await supabase.from(table).delete().eq('id', hapus.item.id)
    if (error) throw new Error(error.code === '23503' ? 'Data masih dipakai (penilaian/mapel). Nonaktifkan saja agar riwayat tetap utuh.' : error.message)
    toast('Data dihapus')
    await m.reload()
  }

  return (
    <>
      <div className="row wrap" style={{ justifyContent: 'space-between' }}>
        <Tabs value={tab} onChange={setTab} items={[['mapel', `Mata pelajaran (${m.subjects.length})`], ['kategori', `Kategori (${m.categories.length})`]]} />
        {tab === 'mapel'
          ? <button className="btn btn-primary" onClick={() => setForm({ grades: GRADES, terms: ['ganjil', 'genap'], kkm: 75, is_active: true })}><Plus size={16} /> Tambah mapel</button>
          : <button className="btn btn-primary" onClick={() => setCatForm({ group_type: 'umum' })}><Plus size={16} /> Tambah kategori</button>}
      </div>

      {tab === 'mapel' ? (
        <div className="card">
          <DataTable
            rows={rows}
            search={(s) => `${s.code} ${s.name}`}
            searchPlaceholder="Cari kode atau nama mapel…"
            toolbar={<>
              <select className="select select-sm" value={f.cat} onChange={(e) => setF({ ...f, cat: e.target.value })} aria-label="Kategori">
                <option value="">Semua kategori</option>{m.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select className="select select-sm" value={f.dept} onChange={(e) => setF({ ...f, dept: e.target.value })} aria-label="Program">
                <option value="">Semua program</option>{m.departments.map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}
              </select>
            </>}
            columns={[
              { key: 'code', label: 'Kode', sort: (s) => s.code, render: (s) => <span className="code">{s.code}</span> },
              { key: 'name', label: 'Mata pelajaran', sort: (s) => s.name, render: (s) => <b style={{ fontWeight: 500 }}>{s.name}</b> },
              { key: 'cat', label: 'Kategori', render: (s) => <span className="small">{m.catById.get(s.category_id)?.name}</span> },
              { key: 'dept', label: 'Program', render: (s) => {
                const ds = [...(m.subjectDepts.get(s.id) ?? [])]
                return ds.length === m.departments.length ? <span className="small">Semua program</span> : <div className="row wrap" style={{ gap: 4 }}>{ds.map((d) => <DeptTag key={d} code={m.deptById.get(d)?.code} />)}</div>
              } },
              { key: 'grade', label: 'Tingkat / Smt', className: 'small', render: (s) => `${s.grades.join(', ')} · ${s.terms.map((t) => TERM_LABEL[t]).join(', ')}` },
              { key: 'kkm', label: 'KKM', className: 'num', sort: (s) => s.kkm, render: (s) => Number(s.kkm) },
              { key: 'guru', label: 'Pengampu (smt aktif)', className: 'small', render: (s) => [...new Set((pengampu.get(s.id) ?? []).map((a) => a.teacher_id))].map((t) => m.teacherById.get(t)?.full_name).join(', ') || <span className="muted">Belum ada</span> },
              { key: 'st', label: 'Status', render: (s) => <StatusBadge status={s.is_active ? 'aktif' : 'nonaktif'} /> },
              { key: 'act', label: '', render: (s) => (
                <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                  <button className="btn btn-ghost btn-icon" title="Ubah" onClick={() => setForm(s)}><Pencil size={14} /></button>
                  <button className="btn btn-ghost btn-icon" title="Atur guru pengampu" onClick={() => navigate(`/penugasan?mapel=${s.id}`)}><ClipboardList size={14} /></button>
                  <button className="btn btn-danger btn-icon" title="Hapus" onClick={() => setHapus({ type: 'mapel', item: s })}><Trash2 size={14} /></button>
                </div>
              ) },
            ]}
          />
        </div>
      ) : (
        <div className="card">
          <DataTable rows={m.categories} columns={[
            { key: 'name', label: 'Kategori', render: (c) => <div><b style={{ fontWeight: 500 }}>{c.name}</b><div className="small muted">{c.description}</div></div> },
            { key: 'group', label: 'Kelompok', render: (c) => GROUP_LABEL[c.group_type] },
            { key: 'n', label: 'Jumlah mapel', className: 'num', render: (c) => m.subjects.filter((s) => s.category_id === c.id).length },
            { key: 'act', label: '', render: (c) => (
              <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                <button className="btn btn-ghost btn-icon" title="Ubah" onClick={() => setCatForm(c)}><Pencil size={14} /></button>
                <button className="btn btn-danger btn-icon" title="Hapus" onClick={() => setHapus({ type: 'cat', item: c })}><Trash2 size={14} /></button>
              </div>
            ) },
          ]} />
        </div>
      )}

      <FormModal open={!!form} title={form?.id ? `Ubah ${form.name}` : 'Tambah mata pelajaran'} onClose={() => setForm(null)} onSubmit={simpan} size="lg">
        {form && (
          <div className="form-grid">
            <Field label="Kode"><input className="input" name="code" defaultValue={form.code} required placeholder="UMUM-MTK" /></Field>
            <Field label="Kategori">
              <select className="select" name="category_id" defaultValue={form.category_id ?? m.categories[0]?.id}>{m.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            </Field>
            <Field label="Nama mata pelajaran" full><input className="input" name="name" defaultValue={form.name} required /></Field>
            <Field label="KKM (standar ketuntasan nilai akhir)"><input className="input" name="kkm" type="number" min="0" max="100" step="0.5" defaultValue={form.kkm} required /></Field>
            <Field label="Status"><label className="check"><input type="checkbox" name="is_active" defaultChecked={form.is_active} /> Aktif</label></Field>
            <Field label="Tingkat kelas"><CheckGroup name="grades" options={GRADES.map((g) => [g, g])} defaultValues={form.grades} /></Field>
            <Field label="Semester"><CheckGroup name="terms" options={[['ganjil', 'Ganjil'], ['genap', 'Genap']]} defaultValues={form.terms} /></Field>
            <Field label="Program keahlian yang mengikuti" full hint="Mapel umum biasanya dicentang semua; mapel kejuruan hanya program terkait.">
              <CheckGroup name="departments" options={m.departments.map((d) => [d.id, `${d.code} — ${d.name}`])} defaultValues={form.id ? [...(m.subjectDepts.get(form.id) ?? [])] : []} />
            </Field>
            <Field label="Deskripsi" full><textarea className="textarea" name="description" defaultValue={form.description ?? ''} /></Field>
            <p className="small muted full">Bobot per jenis penilaian diatur di menu <b>Jenis Penilaian</b>; guru pengampu diatur di <b>Penugasan Guru</b>.</p>
          </div>
        )}
      </FormModal>
      <FormModal open={!!catForm} title={catForm?.id ? 'Ubah kategori' : 'Tambah kategori'} onClose={() => setCatForm(null)} onSubmit={simpanCat}>
        {catForm && (
          <div className="form-grid">
            <Field label="Nama kategori" full><input className="input" name="name" defaultValue={catForm.name} required /></Field>
            <Field label="Kelompok">
              <select className="select" name="group_type" defaultValue={catForm.group_type}>{Object.entries(GROUP_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </Field>
            <Field label="Urutan"><input className="input" name="sort_order" type="number" defaultValue={catForm.sort_order ?? 0} /></Field>
            <Field label="Deskripsi" full><textarea className="textarea" name="description" defaultValue={catForm.description ?? ''} /></Field>
          </div>
        )}
      </FormModal>
      <ConfirmModal open={!!hapus} onClose={() => setHapus(null)} onConfirm={doHapus} title="Hapus data?"
        message={`${hapus?.item.name} akan dihapus. Data yang sudah dipakai penilaian tidak dapat dihapus.`} />
    </>
  )
}
