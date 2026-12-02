import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Save, Send, Paperclip, X, BookOpenCheck, Info } from 'lucide-react'
import { supabase, q, fetchAll, uploadFile, safeName, openFile } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useMaster } from '../../context/MasterContext'
import { Avatar, ConfirmModal, Empty, ErrorBox, Field, Loading, ToneBadge, useAsync, useToast } from '../../components/ui'
import { fmt, todayISO } from '../../lib/utils'

export default function AssessmentEditor({ kind }) {
  const navigate = useNavigate()
  const toast = useToast()
  const [params] = useSearchParams()
  const editId = params.get('id')
  const { profile: me } = useAuth()
  const { master: m } = useMaster()
  const sem = m.activeSemester
  const isKomp = kind === 'kompetensi'

  const [head, setHead] = useState({ class_id: params.get('kelas') ?? '', subject_id: params.get('mapel') ?? '', type_id: '', competency_id: '', title: '', date: todayISO(), description: '' })
  const [rows, setRows] = useState({}) // studentId -> {on, score, feedback, ind:{id:score}, files:[], evidence:[]}
  const [loadedFor, setLoadedFor] = useState(null)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState(null)
  const [confirmPub, setConfirmPub] = useState(false)
  const [showRubric, setShowRubric] = useState(true)

  // Penugasan guru & data draft yang diedit
  const base = useAsync(async () => {
    const asg = await fetchAll(() => supabase.from('teacher_assignments').select('*').eq('teacher_id', me.id).eq('semester_id', sem?.id).order('id'))
    let draft = null
    if (editId) {
      draft = await q(supabase.from('assessments').select('*').eq('id', editId).single())
      const det = await q(supabase.from('assessment_details').select('*, scores:indicator_scores(*), evidence:assessment_evidence(*)').eq('assessment_id', editId))
      draft.details = det
    }
    return { asg, draft }
  }, [me.id, sem?.id, editId])

  // Isi form dari draft yang diedit
  useEffect(() => {
    const d = base.data?.draft
    if (!d) return
    if (d.status !== 'draft') { setErr('Penilaian ini sudah dipublikasikan. Perubahan hanya lewat pengajuan koreksi di Riwayat Penilaian.'); return }
    setHead({ class_id: d.class_id, subject_id: d.subject_id, type_id: d.assessment_type_id, competency_id: d.competency_id ?? '', title: d.title, date: d.assessed_on, description: d.description ?? '' })
    const r = {}
    for (const x of d.details) {
      r[x.student_id] = { on: true, detailId: x.id, score: x.score ?? '', feedback: x.feedback ?? '', ind: Object.fromEntries(x.scores.map((s) => [s.indicator_id, String(Number(s.score))])), files: [], evidence: x.evidence }
    }
    setRows(r)
    setLoadedFor(d.class_id)
  }, [base.data])

  const asg = useMemo(() => base.data?.asg ?? [], [base.data])
  const classes = [...new Set(asg.map((a) => a.class_id))].map((id) => m.classById.get(id)).filter(Boolean)
  const subjects = asg.filter((a) => a.class_id === head.class_id).map((a) => m.subjectById.get(a.subject_id)).filter(Boolean)
  const cls = m.classById.get(head.class_id)
  const competencies = m.competencies.filter((c) => !c.is_archived && c.subject_id === head.subject_id
    && (!c.department_id || c.department_id === cls?.department_id) && (!c.grade || c.grade === cls?.grade) && (!c.term || c.term === sem?.term))
  const comp = m.compById.get(head.competency_id)
  const inds = comp ? m.indicatorsByComp.get(comp.id) ?? [] : []
  const rub = comp ? m.rubricById.get(comp.rubric_id) : null
  const levels = comp ? m.levelsByRubric.get(comp.rubric_id) ?? [] : []
  const types = m.assessmentTypes.filter((t) => t.is_active)

  // default pilihan
  const firstClass = classes[0]?.id
  useEffect(() => { if (!editId && !head.class_id && firstClass) setHead((h) => ({ ...h, class_id: firstClass })) }, [firstClass, editId, head.class_id])
  const firstSubject = subjects[0]?.id ?? ''
  const subjectOk = subjects.some((s) => s.id === head.subject_id)
  useEffect(() => {
    if (!editId && head.class_id && !subjectOk && head.subject_id !== firstSubject) setHead((h) => ({ ...h, subject_id: firstSubject }))
  }, [editId, head.class_id, head.subject_id, subjectOk, firstSubject])
  const firstComp = competencies[0]?.id ?? ''
  const compOk = competencies.some((c) => c.id === head.competency_id)
  useEffect(() => {
    if (!editId && isKomp && !compOk && head.competency_id !== firstComp) setHead((h) => ({ ...h, competency_id: firstComp }))
  }, [editId, isKomp, head.competency_id, compOk, firstComp])
  useEffect(() => {
    if (editId || head.type_id) return
    const def = types.find((t) => t.code === (isKomp ? 'PRAKTIK' : 'TGS')) ?? types[0]
    if (def) setHead((h) => ({ ...h, type_id: def.id }))
  }, [types, editId, isKomp, head.type_id])

  // anggota kelas
  const members = useAsync(() => (head.class_id
    ? q(supabase.from('class_members').select('student_id, student:students(nis, profile:profiles(full_name))').eq('class_id', head.class_id).eq('is_active', true))
    : Promise.resolve([])), [head.class_id])
  const students = useMemo(() => (members.data ?? []).sort((a, b) => (a.student?.profile?.full_name ?? '').localeCompare(b.student?.profile?.full_name ?? '')), [members.data])

  // default: semua siswa dipilih untuk penilaian baru
  useEffect(() => {
    if (editId || !students.length || loadedFor === head.class_id) return
    setRows(Object.fromEntries(students.map((s) => [s.student_id, { on: true, score: '', feedback: '', ind: {}, files: [], evidence: [] }])))
    setLoadedFor(head.class_id)
  }, [students, editId, head.class_id, loadedFor])

  const upd = (sid, patch) => setRows((r) => ({ ...r, [sid]: { on: true, score: '', feedback: '', ind: {}, files: [], evidence: [], ...r[sid], ...patch } }))
  const selected = students.filter((s) => rows[s.student_id]?.on)

  const autoTitle = () => {
    if (isKomp) return comp ? `Asesmen ${comp.code}` : 'Asesmen kompetensi'
    return m.typeById.get(head.type_id)?.name ?? 'Penilaian'
  }

  const validate = () => {
    if (!head.class_id || !head.subject_id || !head.type_id) return 'Lengkapi kelas, mata pelajaran, dan jenis penilaian.'
    if (isKomp && !comp) return 'Pilih kompetensi yang dinilai.'
    if (isKomp && !inds.length) return 'Kompetensi ini belum memiliki indikator. Hubungi admin.'
    if (!selected.length) return 'Pilih minimal satu siswa.'
    for (const s of selected) {
      const r = rows[s.student_id]
      if (!isKomp && r.score !== '' && !(Number(r.score) >= 0 && Number(r.score) <= 100)) return `Nilai ${s.student?.profile?.full_name} harus 0–100.`
      if (isKomp) for (const i of inds) {
        const v = r.ind?.[i.id]
        if (v !== undefined && v !== '' && !(Number(v) >= Number(rub.min_score) && Number(v) <= Number(rub.max_score))) return `Skor ${i.code} ${s.student?.profile?.full_name} di luar rentang rubrik.`
      }
    }
    return null
  }

  const save = async (publish) => {
    const v = validate()
    if (v) { setErr(v); return }
    if (publish) {
      const terisi = selected.filter((s) => {
        const r = rows[s.student_id]
        return isKomp ? Object.values(r.ind ?? {}).some((x) => x !== '') : r.score !== ''
      })
      if (!terisi.length) {
        setErr('Belum ada nilai yang diisi. Isi nilai minimal satu siswa sebelum mempublikasikan, atau klik "Simpan draft" dulu — siswa tetap mendapat notifikasi penilaian baru.')
        return
      }
    }
    setSaving(true)
    setErr(null)
    try {
      const header = {
        title: head.title.trim() || autoTitle(), assessed_on: head.date, assessment_type_id: head.type_id, description: head.description || null,
      }
      let aid = editId
      if (aid) {
        const { error } = await supabase.from('assessments').update(header).eq('id', aid)
        if (error) throw error
      } else {
        const { data, error } = await supabase.from('assessments').insert({
          ...header, kind, teacher_id: me.id, subject_id: head.subject_id, class_id: head.class_id, semester_id: sem.id,
          competency_id: isKomp ? head.competency_id : null, status: 'draft',
        }).select('id').single()
        if (error) throw error
        aid = data.id
      }

      // nilai per siswa
      const keep = selected.filter((s) => {
        const r = rows[s.student_id]
        return isKomp ? Object.values(r.ind ?? {}).some((x) => x !== '') || r.feedback : r.score !== '' || r.feedback
      })
      if (keep.length) {
        const { data: dets, error } = await supabase.from('assessment_details').upsert(
          keep.map((s) => ({ assessment_id: aid, student_id: s.student_id, score: isKomp ? undefined : (rows[s.student_id].score === '' ? null : Number(rows[s.student_id].score)), feedback: rows[s.student_id].feedback || null })),
          { onConflict: 'assessment_id,student_id' }).select('id, student_id')
        if (error) throw error
        const detBy = new Map(dets.map((d) => [d.student_id, d.id]))

        if (isKomp) {
          const up = []
          const del = []
          for (const s of keep) {
            for (const i of inds) {
              const val = rows[s.student_id].ind?.[i.id]
              if (val === undefined || val === '') del.push([detBy.get(s.student_id), i.id])
              else up.push({ detail_id: detBy.get(s.student_id), indicator_id: i.id, score: Number(val), rubric_level_id: levels.find((l) => Number(l.score) === Number(val))?.id ?? null })
            }
          }
          if (up.length) {
            const { error: e2 } = await supabase.from('indicator_scores').upsert(up, { onConflict: 'detail_id,indicator_id' })
            if (e2) throw e2
          }
          for (const [d, i] of del) await supabase.from('indicator_scores').delete().eq('detail_id', d).eq('indicator_id', i)
        }

        // bukti penilaian
        for (const s of keep) {
          for (const file of rows[s.student_id].files ?? []) {
            if (file.size > 10 * 1024 * 1024) throw new Error(`File ${file.name} melebihi 10 MB.`)
            const path = `${aid}/${s.student_id}/${Date.now()}-${safeName(file.name)}`
            await uploadFile('evidence', path, file)
            const { error: e3 } = await supabase.from('assessment_evidence').insert({ detail_id: detBy.get(s.student_id), file_path: path, file_name: file.name, mime_type: file.type, size_bytes: file.size })
            if (e3) throw e3
          }
        }
      }
      // siswa yang dikosongkan/dihapus dari penilaian
      const keepIds = new Set(keep.map((s) => s.student_id))
      const removed = Object.entries(rows).filter(([sid, r]) => r.detailId && !keepIds.has(sid)).map(([, r]) => r.detailId)
      if (removed.length) {
        const { error } = await supabase.from('assessment_details').delete().in('id', removed)
        if (error) throw error
      }

      if (publish) {
        const { error } = await supabase.from('assessments').update({ status: 'published' }).eq('id', aid)
        if (error) throw error
      }
      toast(publish ? `Nilai ${keep.length} siswa dipublikasikan` : `Draft disimpan (${keep.length} siswa)`)
      navigate('/riwayat-penilaian')
    } catch (e) {
      setErr(e.message?.includes('row-level security') ? 'Anda tidak memiliki izin untuk kelas/mapel ini.' : e.message)
    } finally {
      setSaving(false)
    }
  }

  if (base.loading) return <Loading />
  if (base.error) return <ErrorBox error={base.error} onRetry={base.reload} />
  if (!classes.length) return <div className="card"><Empty title="Belum ada penugasan pada semester aktif">Hubungi admin untuk penugasan kelas & mata pelajaran.</Empty></div>

  const filledCount = selected.filter((s) => (isKomp ? Object.values(rows[s.student_id]?.ind ?? {}).some((x) => x !== '') : rows[s.student_id]?.score !== '')).length
  const locked = !!editId

  return (
    <>
      <div className="card">
        <div className="card-head">
          <div><div className="card-title">{editId ? 'Edit draft penilaian' : isKomp ? 'Penilaian kompetensi baru' : 'Input nilai baru'}</div><div className="card-sub">Semester aktif: {sem?.label}</div></div>
        </div>
        <div className="grid grid-4" style={{ gap: 14 }}>
          <Field label="1. Kelas">
            <select className="select" value={head.class_id} disabled={locked} onChange={(e) => { setHead({ ...head, class_id: e.target.value }); setLoadedFor(null) }}>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="2. Mata pelajaran">
            <select className="select" value={head.subject_id} disabled={locked} onChange={(e) => setHead({ ...head, subject_id: e.target.value })}>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          {isKomp && (
            <Field label="3. Kompetensi">
              <select className="select" value={head.competency_id} disabled={locked} onChange={(e) => setHead({ ...head, competency_id: e.target.value })}>
                {competencies.length === 0 && <option value="">Tidak ada kompetensi</option>}
                {competencies.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
              </select>
            </Field>
          )}
          <Field label={`${isKomp ? '4' : '3'}. Jenis penilaian`}>
            <select className="select" value={head.type_id} onChange={(e) => setHead({ ...head, type_id: e.target.value })}>
              {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
          <Field label="Judul">
            <input className="input" value={head.title} placeholder={autoTitle()} onChange={(e) => setHead({ ...head, title: e.target.value })} />
          </Field>
          <Field label="Tanggal penilaian">
            <input className="input" type="date" value={head.date} min={sem?.start_date ?? undefined} max={todayISO()} onChange={(e) => setHead({ ...head, date: e.target.value })} />
          </Field>
          <Field label="Keterangan (opsional)" full>
            <input className="input" value={head.description} onChange={(e) => setHead({ ...head, description: e.target.value })} placeholder="Materi/instrumen yang dinilai" />
          </Field>
        </div>
      </div>

      {isKomp && comp && (
        <div className="card">
          <div className="card-head">
            <div className="row"><BookOpenCheck size={18} color="#1a8f8c" /><span className="card-title">Rubrik & indikator — {comp.code}</span></div>
            <button className="link" onClick={() => setShowRubric((s) => !s)}>{showRubric ? 'Sembunyikan' : 'Tampilkan'}</button>
          </div>
          {showRubric && (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Indikator</th><th>Standar</th>{rub.scale_type === 'level' ? levels.map((l) => <th key={l.id}>{l.label} ({fmt(l.score, 0)})</th>) : Object.keys(inds[0]?.criteria ?? {}).map((k) => <th key={k}>{k}</th>)}</tr></thead>
                <tbody>
                  {inds.map((i) => (
                    <tr key={i.id}>
                      <td><span className="code">{i.code}</span> {i.description} {i.is_required && <span className="badge lv-cakap no-dot">Wajib</span>}</td>
                      <td className="small">{rub.scale_type === 'level' ? levels.find((l) => Number(l.score) === Number(i.passing_score))?.label : `≥ ${fmt(i.passing_score, 0)}`}</td>
                      {(rub.scale_type === 'level' ? levels.map((l) => String(l.level_order)) : Object.keys(i.criteria ?? {})).map((k) => <td key={k} className="small muted">{i.criteria?.[k] ?? '–'}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="small muted" style={{ marginTop: 8 }}><Info size={13} style={{ verticalAlign: -2 }} /> Kompetensi dinyatakan tercapai hanya jika <b>seluruh indikator wajib</b> memenuhi standar — bukan dari rata-rata.</p>
        </div>
      )}

      <div className="card">
        <div className="card-head" style={{ flexWrap: 'wrap' }}>
          <div><div className="card-title">5. Siswa & nilai</div><div className="card-sub">{selected.length} siswa dipilih · {filledCount} sudah diisi</div></div>
          <div className="row">
            <button className="btn btn-ghost btn-sm" onClick={() => setRows((r) => Object.fromEntries(students.map((s) => [s.student_id, { ...r[s.student_id], on: true }])))}>Pilih semua</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setRows((r) => Object.fromEntries(students.map((s) => [s.student_id, { ...r[s.student_id], on: false }])))}>Kosongkan pilihan</button>
          </div>
        </div>
        <ErrorBox error={err} />
        {members.loading ? <Loading /> : students.length === 0 ? <Empty title="Belum ada siswa di kelas ini" /> : (
          <div className="table-wrap">
            <table className="table editor">
              <thead>
                <tr>
                  <th style={{ width: 34 }} />
                  <th>Siswa</th>
                  {isKomp ? inds.map((i) => <th key={i.id} className="num" title={i.description}>{i.code}{i.is_required && '*'}</th>) : <th className="num">Nilai (0–100)</th>}
                  {!isKomp && <th>Capaian</th>}
                  <th style={{ minWidth: 220 }}>Feedback</th>
                  <th>Bukti</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s, idx) => {
                  const r = rows[s.student_id] ?? {}
                  return (
                    <tr key={s.student_id} className={r.on ? '' : 'dim'}>
                      <td><input type="checkbox" checked={!!r.on} onChange={(e) => upd(s.student_id, { on: e.target.checked })} aria-label={`Pilih ${s.student?.profile?.full_name}`} /></td>
                      <td><div className="cell-user"><Avatar name={s.student?.profile?.full_name} size="sm" /><div>{s.student?.profile?.full_name}<small>{s.student?.nis}</small></div></div></td>
                      {isKomp ? inds.map((i) => (
                        <td key={i.id} className="num">
                          {rub.scale_type === 'level' ? (
                            <select className="score-input" style={{ width: 92 }} disabled={!r.on} value={r.ind?.[i.id] ?? ''} onChange={(e) => upd(s.student_id, { ind: { ...r.ind, [i.id]: e.target.value } })} aria-label={`${i.code} ${s.student?.profile?.full_name}`}>
                              <option value="">–</option>{levels.map((l) => <option key={l.id} value={String(Number(l.score))}>{fmt(l.score, 0)} · {l.label}</option>)}
                            </select>
                          ) : (
                            <input className="score-input" type="number" min={rub.min_score} max={rub.max_score} disabled={!r.on} value={r.ind?.[i.id] ?? ''} onChange={(e) => upd(s.student_id, { ind: { ...r.ind, [i.id]: e.target.value } })} aria-label={`${i.code} ${s.student?.profile?.full_name}`} />
                          )}
                        </td>
                      )) : (
                        <td className="num">
                          <input className="score-input" type="number" min="0" max="100" step="0.5" inputMode="decimal" disabled={!r.on} data-idx={idx}
                            value={r.score ?? ''} onChange={(e) => upd(s.student_id, { score: e.target.value })}
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); document.querySelector(`[data-idx="${idx + 1}"]`)?.focus() } }}
                            aria-label={`Nilai ${s.student?.profile?.full_name}`} />
                        </td>
                      )}
                      {!isKomp && <td>{r.score !== '' && r.score != null ? <ToneBadge score={Number(r.score)} kkm={Number(m.subjectById.get(head.subject_id)?.kkm ?? 75)} /> : <span className="muted small">–</span>}</td>}
                      <td><input className="input input-sm" disabled={!r.on} value={r.feedback ?? ''} onChange={(e) => upd(s.student_id, { feedback: e.target.value })} placeholder="Opsional" aria-label={`Feedback ${s.student?.profile?.full_name}`} /></td>
                      <td>
                        <div className="row" style={{ gap: 4 }}>
                          {(r.evidence ?? []).map((ev) => <button key={ev.id} className="link" title={ev.file_name} onClick={() => openFile('evidence', ev.file_path)}><Paperclip size={13} /></button>)}
                          {(r.files ?? []).map((f, j) => (
                            <span key={j} className="file-chip">{f.name.slice(0, 12)}<button onClick={() => upd(s.student_id, { files: r.files.filter((_, k) => k !== j) })} aria-label="Hapus file"><X size={11} /></button></span>
                          ))}
                          <label className={`btn btn-ghost btn-icon ${r.on ? '' : 'disabled'}`} title="Unggah bukti (gambar/PDF, maks 10 MB)">
                            <Paperclip size={13} />
                            <input type="file" hidden disabled={!r.on} accept="image/*,application/pdf,.doc,.docx,.xlsx,.zip" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) upd(s.student_id, { files: [...(r.files ?? []), f] }) }} />
                          </label>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
          <button className="btn btn-ghost" onClick={() => navigate(-1)}>Batal</button>
          <button className="btn btn-ghost" disabled={saving} onClick={() => save(false)}><Save size={15} /> {saving ? 'Menyimpan…' : 'Simpan draft'}</button>
          <button className="btn btn-primary" disabled={saving} onClick={() => { const v = validate(); if (v) setErr(v); else setConfirmPub(true) }}><Send size={15} /> Simpan & publikasikan</button>
        </div>
      </div>

      <ConfirmModal open={confirmPub} onClose={() => setConfirmPub(false)} onConfirm={() => save(true)} danger={false} confirmLabel="Publikasikan"
        title="Publikasikan nilai?" message={`Nilai ${filledCount} siswa akan langsung terlihat oleh siswa dan mereka menerima notifikasi. Setelah dipublikasikan, perubahan hanya melalui pengajuan koreksi yang disetujui admin.`} />
    </>
  )
}
