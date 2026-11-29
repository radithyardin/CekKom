import { useCallback, useEffect, useMemo, useState } from 'react'
import { Plus, Pencil, Trash2, KeyRound, Search } from 'lucide-react'
import { supabase, fetchAll, kelolaAkun } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { Loading, ErrorBox, Avatar, JurusanTag, FormModal, ConfirmModal, Empty, useToast } from '../../components/ui'
import { ROLE_LABEL, sortKelas } from '../../lib/utils'

export default function Pengguna() {
  const { profile: me } = useAuth()
  const toast = useToast()
  const [users, setUsers] = useState(null)
  const [kelas, setKelas] = useState([])
  const [error, setError] = useState(null)
  const [role, setRole] = useState('murid')
  const [kelasF, setKelasF] = useState('')
  const [cari, setCari] = useState('')
  const [form, setForm] = useState(null)
  const [reset, setReset] = useState(null)
  const [hapus, setHapus] = useState(null)
  const [formRole, setFormRole] = useState('murid')

  const load = useCallback(async () => {
    try {
      const [u, k] = await Promise.all([
        fetchAll(() => supabase.from('profiles').select('*, kelas:kelas_id (id, nama_kelas, jurusan)').order('id')),
        supabase.from('kelas').select('id, nama_kelas, tingkat, jurusan').then((r) => r.data ?? []),
      ])
      setUsers(u.sort((a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap, 'id')))
      setKelas(k.sort(sortKelas))
    } catch (e) {
      setError(e)
    }
  }, [])
  useEffect(() => { load() }, [load])

  const counts = useMemo(() => {
    const c = { admin: 0, guru: 0, murid: 0 }
    users?.forEach((u) => c[u.role]++)
    return c
  }, [users])

  const rows = useMemo(() => {
    if (!users) return []
    const t = cari.trim().toLowerCase()
    return users
      .filter((u) => u.role === role)
      .filter((u) => !kelasF || (kelasF === 'none' ? !u.kelas_id : u.kelas_id === kelasF))
      .filter((u) => !t || [u.nama_lengkap, u.email, u.nisn_atau_nip].some((x) => (x ?? '').toLowerCase().includes(t)))
  }, [users, role, kelasF, cari])

  if (error) return <ErrorBox error={error} />
  if (!users) return <Loading />

  const openForm = (u) => {
    setFormRole(u?.role ?? role)
    setForm(u ?? {})
  }

  const simpan = async (f) => {
    if (form.id) {
      const { error } = await supabase.from('profiles').update({
        nama_lengkap: f.nama_lengkap.trim(),
        nisn_atau_nip: f.nisn_atau_nip?.trim() || null,
        role: f.role,
        kelas_id: f.role === 'murid' ? f.kelas_id || null : null,
      }).eq('id', form.id)
      if (error) throw error
      toast('Data pengguna diperbarui')
    } else {
      await kelolaAkun({
        action: 'create',
        email: f.email.trim().toLowerCase(),
        password: f.password,
        nama_lengkap: f.nama_lengkap.trim(),
        role: f.role,
        nisn_atau_nip: f.nisn_atau_nip?.trim(),
        kelas_id: f.kelas_id,
      })
      toast(`Akun ${f.email} dibuat`)
    }
    load()
  }

  const doReset = async (f) => {
    await kelolaAkun({ action: 'reset_password', id: reset.id, password: f.password })
    toast(`Password ${reset.nama_lengkap} direset`)
  }

  const doHapus = async () => {
    await kelolaAkun({ action: 'delete', id: hapus.id })
    toast('Akun dihapus')
    load()
  }

  return (
    <>
      <div className="card">
        <div className="card-head" style={{ flexWrap: 'wrap' }}>
          <div className="tabs">
            {['murid', 'guru', 'admin'].map((r) => (
              <button key={r} className={role === r ? 'active' : ''} onClick={() => { setRole(r); setKelasF('') }}>
                {ROLE_LABEL[r]} ({counts[r]})
              </button>
            ))}
          </div>
          <button className="btn btn-primary" onClick={() => openForm(null)}><Plus size={16} /> Tambah akun</button>
        </div>

        <div className="toolbar" style={{ marginBottom: 14 }}>
          <div className="search">
            <Search size={16} />
            <input className="input input-sm" placeholder="Cari nama, email, NISN/NIP…" value={cari} onChange={(e) => setCari(e.target.value)} />
          </div>
          {role === 'murid' && (
            <select className="select select-sm" value={kelasF} onChange={(e) => setKelasF(e.target.value)}>
              <option value="">Semua kelas</option>
              <option value="none">Belum ada kelas</option>
              {kelas.map((k) => <option key={k.id} value={k.id}>{k.nama_kelas}</option>)}
            </select>
          )}
          <span className="small muted">{rows.length} akun</span>
        </div>

        {rows.length === 0 ? <Empty title="Tidak ada akun" /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Nama</th><th>Email</th><th>{role === 'murid' ? 'NISN' : 'NIP / ID'}</th>{role === 'murid' && <th>Kelas</th>}<th /></tr></thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={u.id}>
                    <td><div className="cell-user"><Avatar name={u.nama_lengkap} size="sm" /><div>{u.nama_lengkap}{u.id === me.id && <small>Anda</small>}</div></div></td>
                    <td className="small">{u.email}</td>
                    <td className="small">{u.nisn_atau_nip ?? '–'}</td>
                    {role === 'murid' && <td>{u.kelas ? <div className="row">{u.kelas.nama_kelas}<JurusanTag kode={u.kelas.jurusan} /></div> : <span className="badge lv-perlu_bimbingan">Belum ada kelas</span>}</td>}
                    <td>
                      <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                        <button className="btn btn-ghost btn-icon" title="Ubah" onClick={() => openForm(u)}><Pencil size={14} /></button>
                        <button className="btn btn-ghost btn-icon" title="Reset password" onClick={() => setReset(u)}><KeyRound size={14} /></button>
                        {u.id !== me.id && <button className="btn btn-danger btn-icon" title="Hapus" onClick={() => setHapus(u)}><Trash2 size={14} /></button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <FormModal open={!!form} title={form?.id ? 'Ubah pengguna' : 'Tambah akun baru'} onClose={() => setForm(null)} onSubmit={simpan}>
        {form && (
          <div className="form-grid">
            <div className="field full"><label>Nama lengkap</label><input className="input" name="nama_lengkap" defaultValue={form.nama_lengkap} required /></div>
            {form.id ? (
              <div className="field full"><label>Email</label><input className="input" value={form.email} disabled /></div>
            ) : (
              <>
                <div className="field"><label>Email</label><input className="input" name="email" type="email" required placeholder="nama@cekkom.sch.id" /></div>
                <div className="field"><label>Password awal</label><input className="input" name="password" type="text" minLength={6} required placeholder="Min. 6 karakter" /></div>
              </>
            )}
            <div className="field"><label>Role</label>
              <select className="select" name="role" value={formRole} onChange={(e) => setFormRole(e.target.value)} disabled={form.id === me.id}>
                <option value="murid">Murid</option><option value="guru">Guru</option><option value="admin">Admin</option>
              </select>
              {form.id === me.id && <input type="hidden" name="role" value={formRole} />}
            </div>
            <div className="field"><label>{formRole === 'murid' ? 'NISN' : 'NIP / ID'}</label><input className="input" name="nisn_atau_nip" defaultValue={form.nisn_atau_nip ?? ''} /></div>
            {formRole === 'murid' && (
              <div className="field full"><label>Kelas</label>
                <select className="select" name="kelas_id" defaultValue={form.kelas_id ?? ''}>
                  <option value="">— Belum ditentukan —</option>
                  {kelas.map((k) => <option key={k.id} value={k.id}>{k.nama_kelas}</option>)}
                </select>
              </div>
            )}
          </div>
        )}
      </FormModal>

      <FormModal open={!!reset} title={`Reset password — ${reset?.nama_lengkap ?? ''}`} onClose={() => setReset(null)} onSubmit={doReset} submitLabel="Reset password">
        <div className="field"><label>Password baru</label><input className="input" name="password" type="text" minLength={6} required autoFocus /></div>
        <p className="small muted">Sampaikan password baru ini kepada pengguna secara langsung.</p>
      </FormModal>

      <ConfirmModal open={!!hapus} onClose={() => setHapus(null)} onConfirm={doHapus} title="Hapus akun?"
        message={`Akun ${hapus?.nama_lengkap} (${hapus?.email}) beserta seluruh data nilainya akan dihapus permanen.`} />
    </>
  )
}
