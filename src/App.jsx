import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { Loading, ToastProvider } from './components/ui'
import Layout from './components/Layout'
import Login from './pages/Login'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const DataMurid = lazy(() => import('./pages/DataMurid'))
const DetailMurid = lazy(() => import('./pages/DetailMurid'))
const InputPenilaian = lazy(() => import('./pages/InputPenilaian'))
const Laporan = lazy(() => import('./pages/Laporan'))
const Kelas = lazy(() => import('./pages/admin/Kelas'))
const Mapel = lazy(() => import('./pages/Mapel'))
const Pengguna = lazy(() => import('./pages/admin/Pengguna'))
const Riwayat = lazy(() => import('./pages/murid/Riwayat'))
const Profil = lazy(() => import('./pages/Profil'))

function Protected({ roles, children }) {
  const { session, profile, profileError, loading, signOut } = useAuth()
  const location = useLocation()
  if (loading) return <Loading label="Menyiapkan CekKom…" />
  if (!session) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  if (!profile) {
    return (
      <div className="login-page">
        <div className="card center" style={{ maxWidth: 420 }}>
          <h3>Profil tidak ditemukan</h3>
          <p className="muted small" style={{ margin: '8px 0 16px' }}>{profileError ?? 'Akun ini belum memiliki profil. Hubungi admin sekolah.'}</p>
          <button className="btn btn-primary" onClick={signOut}>Keluar</button>
        </div>
      </div>
    )
  }
  if (roles && !roles.includes(profile.role)) return <Navigate to="/" replace />
  return children
}

const STAFF = ['admin', 'guru']

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route element={<Protected><Layout /></Protected>}>
              <Route index element={<Dashboard />} />
              <Route path="murid" element={<Protected roles={STAFF}><DataMurid /></Protected>} />
              <Route path="murid/:id" element={<Protected roles={STAFF}><DetailMurid /></Protected>} />
              <Route path="penilaian" element={<Protected roles={STAFF}><InputPenilaian /></Protected>} />
              <Route path="laporan" element={<Protected roles={STAFF}><Laporan /></Protected>} />
              <Route path="mapel" element={<Protected roles={STAFF}><Mapel /></Protected>} />
              <Route path="kelas" element={<Protected roles={['admin']}><Kelas /></Protected>} />
              <Route path="pengguna" element={<Protected roles={['admin']}><Pengguna /></Protected>} />
              <Route path="riwayat" element={<Protected roles={['murid']}><Riwayat /></Protected>} />
              <Route path="profil" element={<Profil />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
