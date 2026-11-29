import { useState } from 'react'
import { KeyRound } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { Avatar, JurusanTag, ErrorBox, useToast } from '../components/ui'
import { JURUSAN, ROLE_LABEL } from '../lib/utils'

export default function Profil() {
  const { profile } = useAuth()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const gantiPassword = async (e) => {
    e.preventDefault()
    const form = e.currentTarget
    const f = Object.fromEntries(new FormData(form))
    setError(null)
    if (f.baru.length < 6) return setError('Password minimal 6 karakter.')
    if (f.baru !== f.ulang) return setError('Konfirmasi password tidak sama.')
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password: f.baru })
    setBusy(false)
    if (error) return setError(error.message)
    form.reset()
    toast('Password berhasil diganti')
  }

  return (
    <div className="grid grid-2">
      <div className="card">
        <div className="profile-head" style={{ marginBottom: 20 }}>
          <Avatar name={profile.nama_lengkap} size="lg" />
          <div>
            <h2>{profile.nama_lengkap}</h2>
            <div className="meta"><span className="badge lv-mahir no-dot">{ROLE_LABEL[profile.role]}</span>{profile.kelas && <JurusanTag kode={profile.kelas.jurusan} />}</div>
          </div>
        </div>
        <dl className="kv">
          <dt>Email</dt><dd>{profile.email}</dd>
          <dt>{profile.role === 'murid' ? 'NISN' : 'NIP / ID'}</dt><dd>{profile.nisn_atau_nip ?? '–'}</dd>
          {profile.role === 'murid' && (
            <>
              <dt>Kelas</dt><dd>{profile.kelas?.nama_kelas ?? 'Belum ditentukan'}</dd>
              <dt>Jurusan</dt><dd>{JURUSAN[profile.kelas?.jurusan] ?? '–'}</dd>
              <dt>Tahun ajaran</dt><dd>{profile.kelas?.tahun_ajaran ?? '–'}</dd>
            </>
          )}
        </dl>
        <p className="small muted" style={{ marginTop: 18 }}>Data profil dikelola oleh admin sekolah. Hubungi admin jika ada yang perlu diperbaiki.</p>
      </div>

      <form className="card stack" style={{ gap: 14 }} onSubmit={gantiPassword}>
        <div className="row"><span className="chip-icon chip-violet"><KeyRound size={18} /></span><span className="card-title">Ganti password</span></div>
        <div className="field"><label>Password baru</label><input className="input" name="baru" type="password" autoComplete="new-password" required /></div>
        <div className="field"><label>Ulangi password baru</label><input className="input" name="ulang" type="password" autoComplete="new-password" required /></div>
        <ErrorBox error={error} />
        <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }} disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan password'}</button>
      </form>
    </div>
  )
}
