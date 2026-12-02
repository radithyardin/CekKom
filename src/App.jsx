import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { MasterProvider, useMaster } from './context/MasterContext'
import { ErrorBox, Loading, ToastProvider } from './components/ui'
import Layout from './components/Layout'
import Login from './pages/Login'
import GantiPasswordAwal from './pages/GantiPasswordAwal'

const P = (f) => lazy(f)
const pages = {
  AdminDashboard: P(() => import('./pages/admin/Dashboard')),
  Pengguna: P(() => import('./pages/admin/Pengguna')),
  DataGuru: P(() => import('./pages/admin/DataGuru')),
  DataSiswa: P(() => import('./pages/admin/DataSiswa')),
  Program: P(() => import('./pages/admin/Program')),
  Kelas: P(() => import('./pages/admin/Kelas')),
  TahunAjaran: P(() => import('./pages/admin/TahunAjaran')),
  Mapel: P(() => import('./pages/admin/Mapel')),
  Kompetensi: P(() => import('./pages/admin/Kompetensi')),
  JenisPenilaian: P(() => import('./pages/admin/JenisPenilaian')),
  Penugasan: P(() => import('./pages/admin/Penugasan')),
  Monitoring: P(() => import('./pages/admin/Monitoring')),
  Koreksi: P(() => import('./pages/admin/Koreksi')),
  Laporan: P(() => import('./pages/admin/Laporan')),
  LogAktivitas: P(() => import('./pages/admin/LogAktivitas')),
  GuruDashboard: P(() => import('./pages/guru/Dashboard')),
  KelasSaya: P(() => import('./pages/guru/KelasSaya')),
  KelasDetail: P(() => import('./pages/guru/KelasDetail')),
  MapelSaya: P(() => import('./pages/guru/MapelSaya')),
  AssessmentEditor: P(() => import('./pages/guru/AssessmentEditor')),
  RiwayatPenilaian: P(() => import('./pages/guru/RiwayatPenilaian')),
  MonitoringSiswa: P(() => import('./pages/guru/MonitoringSiswa')),
  PortofolioSiswa: P(() => import('./pages/guru/PortofolioSiswa')),
  SiswaDashboard: P(() => import('./pages/siswa/Dashboard')),
  NilaiSaya: P(() => import('./pages/siswa/NilaiSaya')),
  KompetensiSaya: P(() => import('./pages/siswa/KompetensiSaya')),
  Portofolio: P(() => import('./pages/siswa/Portofolio')),
  Feedback: P(() => import('./pages/siswa/Feedback')),
  Riwayat: P(() => import('./pages/siswa/Riwayat')),
  StudentProfile: P(() => import('./pages/StudentProfile')),
  Profil: P(() => import('./pages/Profil')),
  Notifikasi: P(() => import('./pages/Notifikasi')),
}

function Gate({ roles, children }) {
  const { profile } = useAuth()
  if (roles && !roles.includes(profile.role)) return <Navigate to="/" replace />
  return children
}

function MasterGate({ children }) {
  const { master, error, reload } = useMaster()
  if (error) return <div className="login-page"><div className="card" style={{ maxWidth: 460 }}><ErrorBox error={error} onRetry={reload} /></div></div>
  if (!master) return <Loading label="Memuat data sekolah…" />
  return children
}

function Protected({ children }) {
  const { session, profile, profileError, loading, signOut } = useAuth()
  const location = useLocation()
  if (loading) return <Loading label="Menyiapkan aplikasi…" />
  if (!session) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  if (!profile || profileError) {
    return (
      <div className="login-page">
        <div className="card center" style={{ maxWidth: 420 }}>
          <h3>Akses tidak tersedia</h3>
          <p className="muted small" style={{ margin: '8px 0 16px' }}>{profileError ?? 'Akun ini belum memiliki profil. Hubungi admin sekolah.'}</p>
          <button className="btn btn-primary" onClick={signOut}>Keluar</button>
        </div>
      </div>
    )
  }
  if (profile.must_change_password) return <GantiPasswordAwal />
  return <MasterProvider><MasterGate>{children}</MasterGate></MasterProvider>
}

function Home() {
  const { profile } = useAuth()
  const C = { admin: pages.AdminDashboard, guru: pages.GuruDashboard, siswa: pages.SiswaDashboard }[profile.role]
  return <C />
}

const A = ['admin']
const G = ['guru']
const S = ['siswa']
const STAFF = ['admin', 'guru']
const R = (path, Comp, roles) => <Route path={path} element={<Gate roles={roles}><Comp /></Gate>} />

export default function App() {
  const p = pages
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route element={<Protected><Layout /></Protected>}>
                <Route index element={<Home />} />
                {R('pengguna', p.Pengguna, A)}
                {R('guru', p.DataGuru, A)}
                {R('siswa', p.DataSiswa, A)}
                {R('siswa/:id', p.StudentProfile, STAFF)}
                {R('program', p.Program, A)}
                {R('kelas', p.Kelas, A)}
                {R('tahun-ajaran', p.TahunAjaran, A)}
                {R('mapel', p.Mapel, A)}
                {R('kompetensi', p.Kompetensi, A)}
                {R('jenis-penilaian', p.JenisPenilaian, A)}
                {R('penugasan', p.Penugasan, A)}
                {R('monitoring', p.Monitoring, A)}
                {R('koreksi', p.Koreksi, A)}
                {R('laporan', p.Laporan, A)}
                {R('log', p.LogAktivitas, A)}
                {R('kelas-saya', p.KelasSaya, G)}
                {R('kelas-saya/:id', p.KelasDetail, G)}
                {R('mapel-saya', p.MapelSaya, G)}
                <Route path="input-nilai" element={<Gate roles={G}><p.AssessmentEditor kind="akademik" /></Gate>} />
                <Route path="penilaian-kompetensi" element={<Gate roles={G}><p.AssessmentEditor kind="kompetensi" /></Gate>} />
                {R('riwayat-penilaian', p.RiwayatPenilaian, G)}
                {R('monitoring-siswa', p.MonitoringSiswa, G)}
                {R('portofolio-siswa', p.PortofolioSiswa, G)}
                {R('nilai', p.NilaiSaya, S)}
                {R('kompetensi-saya', p.KompetensiSaya, S)}
                {R('portofolio', p.Portofolio, S)}
                {R('feedback', p.Feedback, S)}
                {R('riwayat', p.Riwayat, S)}
                {R('profil', p.Profil)}
                {R('notifikasi', p.Notifikasi)}
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
