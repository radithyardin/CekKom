import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useSchoolData } from '../../hooks/useSchoolData'
import { Loading, ErrorBox, JurusanTag, FormModal, ConfirmModal, ScoreBar, useToast } from '../../components/ui'
import { JURUSAN, JURUSAN_KODE, TINGKAT, avg } from '../../lib/utils'

export default function Kelas() {
  const navigate = useNavigate()
  const toast = useToast()
  const { data, loading, error, reload } = useSchoolData()
  const [guru, setGuru] = useState([])
  const [form, setForm] = useState(null)
  const [hapus, setHapus] = useState(null)

  useEffect(() => {
    supabase.from('profiles').select('id, nama_lengkap').eq('role', 'guru').order('nama_lengkap').then(({ data }) => setGuru(data ?? []))
  }, [])

  const perTingkat = useMemo(() => {
    if (!data) return []
    return TINGKAT.map((t) => ({
      t,
      kelas: data.kelas.filter((k) => k.tingkat === t).map((k) => {
        const murid = data.murid.filter((m) => m.kelas_id === k.id)
        const skor = murid.flatMap((m) => (data.penByMurid.get(m.id) ?? []).map((p) => p.skor_numerik))
        return { k, jumlah: murid.length, rata: avg(skor) }
      }),
    }))
  }, [data])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} />

  const simpan = async (f) => {
    const nama = `${f.tingkat} ${f.jurusan} ${f.nomor}`
    const row = { nama_kelas: nama, tingkat: f.tingkat, jurusan: f.jurusan, tahun_ajaran: f.tahun_ajaran.trim(), wali_kelas_id: f.wali_kelas_id || null }
    const res = form.id
      ? await supabase.from('kelas').update(row).eq('id', form.id)
      : await supabase.from('kelas').insert(row)
    if (res.error) throw new Error(res.error.code === '23505' ? `Kelas ${nama} sudah ada di tahun ajaran ini.` : res.error.message)
    toast(form.id ? 'Kelas diperbarui' : `Kelas ${nama} ditambahkan`)
    reload()
  }

  const doHapus = async () => {
    const { error } = await supabase.from('kelas').delete().eq('id', hapus.id)
    if (error) throw error
    toast('Kelas dihapus')
    reload()
  }

  const nomorDari = (k) => k?.nama_kelas?.split(' ').pop() ?? '1'

  return (
    <>
      <div className="row wrap" style={{ justifyContent: 'space-between' }}>
        <div className="legend">
          {JURUSAN_KODE.map((j) => <span key={j}><JurusanTag kode={j} /> {JURUSAN[j]}</span>)}
        </div>
        <button className="btn btn-primary" onClick={() => setForm({})}><Plus size={16} /> Tambah kelas</button>
      </div>

      {perTingkat.map(({ t, kelas }) => (
        <div className="card" key={t}>
          <div className="card-head">
            <div>
              <div className="card-title">Kelas {t}</div>
              <div className="card-sub">{kelas.length} kelas · {kelas.reduce((s, x) => s + x.jumlah, 0)} murid</div>
            </div>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Kelas</th><th>Jurusan</th><th>Wali kelas</th><th className="num">Murid</th><th>Rata-rata</th><th>TA</th><th /></tr></thead>
              <tbody>
                {kelas.map(({ k, jumlah, rata }) => (
                  <tr key={k.id} className="clickable" onClick={() => navigate(`/murid?kelas=${k.id}`)}>
                    <td className="strong">{k.nama_kelas}</td>
                    <td><div className="row"><JurusanTag kode={k.jurusan} /><span className="small muted">{JURUSAN[k.jurusan]}</span></div></td>
                    <td>{k.wali?.nama_lengkap ?? <span className="muted">–</span>}</td>
                    <td className="num">{jumlah}</td>
                    <td style={{ width: 180 }}><ScoreBar value={rata == null ? null : Math.round(rata * 10) / 10} /></td>
                    <td className="small muted">{k.tahun_ajaran}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                        <button className="btn btn-ghost btn-icon" title="Ubah" onClick={() => setForm(k)}><Pencil size={14} /></button>
                        <button className="btn btn-danger btn-icon" title="Hapus" onClick={() => setHapus(k)}><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      <FormModal open={!!form} title={form?.id ? `Ubah kelas ${form.nama_kelas}` : 'Tambah kelas'} onClose={() => setForm(null)} onSubmit={simpan}>
        {form && (
          <div className="form-grid">
            <div className="field"><label>Tingkat</label>
              <select className="select" name="tingkat" defaultValue={form.tingkat ?? 'X'}>{TINGKAT.map((t) => <option key={t}>{t}</option>)}</select>
            </div>
            <div className="field"><label>Jurusan</label>
              <select className="select" name="jurusan" defaultValue={form.jurusan ?? 'RPL'}>{JURUSAN_KODE.map((j) => <option key={j} value={j}>{j} — {JURUSAN[j]}</option>)}</select>
            </div>
            <div className="field"><label>Nomor rombel</label><input className="input" name="nomor" type="number" min="1" max="20" defaultValue={nomorDari(form)} required /></div>
            <div className="field"><label>Tahun ajaran</label><input className="input" name="tahun_ajaran" defaultValue={form.tahun_ajaran ?? '2025/2026'} pattern="\d{4}/\d{4}" required /></div>
            <div className="field full"><label>Wali kelas</label>
              <select className="select" name="wali_kelas_id" defaultValue={form.wali_kelas_id ?? ''}>
                <option value="">— Belum ditentukan —</option>
                {guru.map((g) => <option key={g.id} value={g.id}>{g.nama_lengkap}</option>)}
              </select>
            </div>
          </div>
        )}
      </FormModal>

      <ConfirmModal open={!!hapus} onClose={() => setHapus(null)} onConfirm={doHapus} title="Hapus kelas?"
        message={`Kelas ${hapus?.nama_kelas} akan dihapus. Murid di kelas ini tidak terhapus, tetapi menjadi tanpa kelas.`} />
    </>
  )
}
