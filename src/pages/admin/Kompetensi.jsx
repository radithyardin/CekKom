import { useState } from 'react'
import { Plus, Pencil, Trash2, ListTree, Archive, ArchiveRestore } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useMaster } from '../../context/MasterContext'
import { ConfirmModal, DataTable, DeptTag, Field, FormModal, Modal, StatusBadge, Tabs, useToast } from '../../components/ui'
import { GRADES, KATEGORI_KOMPETENSI, TERM_LABEL, fmt } from '../../lib/utils'

const NUM_BANDS = ['0-59', '60-74', '75-89', '90-100']

export default function Kompetensi() {
  const toast = useToast()
  const { master: m } = useMaster()
  const [tab, setTab] = useState('kompetensi')
  const [f, setF] = useState({ subject: '', dept: '', arsip: 'aktif' })
  const [form, setForm] = useState(null)
  const [ind, setInd] = useState(null)
  const [hapus, setHapus] = useState(null)
  const [rubForm, setRubForm] = useState(null)

  const rows = m.competencies.filter((c) => (!f.subject || c.subject_id === f.subject)
    && (!f.dept || c.department_id === f.dept || (!c.department_id && m.subjectDepts.get(c.subject_id)?.has(f.dept)))
    && (f.arsip === 'semua' || (f.arsip === 'arsip' ? c.is_archived : !c.is_archived)))

  const simpan = async (v) => {
    const row = {
      subject_id: v.subject_id, department_id: v.department_id || null, code: v.code.trim().toUpperCase(), name: v.name.trim(),
      description: v.description || null, category: v.category || null, grade: v.grade || null, term: v.term || null, rubric_id: v.rubric_id,
    }
    const res = form.id ? await supabase.from('competencies').update(row).eq('id', form.id) : await supabase.from('competencies').insert(row)
    if (res.error) throw new Error(res.error.code === '23505' ? 'Kode kompetensi sudah dipakai di mapel ini.' : res.error.message)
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
    const table = hapus.type === 'rubrik' ? 'assessment_rubrics' : 'competencies'
    const { error } = await supabase.from(table).delete().eq('id', hapus.item.id)
    if (error) throw new Error(error.code === '23503' ? 'Sudah dipakai penilaian/kompetensi. Arsipkan saja agar riwayat tetap utuh.' : error.message)
    toast('Data dihapus')
    await m.reload()
  }

  return (
    <>
      <div className="row wrap" style={{ justifyContent: 'space-between' }}>
        <Tabs value={tab} onChange={setTab} items={[['kompetensi', `Kompetensi (${m.competencies.length})`], ['rubrik', `Rubrik (${m.rubrics.length})`]]} />
        {tab === 'kompetensi'
          ? <button className="btn btn-primary" onClick={() => setForm({ subject_id: f.subject || m.subjects[0]?.id, rubric_id: m.rubrics[0]?.id })}><Plus size={16} /> Tambah kompetensi</button>
          : <button className="btn btn-primary" onClick={() => setRubForm({ scale_type: 'level', min_score: 1, max_score: 4, levels: [] })}><Plus size={16} /> Tambah rubrik</button>}
      </div>

      {tab === 'kompetensi' ? (
        <div className="card">
          <DataTable
            rows={rows}
            search={(c) => `${c.code} ${c.name} ${m.subjectById.get(c.subject_id)?.name}`}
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
              { key: 'code', label: 'Kode', sort: (c) => c.code, render: (c) => <span className="code">{c.code}</span> },
              { key: 'name', label: 'Kompetensi', sort: (c) => c.name, render: (c) => <div><b style={{ fontWeight: 500 }}>{c.name}</b><div className="small muted">{m.subjectById.get(c.subject_id)?.name}</div></div> },
              { key: 'dept', label: 'Program', render: (c) => (c.department_id ? <DeptTag code={m.deptById.get(c.department_id)?.code} /> : <span className="small">Semua</span>) },
              { key: 'scope', label: 'Tingkat / Smt', className: 'small', render: (c) => `${c.grade ?? 'Semua'} · ${c.term ? TERM_LABEL[c.term] : 'Semua'}` },
              { key: 'rub', label: 'Rubrik', className: 'small', render: (c) => m.rubricById.get(c.rubric_id)?.name },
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
                  <button className="btn btn-danger btn-icon" title="Hapus" onClick={() => setHapus({ type: 'komp', item: c })}><Trash2 size={14} /></button>
                </div>
              ) },
            ]}
          />
        </div>
      ) : (
        <div className="grid grid-2">
          {m.rubrics.map((r) => (
            <div className="card" key={r.id}>
              <div className="card-head">
                <div><div className="card-title">{r.name}</div><div className="card-sub">{r.scale_type === 'level' ? 'Skala level' : 'Skala numerik'} · {fmt(r.min_score, 0)}–{fmt(r.max_score, 0)} · dipakai {m.competencies.filter((c) => c.rubric_id === r.id).length} kompetensi</div></div>
                <div className="row" style={{ gap: 4 }}>
                  <button className="btn btn-ghost btn-icon" title="Ubah" onClick={() => setRubForm({ ...r, levels: m.levelsByRubric.get(r.id) ?? [] })}><Pencil size={14} /></button>
                  <button className="btn btn-danger btn-icon" title="Hapus" onClick={() => setHapus({ type: 'rubrik', item: r })}><Trash2 size={14} /></button>
                </div>
              </div>
              <p className="small muted" style={{ marginBottom: 10 }}>{r.description}</p>
              {(m.levelsByRubric.get(r.id) ?? []).map((l) => (
                <div key={l.id} className="komp-item" style={{ marginBottom: 6 }}>
                  <div><h4>{l.level_order}. {l.label} <span className="code">skor {fmt(l.score, 0)}</span></h4><p>{l.description}</p></div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      <FormModal open={!!form} title={form?.id ? `Ubah ${form.code}` : 'Tambah kompetensi'} onClose={() => setForm(null)} onSubmit={simpan} size="lg">
        {form && <KompetensiForm form={form} />}
      </FormModal>
      {ind && <IndikatorModal comp={ind} onClose={() => setInd(null)} />}
      {rubForm && <RubrikModal rub={rubForm} onClose={() => setRubForm(null)} />}
      <ConfirmModal open={!!hapus} onClose={() => setHapus(null)} onConfirm={doHapus} title="Hapus data?"
        message={`${hapus?.item.name} akan dihapus permanen beserta indikatornya. Data yang sudah dipakai penilaian tidak dapat dihapus.`} />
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
      <Field label="Kode"><input className="input" name="code" defaultValue={form.code} required placeholder="CP-WEB-06" /></Field>
      <Field label="Kategori">
        <select className="select" name="category" defaultValue={form.category ?? ''}><option value="">–</option>{KATEGORI_KOMPETENSI.map((k) => <option key={k}>{k}</option>)}</select>
      </Field>
      <Field label="Nama kompetensi" full><input className="input" name="name" defaultValue={form.name} required /></Field>
      <Field label="Tingkat kelas">
        <select className="select" name="grade" defaultValue={form.grade ?? ''}><option value="">Semua tingkat</option>{GRADES.map((g) => <option key={g}>{g}</option>)}</select>
      </Field>
      <Field label="Semester">
        <select className="select" name="term" defaultValue={form.term ?? ''}><option value="">Semua semester</option><option value="ganjil">Ganjil</option><option value="genap">Genap</option></select>
      </Field>
      <Field label="Rubrik penilaian" full>
        <select className="select" name="rubric_id" defaultValue={form.rubric_id}>{m.rubrics.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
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
  const rub = m.rubricById.get(comp.rubric_id)
  const levels = m.levelsByRubric.get(comp.rubric_id) ?? []
  const keys = rub.scale_type === 'level' ? levels.map((l) => String(l.level_order)) : NUM_BANDS
  const keyLabel = (k) => (rub.scale_type === 'level' ? levels.find((l) => String(l.level_order) === k)?.label : k)

  const simpan = async (v) => {
    const criteria = {}
    keys.forEach((k) => { if (v[`c_${k}`]) criteria[k] = v[`c_${k}`] })
    const row = {
      competency_id: comp.id, code: v.code.trim().toUpperCase(), description: v.description.trim(), weight: Number(v.weight) || 1,
      is_required: v.is_required === 'on', passing_score: Number(v.passing_score), criteria, sort_order: Number(v.sort_order) || 0,
    }
    const res = edit.id ? await supabase.from('indicators').update(row).eq('id', edit.id) : await supabase.from('indicators').insert(row)
    if (res.error) throw new Error(res.error.code === '23505' ? 'Kode indikator sudah dipakai.' : res.error.message)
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
    <Modal open title={`Indikator — ${comp.code} ${comp.name}`} onClose={onClose} size="xl">
      <div className="stack" style={{ gap: 12 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <p className="small muted">Rubrik: <b>{rub.name}</b>. Kompetensi tercapai jika <b>semua indikator wajib</b> ≥ standar ketuntasan.</p>
          <button className="btn btn-primary btn-sm" onClick={() => setEdit({ weight: 1, is_required: true, passing_score: rub.scale_type === 'level' ? 3 : 75, criteria: {}, sort_order: list.length + 1, code: `IND-${list.length + 1}` })}><Plus size={14} /> Indikator</button>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Kode</th><th>Indikator</th><th className="num">Bobot</th><th>Wajib</th><th className="num">Standar</th><th>Kriteria</th><th /></tr></thead>
            <tbody>
              {list.map((i) => (
                <tr key={i.id}>
                  <td><span className="code">{i.code}</span></td>
                  <td>{i.description}</td>
                  <td className="num">{fmt(i.weight, 0)}</td>
                  <td>{i.is_required ? <span className="badge lv-cakap">Wajib</span> : <span className="badge lv-none">Pendukung</span>}</td>
                  <td className="num">{rub.scale_type === 'level' ? levels.find((l) => Number(l.score) === Number(i.passing_score))?.label ?? fmt(i.passing_score, 0) : fmt(i.passing_score, 0)}</td>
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

      <FormModal open={!!edit} title={edit?.id ? `Ubah ${edit.code}` : 'Tambah indikator'} onClose={() => setEdit(null)} onSubmit={simpan} size="lg">
        {edit && (
          <div className="form-grid">
            <Field label="Kode"><input className="input" name="code" defaultValue={edit.code} required /></Field>
            <Field label="Urutan"><input className="input" name="sort_order" type="number" defaultValue={edit.sort_order} /></Field>
            <Field label="Deskripsi indikator" full><textarea className="textarea" name="description" defaultValue={edit.description} required /></Field>
            <Field label="Bobot"><input className="input" name="weight" type="number" min="0.5" step="0.5" defaultValue={edit.weight} /></Field>
            <Field label="Standar ketuntasan">
              {rub.scale_type === 'level' ? (
                <select className="select" name="passing_score" defaultValue={edit.passing_score}>{levels.map((l) => <option key={l.id} value={l.score}>{l.label} ({fmt(l.score, 0)})</option>)}</select>
              ) : <input className="input" name="passing_score" type="number" min={rub.min_score} max={rub.max_score} defaultValue={edit.passing_score} required />}
            </Field>
            <Field label="Sifat" full><label className="check"><input type="checkbox" name="is_required" defaultChecked={edit.is_required} /> Indikator wajib (harus tuntas agar kompetensi tercapai)</label></Field>
            {keys.map((k) => (
              <Field key={k} label={`Kriteria: ${keyLabel(k)}`} full>
                <input className="input" name={`c_${k}`} defaultValue={edit.criteria?.[k] ?? ''} />
              </Field>
            ))}
          </div>
        )}
      </FormModal>
      <ConfirmModal open={!!hapus} onClose={() => setHapus(null)} onConfirm={doHapus} title="Hapus indikator?" message={`${hapus?.code} beserta skor yang pernah diberikan akan dihapus.`} />
    </Modal>
  )
}

function RubrikModal({ rub, onClose }) {
  const toast = useToast()
  const { master: m } = useMaster()
  const [type, setType] = useState(rub.scale_type)
  const [levels, setLevels] = useState(rub.levels.length ? rub.levels : [{ level_order: 1, label: '', score: 1, description: '' }])
  const setL = (i, k, v) => setLevels((l) => l.map((x, j) => (j === i ? { ...x, [k]: v } : x)))

  const simpan = async (v) => {
    const row = { name: v.name.trim(), description: v.description || null, scale_type: type, min_score: Number(v.min_score), max_score: Number(v.max_score) }
    let id = rub.id
    if (id) {
      const { error } = await supabase.from('assessment_rubrics').update(row).eq('id', id)
      if (error) throw error
    } else {
      const { data, error } = await supabase.from('assessment_rubrics').insert(row).select('id').single()
      if (error) throw new Error(error.code === '23505' ? 'Nama rubrik sudah dipakai.' : error.message)
      id = data.id
    }
    const valid = levels.filter((l) => l.label.trim())
    if (valid.length) {
      const { error } = await supabase.from('rubric_levels').upsert(
        valid.map((l, i) => ({ rubric_id: id, level_order: i + 1, label: l.label.trim(), score: Number(l.score), description: l.description || null })),
        { onConflict: 'rubric_id,level_order' })
      if (error) throw error
    }
    await supabase.from('rubric_levels').delete().eq('rubric_id', id).gt('level_order', valid.length)
    toast('Rubrik disimpan')
    await m.reload()
  }

  return (
    <FormModal open title={rub.id ? `Ubah ${rub.name}` : 'Tambah rubrik'} onClose={onClose} onSubmit={simpan} size="lg">
      <div className="form-grid">
        <Field label="Nama rubrik" full><input className="input" name="name" defaultValue={rub.name} required /></Field>
        <Field label="Jenis skala">
          <select className="select" value={type} onChange={(e) => setType(e.target.value)}><option value="level">Level (mis. 1–4)</option><option value="numeric">Numerik (mis. 0–100)</option></select>
        </Field>
        <div className="row" style={{ gap: 8 }}>
          <Field label="Skor min"><input className="input" name="min_score" type="number" defaultValue={rub.min_score} required /></Field>
          <Field label="Skor maks"><input className="input" name="max_score" type="number" defaultValue={rub.max_score} required /></Field>
        </div>
        <Field label="Deskripsi" full><textarea className="textarea" name="description" defaultValue={rub.description ?? ''} /></Field>
      </div>
      <div className="stack" style={{ gap: 8 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <b style={{ fontWeight: 600 }}>Level / predikat</b>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLevels((l) => [...l, { label: '', score: l.length + 1, description: '' }])}><Plus size={14} /> Level</button>
        </div>
        {levels.map((l, i) => (
          <div key={i} className="row" style={{ gap: 8 }}>
            <span className="rank">{i + 1}</span>
            <input className="input" placeholder="Label, mis. Kompeten" value={l.label} onChange={(e) => setL(i, 'label', e.target.value)} aria-label={`Label level ${i + 1}`} />
            <input className="input" style={{ width: 90 }} type="number" placeholder="Skor" value={l.score} onChange={(e) => setL(i, 'score', e.target.value)} aria-label={`Skor level ${i + 1}`} />
            <input className="input" placeholder="Deskripsi" value={l.description ?? ''} onChange={(e) => setL(i, 'description', e.target.value)} aria-label={`Deskripsi level ${i + 1}`} />
            <button type="button" className="btn btn-ghost btn-icon" onClick={() => setLevels((x) => x.filter((_, j) => j !== i))} aria-label="Hapus level"><Trash2 size={14} /></button>
          </div>
        ))}
        {type === 'numeric' && <p className="small muted">Untuk skala numerik, level bersifat opsional sebagai predikat (mis. 90 = Sangat Kompeten).</p>}
      </div>
    </FormModal>
  )
}
