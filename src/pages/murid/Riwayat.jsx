import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { Loading, ErrorBox, LevelBadge, Empty } from '../../components/ui'
import { TrendChart } from '../../components/Charts'
import { fmtTanggal, trenBulanan } from '../../lib/utils'

export default function Riwayat() {
  const { profile } = useAuth()
  const [rows, setRows] = useState(null)
  const [error, setError] = useState(null)
  const [mapelId, setMapelId] = useState('')

  useEffect(() => {
    supabase
      .from('riwayat_penilaian')
      .select('*, kompetensi:kompetensi_id (kode_cp, nama_kompetensi, kkm, mapel:mapel_id (id, nama_mapel)), guru:guru_id (nama_lengkap)')
      .eq('murid_id', profile.id)
      .order('tanggal', { ascending: false })
      .order('created_at', { ascending: false })
      .then(({ data, error }) => (error ? setError(error) : setRows(data)))
  }, [profile.id])

  const mapel = useMemo(() => {
    const m = new Map()
    rows?.forEach((r) => r.kompetensi?.mapel && m.set(r.kompetensi.mapel.id, r.kompetensi.mapel.nama_mapel))
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]))
  }, [rows])

  if (error) return <ErrorBox error={error} />
  if (!rows) return <Loading />

  const list = rows.filter((r) => !mapelId || r.kompetensi?.mapel?.id === mapelId)
  const tren = trenBulanan(list)

  return (
    <>
      <div className="card">
        <div className="card-head" style={{ flexWrap: 'wrap' }}>
          <div>
            <div className="card-title">Perkembangan nilai</div>
            <div className="card-sub">{mapelId ? mapel.find(([id]) => id === mapelId)?.[1] : 'Semua mata pelajaran'}</div>
          </div>
          <select className="select select-sm" style={{ width: 'auto' }} value={mapelId} onChange={(e) => setMapelId(e.target.value)}>
            <option value="">Semua mapel</option>
            {mapel.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
          </select>
        </div>
        {tren.length ? <TrendChart data={tren} /> : <Empty />}
      </div>

      <div className="card">
        <div className="card-head"><span className="card-title">Riwayat penilaian ({list.length})</span></div>
        {list.length === 0 ? <Empty title="Belum ada riwayat penilaian" /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Tanggal</th><th>Kompetensi</th><th>Mapel</th><th className="num">Skor</th><th>Level</th><th>Umpan balik</th></tr></thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id}>
                    <td className="small" style={{ whiteSpace: 'nowrap' }}>{fmtTanggal(r.tanggal)}</td>
                    <td><span className="code">{r.kompetensi?.kode_cp}</span><div style={{ marginTop: 3 }}>{r.kompetensi?.nama_kompetensi}</div></td>
                    <td className="small">{r.kompetensi?.mapel?.nama_mapel}</td>
                    <td className="num strong">{r.skor_numerik}</td>
                    <td><LevelBadge level={r.level} /></td>
                    <td className="small">{r.catatan ? <>“{r.catatan}”<div className="muted">{r.guru?.nama_lengkap}</div></> : <span className="muted">–</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}
