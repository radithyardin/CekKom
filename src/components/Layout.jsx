import { Suspense, useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Users, GraduationCap, UserCog, Layers, School, CalendarRange, BookOpen, Target, ClipboardList,
  Activity, FileCheck2, FileBarChart, PenLine, ListChecks, History, LineChart, FolderOpen, MessageSquareText,
  UserCircle, LogOut, Menu, Bell, CheckCheck, BookMarked, Award, Settings2,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useMaster } from '../context/MasterContext'
import { supabase } from '../lib/supabase'
import { Avatar, Loading } from './ui'
import ThemeToggle from './ThemeToggle'
import { ROLE_LABEL, relatif } from '../lib/utils'

export const MENU = {
  admin: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { sep: 'Pengguna' },
    { to: '/pengguna', label: 'Manajemen Pengguna', icon: UserCog },
    { to: '/guru', label: 'Data Guru', icon: Users },
    { to: '/siswa', label: 'Data Siswa', icon: GraduationCap },
    { sep: 'Akademik' },
    { to: '/program', label: 'Program Keahlian', icon: Layers },
    { to: '/kelas', label: 'Kelas', icon: School },
    { to: '/tahun-ajaran', label: 'Tahun Ajaran', icon: CalendarRange },
    { to: '/mapel', label: 'Mata Pelajaran', icon: BookOpen },
    { to: '/kompetensi', label: 'Kompetensi', icon: Target },
    { to: '/jenis-penilaian', label: 'Jenis Penilaian', icon: Settings2 },
    { to: '/penugasan', label: 'Penugasan Guru', icon: ClipboardList },
    { sep: 'Penilaian' },
    { to: '/monitoring', label: 'Monitoring Nilai', icon: Activity },
    { to: '/koreksi', label: 'Koreksi Nilai', icon: FileCheck2 },
    { to: '/laporan', label: 'Laporan', icon: FileBarChart },
  ],
  guru: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { sep: 'Pembelajaran' },
    { to: '/kelas-saya', label: 'Kelas Saya', icon: School },
    { to: '/mapel-saya', label: 'Mata Pelajaran Saya', icon: BookMarked },
    { sep: 'Penilaian' },
    { to: '/input-nilai', label: 'Input Nilai', icon: PenLine },
    { to: '/penilaian-kompetensi', label: 'Penilaian Kompetensi', icon: ListChecks },
    { to: '/riwayat-penilaian', label: 'Riwayat Penilaian', icon: History },
    { sep: 'Siswa' },
    { to: '/monitoring-siswa', label: 'Monitoring Siswa', icon: LineChart },
    { to: '/portofolio-siswa', label: 'Portofolio Siswa', icon: FolderOpen },
  ],
  siswa: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/nilai', label: 'Nilai Saya', icon: Award },
    { to: '/kompetensi-saya', label: 'Kompetensi Saya', icon: Target },
    { to: '/portofolio', label: 'Portofolio', icon: FolderOpen },
    { to: '/feedback', label: 'Feedback Guru', icon: MessageSquareText },
    { to: '/riwayat', label: 'Riwayat Perkembangan', icon: History },
  ],
}

const TITLES = [
  [/^\/$/, 'Dashboard'], [/^\/pengguna/, 'Manajemen Pengguna'], [/^\/guru/, 'Data Guru'], [/^\/siswa\/.+/, 'Profil Akademik Siswa'],
  [/^\/siswa/, 'Data Siswa'], [/^\/program/, 'Program Keahlian'], [/^\/kelas-saya\/.+/, 'Detail Kelas'], [/^\/kelas-saya/, 'Kelas Saya'],
  [/^\/kelas/, 'Manajemen Kelas'], [/^\/tahun-ajaran/, 'Tahun Ajaran & Semester'], [/^\/mapel-saya/, 'Mata Pelajaran Saya'],
  [/^\/mapel/, 'Mata Pelajaran'], [/^\/kompetensi-saya/, 'Kompetensi Saya'], [/^\/kompetensi/, 'Kompetensi & Indikator'],
  [/^\/jenis-penilaian/, 'Jenis Penilaian & Bobot'], [/^\/penugasan/, 'Penugasan Guru'], [/^\/monitoring-siswa/, 'Monitoring Siswa'],
  [/^\/monitoring/, 'Monitoring Nilai'], [/^\/koreksi/, 'Koreksi Nilai'], [/^\/laporan/, 'Laporan'],
  [/^\/input-nilai/, 'Input Nilai'], [/^\/penilaian-kompetensi/, 'Penilaian Kompetensi'], [/^\/riwayat-penilaian/, 'Riwayat Penilaian'],
  [/^\/portofolio-siswa/, 'Portofolio Siswa'], [/^\/portofolio/, 'Portofolio Saya'], [/^\/nilai/, 'Nilai Saya'],
  [/^\/feedback/, 'Feedback Guru'], [/^\/riwayat/, 'Riwayat Perkembangan'], [/^\/profil/, 'Profil Saya'], [/^\/notifikasi/, 'Notifikasi'],
]

