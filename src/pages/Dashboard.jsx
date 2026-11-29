import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Gauge, Target, Users, AlertTriangle, CalendarDays, BookOpen } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useSchoolData, statMurid } from '../hooks/useSchoolData'
import { StatCard, CtaCard, Loading, ErrorBox, Avatar, JurusanTag, LevelBadge, ScoreBar, Empty } from '../components/ui'
import { TrendChart, ScoreBars, LevelStat } from '../components/Charts'
import MuridReport from '../components/MuridReport'
import { avg, fmt, fmtTanggal, hitungLevel, trenBulanan, JURUSAN_KODE, LEVEL_KEYS, levelOf } from '../lib/utils'

export default function Dashboard() {
  const { profile } = useAuth()
  if (profile.role === 'murid') return <MuridReport muridId={profile.id} self />
  return <StaffDashboard me={profile} />
}

function StaffDashboard({ me }) {
  const navigate = useNavigate()
  const { data, loading, error } = useSchoolData({ riwayat: true })
  const isGuru = me.role === 'guru'

  const view = useMemo(() => {
    if (!data) return null
    const mapelSaya = isGuru ? data.mapel.filter((m) => m.guru_id === me.id) : data.mapel
    const kompIds = new Set(data.kompetensi.filter((k) => mapelSaya.some((m) => m.id === k.mapel_id)).map((k) => k.id))
    const pen = data.penilaian.filter((p) => kompIds.has(p.kompetensi_id))
    const riw = data.riwayat.filter((r) => kompIds.has(r.kompetensi_id))

    const perMurid = data.murid
      .map((m) => ({ m, s: statMurid(data, m.id, kompIds) }))
      .filter((x) => x.s.dinilai > 0)
    const tuntas = pen.filter((p) => p.skor_numerik >= (data.kompById.get(p.kompetensi_id)?.kkm ?? 75)).length

    const kelasRank = data.kelas
      .map((k) => {
        const ms = perMurid.filter((x) => x.m.kelas_id === k.id)
        const skor = pen.filter((p) => data.muridById.get(p.murid_id)?.kelas_id === k.id).map((p) => p.skor_numerik)
        return { k, murid: ms.length, lv: hitungLevel(skor), rata: avg(skor) }
      })
      .filter((r) => r.rata != null)
      .sort((a, b) => b.rata - a.rata)

    const perJurusan = JURUSAN_KODE.map((j) => {
      const skor = pen.filter((p) => data.muridById.get(p.murid_id)?.kelas?.jurusan === j).map((p) => p.skor_numerik)
      return { nama: j, rata: avg(skor) }
    }).filter((x) => x.rata != null)

    const perKomp = [...kompIds]
      .map((id) => {
        const k = data.kompById.get(id)
        const skor = pen.filter((p) => p.kompetensi_id === id).map((p) => p.skor_numerik)
        return { nama: k.kode_cp, full: k.nama_kompetensi, rata: avg(skor) }
      })
      .filter((x) => x.rata != null)
      .sort((a, b) => a.rata - b.rata)

    const terakhir = riw.reduce((a, r) => (r.tanggal > a ? r.tanggal : a), '')
    const sesiTerakhir = riw.filter((r) => r.tanggal === terakhir)

    return {
      mapelSaya, pen, perMurid, kelasRank, perJurusan, perKomp,
      rata: avg(pen.map((p) => p.skor_numerik)),
      tuntasPct: pen.length ? (tuntas / pen.length) * 100 : null,
      lv: hitungLevel(pen.map((p) => p.skor_numerik)),
      perhatian: perMurid.filter((x) => x.s.rata < 75).sort((a, b) => a.s.rata - b.s.rata),
      tren: trenBulanan(riw),
      terakhir, sesiTerakhir,
    }
  }, [data, isGuru, me.id])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} />
  const v = view

  if (isGuru && v.mapelSaya.length === 0) {
    return (
      <div className="card">
        <Empty title="Anda belum mengampu mata pelajaran">Minta admin menetapkan Anda sebagai pengampu mapel di menu Mapel & Kompetensi.</Empty>
      </div>
    )
  }

  return (
    <>
      <div className="grid grid-main">
        {/* Kolom kiri */}
        <div className="stack">
          <div className="card">
            <div className="card-head">
              <span className="card-title">Sesi penilaian terakhir</span>
              <button className="link" onClick={() => navigate('/penilaian')}>Input penilaian</button>
            </div>
            <div className="row wrap" style={{ gap: 14 }}>
              <span className="row small muted"><CalendarDays size={15} color="#1a8f8c" />{v.terakhir ? fmtTanggal(v.terakhir, true) : 'Belum ada'}</span>
              <span className="muted small">·</span>
              <span className="small muted">{v.sesiTerakhir.length} nilai dicatat</span>
            </div>
            <div className="row wrap" style={{ marginTop: 14, gap: 8 }}>
              {(isGuru ? v.mapelSaya : v.mapelSaya.slice(0, 6)).map((m) => (
                <span key={m.id} className="badge no-dot" style={{ background: 'rgba(255,255,255,0.75)', color: 'var(--ink-2)' }}>
                  <BookOpen size={13} color="#1a8f8c" /> {m.nama_mapel} <JurusanTag kode={m.jurusan} />
                </span>
              ))}
              {!isGuru && v.mapelSaya.length > 6 && <span className="small muted">+{v.mapelSaya.length - 6} mapel lain</span>}
            </div>
          </div>

          <div className="card">
            <div className="card-head">
              <span className="card-title">Peringkat kelas</span>
              <button className="link" onClick={() => navigate('/laporan')}>Lihat semua</button>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>#</th><th>Kelas</th><th className="num">Murid</th><th className="num">Mhr</th><th className="num">Ckp</th><th className="num">Ckp−</th><th className="num">PB</th><th className="num">Rata</th></tr>
                </thead>
                <tbody>
                  {v.kelasRank.slice(0, 8).map((r, i) => (
                    <tr key={r.k.id} className="clickable" onClick={() => navigate(`/murid?kelas=${r.k.id}`)}>
                      <td><span className="rank">{i + 1}</span></td>
                      <td><div className="row"><span className="strong">{r.k.nama_kelas}</span><JurusanTag kode={r.k.jurusan} /></div></td>
                      <td className="num">{r.murid}</td>
                      {LEVEL_KEYS.map((lk) => <td key={lk} className="num">{r.lv[lk]}</td>)}
                      <td className="num strong">{fmt(r.rata)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="small muted" style={{ marginTop: 10 }}>Mhr = Mahir · Ckp = Cakap · Ckp− = Cukup · PB = Perlu Bimbingan (jumlah nilai)</p>
          </div>
        </div>

        {/* Kolom kanan */}
        <div className="stack">
          <div className="card">
            <div className="card-head">
              <span className="card-title">Statistik capaian</span>
              <button className="link" onClick={() => navigate('/laporan')}>Lihat laporan</button>
            </div>
            <LevelStat counts={v.lv} />
          </div>

          <div className="grid grid-2">
            <StatCard icon={Gauge} tone="violet" label="Rata-rata skor" value={fmt(v.rata)} hint={isGuru ? 'Mapel yang Anda ampu' : 'Seluruh sekolah'} />
            <StatCard icon={Target} tone="pink" label="Tuntas KKM" value={fmt(v.tuntasPct, 0)} unit="%" hint={`${v.pen.length} nilai kompetensi`} />
            <StatCard icon={Users} tone="amber" label="Murid dinilai" value={v.perMurid.length} hint={`${data.kelas.length} kelas aktif`} />
            <StatCard icon={AlertTriangle} tone="teal" label="Perlu perhatian" value={v.perhatian.length} hint="Rata-rata di bawah 75" />
          </div>

          {isGuru ? (
            <CtaCard kicker="Jangan lupa" title="Isi penilaian kompetensi minggu ini" action="Ke halaman penilaian" onAction={() => navigate('/penilaian')} />
          ) : (
            <CtaCard kicker="Data master" title="Kelola akun guru & murid" action="Ke kelola pengguna" onAction={() => navigate('/pengguna')} />
          )}
        </div>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div className="card-head">
            <div>
              <div className="card-title">Tren rata-rata bulanan</div>
              <div className="card-sub">Berdasarkan seluruh riwayat penilaian</div>
            </div>
          </div>
          {v.tren.length ? <TrendChart data={v.tren} /> : <Empty />}
        </div>
        <div className="card">
          <div className="card-head">
            <div>
              <div className="card-title">{isGuru ? 'Rata-rata per kompetensi' : 'Rata-rata per jurusan'}</div>
              <div className="card-sub">Garis merah = KKM 75</div>
            </div>
          </div>
          <ScoreBars data={isGuru ? v.perKomp : v.perJurusan} />
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div>
            <div className="card-title">Murid perlu perhatian</div>
            <div className="card-sub">Rata-rata kompetensi di bawah KKM — prioritaskan untuk bimbingan</div>
          </div>
          <button className="link" onClick={() => navigate('/murid?status=perhatian')}>Lihat semua</button>
        </div>
        {v.perhatian.length === 0 ? (
          <Empty title="Semua murid sudah mencapai KKM 🎉" />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Murid</th><th>Kelas</th><th className="num">Tuntas</th><th>Rata-rata</th><th>Status</th></tr></thead>
              <tbody>
                {v.perhatian.slice(0, 6).map(({ m, s }) => (
                  <tr key={m.id} className="clickable" onClick={() => navigate(`/murid/${m.id}`)}>
                    <td><div className="cell-user"><Avatar name={m.nama_lengkap} size="sm" /><div>{m.nama_lengkap}<small>{m.nisn_atau_nip}</small></div></div></td>
                    <td><div className="row">{m.kelas?.nama_kelas ?? '–'}</div></td>
                    <td className="num">{s.tuntas}/{s.dinilai}</td>
                    <td style={{ width: 200 }}><ScoreBar value={s.rata} /></td>
                    <td><LevelBadge level={levelOf(s.rata)} /></td>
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
