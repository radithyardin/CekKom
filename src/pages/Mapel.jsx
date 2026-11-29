import { useEffect, useMemo, useState } from 'react'
import { Plus, Pencil, Trash2, UserRound } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useSchoolData } from '../hooks/useSchoolData'
import { Loading, ErrorBox, JurusanTag, Empty, FormModal, ConfirmModal, useToast } from '../components/ui'
import { JURUSAN, JURUSAN_KODE, KATEGORI, avg, fmt } from '../lib/utils'

export default function Mapel() {
  const { profile: me } = useAuth()
  const isAdmin = me.role === 'admin'
  const toast = useToast()
  const { data, loading, error, reload } = useSchoolData()
  const [tab, setTab] = useState(isAdmin ? 'semua' : 'saya')
  const [guru, setGuru] = useState([])
  const [mapelForm, setMapelForm] = useState(null) // {} baru | mapel
  const [kompForm, setKompForm] = useState(null) // {mapel, k?}
  const [hapus, setHapus] = useState(null) // {type, item}

  useEffect(() => {
    if (!isAdmin) return
    supabase.from('profiles').select('id, nama_lengkap').eq('role', 'guru').order('nama_lengkap').then(({ data }) => setGuru(data ?? []))
  }, [isAdmin])

  const list = useMemo(() => {
    if (!data) return []
    return data.mapel
      .filter((m) => tab === 'semua' || (tab === 'saya' ? m.guru_id === me.id : tab === 'UMUM' ? !m.jurusan : m.jurusan === tab))
      .map((m) => {
        const komp = data.kompetensi.filter((k) => k.mapel_id === m.id)
        const ids = new Set(komp.map((k) => k.id))
        const skor = data.penilaian.filter((p) => ids.has(p.kompetensi_id)).map((p) => p.skor_numerik)
        return { m, komp, rata: avg(skor), n: skor.length }
      })
  }, [data, tab, me.id])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} />

  const canKomp = (m) => isAdmin || m.guru_id === me.id

  const simpanMapel = async (f) => {
    const row = {
      kode_mapel: f.kode_mapel.trim().toUpperCase(),
      nama_mapel: f.nama_mapel.trim(),
      jurusan: f.jurusan || null,
      guru_id: f.guru_id || null,
    }
    const res = mapelForm.id
      ? await supabase.from('mata_pelajaran').update(row).eq('id', mapelForm.id)
      : await supabase.from('mata_pelajaran').insert(row)
    if (res.error) throw new Error(res.error.code === '23505' ? 'Kode mapel sudah dipakai.' : res.error.message)
    toast(mapelForm.id ? 'Mapel diperbarui' : 'Mapel ditambahkan')
    reload()
  }

  const simpanKomp = async (f) => {
    const row = {
      mapel_id: kompForm.mapel.id,
      kode_cp: f.kode_cp.trim().toUpperCase(),
      nama_kompetensi: f.nama_kompetensi.trim(),
      kategori: f.kategori,
      kkm: Number(f.kkm),
      deskripsi: f.deskripsi?.trim() || null,
    }
    if (!(row.kkm >= 1 && row.kkm <= 100)) throw new Error('KKM harus 1–100.')
    const res = kompForm.k
      ? await supabase.from('kompetensi').update(row).eq('id', kompForm.k.id)
      : await supabase.from('kompetensi').insert(row)
    if (res.error) throw res.error
    toast(kompForm.k ? 'Kompetensi diperbarui' : 'Kompetensi ditambahkan')
    reload()
  }

  const doHapus = async () => {
    const table = hapus.type === 'mapel' ? 'mata_pelajaran' : 'kompetensi'
    const { error } = await supabase.from(table).delete().eq('id', hapus.item.id)
    if (error) throw error
    toast('Data dihapus')
    reload()
  }

  const tabs = [
    ...(!isAdmin ? [['saya', 'Mapel saya']] : []),
    ['semua', 'Semua'],
    ...JURUSAN_KODE.map((j) => [j, j]),
    ['UMUM', 'Umum'],
  ]

  return (
    <>
      <div className="row wrap" style={{ justifyContent: 'space-between' }}>
        <div className="tabs" style={{ flexWrap: 'wrap' }}>
          {tabs.map(([k, l]) => <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>{l}</button>)}
        </div>
        {isAdmin && <button className="btn btn-primary" onClick={() => setMapelForm({})}><Plus size={16} /> Tambah mapel</button>}
      </div>

      {list.length === 0 ? <div className="card"><Empty title="Tidak ada mata pelajaran" /></div> : (
        <div className="grid grid-2">
          {list.map(({ m, komp, rata, n }) => (
            <div key={m.id} className="card mapel-card">
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div className="row"><span className="code">{m.kode_mapel}</span><JurusanTag kode={m.jurusan} /></div>
                  <h3 style={{ fontSize: 16, marginTop: 6 }}>{m.nama_mapel}</h3>
                  <div className="small muted row" style={{ gap: 6, marginTop: 2 }}><UserRound size={13} />{m.guru?.nama_lengkap ?? 'Belum ada pengampu'}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="stat-value" style={{ fontSize: 24 }}>{fmt(rata)}</div>
                  <div className="small muted">{n} nilai</div>
                </div>
              </div>

              <div className="stack" style={{ gap: 8 }}>
                {komp.length === 0 && <p className="small muted">Belum ada kompetensi.</p>}
                {komp.map((k) => (
                  <div key={k.id} className="komp-item">
                    <div style={{ minWidth: 0 }}>
                      <div className="row wrap" style={{ gap: 6 }}><span className="code">{k.kode_cp}</span><span className="small muted">{k.kategori} · KKM {k.kkm}</span></div>
                      <h4 style={{ marginTop: 4 }}>{k.nama_kompetensi}</h4>
                      {k.deskripsi && <p>{k.deskripsi}</p>}
                    </div>
                    {canKomp(m) && (
                      <div className="row" style={{ gap: 4 }}>
                        <button className="btn btn-ghost btn-icon" title="Ubah" onClick={() => setKompForm({ mapel: m, k })}><Pencil size={14} /></button>
                        <button className="btn btn-danger btn-icon" title="Hapus" onClick={() => setHapus({ type: 'komp', item: k })}><Trash2 size={14} /></button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="row" style={{ marginTop: 'auto' }}>
                {canKomp(m) && <button className="btn btn-ghost btn-sm" onClick={() => setKompForm({ mapel: m })}><Plus size={14} /> Kompetensi</button>}
                <span className="spacer" />
                {isAdmin && (
                  <>
                    <button className="btn btn-ghost btn-sm" onClick={() => setMapelForm(m)}><Pencil size={14} /> Ubah</button>
                    <button className="btn btn-danger btn-sm" onClick={() => setHapus({ type: 'mapel', item: m })}><Trash2 size={14} /></button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <FormModal open={!!mapelForm} title={mapelForm?.id ? 'Ubah mata pelajaran' : 'Tambah mata pelajaran'} onClose={() => setMapelForm(null)} onSubmit={simpanMapel}>
        {mapelForm && (
          <div className="form-grid">
            <div className="field"><label>Kode mapel</label><input className="input" name="kode_mapel" defaultValue={mapelForm.kode_mapel} placeholder="RPL-WEB" required /></div>
            <div className="field"><label>Jurusan</label>
              <select className="select" name="jurusan" defaultValue={mapelForm.jurusan ?? ''}>
                <option value="">Umum (semua jurusan)</option>
                {JURUSAN_KODE.map((j) => <option key={j} value={j}>{j} — {JURUSAN[j]}</option>)}
              </select>
            </div>
            <div className="field full"><label>Nama mapel</label><input className="input" name="nama_mapel" defaultValue={mapelForm.nama_mapel} required /></div>
            <div className="field full"><label>Guru pengampu</label>
              <select className="select" name="guru_id" defaultValue={mapelForm.guru_id ?? ''}>
                <option value="">— Belum ditentukan —</option>
                {guru.map((g) => <option key={g.id} value={g.id}>{g.nama_lengkap}</option>)}
              </select>
            </div>
          </div>
        )}
      </FormModal>

      <FormModal open={!!kompForm} title={kompForm?.k ? 'Ubah kompetensi' : `Tambah kompetensi — ${kompForm?.mapel?.nama_mapel ?? ''}`} onClose={() => setKompForm(null)} onSubmit={simpanKomp}>
        {kompForm && (
          <div className="form-grid">
            <div className="field"><label>Kode CP</label><input className="input" name="kode_cp" defaultValue={kompForm.k?.kode_cp} placeholder="CP-WEB-06" required /></div>
            <div className="field"><label>Kategori</label>
              <select className="select" name="kategori" defaultValue={kompForm.k?.kategori ?? 'Praktik'}>
                {KATEGORI.map((k) => <option key={k}>{k}</option>)}
              </select>
            </div>
            <div className="field full"><label>Nama kompetensi</label><input className="input" name="nama_kompetensi" defaultValue={kompForm.k?.nama_kompetensi} required /></div>
            <div className="field"><label>KKM</label><input className="input" name="kkm" type="number" min="1" max="100" defaultValue={kompForm.k?.kkm ?? 75} required /></div>
            <div className="field full"><label>Deskripsi</label><textarea className="textarea" name="deskripsi" defaultValue={kompForm.k?.deskripsi ?? ''} /></div>
          </div>
        )}
      </FormModal>

      <ConfirmModal open={!!hapus} onClose={() => setHapus(null)} onConfirm={doHapus}
        title={hapus?.type === 'mapel' ? 'Hapus mata pelajaran?' : 'Hapus kompetensi?'}
        message={hapus?.type === 'mapel'
          ? `“${hapus?.item.nama_mapel}” beserta seluruh kompetensi dan nilainya akan dihapus permanen.`
          : `“${hapus?.item.nama_kompetensi}” beserta seluruh nilai murid pada kompetensi ini akan dihapus permanen.`} />
    </>
  )
}
