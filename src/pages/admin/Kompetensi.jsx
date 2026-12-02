import { useState } from 'react'
import { Plus, Pencil, Trash2, ListTree, Archive, ArchiveRestore } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useMaster } from '../../context/MasterContext'
import { ConfirmModal, DataTable, DeptTag, Field, FormModal, Modal, StatusBadge, useToast } from '../../components/ui'
import { GRADES, KATEGORI_KOMPETENSI, TERM_LABEL, fmt } from '../../lib/utils'

const NUM_BANDS = ['0-59', '60-74', '75-89', '90-100']

/** Kode tetap disimpan di database (unik per mapel/kompetensi) tetapi dibuat otomatis, tidak diisi admin. */
function nextCode(prefix, used) {
  const taken = new Set(used.map((c) => String(c).toUpperCase()))
  let n = used.length + 1
  while (taken.has(`${prefix}${n}`)) n++
  return `${prefix}${n}`
}

/** Skala nilai kompetensi: 0–100 (rubrik tidak lagi dikelola dari admin). */
const skalaDefault = (m) => m.rubrics.find((r) => r.scale_type === 'numeric') ?? m.rubrics[0]

export default function Kompetensi() {
  const toast = useToast()
  const { master: m } = useMaster()
  const [f, setF] = useState({ subject: '', dept: '', arsip: 'aktif' })
  const [form, setForm] = useState(null)
  const [ind, setInd] = useState(null)
  const [hapus, setHapus] = useState(null)

  const rows = m.competencies.filter((c) => (!f.subject || c.subject_id === f.subject)
    && (!f.dept || c.department_id === f.dept || (!c.department_id && m.subjectDepts.get(c.subject_id)?.has(f.dept)))
    && (f.arsip === 'semua' || (f.arsip === 'arsip' ? c.is_archived : !c.is_archived)))

  const simpan = async (v) => {
    const row = {
      subject_id: v.subject_id, department_id: v.department_id || null, name: v.name.trim(),
      description: v.description || null, category: v.category || null, grade: v.grade || null, term: v.term || null,
    }
    let res
    if (form.id) {
      res = await supabase.from('competencies').update(row).eq('id', form.id)
    } else {
      const subj = m.subjectById.get(v.subject_id)
      const used = m.competencies.filter((c) => c.subject_id === v.subject_id).map((c) => c.code)
      res = await supabase.from('competencies').insert({ ...row, code: nextCode(`${subj?.code ?? 'K'}-K`, used), rubric_id: skalaDefault(m)?.id })
    }
    if (res.error) throw new Error(res.error.message)
    toast('Kompetensi disimpan')
    await m.reload()
  }
  const toggleArsip = async (c) => {
    const { error } = await supabase.from('competencies').update({ is_archived: !c.is_archived }).eq('id', c.id)
    if (error) return toast(error.message, 'error')
    toast(c.is_archived ? 'Kompetensi diaktifkan kembali' : 'Kompetensi diarsipkan')
    await m.reload()
  }
  const doHapus = async () => {
    const { error } = await supabase.from('competencies').delete().eq('id', hapus.id)
    if (error) throw new Error(error.code === '23503' ? 'Sudah dipakai penilaian. Arsipkan saja agar riwayat tetap utuh.' : error.message)
    toast('Kompetensi dihapus')
    await m.reload()
  }

  return (
    <>
      <div className="row wrap" style={{ justifyContent: 'space-between' }}>
        <div><div className="card-title">Kompetensi ({m.competencies.length})</div><div className="card-sub">Kompetensi dinilai dengan skala 0–100 per indikator</div></div>
        <button className="btn btn-primary" onClick={() => setForm({ subject_id: f.subject || m.subjects[0]?.id })}><Plus size={16} /> Tambah kompetensi</button>
      </div>

      <div className="card">
        <DataTable
          rows={rows}
          search={(c) => `${c.name} ${m.subjectById.get(c.subject_id)?.name}`}
          searchPlaceholder="Cari kompetensi…"
          toolbar={<>
            <select className="select select-sm" value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} aria-label="Mapel">
              <option value="">Semua mapel</option>{m.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select className="select select-sm" value={f.dept} onChange={(e) => setF({ ...f, dept: e.target.value })} aria-label="Program">
              <option value="">Semua program</option>{m.departments.map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}
            </select>
            <select className="select select-sm" value={f.arsip} onChange={(e) => setF({ ...f, arsip: e.target.value })} aria-label="Status arsip">
              <option value="aktif">Aktif</option><option value="arsip">Diarsipkan</option><option value="semua">Semua</option>
            </select>
          </>}
          columns={[
            { key: 'name', label: 'Kompetensi', sort: (c) => c.name, render: (c) => <div><b style={{ fontWeight: 500 }}>{c.name}</b><div className="small muted">{m.subjectById.get(c.subject_id)?.name}</div></div> },
            { key: 'dept', label: 'Program', render: (c) => (c.department_id ? <DeptTag code={m.deptById.get(c.department_id)?.code} /> : <span className="small">Semua</span>) },
            { key: 'cat', label: 'Kategori', className: 'small', render: (c) => c.category ?? '–' },
            { key: 'scope', label: 'Tingkat / Smt', className: 'small', render: (c) => `${c.grade ?? 'Semua'} · ${c.term ? TERM_LABEL[c.term] : 'Semua'}` },
            { key: 'ind', label: 'Indikator', className: 'num', render: (c) => {
              const l = m.indicatorsByComp.get(c.id) ?? []
              return `${l.length} (${l.filter((i) => i.is_required).length} wajib)`
            } },
            { key: 'st', label: 'Status', render: (c) => (c.is_archived ? <span className="badge lv-none">Diarsipkan</span> : <StatusBadge status="aktif" />) },
            { key: 'act', label: '', render: (c) => (
              <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                <button className="btn btn-ghost btn-sm" onClick={() => setInd(c)}><ListTree size={14} /> Indikator</button>
                <button className="btn btn-ghost btn-icon" title="Ubah" onClick={() => setForm(c)}><Pencil size={14} /></button>
                <button className="btn btn-ghost btn-icon" title={c.is_archived ? 'Aktifkan' : 'Arsipkan'} onClick={() => toggleArsip(c)}>{c.is_archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}</button>
                <button className="btn btn-danger btn-icon" title="Hapus" onClick={() => setHapus(c)}><Trash2 size={14} /></button>
              </div>
            ) },
          ]}
        />
      </div>

      <FormModal open={!!form} title={form?.id ? 'Ubah kompetensi' : 'Tambah kompetensi'} onClose={() => setForm(null)} onSubmit={simpan} size="lg">
        {form && <KompetensiForm form={form} />}
      </FormModal>
      {ind && <IndikatorModal comp={ind} onClose={() => setInd(null)} />}
      <ConfirmModal open={!!hapus} onClose={() => setHapus(null)} onConfirm={doHapus} title="Hapus kompetensi?"
        message={`${hapus?.name} akan dihapus permanen beserta indikatornya. Kompetensi yang sudah dipakai penilaian tidak dapat dihapus.`} />
    </>
  )
}

