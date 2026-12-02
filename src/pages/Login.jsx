import { lazy, Suspense, useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, UserRound, Lock, ArrowRight } from 'lucide-react'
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
  const [caps, setCaps] = useState(false)
  const cekCaps = (e) => setCaps(!!e.getModifierState?.('CapsLock'))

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
          <div className="hero-copy">
            <h1>Nilai dan kompetensi siswa, terpantau dalam satu tempat.</h1>
            <p>Guru mencatat penilaian, siswa melihat perkembangannya, admin memantau semua kelas.</p>
          </div>
          {wide && (
            <div className="robot-stage">
              <Suspense fallback={null}><LoginRobot mode={robotMode} peek={show} /></Suspense>
            </div>
          )}
        </section>

        <main className="login-main">
          <form className="login-form" onSubmit={submit}>
            <div className="login-brand-mobile">
              <div className="brand">
                <span className="brand-mark">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                </span>
                <span className="brand-name small-brand">Monitoring Nilai<br /><span>& Kompetensi Siswa</span></span>
              </div>
            </div>

            <header className="login-head">
              <h2>Masuk</h2>
              <p>Gunakan akun yang diberikan sekolah.</p>
            </header>

            <dl className="login-roles" aria-label="Kolom login sesuai peran">
              <div><dt>Siswa</dt><dd>NIS</dd></div>
              <div><dt>Guru</dt><dd>NIP</dd></div>
              <div><dt>Admin</dt><dd>Username</dd></div>
            </dl>

            <div className="field">
              <label htmlFor="login">NIS / NIP / Username</label>
              <div className="search">
                <UserRound size={17} />
                <input id="login" className="input" autoComplete="username" autoCapitalize="none" spellCheck={false}
                  placeholder="Contoh: 240001" value={login} onChange={(e) => setLogin(e.target.value)} required
                  onFocus={() => setFokus('login')} onBlur={() => setFokus('')} />
              </div>
            </div>

            <div className="field">
              <label htmlFor="password">Password</label>
              <div className="search pw-wrap">
                <Lock size={17} />
                <input id="password" className="input" type={show ? 'text' : 'password'} autoComplete="current-password"
                  placeholder="Masukkan password" value={password} onChange={(e) => setPassword(e.target.value)} required
                  onKeyDown={cekCaps} onKeyUp={cekCaps}
                  onFocus={() => setFokus('password')}
                  onBlur={(e) => { setCaps(false); if (!e.relatedTarget?.closest('.pw-wrap')) setFokus('') }}
                  aria-describedby={caps ? 'caps-note' : undefined} />
                <button type="button" className="icon-btn" onClick={() => { setShow((s) => !s); document.getElementById('password')?.focus() }} aria-label={show ? 'Sembunyikan password' : 'Tampilkan password'}>
                  {show ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              {caps && <span id="caps-note" className="login-caps">Caps Lock sedang aktif</span>}
            </div>

            <ErrorBox error={error} />

            <button className="btn btn-primary login-submit" disabled={busy}>
              {busy ? 'Memproses…' : <>Masuk <ArrowRight size={17} /></>}
            </button>

            <p className="login-help">Lupa password? Hubungi admin sekolah untuk meresetnya.</p>
          </form>
        </main>
      </div>
    </div>
  )
}
