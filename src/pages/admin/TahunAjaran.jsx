import { useState } from 'react'
import { Plus, Pencil, CheckCircle2, Trash2 } from 'lucide-react'
import { supabase, rpc } from '../../lib/supabase'
import { useMaster } from '../../context/MasterContext'
import { ConfirmModal, Field, FormModal, StatusBadge, useToast } from '../../components/ui'
import { TERM_LABEL, fmtTanggal } from '../../lib/utils'

export default function TahunAjaran() {
  const toast = useToast()
  const { master: m } = useMaster()
  const [yearForm, setYearForm] = useState(null)
  const [semForm, setSemForm] = useState(null)
  const [aktifkan, setAktifkan] = useState(null)
  const [hapus, setHapus] = useState(null)

  const simpanYear = async (f) => {
    if (f.end_date <= f.start_date) throw new Error('Tanggal selesai harus setelah tanggal mulai.')
    if (yearForm.id) {
      const { error } = await supabase.from('academic_years').update({ name: f.name.trim(), start_date: f.start_date, end_date: f.end_date }).eq('id', yearForm.id)
      if (error) throw error
    } else {
      const { data, error } = await supabase.from('academic_years').insert({ name: f.name.trim(), start_date: f.start_date, end_date: f.end_date }).select().single()
      if (error) throw new Error(error.code === '23505' ? 'Tahun ajaran sudah ada.' : error.message)
      const { error: e2 } = await supabase.from('semesters').insert([
        { academic_year_id: data.id, term: 'ganjil', start_date: f.start_date, end_date: f.mid_date || null },
        { academic_year_id: data.id, term: 'genap', start_date: f.mid_date || null, end_date: f.end_date },
      ])
      if (e2) throw e2
    }
    toast('Tahun ajaran disimpan')
    await m.reload()
  }
  const simpanSem = async (f) => {
    const { error } = await supabase.from('semesters').update({ start_date: f.start_date || null, end_date: f.end_date || null }).eq('id', semForm.id)
    if (error) throw error
    toast('Semester diperbarui')
    await m.reload()
  }
  const doAktif = async () => {
    await rpc('set_active_semester', { p_semester: aktifkan.id })
    toast(`Semester aktif: ${aktifkan.label}`)
    await m.reload()
  }
  const doHapus = async () => {
    const { error } = await supabase.from('academic_years').delete().eq('id', hapus.id)
    if (error) throw new Error(error.code === '23503' ? 'Tahun ajaran sudah dipakai kelas/penilaian sehingga tidak dapat dihapus (riwayat tetap disimpan).' : error.message)
    toast('Tahun ajaran dihapus')
    await m.reload()
  }

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <p className="small muted">Semester aktif menentukan data default di seluruh aplikasi. Riwayat tahun ajaran sebelumnya tetap tersimpan.</p>
        <button className="btn btn-primary" onClick={() => setYearForm({})}><Plus size={16} /> Tambah tahun ajaran</button>
      </div>
      <div className="grid grid-2">
        {m.years.map((y) => {
          const sems = m.semesters.filter((s) => s.academic_year_id === y.id).sort((a, b) => a.term.localeCompare(b.term))
          const nKelas = m.classes.filter((c) => c.academic_year_id === y.id).length
          return (
            <div key={y.id} className="card">
              <div className="card-head">
                <div>
                  <div className="row"><h3 style={{ fontSize: 18 }}>TA {y.name}</h3>{y.is_active && <StatusBadge status="aktif" />}</div>
                  <div className="card-sub">{fmtTanggal(y.start_date)} – {fmtTanggal(y.end_date)} · {nKelas} kelas</div>
                </div>
                <div className="row" style={{ gap: 4 }}>
                  <button className="btn btn-ghost btn-icon" title="Ubah" onClick={() => setYearForm(y)}><Pencil size={14} /></button>
                  {!nKelas && <button className="btn btn-danger btn-icon" title="Hapus" onClick={() => setHapus(y)}><Trash2 size={14} /></button>}
                </div>
              </div>
              <div className="stack" style={{ gap: 8 }}>
                {sems.map((s) => (
                  <div key={s.id} className="komp-item" style={{ alignItems: 'center' }}>
                    <div>
                      <h4>Semester {TERM_LABEL[s.term]}</h4>
                      <p>{fmtTanggal(s.start_date)} – {fmtTanggal(s.end_date)}</p>
                    </div>
                    <div className="row" style={{ gap: 6 }}>
                      {s.is_active ? <StatusBadge status="aktif" /> : <button className="btn btn-ghost btn-sm" onClick={() => setAktifkan(s)}><CheckCircle2 size={14} /> Aktifkan</button>}
                      <button className="btn btn-ghost btn-icon" title="Ubah tanggal" onClick={() => setSemForm(s)}><Pencil size={14} /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>

      <FormModal open={!!yearForm} title={yearForm?.id ? `Ubah TA ${yearForm.name}` : 'Tambah tahun ajaran'} onClose={() => setYearForm(null)} onSubmit={simpanYear}>
        {yearForm && (
          <div className="form-grid">
            <Field label="Nama" full hint="Format: 2027/2028"><input className="input" name="name" defaultValue={yearForm.name} pattern="\d{4}/\d{4}" required /></Field>
            <Field label="Mulai"><input className="input" type="date" name="start_date" defaultValue={yearForm.start_date} required /></Field>
            <Field label="Selesai"><input className="input" type="date" name="end_date" defaultValue={yearForm.end_date} required /></Field>
            {!yearForm.id && <Field label="Awal semester genap" full hint="Semester ganjil & genap dibuat otomatis."><input className="input" type="date" name="mid_date" /></Field>}
          </div>
        )}
      </FormModal>
      <FormModal open={!!semForm} title={`Ubah ${semForm?.label ?? ''}`} onClose={() => setSemForm(null)} onSubmit={simpanSem}>
        {semForm && (
          <div className="form-grid">
            <Field label="Mulai"><input className="input" type="date" name="start_date" defaultValue={semForm.start_date ?? ''} /></Field>
            <Field label="Selesai"><input className="input" type="date" name="end_date" defaultValue={semForm.end_date ?? ''} /></Field>
          </div>
        )}
      </FormModal>
      <ConfirmModal open={!!aktifkan} onClose={() => setAktifkan(null)} onConfirm={doAktif} danger={false} confirmLabel="Aktifkan"
        title="Aktifkan semester?" message={`${aktifkan?.label} akan menjadi semester berjalan untuk seluruh pengguna. Data semester lain tetap tersimpan sebagai riwayat.`} />
      <ConfirmModal open={!!hapus} onClose={() => setHapus(null)} onConfirm={doHapus} title="Hapus tahun ajaran?" message={`TA ${hapus?.name} beserta semesternya akan dihapus.`} />
    </>
  )
}