function KompetensiForm({ form }) {
  const { master: m } = useMaster()
  const [subject, setSubject] = useState(form.subject_id)
  const depts = [...(m.subjectDepts.get(subject) ?? [])].map((id) => m.deptById.get(id))
  return (
    <div className="form-grid">
      <Field label="Mata pelajaran">
        <select className="select" name="subject_id" value={subject} onChange={(e) => setSubject(e.target.value)}>{m.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      </Field>
      <Field label="Program keahlian" hint="Kosong = berlaku untuk semua program yang mengikuti mapel ini.">
        <select className="select" name="department_id" defaultValue={form.department_id ?? ''}>
          <option value="">Semua program</option>{depts.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
        </select>
      </Field>
      <Field label="Nama kompetensi" full><input className="input" name="name" defaultValue={form.name} required /></Field>
      <Field label="Kategori">
        <select className="select" name="category" defaultValue={form.category ?? ''}><option value="">–</option>{KATEGORI_KOMPETENSI.map((k) => <option key={k}>{k}</option>)}</select>
      </Field>
      <Field label="Tingkat kelas">
        <select className="select" name="grade" defaultValue={form.grade ?? ''}><option value="">Semua tingkat</option>{GRADES.map((g) => <option key={g}>{g}</option>)}</select>
      </Field>
      <Field label="Semester">
        <select className="select" name="term" defaultValue={form.term ?? ''}><option value="">Semua semester</option><option value="ganjil">Ganjil</option><option value="genap">Genap</option></select>
      </Field>
      <Field label="Deskripsi" full><textarea className="textarea" name="description" defaultValue={form.description ?? ''} /></Field>
    </div>
  )
}

function IndikatorModal({ comp, onClose }) {
  const toast = useToast()
  const { master: m } = useMaster()
  const [edit, setEdit] = useState(null)
  const [hapus, setHapus] = useState(null)
  const list = m.indicatorsByComp.get(comp.id) ?? []

  const simpan = async (v) => {
    const criteria = {}
    NUM_BANDS.forEach((k) => { if (v[`c_${k}`]) criteria[k] = v[`c_${k}`] })
    const row = {
      description: v.description.trim(), weight: Number(v.weight) || 1,
      is_required: v.is_required === 'on', passing_score: Number(v.passing_score), criteria, sort_order: Number(v.sort_order) || 0,
    }
    const res = edit.id
      ? await supabase.from('indicators').update(row).eq('id', edit.id)
      : await supabase.from('indicators').insert({ ...row, competency_id: comp.id, code: nextCode('IND-', list.map((i) => i.code)) })
    if (res.error) throw new Error(res.error.message)
    toast('Indikator disimpan')
    await m.reload()
  }
  const doHapus = async () => {
    const { error } = await supabase.from('indicators').delete().eq('id', hapus.id)
    if (error) throw error
    toast('Indikator dihapus')
    await m.reload()
  }

  return (
    <Modal open title={`Indikator — ${comp.name}`} onClose={onClose} size="xl">
      <div className="stack" style={{ gap: 12 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <p className="small muted">Skor indikator 0–100. Kompetensi tercapai jika <b>semua indikator wajib</b> ≥ standar ketuntasan.</p>
          <button className="btn btn-primary btn-sm" onClick={() => setEdit({ weight: 1, is_required: true, passing_score: 75, criteria: {}, sort_order: list.length + 1 })}><Plus size={14} /> Indikator</button>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th className="num">No</th><th>Indikator</th><th className="num">Bobot</th><th>Wajib</th><th className="num">Standar</th><th>Kriteria</th><th /></tr></thead>
            <tbody>
              {list.map((i, n) => (
                <tr key={i.id}>
                  <td className="num">{n + 1}</td>
                  <td>{i.description}</td>
                  <td className="num">{fmt(i.weight, 0)}</td>
                  <td>{i.is_required ? <span className="badge lv-cakap">Wajib</span> : <span className="badge lv-none">Pendukung</span>}</td>
                  <td className="num">{fmt(i.passing_score, 0)}</td>
                  <td className="small muted">{Object.keys(i.criteria ?? {}).length} kriteria</td>
                  <td><div className="row" style={{ gap: 4 }}>
                    <button className="btn btn-ghost btn-icon" title="Ubah" onClick={() => setEdit(i)}><Pencil size={14} /></button>
                    <button className="btn btn-danger btn-icon" title="Hapus" onClick={() => setHapus(i)}><Trash2 size={14} /></button>
                  </div></td>
                </tr>
              ))}
              {list.length === 0 && <tr><td colSpan={7} className="center muted small">Belum ada indikator.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <FormModal open={!!edit} title={edit?.id ? 'Ubah indikator' : 'Tambah indikator'} onClose={() => setEdit(null)} onSubmit={simpan} size="lg">
        {edit && (
          <div className="form-grid">
            <Field label="Deskripsi indikator" full><textarea className="textarea" name="description" defaultValue={edit.description} required /></Field>
            <Field label="Urutan"><input className="input" name="sort_order" type="number" defaultValue={edit.sort_order} /></Field>
            <Field label="Bobot"><input className="input" name="weight" type="number" min="0.5" step="0.5" defaultValue={edit.weight} /></Field>
            <Field label="Standar ketuntasan (0–100)"><input className="input" name="passing_score" type="number" min="0" max="100" defaultValue={edit.passing_score} required /></Field>
            <Field label="Sifat" full><label className="check"><input type="checkbox" name="is_required" defaultChecked={edit.is_required} /> Indikator wajib (harus tuntas agar kompetensi tercapai)</label></Field>
            {NUM_BANDS.map((k) => (
              <Field key={k} label={`Kriteria nilai ${k}`} full>
                <input className="input" name={`c_${k}`} defaultValue={edit.criteria?.[k] ?? ''} />
              </Field>
            ))}
          </div>
        )}
      </FormModal>
      <ConfirmModal open={!!hapus} onClose={() => setHapus(null)} onConfirm={doHapus} title="Hapus indikator?" message="Indikator ini beserta skor yang pernah diberikan akan dihapus." />
    </Modal>
  )
}
