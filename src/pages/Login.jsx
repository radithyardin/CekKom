import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, LogIn, Mail, Lock } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { ErrorBox } from '../components/ui'
import { JURUSAN } from '../lib/utils'

const DEMO = import.meta.env.VITE_SHOW_DEMO !== 'false'
const DEMO_AKUN = [
  { label: 'Admin', email: 'admin@cekkom.sch.id' },
  { label: 'Guru RPL', email: 'guru.rpl@cekkom.sch.id' },
  { label: 'Murid', email: 'murid.rpl@cekkom.sch.id' },
]

export default function Login() {
  const { session, signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  // Hanya kembali ke halaman asal jika user dialihkan karena belum login (bukan karena logout)
  const from = location.state?.from && location.state.from !== '/login' ? location.state.from : '/'

  if (session) return <Navigate to="/" replace />

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await signIn(email.trim(), password)
    setBusy(false)
    if (error) {
      setError(error.message === 'Invalid login credentials' ? 'Email atau password salah.' : error.message)
      return
    }
    navigate(from, { replace: true })
  }

  return (
    <div className="login-page">
      <div className="login-shell">
        <section className="login-hero">
          <div className="brand">
            <span className="brand-mark">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </span>
            <span className="brand-name">Cek<span>Kom</span></span>
          </div>
          <div style={{ position: 'relative', zIndex: 1 }}>
            <h1>Pantau perkembangan kompetensi siswa, setiap saat.</h1>
            <p>Satu tempat untuk guru menilai, murid melihat progres, dan sekolah mengambil keputusan berdasarkan data.</p>
          </div>
          <div className="hero-stats">
            <div><b>5</b><small>Jurusan</small></div>
            <div><b>8</b><small>Kelas / angkatan</small></div>
            <div><b>4</b><small>Level capaian</small></div>
          </div>
          <div className="hero-jurusan">
            {Object.entries(JURUSAN).map(([k, v]) => <span key={k} title={v}>{k} · {v}</span>)}
          </div>
          <svg viewBox="0 0 300 300" style={{ position: 'absolute', right: -70, top: 60, width: 300, opacity: 0.18 }} aria-hidden>
            <circle cx="150" cy="150" r="120" fill="none" stroke="#fff" strokeWidth="2" />
            <circle cx="150" cy="150" r="80" fill="none" stroke="#fff" strokeWidth="2" />
            <circle cx="150" cy="150" r="40" fill="#fff" />
          </svg>
        </section>

        <form className="login-form" onSubmit={submit}>
          <div>
            <p className="welcome">Selamat datang 👋</p>
            <h2>Masuk ke akun Anda</h2>
            <p className="muted small" style={{ marginTop: 6 }}>Gunakan email sekolah yang diberikan admin.</p>
          </div>

          <div className="field">
            <label htmlFor="email">Email</label>
            <div className="search">
              <Mail size={16} />
              <input id="email" className="input" type="email" autoComplete="username" placeholder="nama@cekkom.sch.id"
                value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <div className="search pw-wrap">
              <Lock size={16} />
              <input id="password" className="input" type={show ? 'text' : 'password'} autoComplete="current-password"
                placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required />
              <button type="button" className="icon-btn" onClick={() => setShow((s) => !s)} aria-label={show ? 'Sembunyikan password' : 'Tampilkan password'}>
                {show ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <ErrorBox error={error} />

          <button className="btn btn-primary" style={{ padding: '12px 16px' }} disabled={busy}>
            <LogIn size={16} /> {busy ? 'Memproses…' : 'Masuk'}
          </button>

          {DEMO && (
            <div className="demo-box">
              <span className="small muted">Akun demo (password <b>cekkom123</b>):</span>
              <div className="row">
                {DEMO_AKUN.map((a) => (
                  <button key={a.email} type="button" className="btn btn-ghost btn-sm"
                    onClick={() => { setEmail(a.email); setPassword('cekkom123') }}>
                    {a.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  )
}
