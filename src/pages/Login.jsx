import { lazy, Suspense, useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, LogIn, UserRound, Lock } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { ErrorBox } from '../components/ui'
import ThemeToggle from '../components/ThemeToggle'
import { loginEmail } from '../lib/supabase'

// Robot 3D hanya dimuat di layar lebar (panel kiri disembunyikan di HP)
const LoginRobot = lazy(() => import('../components/LoginRobot'))
const layarLebar = () => typeof window !== 'undefined' && window.matchMedia('(min-width: 901px)').matches

export default function Login() {
  const { session, signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [fokus, setFokus] = useState('') // '' | 'login' | 'password'
  const [mood, setMood] = useState('') // '' | 'error'
  const [wide, setWide] = useState(layarLebar)

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 901px)')
    const on = () => setWide(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  useEffect(() => {
    if (!mood) return
    const t = setTimeout(() => setMood(''), 2500)
    return () => clearTimeout(t)
  }, [mood])

  const robotMode = mood === 'error' ? 'error' : fokus === 'password' ? 'hide' : fokus === 'login' ? 'look' : 'idle'

  // Hanya kembali ke halaman asal jika user dialihkan karena belum login (bukan karena logout)
  const from = location.state?.from && location.state.from !== '/login' ? location.state.from : '/'

  if (session) return <Navigate to="/" replace />

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await signIn(loginEmail(login), password)
    setBusy(false)
    if (error) {
      setMood('error')
      setError(error.message === 'Invalid login credentials' ? 'NIS/NIP/username atau password salah.' : error.message)
      return
    }
    navigate(from, { replace: true })
  }

  return (
    <div className="login-page">
      <ThemeToggle className="login-theme" />
      <div className="login-shell">
        <section className="login-hero">
          <div className="brand">
            <span className="brand-mark">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </span>
            <span className="brand-name small-brand">Monitoring Nilai<br /><span>& Kompetensi Siswa</span></span>
          </div>
          {wide && (
            <div className="robot-stage">
              <Suspense fallback={null}><LoginRobot mode={robotMode} peek={show} /></Suspense>
            </div>
          )}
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
        </section>

        <form className="login-form" onSubmit={submit}>
          <div>
            <p className="welcome">Selamat datang 👋</p>
            <h2>Masuk ke akun Anda</h2>
            <p className="muted small" style={{ marginTop: 6 }}>Siswa memakai NIS, guru memakai NIP, admin memakai username.</p>
          </div>

          <div className="field">
            <label htmlFor="login">NIS / NIP / Username</label>
            <div className="search">
              <UserRound size={16} />
              <input id="login" className="input" autoComplete="username" autoCapitalize="none" spellCheck={false}
                placeholder="Masukkan NIS, NIP, atau username" value={login} onChange={(e) => setLogin(e.target.value)} required
                onFocus={() => setFokus('login')} onBlur={() => setFokus('')} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <div className="search pw-wrap">
              <Lock size={16} />
              <input id="password" className="input" type={show ? 'text' : 'password'} autoComplete="current-password"
                placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required
                onFocus={() => setFokus('password')}
                onBlur={(e) => { if (!e.relatedTarget?.closest('.pw-wrap')) setFokus('') }} />
              <button type="button" className="icon-btn" onClick={() => { setShow((s) => !s); document.getElementById('password')?.focus() }} aria-label={show ? 'Sembunyikan password' : 'Tampilkan password'}>
                {show ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <ErrorBox error={error} />

          <button className="btn btn-primary" style={{ padding: '12px 16px' }} disabled={busy}>
            <LogIn size={16} /> {busy ? 'Memproses…' : 'Masuk'}
          </button>

        </form>
      </div>
    </div>
  )
}
