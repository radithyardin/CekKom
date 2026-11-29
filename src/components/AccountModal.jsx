import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { kelolaAkun } from '../lib/supabase'
import { useMaster } from '../context/MasterContext'
import { Field, FormModal } from './ui'
import { GENDER, randomPassword } from '../lib/utils'

/** Modal tambah akun baru (admin/guru/siswa) via Edge Function. */
export default function AccountModal({ open, onClose, defaultRole = 'siswa', lockRole, onCreated }) {
  const { master: m } = useMaster()
  const [role, setRole] = useState(defaultRole)
  const [pw, setPw] = useState(randomPassword)
  const kelasAktif = m.classes.filter((c) => c.academic_year_id === m.activeYear?.id)

  const submit = async (f) => {
    const account = {
      username: f.username, password: f.password, full_name: f.full_name.trim(), role, phone: f.phone,
      teacher: role === 'guru' ? { nip: f.nip, gender: f.gender, specialization: f.specialization } : undefined,
      student: role === 'siswa' ? {
        nis: f.nis, nisn: f.nisn, class_id: f.class_id || null, department_id: f.department_id || null,
        entry_year: f.entry_year ? Number(f.entry_year) : null, gender: f.gender, status: 'aktif',
      } : undefined,
    }
    await kelolaAkun({ action: 'create', account })
    onCreated?.({ ...account })
  }

  return (
    <FormModal open={open} onClose={onClose} title="Tambah akun" onSubmit={submit} submitLabel="Buat akun" size="lg">
      <div className="form-grid">
        <Field label="Role">
          <select className="select" value={role} onChange={(e) => setRole(e.target.value)} disabled={lockRole}>
            <option value="siswa">Siswa</option><option value="guru">Guru</option><option value="admin">Admin</option>
          </select>
        </Field>
        <Field label="Nama lengkap"><input className="input" name="full_name" required /></Field>
        {role === 'admin' && (
          <Field label="Username (untuk login)" hint="Huruf, angka, titik, garis bawah, atau tanda hubung.">
            <input className="input" name="username" required pattern="[A-Za-z0-9._\-]+" autoCapitalize="none" placeholder="mis. adminkurikulum" />
          </Field>
        )}
        <Field label="Password awal" hint="Sampaikan kepada pengguna & minta diganti setelah login.">
          <div className="row" style={{ gap: 6 }}>
            <input className="input" name="password" value={pw} onChange={(e) => setPw(e.target.value)} minLength={8} required />
            <button type="button" className="btn btn-ghost btn-icon" title="Buat password acak" onClick={() => setPw(randomPassword())}><RefreshCw size={15} /></button>
          </div>
        </Field>
        <Field label="No. telepon"><input className="input" name="phone" inputMode="tel" /></Field>
        {role !== 'admin' && (
          <Field label="Jenis kelamin">
            <select className="select" name="gender" defaultValue=""><option value="">–</option>{Object.entries(GENDER).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </Field>
        )}
        {role === 'guru' && (
          <>
            <Field label="NIP (untuk login)"><input className="input" name="nip" required pattern="[A-Za-z0-9._\-]+" inputMode="numeric" /></Field>
            <Field label="Bidang / spesialisasi"><input className="input" name="specialization" /></Field>
          </>
        )}
        {role === 'siswa' && (
          <>
            <Field label="NIS (untuk login)"><input className="input" name="nis" required pattern="[A-Za-z0-9._\-]+" inputMode="numeric" /></Field>
            <Field label="NISN"><input className="input" name="nisn" inputMode="numeric" /></Field>
            <Field label="Kelas (tahun ajaran aktif)">
              <select className="select" name="class_id" defaultValue="">
                <option value="">— Belum ditentukan —</option>
                {kelasAktif.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Program keahlian" hint="Otomatis mengikuti kelas bila kelas dipilih.">
              <select className="select" name="department_id" defaultValue="">
                <option value="">—</option>
                {m.departments.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
              </select>
            </Field>
            <Field label="Tahun masuk"><input className="input" name="entry_year" type="number" min="2000" max="2100" defaultValue={new Date().getFullYear()} /></Field>
          </>
        )}
      </div>
    </FormModal>
  )
}
