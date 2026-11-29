import { useState } from 'react'
import { KeyRound, UserRound } from 'lucide-react'
import { supabase, rpc } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useMaster } from '../context/MasterContext'
import { Avatar, DeptTag, ErrorBox, StatusBadge, useToast } from '../components/ui'
import { GENDER, ROLE_LABEL } from '../lib/utils'

export default function Profil() {
  const { profile, reloadProfile } = useAuth()
  const { master: m } = useMaster()
  const toast = useToast()
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const st = profile.student
  const t = profile.teacher
  const cls = st?.current_class_id ? m.classById.get(st.current_class_id) : null
  const dept = st?.department_id ? m.deptById.get(st.department_id) : null

  const simpanProfil = async (e) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget))
    setBusy('p')
    setError(null)
    try {
      await rpc('update_my_profile', { p_phone: f.phone, p_address: f.address, p_bio: f.bio })
      await reloadProfile()
      toast('Profil diperbarui')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  const gantiPassword = async (e) => {
    e.preventDefault()
    const form = e.currentTarget
    const f = Object.fromEntries(new FormData(form))
    setError(null)
    if (f.baru.length < 8) return setError('Password minimal 8 karakter.')
    if (f.baru !== f.ulang) return setError('Konfirmasi password tidak sama.')
    setBusy('pw')
    const { error } = await supabase.auth.updateUser({ password: f.baru })
    setBusy(null)
    if (error) return setError(error.message)
    form.reset()
    toast('Password berhasil diganti')
  }

  return (
    <>
      <ErrorBox error={error} />
      <div className="grid grid-2">
        <div className="card">
          <div className="profile-head" style={{ marginBottom: 20 }}>
            <Avatar name={profile.full_name} size="lg" />
            <div>
              <h2>{profile.full_name}</h2>
              <div className="meta"><span className="badge lv-mahir no-dot">{ROLE_LABEL[profile.role]}</span>{dept && <DeptTag code={dept.code} />}</div>
            </div>
          </div>
          <dl className="kv">
            <dt>{profile.role === 'siswa' ? 'NIS (login)' : profile.role === 'guru' ? 'NIP (login)' : 'Username (login)'}</dt><dd>{profile.login_id ?? profile.email}</dd>
            {t && (<><dt>NIP</dt><dd>{t.nip ?? '–'}</dd><dt>Bidang</dt><dd>{t.specialization ?? '–'}</dd></>)}
            {st && (
              <>
                <dt>NIS / NISN</dt><dd>{st.nis ?? '–'} / {st.nisn ?? '–'}</dd>
                <dt>Program keahlian</dt><dd>{dept ? `${dept.code} — ${dept.name}` : '–'}</dd>
                <dt>Kelas</dt><dd>{cls?.name ?? 'Belum ditentukan'}</dd>
                <dt>Tahun masuk</dt><dd>{st.entry_year ?? '–'}</dd>
                <dt>Jenis kelamin</dt><dd>{GENDER[st.gender] ?? '–'}</dd>
                <dt>Status</dt><dd><StatusBadge status={st.status} /></dd>
                <dt>Tahun ajaran aktif</dt><dd>{m.activeSemester?.label ?? '–'}</dd>
              </>
            )}
          </dl>
          {profile.role === 'siswa' && (
            <p className="small muted" style={{ marginTop: 18 }}>NIS, program keahlian, kelas, dan data akademik dikelola admin sekolah. Hubungi admin jika ada yang perlu diperbaiki.</p>
          )}
        </div>

        <div className="stack">
          <form className="card stack" style={{ gap: 14 }} onSubmit={simpanProfil}>
            <div className="row"><span className="chip-icon chip-teal"><UserRound size={18} /></span><span className="card-title">Informasi yang dapat diubah</span></div>
            <div className="field"><label>No. telepon</label><input className="input" name="phone" defaultValue={profile.phone ?? ''} inputMode="tel" /></div>
            <div className="field"><label>Alamat</label><input className="input" name="address" defaultValue={profile.address ?? ''} /></div>
            <div className="field"><label>Tentang saya</label><textarea className="textarea" name="bio" defaultValue={profile.bio ?? ''} maxLength={500} /></div>
            <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }} disabled={busy === 'p'}>{busy === 'p' ? 'Menyimpan…' : 'Simpan profil'}</button>
          </form>

          <form className="card stack" style={{ gap: 14 }} onSubmit={gantiPassword}>
            <div className="row"><span className="chip-icon chip-violet"><KeyRound size={18} /></span><span className="card-title">Ganti password</span></div>
            <div className="field"><label>Password baru</label><input className="input" name="baru" type="password" autoComplete="new-password" minLength={8} required /></div>
            <div className="field"><label>Ulangi password baru</label><input className="input" name="ulang" type="password" autoComplete="new-password" required /></div>
            <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }} disabled={busy === 'pw'}>{busy === 'pw' ? 'Menyimpan…' : 'Simpan password'}</button>
          </form>
        </div>
      </div>
    </>
  )
}
