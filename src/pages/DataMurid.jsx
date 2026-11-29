import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Search, Download } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useSchoolData, statMurid } from '../hooks/useSchoolData'
import { Loading, ErrorBox, Avatar, JurusanTag, LevelBadge, ScoreBar, Empty } from '../components/ui'
import { JURUSAN, JURUSAN_KODE, TINGKAT, downloadCSV, fmt, levelOf } from '../lib/utils'

export default function DataMurid() {
  const { profile: me } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { data, loading, error } = useSchoolData()
  const [cari, setCari] = useState('')
  const [scope, setScope] = useState(me.role === 'guru' ? 'saya' : 'semua')

  const f = {
    jurusan: params.get('jurusan') ?? '',
    tingkat: params.get('tingkat') ?? '',
    kelas: params.get('kelas') ?? '',
    status: params.get('status') ?? '',
  }
  const setF = (k, val) => {
    const p = new URLSearchParams(params)
    if (val) p.set(k, val)
    else p.delete(k)
    if (k === 'jurusan' || k === 'tingkat') p.delete('kelas')
    setParams(p, { replace: true })
  }

  const rows = useMemo(() => {
    if (!data) return []
    const kompIds = scope === 'saya'
      ? new Set(data.kompetensi.filter((k) => k.mapel?.guru_id === me.id).map((k) => k.id))
      : null
    const term = cari.trim().toLowerCase()
    return data.murid
      .filter((m) => !f.jurusan || m.kelas?.jurusan === f.jurusan)
      .filter((m) => !f.tingkat || m.kelas?.tingkat === f.tingkat)
      .filter((m) => !f.kelas || m.kelas_id === f.kelas)
      .filter((m) => !term || m.nama_lengkap.toLowerCase().includes(term) || (m.nisn_atau_nip ?? '').includes(term))
      .map((m) => ({ m, s: statMurid(data, m.id, kompIds) }))
      .filter((x) => !f.status || (f.status === 'perhatian' ? x.s.rata != null && x.s.rata < 75 : x.s.level === f.status))
  }, [data, f.jurusan, f.tingkat, f.kelas, f.status, cari, scope, me.id])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} />

  const kelasOpts = data.kelas.filter((k) => (!f.jurusan || k.jurusan === f.jurusan) && (!f.tingkat || k.tingkat === f.tingkat))

  const exportCsv = () =>
    downloadCSV('data-murid.csv', [
      ['Nama', 'NISN', 'Kelas', 'Jurusan', 'Kompetensi dinilai', 'Tuntas', 'Rata-rata', 'Level'],
      ...rows.map(({ m, s }) => [m.nama_lengkap, m.nisn_atau_nip, m.kelas?.nama_kelas, m.kelas?.jurusan, s.dinilai, s.tuntas, s.rata?.toFixed(1), s.level]),
    ])

  return (
    <div className="card">
      <div className="card-head" style={{ flexWrap: 'wrap' }}>
        <div>
          <div className="card-title">Daftar murid</div>
          <div className="card-sub">{rows.length} dari {data.murid.length} murid · klik baris untuk melihat rapor kompetensi</div>
        </div>
        <div className="row">
          {me.role === 'guru' && (
            <div className="tabs">
              <button className={scope === 'saya' ? 'active' : ''} onClick={() => setScope('saya')}>Mapel saya</button>
              <button className={scope === 'semua' ? 'active' : ''} onClick={() => setScope('semua')}>Semua mapel</button>
            </div>
          )}
          <button className="btn btn-ghost btn-sm" onClick={exportCsv}><Download size={15} /> CSV</button>
        </div>
      </div>

      <div className="toolbar" style={{ marginBottom: 14 }}>
        <div className="search">
          <Search size={16} />
          <input className="input input-sm" placeholder="Cari nama atau NISN…" value={cari} onChange={(e) => setCari(e.target.value)} />
        </div>
        <select className="select select-sm" value={f.jurusan} onChange={(e) => setF('jurusan', e.target.value)}>
          <option value="">Semua jurusan</option>
          {JURUSAN_KODE.map((j) => <option key={j} value={j}>{j} — {JURUSAN[j]}</option>)}
        </select>
        <select className="select select-sm" value={f.tingkat} onChange={(e) => setF('tingkat', e.target.value)}>
          <option value="">Semua tingkat</option>
          {TINGKAT.map((t) => <option key={t} value={t}>Kelas {t}</option>)}
        </select>
        <select className="select select-sm" value={f.kelas} onChange={(e) => setF('kelas', e.target.value)}>
          <option value="">Semua kelas</option>
          {kelasOpts.map((k) => <option key={k.id} value={k.id}>{k.nama_kelas}</option>)}
        </select>
        <select className="select select-sm" value={f.status} onChange={(e) => setF('status', e.target.value)}>
          <option value="">Semua status</option>
          <option value="perhatian">Perlu perhatian (&lt; 75)</option>
          <option value="mahir">Mahir</option>
          <option value="cakap">Cakap</option>
          <option value="cukup">Cukup</option>
          <option value="perlu_bimbingan">Perlu bimbingan</option>
        </select>
      </div>

      {rows.length === 0 ? <Empty title="Tidak ada murid yang cocok">Coba ubah filter atau kata kunci.</Empty> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Murid</th><th>Kelas</th><th className="num">Dinilai</th><th className="num">Tuntas</th><th>Rata-rata</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map(({ m, s }) => (
                <tr key={m.id} className="clickable" onClick={() => navigate(`/murid/${m.id}`)}>
                  <td><div className="cell-user"><Avatar name={m.nama_lengkap} size="sm" /><div>{m.nama_lengkap}<small>NISN {m.nisn_atau_nip ?? '–'}</small></div></div></td>
                  <td><div className="row">{m.kelas?.nama_kelas ?? <span className="muted">Belum ada kelas</span>}{m.kelas && <JurusanTag kode={m.kelas.jurusan} />}</div></td>
                  <td className="num">{s.dinilai}</td>
                  <td className="num">{s.dinilai ? `${s.tuntas}/${s.dinilai}` : '–'}</td>
                  <td style={{ width: 200 }}><ScoreBar value={s.rata == null ? null : Number(fmt(s.rata).replace(',', '.'))} /></td>
                  <td><LevelBadge level={levelOf(s.rata)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
