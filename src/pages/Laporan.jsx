import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Download, Printer } from 'lucide-react'
import { useSchoolData, kompetensiUntukKelas, mapelUntukKelas } from '../hooks/useSchoolData'
import { Loading, ErrorBox, JurusanTag, LevelBadge, Empty } from '../components/ui'
import { LevelStat } from '../components/Charts'
import { avg, downloadCSV, fmt, hitungLevel, levelOf, LEVELS, JURUSAN } from '../lib/utils'

const heat = (s) => {
  if (s == null) return {}
  const c = LEVELS[levelOf(s)].color
  return { background: `${c}22`, color: c === '#5b8def' ? '#3466d0' : c === '#14a39a' ? '#0b7d76' : c === '#f5a524' ? '#b8740a' : '#c4404f' }
}

export default function Laporan() {
  const navigate = useNavigate()
  const { data, loading, error } = useSchoolData()
  const [kelasId, setKelasId] = useState('')
  const [mapelId, setMapelId] = useState('')

  useEffect(() => { if (data && !kelasId) setKelasId(data.kelas[0]?.id ?? '') }, [data, kelasId])
  const kelas = data?.kelasById.get(kelasId)
  const mapelOpts = useMemo(() => (data && kelas ? mapelUntukKelas(data.mapel, kelas) : []), [data, kelas])
  useEffect(() => { if (mapelId && !mapelOpts.some((m) => m.id === mapelId)) setMapelId('') }, [mapelOpts, mapelId])

  const report = useMemo(() => {
    if (!data || !kelas) return null
    const murid = data.murid.filter((m) => m.kelas_id === kelasId)
    const kompAll = kompetensiUntukKelas(data, kelas)
    // kolom: kompetensi (jika mapel dipilih) atau mapel (rata-rata per mapel)
    const cols = mapelId
      ? kompAll.filter((k) => k.mapel_id === mapelId).map((k) => ({ id: k.id, label: k.kode_cp, title: k.nama_kompetensi, kompIds: [k.id] }))
      : mapelOpts.map((m) => ({ id: m.id, label: m.kode_mapel, title: m.nama_mapel, kompIds: kompAll.filter((k) => k.mapel_id === m.id).map((k) => k.id) }))
    const allIds = new Set(cols.flatMap((c) => c.kompIds))
    const rows = murid.map((m) => {
      const pen = (data.penByMurid.get(m.id) ?? []).filter((p) => allIds.has(p.kompetensi_id))
      const cells = cols.map((c) => avg(pen.filter((p) => c.kompIds.includes(p.kompetensi_id)).map((p) => p.skor_numerik)))
      return { m, cells, rata: avg(pen.map((p) => p.skor_numerik)), skor: pen.map((p) => p.skor_numerik) }
    }).sort((a, b) => (b.rata ?? -1) - (a.rata ?? -1))
    const colAvg = cols.map((_, i) => avg(rows.map((r) => r.cells[i]).filter((v) => v != null)))
    const allSkor = rows.flatMap((r) => r.skor)
    return { cols, rows, colAvg, rata: avg(allSkor), lv: hitungLevel(allSkor) }
  }, [data, kelas, kelasId, mapelId, mapelOpts])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} />

  const mapel = data.mapelById.get(mapelId)
  const exportCsv = () => {
    downloadCSV(`laporan-${kelas.nama_kelas.replace(/\s+/g, '_')}${mapel ? '-' + mapel.kode_mapel : ''}.csv`, [
      ['Laporan Kompetensi', kelas.nama_kelas, mapel?.nama_mapel ?? 'Semua mapel'],
      [],
      ['No', 'Nama', 'NISN', ...report.cols.map((c) => `${c.label} ${c.title}`), 'Rata-rata', 'Level'],
      ...report.rows.map((r, i) => [i + 1, r.m.nama_lengkap, r.m.nisn_atau_nip, ...r.cells.map((v) => v?.toFixed(1) ?? ''), r.rata?.toFixed(1) ?? '', r.rata != null ? LEVELS[levelOf(r.rata)].label : '']),
      ['', 'Rata-rata kelas', '', ...report.colAvg.map((v) => v?.toFixed(1) ?? ''), report.rata?.toFixed(1) ?? ''],
    ])
  }

  return (
    <>
      <div className="card no-print">
        <div className="toolbar">
          <div className="field" style={{ minWidth: 180 }}>
            <label>Kelas</label>
            <select className="select" value={kelasId} onChange={(e) => setKelasId(e.target.value)}>
              {data.kelas.map((k) => <option key={k.id} value={k.id}>{k.nama_kelas}</option>)}
            </select>
          </div>
          <div className="field" style={{ minWidth: 240 }}>
            <label>Mata pelajaran</label>
            <select className="select" value={mapelId} onChange={(e) => setMapelId(e.target.value)}>
              <option value="">Semua mapel (rata-rata per mapel)</option>
              {mapelOpts.map((m) => <option key={m.id} value={m.id}>{m.nama_mapel}</option>)}
            </select>
          </div>
          <div className="spacer" />
          <button className="btn btn-ghost" onClick={exportCsv} style={{ alignSelf: 'flex-end' }}><Download size={15} /> Ekspor CSV</button>
          <button className="btn btn-primary" onClick={() => window.print()} style={{ alignSelf: 'flex-end' }}><Printer size={15} /> Cetak</button>
        </div>
      </div>

      {report && (
        <div className="grid grid-3">
          <div className="card">
            <div className="card-sub">Kelas</div>
            <div className="row" style={{ marginTop: 6 }}><h3>{kelas.nama_kelas}</h3><JurusanTag kode={kelas.jurusan} /></div>
            <div className="small muted" style={{ marginTop: 4 }}>{JURUSAN[kelas.jurusan]} · TA {kelas.tahun_ajaran}</div>
            <div className="small muted">Wali kelas: {kelas.wali?.nama_lengkap ?? '–'}</div>
          </div>
          <div className="card">
            <div className="card-sub">Rata-rata kelas</div>
            <div className="row" style={{ marginTop: 6 }}><span className="stat-value">{fmt(report.rata)}</span>{report.rata != null && <LevelBadge score={report.rata} />}</div>
            <div className="small muted" style={{ marginTop: 4 }}>{report.rows.length} murid · {mapel ? mapel.nama_mapel : 'semua mapel'}</div>
          </div>
          <div className="card">
            <div className="card-sub" style={{ marginBottom: 10 }}>Sebaran level nilai</div>
            <LevelStat counts={report.lv} />
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-head">
          <div>
            <div className="card-title">Matriks capaian {mapel ? `— ${mapel.nama_mapel}` : ''}</div>
            <div className="card-sub">Diurutkan dari rata-rata tertinggi · warna menunjukkan level</div>
          </div>
        </div>
        {!report || report.rows.length === 0 ? <Empty title="Belum ada murid di kelas ini" /> : (
          <div className="table-wrap">
            <table className="table matrix">
              <thead>
                <tr>
                  <th>#</th><th>Murid</th>
                  {report.cols.map((c) => <th key={c.id} className="num rot" title={c.title}>{c.label}</th>)}
                  <th className="num">Rata</th><th>Level</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((r, i) => (
                  <tr key={r.m.id} className="clickable" onClick={() => navigate(`/murid/${r.m.id}`)}>
                    <td><span className="rank">{i + 1}</span></td>
                    <td style={{ whiteSpace: 'nowrap' }}>{r.m.nama_lengkap}</td>
                    {r.cells.map((v, j) => <td key={j} className="heat" style={heat(v)}>{v == null ? '–' : fmt(v, mapelId ? 0 : 1)}</td>)}
                    <td className="num strong">{fmt(r.rata)}</td>
                    <td><LevelBadge score={r.rata} /></td>
                  </tr>
                ))}
                <tr>
                  <td /><td className="strong">Rata-rata kelas</td>
                  {report.colAvg.map((v, j) => <td key={j} className="num strong">{fmt(v)}</td>)}
                  <td className="num strong">{fmt(report.rata)}</td><td />
                </tr>
              </tbody>
            </table>
          </div>
        )}
        {report && (
          <div className="legend" style={{ marginTop: 14 }}>
            {report.cols.map((c) => <span key={c.id}><span className="code">{c.label}</span> {c.title}</span>)}
          </div>
        )}
      </div>
    </>
  )
}
