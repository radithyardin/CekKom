import { useState } from 'react'
import { Plus, Pencil, Trash2, Users, UserMinus } from 'lucide-react'
import { supabase, fetchAll, q, rpc } from '../../lib/supabase'
import { useMaster } from '../../context/MasterContext'
import { Avatar, ConfirmModal, DataTable, DeptTag, ErrorBox, Field, FormModal, Loading, Modal, Tabs, useAsync, useToast } from '../../components/ui'
import { GRADES, fmtTanggal, groupBy } from '../../lib/utils'

export default function Kelas() {
  const toast = useToast()
  const { master: m } = useMaster()
  const [yearId, setYearId] = useState(m.activeYear?.id ?? m.years[0]?.id)
  const [form, setForm] = useState(null)
  const [hapus, setHapus] = useState(null)
  const [anggota, setAnggota] = useState(null)

  const { data, loading, error, reload } = useAsync(
    () => fetchAll(() => supabase.from('class_members').select('class_id, is_active').order('id')), [])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const count = groupBy(data.filter((x) => x.is_active), (x) => x.class_id)
  const countAll = groupBy(data, (x) => x.class_id)
  const rows = m.classes.filter((c) => c.academic_year_id === yearId)

  const simpan = async (f) => {
    const dept = m.deptById.get(f.department_id)
    const row = {
      name: f.name?.trim() || `${f.grade} ${dept.code} ${f.nomor}`, grade: f.grade, department_id: f.department_id,
      academic_year_id: f.academic_year_id, homeroom_teacher_id: f.homeroom_teacher_id || null,
    }
    const res = form.id ? await supabase.from('classes').update(row).eq('id', form.id) : await supabase.from('classes').insert(row)
    if (res.error) throw new Error(res.error.code === '23505' ? `Kelas ${row.name} sudah ada di tahun ajaran tersebut.` : res.error.message)
    toast('Kelas disimpan')
    await m.reload()
  }
  const doHapus = async () => {
    const { error } = await supabase.from('classes').delete().eq('id', hapus.id)
    if (error) throw new Error(error.code === '23503' ? 'Kelas sudah memiliki penilaian sehingga tidak dapat dihapus (riwayat nilai harus tetap ada).' : error.message)
    toast('Kelas dihapus')
    await m.reload()
    reload()
  }

  return (
    <div className="card">
      <div className="card-head" style={{ flexWrap: 'wrap' }}>
        <div className="row wrap">
          <select className="select select-sm" style={{ width: 'auto' }} value={yearId} onChange={(e) => setYearId(e.target.value)} aria-label="Tahun ajaran">
            {m.years.map((y) => <option key={y.id} value={y.id}>TA {y.name}{y.is_active ? ' (aktif)' : ''}</option>)}
          </select>
          <span className="small muted">{rows.length} kelas</span>
        </div>
        <button className="btn btn-primary" onClick={() => setForm({ academic_year_id: yearId, grade: 'X' })}><Plus size={16} /> Tambah kelas</button>
      </div>
      <DataTable
        rows={rows}
        search={(c) => c.name}
        searchPlaceholder="Cari kelas…"
        columns={[
          { key: 'name', label: 'Kelas', sort: (c) => c.name, render: (c) => <b style={{ fontWeight: 600 }}>{c.name}</b> },
          { key: 'grade', label: 'Tingkat', sort: (c) => GRADES.indexOf(c.grade), render: (c) => c.grade },
          { key: 'dept', label: 'Program', render: (c) => <DeptTag code={m.deptById.get(c.department_id)?.code} /> },
          { key: 'wali', label: 'Wali kelas', render: (c) => m.teacherById.get(c.homeroom_teacher_id)?.full_name ?? <span className="muted">–</span> },
          { key: 'n', label: 'Anggota aktif', className: 'num', sort: (c) => count.get(c.id)?.length ?? 0, render: (c) => count.get(c.id)?.length ?? 0 },
          { key: 'act', label: '', render: (c) => (
            <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost btn-sm" onClick={() => setAnggota(c)}><Users size={14} /> Anggota</button>
              <button className="btn btn-ghost btn-icon" title="Ubah" onClick={() => setForm(c)}><Pencil size={14} /></button>
              {!countAll.get(c.id) && <button className="btn btn-danger btn-icon" title="Hapus" onClick={() => setHapus(c)}><Trash2 size={14} /></button>}
            </div>
          ) },
        ]}
      />

      <FormModal open={!!form} title={form?.id ? `Ubah kelas ${form.name}` : 'Tambah kelas'} onClose={() => setForm(null)} onSubmit={simpan}>
        {form && (
          <div className="form-grid">
            <Field label="Tahun ajaran">
              <select className="select" name="academic_year_id" defaultValue={form.academic_year_id}>{m.years.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}</select>
            </Field>
            <Field label="Tingkat">
              <select className="select" name="grade" defaultValue={form.grade}>{GRADES.map((g) => <option key={g}>{g}</option>)}</select>
            </Field>
            <Field label="Program keahlian">
              <select className="select" name="department_id" defaultValue={form.department_id ?? m.departments[0]?.id}>
                {m.departments.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
              </select>
            </Field>
            <Field label="Nomor rombel"><input className="input" name="nomor" type="number" min="1" defaultValue={form.name?.split(' ').pop() ?? 1} /></Field>
            <Field label="Nama kelas (opsional)" full hint="Kosongkan untuk otomatis: Tingkat Program Nomor, misal X RPL 1.">
              <input className="input" name="name" defaultValue={form.id ? form.name : ''} />
            </Field>
            <Field label="Wali kelas" full>
              <select className="select" name="homeroom_teacher_id" defaultValue={form.homeroom_teacher_id ?? ''}>
                <option value="">— Belum ditentukan —</option>{m.teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
              </select>
            </Field>
          </div>
        )}
      </FormModal>
      <ConfirmModal open={!!hapus} onClose={() => setHapus(null)} onConfirm={doHapus} title="Hapus kelas?" message={`Kelas ${hapus?.name} belum memiliki anggota dan akan dihapus.`} />
      {anggota && <AnggotaModal cls={anggota} onClose={() => { setAnggota(null); reload() }} />}
    </div>
  )
}

function AnggotaModal({ cls, onClose }) {
  const toast = useToast()
  const { master: m } = useMaster()
  const [tab, setTab] = useState('aktif')
  const [pick, setPick] = useState('')
  const [busy, setBusy] = useState(false)
  const { data, loading, error, reload } = useAsync(async () => {
    const [members, students] = await Promise.all([
      q(supabase.from('class_members').select('*, student:students(profile_id, nis, profile:profiles(full_name))').eq('class_id', cls.id).order('joined_at')),
      fetchAll(() => supabase.from('students').select('profile_id, nis, current_class_id, department_id, status, profile:profiles(full_name)').eq('status', 'aktif').order('profile_id')),
    ])
    return { members, students }
  }, [cls.id])

  const tambah = async () => {
    if (!pick) return
    setBusy(true)
    try {
      await rpc('move_student_class', { p_student: pick, p_class: cls.id, p_note: 'Ditambahkan ke kelas' })
      toast('Siswa ditambahkan ke kelas')
      setPick('')
      reload()
    } catch (e) {
      toast(e.message, 'error')
    } finally {
      setBusy(false)
    }
  }
  const keluarkan = async (sid) => {
    try {
      await rpc('remove_student_from_class', { p_student: sid, p_note: 'Dikeluarkan dari kelas' })
      toast('Siswa dikeluarkan dari kelas; riwayat tetap tersimpan')
      reload()
    } catch (e) {
      toast(e.message, 'error')
    }
  }

  const aktif = data?.members.filter((x) => x.is_active) ?? []
  const riwayat = data?.members.filter((x) => !x.is_active) ?? []
  const calon = (data?.students ?? []).filter((s) => s.current_class_id !== cls.id && (!s.department_id || s.department_id === cls.department_id))
    .sort((a, b) => (a.current_class_id ? 1 : 0) - (b.current_class_id ? 1 : 0) || a.profile?.full_name.localeCompare(b.profile?.full_name))

  return (
    <Modal open title={`Anggota kelas ${cls.name}`} onClose={onClose} size="lg">
      {loading ? <div className="spinner" /> : error ? <ErrorBox error={error} /> : (
        <div className="stack" style={{ gap: 14 }}>
          {cls.academic_year_id === m.activeYear?.id && (
            <div className="row wrap">
              <select className="select" style={{ flex: 1, minWidth: 220 }} value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Pilih siswa">
                <option value="">Tambah/pindahkan siswa ke kelas ini…</option>
                {calon.map((s) => <option key={s.profile_id} value={s.profile_id}>{s.profile?.full_name} {s.current_class_id ? `(dari ${m.classById.get(s.current_class_id)?.name})` : '(belum ada kelas)'}</option>)}
              </select>
              <button className="btn btn-primary" disabled={!pick || busy} onClick={tambah}><Plus size={15} /> Tambahkan</button>
            </div>
          )}
          <Tabs value={tab} onChange={setTab} items={[['aktif', `Aktif (${aktif.length})`], ['riwayat', `Riwayat (${riwayat.length})`]]} />
          <div className="table-wrap" style={{ maxHeight: 380, overflow: 'auto' }}>
            <table className="table">
              <thead><tr><th>Siswa</th><th>NIS</th><th>Bergabung</th>{tab === 'riwayat' && <th>Keluar</th>}<th>Catatan</th>{tab === 'aktif' && <th />}</tr></thead>
              <tbody>
                {(tab === 'aktif' ? aktif : riwayat).map((x) => (
                  <tr key={x.id}>
                    <td><div className="cell-user"><Avatar name={x.student?.profile?.full_name} size="sm" />{x.student?.profile?.full_name}</div></td>
                    <td className="small">{x.student?.nis ?? '–'}</td>
                    <td className="small">{fmtTanggal(x.joined_at)}</td>
                    {tab === 'riwayat' && <td className="small">{fmtTanggal(x.left_at)}</td>}
                    <td className="small muted">{x.note ?? '–'}</td>
                    {tab === 'aktif' && <td><button className="btn btn-ghost btn-icon" title="Keluarkan dari kelas" onClick={() => keluarkan(x.student_id)}><UserMinus size={14} /></button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  )
}
