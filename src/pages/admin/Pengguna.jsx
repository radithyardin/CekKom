import { useState } from 'react'
import { Plus, Pencil, KeyRound, Power, Trash2, ShieldCheck } from 'lucide-react'
import { supabase, fetchAll, kelolaAkun, rpc } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import AccountModal from '../../components/AccountModal'
import { Avatar, ConfirmModal, DataTable, ErrorBox, Field, FormModal, Loading, Modal, StatusBadge, Tabs, useAsync, useToast } from '../../components/ui'
import { ROLE_LABEL, fmtTanggal, randomPassword } from '../../lib/utils'

export default function Pengguna() {
  const { profile: me } = useAuth()
  const toast = useToast()
  const [tab, setTab] = useState('semua')
  const [status, setStatus] = useState('')
  const [add, setAdd] = useState(false)
  const [edit, setEdit] = useState(null)
  const [roleEdit, setRoleEdit] = useState(null)
  const [reset, setReset] = useState(null)
  const [resetDone, setResetDone] = useState(null)
  const [toggle, setToggle] = useState(null)
  const [hapus, setHapus] = useState(null)

  const { data, loading, error, reload } = useAsync(
    () => fetchAll(() => supabase.from('profiles').select('*').order('full_name').order('id')), [])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const counts = { semua: data.length, admin: 0, guru: 0, siswa: 0 }
  data.forEach((u) => counts[u.role]++)
  const rows = data.filter((u) => (tab === 'semua' || u.role === tab) && (!status || (status === 'aktif' ? u.is_active : !u.is_active)))

  const simpanEdit = async (f) => {
    const { error } = await supabase.from('profiles').update({ full_name: f.full_name.trim(), phone: f.phone || null }).eq('id', edit.id)
    if (error) throw error
    if (edit.role === 'admin' && f.username && f.username !== edit.login_id) await rpc('set_admin_username', { p_user: edit.id, p_username: f.username.trim() })
    toast('Data pengguna diperbarui')
    reload()
  }
  const simpanRole = async (f) => {
    await kelolaAkun({ action: 'update_role', id: roleEdit.id, role: f.role })
    toast(`Role ${roleEdit.full_name} diubah menjadi ${ROLE_LABEL[f.role]}`)
    reload()
  }
  const doReset = async (f) => {
    await kelolaAkun({ action: 'reset_password', id: reset.id, password: f.password })
    setResetDone({ user: reset, password: f.password })
  }
  const doToggle = async () => {
    await kelolaAkun({ action: 'set_active', id: toggle.id, active: !toggle.is_active })
    toast(toggle.is_active ? 'Akun dinonaktifkan' : 'Akun diaktifkan')
    reload()
  }
  const doHapus = async () => {
    await kelolaAkun({ action: 'delete', id: hapus.id })
    toast('Akun dihapus')
    reload()
  }

  return (
    <>
      <div className="card">
        <div className="card-head" style={{ flexWrap: 'wrap' }}>
          <Tabs value={tab} onChange={setTab} items={[
            ['semua', `Semua (${counts.semua})`], ['admin', `Admin (${counts.admin})`], ['guru', `Guru (${counts.guru})`], ['siswa', `Siswa (${counts.siswa})`],
          ]} />
          <button className="btn btn-primary" onClick={() => setAdd(true)}><Plus size={16} /> Tambah akun</button>
        </div>
        <DataTable
          rows={rows}
          search={(u) => `${u.full_name} ${u.login_id ?? u.email}`}
          searchPlaceholder="Cari nama, NIS, NIP, atau username…"
          toolbar={(
            <select className="select select-sm" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter status">
              <option value="">Semua status</option><option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option>
            </select>
          )}
          columns={[
            { key: 'name', label: 'Pengguna', sort: (u) => u.full_name, render: (u) => (
              <div className="cell-user"><Avatar name={u.full_name} size="sm" /><div>{u.full_name}{u.id === me.id && <small>Anda</small>}<small>{u.role === 'siswa' ? 'NIS' : u.role === 'guru' ? 'NIP' : 'Username'}: {u.login_id ?? u.email}</small></div></div>
            ) },
            { key: 'role', label: 'Role', sort: (u) => u.role, render: (u) => <span className="badge no-dot lv-none">{ROLE_LABEL[u.role]}</span> },
            { key: 'status', label: 'Status', sort: (u) => (u.is_active ? 0 : 1), render: (u) => <StatusBadge status={u.is_active ? 'aktif' : 'nonaktif'} /> },
            { key: 'created', label: 'Dibuat', className: 'small muted', sort: (u) => u.created_at, render: (u) => fmtTanggal(u.created_at) },
            { key: 'act', label: '', render: (u) => (
              <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                <button className="btn btn-ghost btn-icon" title="Ubah data" onClick={() => setEdit(u)}><Pencil size={14} /></button>
                {u.id !== me.id && <button className="btn btn-ghost btn-icon" title="Atur role" onClick={() => setRoleEdit(u)}><ShieldCheck size={14} /></button>}
                <button className="btn btn-ghost btn-icon" title="Atur ulang password" onClick={() => setReset(u)}><KeyRound size={14} /></button>
                {u.id !== me.id && <button className="btn btn-ghost btn-icon" title={u.is_active ? 'Nonaktifkan' : 'Aktifkan'} onClick={() => setToggle(u)}><Power size={14} color={u.is_active ? 'var(--bad)' : 'var(--good)'} /></button>}
                {u.id !== me.id && <button className="btn btn-danger btn-icon" title="Hapus" onClick={() => setHapus(u)}><Trash2 size={14} /></button>}
              </div>
            ) },
          ]}
        />
      </div>

      <AccountModal open={add} onClose={() => setAdd(false)} defaultRole={tab === 'semua' ? 'siswa' : tab}
        onCreated={(a) => { toast(`Akun dibuat — login: ${a.username ?? a.teacher?.nip ?? a.student?.nis}`); reload() }} />

      <FormModal open={!!edit} title="Ubah data pengguna" onClose={() => setEdit(null)} onSubmit={simpanEdit}>
        {edit && (
          <div className="form-grid">
            <Field label="Nama lengkap" full><input className="input" name="full_name" defaultValue={edit.full_name} required /></Field>
            {edit.role === 'admin'
              ? <Field label="Username (login)"><input className="input" name="username" defaultValue={edit.login_id ?? ''} pattern="[A-Za-z0-9._\-]+" required /></Field>
              : <Field label={edit.role === 'guru' ? 'NIP (login)' : 'NIS (login)'} hint={`Ubah di menu Data ${edit.role === 'guru' ? 'Guru' : 'Siswa'}.`}><input className="input" value={edit.login_id ?? edit.email} disabled /></Field>}
            <Field label="No. telepon"><input className="input" name="phone" defaultValue={edit.phone ?? ''} /></Field>
          </div>
        )}
      </FormModal>

      <FormModal open={!!roleEdit} title={`Atur role — ${roleEdit?.full_name ?? ''}`} onClose={() => setRoleEdit(null)} onSubmit={simpanRole}>
        {roleEdit && (
          <>
            <Field label="Role">
              <select className="select" name="role" defaultValue={roleEdit.role}>
                <option value="admin">Admin</option><option value="guru">Guru</option><option value="siswa">Siswa</option>
              </select>
            </Field>
            <p className="small muted">Mengubah role mengubah hak akses pengguna seketika. Data guru/siswa yang dibutuhkan akan dibuat otomatis dan dapat dilengkapi di menu Data Guru / Data Siswa.</p>
          </>
        )}
      </FormModal>

      <FormModal open={!!reset} title={`Atur ulang password — ${reset?.full_name ?? ''}`} onClose={() => setReset(null)} onSubmit={doReset} submitLabel="Atur ulang">
        <Field label="Password baru" hint="Minimal 8 karakter."><input className="input" name="password" defaultValue={randomPassword()} minLength={8} required /></Field>
        <p className="small muted">Sesi login lama pengguna tetap berlaku sampai kedaluwarsa. Sampaikan password baru secara langsung, bukan lewat grup/obrolan umum.</p>
      </FormModal>

      <Modal open={!!resetDone} title="Password berhasil diatur ulang" onClose={() => setResetDone(null)}
        footer={<button className="btn btn-primary" onClick={() => setResetDone(null)}>Selesai</button>}>
        {resetDone && <p>Password baru untuk <b>{resetDone.user.full_name}</b> (login: {resetDone.user.login_id ?? resetDone.user.email}): <span className="code" style={{ fontSize: 14 }}>{resetDone.password}</span></p>}
      </Modal>

      <ConfirmModal open={!!toggle} onClose={() => setToggle(null)} onConfirm={doToggle}
        title={toggle?.is_active ? 'Nonaktifkan akun?' : 'Aktifkan akun?'} danger={toggle?.is_active}
        confirmLabel={toggle?.is_active ? 'Nonaktifkan' : 'Aktifkan'}
        message={toggle?.is_active
          ? `${toggle?.full_name} tidak akan bisa login dan seluruh akses datanya diblokir. Data nilai tetap tersimpan.`
          : `${toggle?.full_name} dapat login kembali.`} />

      <ConfirmModal open={!!hapus} onClose={() => setHapus(null)} onConfirm={doHapus} title="Hapus akun permanen?"
        message={`Akun ${hapus?.full_name} (${hapus?.login_id ?? hapus?.email}) beserta data terkait (nilai, portofolio) akan dihapus permanen dan tidak dapat dikembalikan. Pertimbangkan menonaktifkan akun saja.`} />
    </>
  )
}
