import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Gauge, Target, TrendingUp, Trophy, ArrowLeft, Printer, Pencil, MessageSquareText, ArrowUpRight, ArrowDownRight, Minus } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { StatCard, CtaCard, Loading, ErrorBox, Avatar, JurusanTag, LevelBadge, ScoreBar, Empty, FormModal, useToast } from './ui'
import { TrendChart, KategoriRadar, LevelStat } from './Charts'
import { avg, fmt, fmtTanggal, hitungLevel, trenBulanan, KATEGORI, LEVEL_KEYS, levelOf, todayISO, JURUSAN } from '../lib/utils'

const q = async (p) => {
  const { data, error } = await p
  if (error) throw error
  return data
}

export default function MuridReport({ muridId, self = false }) {
  const { profile: me } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [raw, setRaw] = useState(null)
  const [error, setError] = useState(null)
  const [edit, setEdit] = useState(null)

  const load = useCallback(async () => {
    try {
      const [prof, pen, riw, komp] = await Promise.all([
        q(supabase.from('profiles').select('*, kelas:kelas_id (*, wali:wali_kelas_id (nama_lengkap))').eq('id', muridId).single()),
        q(supabase.from('penilaian_kompetensi').select('*, guru:guru_id (nama_lengkap)').eq('murid_id', muridId)),
        q(supabase.from('riwayat_penilaian').select('*').eq('murid_id', muridId).order('tanggal').order('created_at')),
        q(supabase.from('kompetensi').select('*, mapel:mapel_id (*, guru:guru_id (id, nama_lengkap))').order('kode_cp')),
      ])
      setRaw({ prof, pen, riw, komp })
    } catch (e) {
      setError(e)
    }
  }, [muridId])
  useEffect(() => { load() }, [load])

  const v = useMemo(() => {
    if (!raw) return null
    const { prof, pen, riw, komp } = raw
    const penBy = new Map(pen.map((p) => [p.kompetensi_id, p]))
    const relevan = komp.filter((k) => !k.mapel?.jurusan || k.mapel.jurusan === prof.kelas?.jurusan || penBy.has(k.id))
    const riwBy = new Map()
    for (const r of riw) {
      if (!riwBy.has(r.kompetensi_id)) riwBy.set(r.kompetensi_id, [])
      riwBy.get(r.kompetensi_id).push(r)
    }

    const mapelMap = new Map()
    for (const k of relevan) {
      const key = k.mapel_id
      if (!mapelMap.has(key)) mapelMap.set(key, { mapel: k.mapel, items: [] })
      const p = penBy.get(k.id)
      const hist = riwBy.get(k.id) ?? []
      const prev = hist.length >= 2 ? hist[hist.length - 2].skor_numerik : null
      mapelMap.get(key).items.push({ k, p, delta: p && prev != null ? p.skor_numerik - prev : null })
    }
    const perMapel = [...mapelMap.values()]
      .map((g) => {
        const skor = g.items.filter((i) => i.p).map((i) => i.p.skor_numerik)
        return { ...g, rata: avg(skor), lv: hitungLevel(skor) }
      })
      .sort((a, b) => (b.rata ?? -1) - (a.rata ?? -1))

    const skorAll = pen.map((p) => p.skor_numerik)
    const kompBy = new Map(komp.map((k) => [k.id, k]))
    const tuntas = pen.filter((p) => p.skor_numerik >= (kompBy.get(p.kompetensi_id)?.kkm ?? 75)).length
    const terkuat = [...pen].sort((a, b) => b.skor_numerik - a.skor_numerik)[0]
    const tren = trenBulanan(riw)
    const radar = KATEGORI.map((kat) => {
      const ks = relevan.filter((k) => k.kategori === kat)
      const skor = ks.map((k) => penBy.get(k.id)?.skor_numerik).filter((s) => s != null)
      return { kategori: kat, skor: avg(skor) ?? 0, kkm: avg(ks.map((k) => k.kkm)) ?? 75, n: skor.length }
    }).filter((r) => r.n > 0)
    const umpanBalik = pen
      .filter((p) => p.catatan_umpan_balik)
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || (a.skor_numerik - b.skor_numerik))
      .slice(0, 4)
      .map((p) => ({ ...p, k: kompBy.get(p.kompetensi_id) }))

    return {
      prof, perMapel, relevan, tren, radar, umpanBalik,
      rata: avg(skorAll), tuntas, dinilai: pen.length,
      lv: hitungLevel(skorAll),
      naik: tren.length >= 2 ? tren[tren.length - 1].rata - tren[0].rata : null,
      terkuat: terkuat ? kompBy.get(terkuat.kompetensi_id) : null,
      terkuatSkor: terkuat?.skor_numerik,
    }
  }, [raw])

  if (error) return <ErrorBox error={error} />
  if (!v) return <Loading />

  const canEdit = (k) => !self && (me.role === 'admin' || k.mapel?.guru_id === me.id)

  const simpan = async (f) => {
    const skor = Number(f.skor)
    if (!(skor >= 1 && skor <= 100)) throw new Error('Skor harus 1–100.')
    const { k } = edit
    const { error } = await supabase.from('penilaian_kompetensi').upsert({
      murid_id: muridId,
      kompetensi_id: k.id,
      guru_id: me.role === 'guru' ? me.id : (k.mapel?.guru_id ?? me.id),
      skor_numerik: skor,
      level: levelOf(skor),
      tanggal: f.tanggal,
      catatan_umpan_balik: f.catatan ?? '',
    }, { onConflict: 'murid_id,kompetensi_id' })
    if (error) throw error
    toast('Nilai berhasil disimpan')
    load()
  }

  const { prof } = v
  return (
    <>
      {!self && (
        <div className="card">
          <div className="profile-head">
            <Avatar name={prof.nama_lengkap} size="lg" />
            <div style={{ flex: 1, minWidth: 200 }}>
              <h2>{prof.nama_lengkap}</h2>
              <div className="meta">
                <span>NISN {prof.nisn_atau_nip ?? '–'}</span>·
                <span>{prof.kelas?.nama_kelas ?? 'Belum ada kelas'}</span>
                {prof.kelas && <JurusanTag kode={prof.kelas.jurusan} />}·
                <span>Wali kelas: {prof.kelas?.wali?.nama_lengkap ?? '–'}</span>
              </div>
            </div>
            <div className="row no-print">
              <button className="btn btn-ghost btn-sm" onClick={() => navigate(-1)}><ArrowLeft size={15} /> Kembali</button>
              <button className="btn btn-ghost btn-sm" onClick={() => window.print()}><Printer size={15} /> Cetak rapor</button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-main">
        <div className="stack">
          <div className="card">
            <div className="card-head">
              <span className="card-title">{self ? 'Umpan balik guru terbaru' : 'Catatan guru terbaru'}</span>
              {self && <button className="link" onClick={() => navigate('/riwayat')}>Lihat semua</button>}
            </div>
            {v.umpanBalik.length === 0 ? <Empty title="Belum ada umpan balik" /> : (
              <div className="stack" style={{ gap: 10 }}>
                {v.umpanBalik.map((u) => (
                  <div key={u.id} className="feedback">
                    <div className="row" style={{ justifyContent: 'space-between' }}>
                      <span className="small" style={{ fontWeight: 500 }}><MessageSquareText size={13} color="#1a8f8c" style={{ verticalAlign: -2, marginRight: 6 }} />{u.k?.nama_kompetensi}</span>
                      <LevelBadge level={u.level} />
                    </div>
                    <span className="small">“{u.catatan_umpan_balik}”</span>
                    <small>{u.guru?.nama_lengkap ?? 'Guru'} · {fmtTanggal(u.tanggal)}</small>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-head">
              <span className="card-title">Capaian per mata pelajaran</span>
              <span className="card-sub">{self ? `${prof.kelas?.nama_kelas ?? ''} · ${JURUSAN[prof.kelas?.jurusan] ?? ''}` : ''}</span>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>#</th><th>Mapel</th>{LEVEL_KEYS.map((k) => <th key={k} className="num">{{ mahir: 'Mhr', cakap: 'Ckp', cukup: 'Ckp−', perlu_bimbingan: 'PB' }[k]}</th>)}<th className="num">Rata</th></tr></thead>
                <tbody>
                  {v.perMapel.map((g, i) => (
                    <tr key={g.mapel?.id ?? i}>
                      <td><span className="rank">{i + 1}</span></td>
                      <td><div className="row"><span className="strong">{g.mapel?.nama_mapel}</span><JurusanTag kode={g.mapel?.jurusan} /></div></td>
                      {LEVEL_KEYS.map((k) => <td key={k} className="num">{g.lv[k]}</td>)}
                      <td className="num strong">{fmt(g.rata)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="stack">
          <div className="card">
            <div className="card-head"><span className="card-title">Statistik capaian kompetensi</span></div>
            <LevelStat counts={v.lv} />
          </div>
          <div className="grid grid-2">
            <StatCard icon={Gauge} tone="violet" label="Rata-rata" value={fmt(v.rata)} hint={v.rata != null ? <LevelBadge score={v.rata} /> : null} />
            <StatCard icon={Target} tone="pink" label="Tuntas KKM" value={v.tuntas} unit={`/${v.relevan.length}`} hint="Kompetensi tuntas" />
            <StatCard icon={TrendingUp} tone="amber" label="Perkembangan" value={v.naik == null ? '–' : `${v.naik >= 0 ? '+' : ''}${fmt(v.naik)}`} hint="Sejak penilaian pertama" />
            <StatCard icon={Trophy} tone="teal" label="Terkuat" value={v.terkuatSkor ?? '–'} hint={v.terkuat?.nama_kompetensi ?? 'Belum ada nilai'} />
          </div>
          {self ? (
            <CtaCard kicker="Terus berkembang" title="Lihat riwayat nilai lengkapmu" action="Buka riwayat" onAction={() => navigate('/riwayat')} />
          ) : (
            <CtaCard kicker="Tindak lanjut" title={v.rata != null && v.rata < 75 ? 'Jadwalkan sesi bimbingan' : 'Pertahankan capaian murid'} action="Input penilaian" onAction={() => navigate('/penilaian')} />
          )}
        </div>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div className="card-head"><div><div className="card-title">Profil kompetensi per kategori</div><div className="card-sub">Garis putus merah = rata-rata KKM</div></div></div>
          {v.radar.length >= 3 ? <KategoriRadar data={v.radar} /> : <Empty title="Data belum cukup" />}
        </div>
        <div className="card">
          <div className="card-head"><div><div className="card-title">Tren perkembangan</div><div className="card-sub">Rata-rata nilai per bulan</div></div></div>
          {v.tren.length ? <TrendChart data={v.tren} height={260} /> : <Empty />}
        </div>
      </div>

      {v.perMapel.map((g) => (
        <div className="card" key={g.mapel?.id}>
          <div className="card-head">
            <div>
              <div className="row"><span className="card-title">{g.mapel?.nama_mapel}</span><JurusanTag kode={g.mapel?.jurusan} /></div>
              <div className="card-sub">Pengampu: {g.mapel?.guru?.nama_lengkap ?? '–'}</div>
            </div>
            <span className="card-sub">Rata-rata <b style={{ color: 'var(--ink)' }}>{fmt(g.rata)}</b></span>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Kompetensi</th><th>Kategori</th><th className="num">KKM</th><th>Skor</th><th className="num">Δ</th><th>Level</th><th>Dinilai</th>{!self && <th />}</tr></thead>
              <tbody>
                {g.items.map(({ k, p, delta }) => (
                  <tr key={k.id}>
                    <td><span className="code">{k.kode_cp}</span><div style={{ marginTop: 4 }}>{k.nama_kompetensi}</div>
                      {p?.catatan_umpan_balik && <div className="small muted">“{p.catatan_umpan_balik}”</div>}</td>
                    <td className="small">{k.kategori}</td>
                    <td className="num">{k.kkm}</td>
                    <td style={{ width: 170 }}><ScoreBar value={p?.skor_numerik ?? null} /></td>
                    <td className="num"><Delta d={delta} /></td>
                    <td><LevelBadge level={p?.level} /></td>
                    <td className="small muted">{p ? fmtTanggal(p.tanggal) : '–'}</td>
                    {!self && (
                      <td className="no-print">
                        {canEdit(k) && <button className="btn btn-ghost btn-icon" title="Ubah nilai" onClick={() => setEdit({ k, p })}><Pencil size={14} /></button>}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      <FormModal open={!!edit} title="Ubah nilai kompetensi" onClose={() => setEdit(null)} onSubmit={simpan}>
        {edit && (
          <>
            <div className="alert alert-info"><b>{edit.k.kode_cp}</b> · {edit.k.nama_kompetensi}</div>
            <div className="form-grid">
              <div className="field"><label>Skor (1–100)</label><input className="input" name="skor" type="number" min="1" max="100" defaultValue={edit.p?.skor_numerik ?? ''} required autoFocus /></div>
              <div className="field"><label>Tanggal penilaian</label><input className="input" name="tanggal" type="date" defaultValue={todayISO()} required /></div>
              <div className="field full"><label>Umpan balik untuk murid</label><textarea className="textarea" name="catatan" defaultValue={edit.p?.catatan_umpan_balik ?? ''} placeholder="Contoh: Sudah baik, tingkatkan ketelitian…" /></div>
            </div>
          </>
        )}
      </FormModal>
    </>
  )
}

function Delta({ d }) {
  if (d == null) return <span className="muted">–</span>
  if (d === 0) return <span className="muted"><Minus size={13} /></span>
  const up = d > 0
  return (
    <span style={{ color: up ? '#0b7d76' : '#c4404f', fontWeight: 600, fontSize: 12, display: 'inline-flex', alignItems: 'center' }}>
      {up ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}{Math.abs(d)}
    </span>
  )
}
