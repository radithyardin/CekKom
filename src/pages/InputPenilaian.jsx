import { useEffect, useMemo, useState } from 'react'
import { Save, RotateCcw, Info } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useSchoolData } from '../hooks/useSchoolData'
import { Loading, ErrorBox, Avatar, JurusanTag, LevelBadge, Empty, useToast } from '../components/ui'
import { fmtTanggal, levelOf, todayISO, LEVELS } from '../lib/utils'

export default function InputPenilaian() {
  const { profile: me } = useAuth()
  const toast = useToast()
  const { data, loading, error, reload } = useSchoolData()
  const [mapelId, setMapelId] = useState('')
  const [kompId, setKompId] = useState('')
  const [kelasId, setKelasId] = useState('')
  const [tanggal, setTanggal] = useState(todayISO())
  const [input, setInput] = useState({})
  const [saving, setSaving] = useState(false)
  const [saveErr, setSaveErr] = useState(null)

  const mapelOpts = useMemo(
    () => (data ? (me.role === 'guru' ? data.mapel.filter((m) => m.guru_id === me.id) : data.mapel) : []),
    [data, me],
  )
  const mapel = data?.mapelById.get(mapelId)
  const kompOpts = useMemo(() => (data ? data.kompetensi.filter((k) => k.mapel_id === mapelId) : []), [data, mapelId])
  const kelasOpts = useMemo(() => (data ? data.kelas.filter((k) => !mapel?.jurusan || k.jurusan === mapel.jurusan) : []), [data, mapel])

  useEffect(() => { if (!mapelId && mapelOpts.length) setMapelId(mapelOpts[0].id) }, [mapelOpts, mapelId])
  useEffect(() => { setKompId(kompOpts[0]?.id ?? '') }, [kompOpts])
  useEffect(() => { if (!kelasOpts.some((k) => k.id === kelasId)) setKelasId(kelasOpts[0]?.id ?? '') }, [kelasOpts, kelasId])
  useEffect(() => { setInput({}); setSaveErr(null) }, [kompId, kelasId])

  const komp = data?.kompById.get(kompId)
  const rows = useMemo(() => {
    if (!data || !kelasId || !kompId) return []
    return data.murid
      .filter((m) => m.kelas_id === kelasId)
      .map((m) => ({ m, p: (data.penByMurid.get(m.id) ?? []).find((p) => p.kompetensi_id === kompId) }))
  }, [data, kelasId, kompId])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} />
  if (mapelOpts.length === 0) {
    return <div className="card"><Empty title="Belum ada mapel yang Anda ampu">Minta admin menetapkan Anda sebagai pengampu mapel.</Empty></div>
  }

  const val = (id, field, fallback) => input[id]?.[field] ?? fallback
  const setVal = (id, field, v) => setInput((s) => ({ ...s, [id]: { ...s[id], [field]: v } }))

  const changes = rows
    .map(({ m, p }) => {
      const e = input[m.id]
      if (!e) return null
      const skorStr = e.skor ?? (p ? String(p.skor_numerik) : '')
      const cat = e.catatan ?? p?.catatan_umpan_balik ?? ''
      if (skorStr === '') return null
      const skor = Number(skorStr)
      const changed = !p || skor !== p.skor_numerik || cat !== (p.catatan_umpan_balik ?? '') || tanggal !== p.tanggal
      return changed ? { m, skor, cat, valid: Number.isInteger(skor) && skor >= 1 && skor <= 100 } : null
    })
    .filter(Boolean)
  const invalid = changes.filter((c) => !c.valid)

  const simpan = async () => {
    setSaving(true)
    setSaveErr(null)
    const payload = changes.map((c) => ({
      murid_id: c.m.id,
      kompetensi_id: kompId,
      guru_id: me.role === 'guru' ? me.id : (mapel?.guru_id ?? me.id),
      skor_numerik: c.skor,
      level: levelOf(c.skor),
      tanggal,
      catatan_umpan_balik: c.cat,
    }))
    const { error } = await supabase.from('penilaian_kompetensi').upsert(payload, { onConflict: 'murid_id,kompetensi_id' })
    setSaving(false)
    if (error) {
      setSaveErr(error.message.includes('row-level security')
        ? 'Tidak diizinkan: sebagian nilai ini sebelumnya diinput oleh guru lain.'
        : error.message)
      return
    }
    toast(`${payload.length} nilai berhasil disimpan`)
    setInput({})
    reload()
  }

  const onKey = (e) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const idx = Number(e.currentTarget.dataset.idx)
    document.querySelector(`[data-idx="${idx + 1}"]`)?.focus()
  }

  return (
    <>
      <div className="card">
        <div className="card-head"><span className="card-title">Pilih sesi penilaian</span></div>
        <div className="grid grid-4" style={{ gap: 14 }}>
          <div className="field">
            <label>Mata pelajaran</label>
            <select className="select" value={mapelId} onChange={(e) => setMapelId(e.target.value)}>
              {mapelOpts.map((m) => <option key={m.id} value={m.id}>{m.nama_mapel}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Kompetensi</label>
            <select className="select" value={kompId} onChange={(e) => setKompId(e.target.value)}>
              {kompOpts.length === 0 && <option value="">Belum ada kompetensi</option>}
              {kompOpts.map((k) => <option key={k.id} value={k.id}>{k.kode_cp} — {k.nama_kompetensi}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Kelas</label>
            <select className="select" value={kelasId} onChange={(e) => setKelasId(e.target.value)}>
              {kelasOpts.map((k) => <option key={k.id} value={k.id}>{k.nama_kelas}</option>)}
            </select>
          </div>
          <div className="field">
            <label>Tanggal penilaian</label>
            <input className="input" type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} max={todayISO()} />
          </div>
        </div>
        {komp && (
          <div className="alert alert-info" style={{ marginTop: 14, display: 'flex', gap: 10 }}>
            <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span><b>{komp.nama_kompetensi}</b> ({komp.kategori}, KKM {komp.kkm}) — {komp.deskripsi}
              <br /><span className="small">Level: {Object.values(LEVELS).map((l) => `${l.label} ≥ ${l.min}`).join(' · ')}</span></span>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-head" style={{ flexWrap: 'wrap' }}>
          <div>
            <div className="card-title">Daftar murid {data.kelasById.get(kelasId)?.nama_kelas}</div>
            <div className="card-sub">Kosongkan jika belum dinilai · tekan Enter untuk pindah ke murid berikutnya</div>
          </div>
          <div className="row">
            {changes.length > 0 && <span className="small muted">{changes.length} perubahan</span>}
            <button className="btn btn-ghost btn-sm" onClick={() => setInput({})} disabled={!changes.length}><RotateCcw size={14} /> Reset</button>
            <button className="btn btn-primary btn-sm" onClick={simpan} disabled={!changes.length || invalid.length > 0 || saving || !kompId}>
              <Save size={14} /> {saving ? 'Menyimpan…' : 'Simpan nilai'}
            </button>
          </div>
        </div>
        <ErrorBox error={saveErr} />
        {invalid.length > 0 && <div className="alert alert-error" style={{ marginBottom: 10 }}>Skor harus bilangan bulat 1–100 ({invalid.length} isian tidak valid).</div>}

        {rows.length === 0 ? <Empty title="Belum ada murid di kelas ini" /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Murid</th><th>Nilai terakhir</th><th className="num">Skor baru</th><th>Level</th><th style={{ width: '34%' }}>Umpan balik</th></tr></thead>
              <tbody>
                {rows.map(({ m, p }, i) => {
                  const skorStr = val(m.id, 'skor', p ? String(p.skor_numerik) : '')
                  const n = Number(skorStr)
                  const valid = skorStr === '' || (Number.isInteger(n) && n >= 1 && n <= 100)
                  const changed = input[m.id]?.skor !== undefined && skorStr !== (p ? String(p.skor_numerik) : '')
                  return (
                    <tr key={m.id}>
                      <td><div className="cell-user"><Avatar name={m.nama_lengkap} size="sm" /><div>{m.nama_lengkap}<small>{m.nisn_atau_nip}</small></div></div></td>
                      <td className="small">{p ? <><b>{p.skor_numerik}</b> <span className="muted">· {fmtTanggal(p.tanggal)}</span></> : <span className="muted">Belum dinilai</span>}</td>
                      <td className="num">
                        <input className={`score-input ${!valid ? 'invalid' : changed ? 'changed' : ''}`} type="number" min="1" max="100"
                          inputMode="numeric" data-idx={i} onKeyDown={onKey}
                          value={skorStr} onChange={(e) => setVal(m.id, 'skor', e.target.value)} aria-label={`Skor ${m.nama_lengkap}`} />
                      </td>
                      <td>{skorStr !== '' && valid ? <LevelBadge score={n} /> : <span className="muted small">–</span>}</td>
                      <td>
                        <input className="input input-sm" placeholder="Opsional" value={val(m.id, 'catatan', p?.catatan_umpan_balik ?? '')}
                          onChange={(e) => setVal(m.id, 'catatan', e.target.value)} aria-label={`Umpan balik ${m.nama_lengkap}`} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {mapel && <p className="small muted" style={{ marginTop: 12 }}>Mapel <b>{mapel.nama_mapel}</b> <JurusanTag kode={mapel.jurusan} /> · riwayat setiap perubahan tersimpan otomatis untuk grafik perkembangan.</p>}
      </div>
    </>
  )
}
