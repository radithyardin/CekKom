import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, LogIn, Mail, Lock } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { ErrorBox } from '../components/ui'

const DEMO = import.meta.env.VITE_SHOW_DEMO !== 'false'
const DEMO_AKUN = [
  { label: 'Admin', email: 'admin@sekolah.sch.id' },
  { label: 'Guru RPL', email: 'guru.rpl@sekolah.sch.id' },
  { label: 'Guru B. Inggris', email: 'guru.bing@sekolah.sch.id' },
  { label: 'Siswa', email: 'siswa.rpl@sekolah.sch.id' },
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
            <span className="brand-name small-brand">Monitoring Nilai<br /><span>& Kompetensi Siswa</span></span>
          </div>
          <div style={{ position: 'relative', zIndex: 1 }}>
            <h1>Pantau seluruh nilai & perkembangan kompetensi siswa.</h1>
            <p>Nilai mata pelajaran umum dan kejuruan, penilaian berbasis indikator & rubrik, serta riwayat perkembangan dalam satu platform untuk admin, guru, dan siswa.</p>
          </div>
          <div className="hero-stats">
            <div><b>3</b><small>Role pengguna</small></div>
            <div><b>5</b><small>Program keahlian</small></div>
            <div><b>11</b><small>Jenis penilaian</small></div>
          </div>
          <div className="hero-jurusan">
            {['AKL · Akuntansi dan Keuangan Lembaga', 'BR · Bisnis Retail', 'MP · Manajemen Perkantoran', 'DKV · Desain Komunikasi Visual', 'RPL · Rekayasa Perangkat Lunak'].map((j) => <span key={j}>{j}</span>)}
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
              <input id="email" className="input" type="email" autoComplete="username" placeholder="nama@sekolah.sch.id"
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
              <span className="small muted">Akun demo (password <b>sekolah123</b>):</span>
              <div className="row">
                {DEMO_AKUN.map((a) => (
                  <button key={a.email} type="button" className="btn btn-ghost btn-sm"
                    onClick={() => { setEmail(a.email); setPassword('sekolah123') }}>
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
