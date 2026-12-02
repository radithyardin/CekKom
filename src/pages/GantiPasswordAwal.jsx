import { useState } from 'react'
import { KeyRound, LogOut, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { ErrorBox } from '../components/ui'

const PESAN = {
  'New password should be different from the old password.': 'Password baru harus berbeda dari password awal.',
}

/** Ditampilkan setelah login selama akun masih memakai password dari admin (password awal / hasil reset). */
export default function GantiPasswordAwal() {
  const { profile, signOut, reloadProfile } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const submit = async (e) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget))
    setError(null)
    if (f.baru.length < 8) return setError('Password minimal 8 karakter.')
    if (f.baru !== f.ulang) return setError('Konfirmasi password tidak sama.')
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password: f.baru })
    if (error) {
      setBusy(false)
      return setError(PESAN[error.message] ?? error.message)
    }
    await reloadProfile()
    setBusy(false)
  }

  return (
    <div className="login-page">
      <form className="card stack" style={{ maxWidth: 440, width: '100%', gap: 16 }} onSubmit={submit}>
        <div className="row" style={{ gap: 12 }}>
          <span className="chip-icon chip-violet"><ShieldCheck size={20} /></span>
          <div>
            <h3 style={{ margin: 0 }}>Ganti password dulu</h3>
            <p className="muted small" style={{ margin: 0 }}>Halo, {profile.full_name}</p>
          </div>
        </div>
        <p className="small muted" style={{ margin: 0 }}>
          Akun Anda masih memakai password awal dari sekolah. Demi keamanan, buat password baru yang hanya Anda ketahui sebelum melanjutkan.
        </p>
        <div className="field">
          <label htmlFor="pw-baru">Password baru</label>
          <input id="pw-baru" className="input" name="baru" type="password" autoComplete="new-password" minLength={8} required autoFocus />
          <small className="muted">Minimal 8 karakter dan berbeda dari password awal.</small>
        </div>
        <div className="field">
          <label htmlFor="pw-ulang">Ulangi password baru</label>
          <input id="pw-ulang" className="input" name="ulang" type="password" autoComplete="new-password" required />
        </div>
        <ErrorBox error={error} />
        <button className="btn btn-primary" disabled={busy}><KeyRound size={16} /> {busy ? 'Menyimpan…' : 'Simpan & lanjutkan'}</button>
        <button type="button" className="btn btn-ghost" onClick={signOut}><LogOut size={16} /> Keluar</button>
      </form>
    </div>
  )
}
