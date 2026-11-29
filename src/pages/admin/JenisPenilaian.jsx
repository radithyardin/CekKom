import { useState } from 'react'
import { Plus, Pencil, Trash2, Scale } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useMaster } from '../../context/MasterContext'
import { ConfirmModal, DataTable, Field, FormModal, StatusBadge, Tabs, useToast } from '../../components/ui'
import { fmt } from '../../lib/utils'

export default function JenisPenilaian() {
  const toast = useToast()
  const { master: m } = useMaster()
  const [tab, setTab] = useState('jenis')
  const [form, setForm] = useState(null)
  const [hapus, setHapus] = useState(null)
  const [bobot, setBobot] = useState(null)

  const simpan = async (v) => {
    const row = {
      code: v.code.trim().toUpperCase(), name: v.name.trim(), group_label: v.group_label.trim(),
      default_weight: Number(v.default_weight) || 0, sort_order: Number(v.sort_order) || 0, is_active: v.is_active === 'on',
    }
    const res = form.id ? await supabase.from('assessment_types').update(row).eq('id', form.id) : await supabase.from('assessment_types').insert(row)
    if (res.error) throw new Error(res.error.code === '23505' ? 'Kode sudah dipakai.' : res.error.message)
    toast('Jenis penilaian disimpan')
    await m.reload()
  }
  const doHapus = async () => {
    const { error } = await supabase.from('assessment_types').delete().eq('id', hapus.id)
    if (error) throw new Error(error.code === '23503' ? 'Jenis ini sudah dipakai penilaian. Nonaktifkan saja.' : error.message)
    toast('Jenis penilaian dihapus')
    await m.reload()
  }
  const simpanBobot = async (v) => {
    const s = bobot
    if (v.mode === 'default') {
      const { error } = await supabase.from('subject_weights').delete().eq('subject_id', s.id)
      if (error) throw error
    } else {
      const rows = m.assessmentTypes.map((t) => ({ subject_id: s.id, assessment_type_id: t.id, weight: Number(v[`w_${t.id}`]) || 0 }))
      if (!rows.some((r) => r.weight > 0)) throw new Error('Minimal satu jenis penilaian harus berbobot.')
      const { error: e1 } = await supabase.from('subject_weights').delete().eq('subject_id', s.id)
      if (e1) throw e1
      const { error: e2 } = await supabase.from('subject_weights').insert(rows.filter((r) => r.weight > 0))
      if (e2) throw e2
    }
    toast(`Bobot ${s.name} disimpan`)
    await m.reload()
  }

  const totalDefault = m.assessmentTypes.reduce((s, t) => s + Number(t.default_weight), 0)

  return (
    <>
      <div className="row wrap" style={{ justifyContent: 'space-between' }}>
        <Tabs value={tab} onChange={setTab} items={[['jenis', 'Jenis penilaian'], ['bobot', 'Bobot per mata pelajaran']]} />
        {tab === 'jenis' && <button className="btn btn-primary" onClick={() => setForm({ is_active: true, default_weight: 0 })}><Plus size={16} /> Tambah jenis</button>}
      </div>
      <div className="alert alert-info">
        Nilai akhir mapel = Σ(rata-rata jenis × bobot) ÷ Σ bobot jenis yang sudah ada nilainya. Bobot tidak harus berjumlah 100. Jenis berbobot 0 tetap tercatat dan tampil di rapor, tetapi tidak dihitung ke nilai akhir.
      </div>

      {tab === 'jenis' ? (
        <div className="card">
          <DataTable rows={m.assessmentTypes} columns={[
            { key: 'code', label: 'Kode', render: (t) => <span className="code">{t.code}</span> },
            { key: 'name', label: 'Jenis penilaian', render: (t) => <b style={{ fontWeight: 500 }}>{t.name}</b> },
            { key: 'group', label: 'Kelompok tampilan', render: (t) => t.group_label },
            { key: 'w', label: 'Bobot default', className: 'num', render: (t) => `${fmt(t.default_weight, 0)} (${fmt(totalDefault ? (t.default_weight / totalDefault) * 100 : 0, 0)}%)` },
            { key: 'st', label: 'Status', render: (t) => <StatusBadge status={t.is_active ? 'aktif' : 'nonaktif'} /> },
            { key: 'act', label: '', render: (t) => (
              <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                <button className="btn btn-ghost btn-icon" title="Ubah" onClick={() => setForm(t)}><Pencil size={14} /></button>
                <button className="btn btn-danger btn-icon" title="Hapus" onClick={() => setHapus(t)}><Trash2 size={14} /></button>
              </div>
            ) },
          ]} />
        </div>
      ) : (
        <div className="card">
          <DataTable
            rows={m.subjects}
            search={(s) => `${s.code} ${s.name}`}
            searchPlaceholder="Cari mapel…"
            columns={[
              { key: 'name', label: 'Mata pelajaran', render: (s) => <div><span className="code">{s.code}</span> <b style={{ fontWeight: 500 }}>{s.name}</b></div> },
              { key: 'mode', label: 'Skema', render: (s) => (m.weightsBySubject.has(s.id) ? <span className="badge lv-cakap">Bobot khusus</span> : <span className="badge lv-none">Default sekolah</span>) },
              { key: 'detail', label: 'Bobot', className: 'small', render: (s) => {
                const w = m.weightsBySubject.get(s.id)
                return m.assessmentTypes.filter((t) => (w ? w.get(t.id) : Number(t.default_weight)) > 0)
                  .map((t) => `${t.code} ${fmt(w ? w.get(t.id) : t.default_weight, 0)}`).join(' · ')
              } },
              { key: 'act', label: '', render: (s) => <button className="btn btn-ghost btn-sm" onClick={() => setBobot(s)}><Scale size={14} /> Atur bobot</button> },
            ]}
          />
        </div>
      )}

      <FormModal open={!!form} title={form?.id ? `Ubah ${form.name}` : 'Tambah jenis penilaian'} onClose={() => setForm(null)} onSubmit={simpan}>
        {form && (
          <div className="form-grid">
            <Field label="Kode"><input className="input" name="code" defaultValue={form.code} required /></Field>
            <Field label="Nama"><input className="input" name="name" defaultValue={form.name} required /></Field>
            <Field label="Kelompok tampilan" hint="Misal: Tugas & Kuis, UTS & UAS"><input className="input" name="group_label" defaultValue={form.group_label} required /></Field>
            <Field label="Bobot default"><input className="input" name="default_weight" type="number" min="0" step="0.5" defaultValue={form.default_weight} /></Field>
            <Field label="Urutan"><input className="input" name="sort_order" type="number" defaultValue={form.sort_order ?? 0} /></Field>
            <Field label="Status"><label className="check"><input type="checkbox" name="is_active" defaultChecked={form.is_active} /> Aktif</label></Field>
          </div>
        )}
      </FormModal>

      <FormModal open={!!bobot} title={`Bobot penilaian — ${bobot?.name ?? ''}`} onClose={() => setBobot(null)} onSubmit={simpanBobot} size="lg">
        {bobot && <BobotForm subject={bobot} />}
      </FormModal>
      <ConfirmModal open={!!hapus} onClose={() => setHapus(null)} onConfirm={doHapus} title="Hapus jenis penilaian?" message={`${hapus?.name} akan dihapus.`} />
    </>
  )
}

function BobotForm({ subject }) {
  const { master: m } = useMaster()
  const custom = m.weightsBySubject.get(subject.id)
  const [mode, setMode] = useState(custom ? 'custom' : 'default')
  return (
    <>
      <div className="row" style={{ gap: 16 }}>
        <label className="check"><input type="radio" name="mode" value="default" checked={mode === 'default'} onChange={() => setMode('default')} /> Pakai bobot default sekolah</label>
        <label className="check"><input type="radio" name="mode" value="custom" checked={mode === 'custom'} onChange={() => setMode('custom')} /> Bobot khusus mapel ini</label>
      </div>
      {mode === 'custom' && (
        <div className="grid grid-3" style={{ gap: 12 }}>
          {m.assessmentTypes.map((t) => (
            <Field key={t.id} label={t.name}>
              <input className="input" type="number" min="0" step="0.5" name={`w_${t.id}`} defaultValue={custom ? custom.get(t.id) ?? 0 : t.default_weight} />
            </Field>
          ))}
        </div>
      )}
    </>
  )
}
