import { Suspense, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Users, PenLine, FileBarChart, School, BookOpen, UserCog,
  History, UserCircle, LogOut, Menu, Bell, Search,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { Avatar, Loading } from './ui'
import { ROLE_LABEL } from '../lib/utils'

const MENU = {
  admin: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/murid', label: 'Data Murid', icon: Users },
    { to: '/penilaian', label: 'Input Penilaian', icon: PenLine },
    { to: '/laporan', label: 'Laporan', icon: FileBarChart },
    { sep: 'Data Master' },
    { to: '/kelas', label: 'Kelas', icon: School },
    { to: '/mapel', label: 'Mapel & Kompetensi', icon: BookOpen },
    { to: '/pengguna', label: 'Pengguna', icon: UserCog },
  ],
  guru: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/murid', label: 'Data Murid', icon: Users },
    { to: '/penilaian', label: 'Input Penilaian', icon: PenLine },
    { to: '/laporan', label: 'Laporan', icon: FileBarChart },
    { sep: true },
    { to: '/mapel', label: 'Mapel & Kompetensi', icon: BookOpen },
  ],
  murid: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/riwayat', label: 'Riwayat Nilai', icon: History },
  ],
}

const TITLES = [
  [/^\/$/, 'Dashboard'],
  [/^\/murid\/.+/, 'Detail Murid'],
  [/^\/murid/, 'Data Murid'],
  [/^\/penilaian/, 'Input Penilaian'],
  [/^\/laporan/, 'Laporan Kompetensi'],
  [/^\/kelas/, 'Data Kelas'],
  [/^\/mapel/, 'Mapel & Kompetensi'],
  [/^\/pengguna/, 'Kelola Pengguna'],
  [/^\/riwayat/, 'Riwayat Nilai'],
  [/^\/profil/, 'Profil Saya'],
]

export default function Layout() {
  const { profile, signOut } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const title = TITLES.find(([re]) => re.test(pathname))?.[1] ?? 'CekKom'
  const firstName = (profile?.nama_lengkap ?? '').replace(/,.*$/, '').split(' ')[0]
  const items = MENU[profile?.role] ?? []

  return (
    <div className="shell-wrap">
      <div className="shell">
        <aside className={`sidebar ${open ? 'open' : ''}`}>
          <div className="brand">
            <span className="brand-mark">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </span>
            <span className="brand-name">Cek<span>Kom</span></span>
          </div>

          <nav className="nav" onClick={() => setOpen(false)}>
            {items.map((it, i) =>
              it.sep ? (
                typeof it.sep === 'string'
                  ? <div key={i} className="nav-label">{it.sep}</div>
                  : <div key={i} className="nav-sep" />
              ) : (
                <NavLink key={it.to} to={it.to} end={it.end}>
                  <it.icon size={17} strokeWidth={2} />
                  {it.label}
                </NavLink>
              ),
            )}
            <div className="nav-sep" />
            <NavLink to="/profil"><UserCircle size={17} strokeWidth={2} />Profil Saya</NavLink>
          </nav>

          <div className="sidebar-foot">
            <div className="sidebar-user">
              <Avatar name={profile?.nama_lengkap} size="sm" />
              <div style={{ minWidth: 0 }}>
                <strong className="truncate">{profile?.nama_lengkap}</strong>
                <small>{ROLE_LABEL[profile?.role]}{profile?.kelas ? ` · ${profile.kelas.nama_kelas}` : ''}</small>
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
              {profile?.role !== 'murid' && (
                <button className="icon-btn" onClick={() => navigate('/murid')} aria-label="Cari murid"><Search size={18} /></button>
              )}
              <button className="icon-btn" onClick={() => navigate(profile?.role === 'murid' ? '/riwayat' : '/laporan')} aria-label="Notifikasi"><Bell size={18} /></button>
              <NavLink to="/profil" className="topbar-user" style={{ color: 'var(--ink)' }}>
                <Avatar name={profile?.nama_lengkap} />
                <span>{profile?.nama_lengkap}</span>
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