function Notifications() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])
  const ref = useRef(null)
  const unread = items.filter((i) => !i.is_read).length

  const load = () =>
    supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(12)
      .then(({ data }) => setItems(data ?? []))
  useEffect(() => {
    load()
    // Cek notifikasi baru tiap 20 detik dan setiap kali pengguna kembali ke tab
    const t = setInterval(() => document.visibilityState === 'visible' && load(), 20000)
    const onVisible = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
  useEffect(() => {
    const onDoc = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const readAll = async () => {
    await supabase.rpc('mark_notifications_read')
    load()
  }
  const go = async (n) => {
    setOpen(false)
    if (!n.is_read) await supabase.from('notifications').update({ is_read: true }).eq('id', n.id)
    load()
    if (n.link) navigate(n.link)
  }

  return (
    <div className="notif" ref={ref}>
      <button className="icon-btn" onClick={() => setOpen((o) => !o)} aria-label={`Notifikasi${unread ? `, ${unread} belum dibaca` : ''}`}>
        <Bell size={18} />
        {unread > 0 && <span className="notif-dot">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="notif-panel">
          <div className="row" style={{ justifyContent: 'space-between', padding: '12px 14px 8px' }}>
            <strong style={{ fontWeight: 600 }}>Notifikasi</strong>
            {unread > 0 && <button className="link" onClick={readAll}><CheckCheck size={13} style={{ verticalAlign: -2 }} /> Tandai semua dibaca</button>}
          </div>
          <div className="notif-list">
            {items.length === 0 && <p className="small muted" style={{ padding: 14 }}>Belum ada notifikasi.</p>}
            {items.map((n) => (
              <button key={n.id} className={`notif-item ${n.is_read ? '' : 'unread'}`} onClick={() => go(n)}>
                <b>{n.title}</b>
                {n.body && <span>{n.body}</span>}
                <small>{relatif(n.created_at)}</small>
              </button>
            ))}
          </div>
          <button className="link" style={{ padding: 12, width: '100%' }} onClick={() => { setOpen(false); navigate('/notifikasi') }}>Lihat semua</button>
        </div>
      )}
    </div>
  )
}

export default function Layout() {
  const { profile, signOut } = useAuth()
  const { master } = useMaster()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const title = TITLES.find(([re]) => re.test(pathname))?.[1] ?? 'Dashboard'
  const nameParts = (profile?.full_name ?? '').replace(/,.*$/, '').split(' ')
  // "Bu Irna" / "Pak Kusnadi" tetap lengkap, bukan hanya "Bu" / "Pak"
  const firstName = /^(bu|ibu|pak|bapak)$/i.test(nameParts[0]) ? nameParts.slice(0, 2).join(' ') : nameParts[0]
  const items = MENU[profile?.role] ?? []

  return (
    <div className="shell-wrap">
      <div className="shell">
        <aside className={`sidebar ${open ? 'open' : ''}`}>
          <div className="brand">
            <span className="brand-mark">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </span>
            <span className="brand-name small-brand">Monitoring Nilai<br /><span>& Kompetensi</span></span>
          </div>

          <nav className="nav" onClick={() => setOpen(false)}>
            {items.map((it, i) =>
              it.sep ? <div key={i} className="nav-label">{it.sep}</div> : (
                <NavLink key={it.to} to={it.to} end={it.end}>
                  <it.icon size={17} strokeWidth={2} />{it.label}
                </NavLink>
              ),
            )}
            <div className="nav-sep" />
            <NavLink to="/profil"><UserCircle size={17} strokeWidth={2} />Profil Saya</NavLink>
          </nav>

          <div className="sidebar-foot">
            <div className="sidebar-user">
              <Avatar name={profile?.full_name} size="sm" />
              <div style={{ minWidth: 0 }}>
                <strong className="truncate">{profile?.full_name}</strong>
                <small>{ROLE_LABEL[profile?.role]}</small>
              </div>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={async () => { navigate('/login', { replace: true }); await signOut() }}>
              <LogOut size={15} /> Keluar
            </button>
          </div>
        </aside>
        {open && <div className="sidebar-backdrop" onClick={() => setOpen(false)} />}

        <div className="main">
          <header className="topbar">
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <button className="icon-btn menu-btn" onClick={() => setOpen(true)} aria-label="Buka menu"><Menu size={20} /></button>
              <div>
                <p className="welcome">Selamat datang kembali, {firstName} 👋</p>
                <h1 className="page-title">{title}</h1>
              </div>
            </div>
            <div className="topbar-right">
              {master?.activeSemester && <span className="sem-chip" title="Semester aktif">{master.activeSemester.label}</span>}
              <ThemeToggle />
              <Notifications />
              <NavLink to="/profil" className="topbar-user" style={{ color: 'var(--ink)' }}>
                <Avatar name={profile?.full_name} />
                <span>{profile?.full_name}</span>
              </NavLink>
            </div>
          </header>
          <main className="content">
            <Suspense fallback={<Loading />}>
              <Outlet />
            </Suspense>
          </main>
        </div>
      </div>
    </div>
  )
}
