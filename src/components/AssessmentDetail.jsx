import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Paperclip, Send, Undo2, Pencil, Trash2, FilePen } from 'lucide-react'
import { supabase, q, openFile } from '../lib/supabase'
import { useMaster } from '../context/MasterContext'
import { useAuth } from '../context/AuthContext'
import { Avatar, ConfirmModal, ErrorBox, Field, FormModal, Modal, StatusBadge, Tabs, ToneBadge, useAsync, useToast } from './ui'
import { avg, fmt, fmtTanggal, fmtWaktu } from '../lib/utils'

const CHANGE_LABEL = { input: 'Input', ubah: 'Diubah', koreksi: 'Koreksi', hapus: 'Dihapus' }

/** Detail satu penilaian (header + nilai siswa + riwayat). mode: 'admin' | 'guru' */
export default function AssessmentDetail({ assessmentId, onClose, onChanged }) {
  const navigate = useNavigate()
  const toast = useToast()
  const { profile } = useAuth()
  const { master: m } = useMaster()
  const isAdmin = profile.role === 'admin'
  const [tab, setTab] = useState('nilai')
  const [confirm, setConfirm] = useState(null)
  const [koreksi, setKoreksi] = useState(null)

  const { data, loading, error, reload } = useAsync(async () => {
    const [a, details, pubs] = await Promise.all([
      q(supabase.from('assessments').select('*').eq('id', assessmentId).single()),
      q(supabase.from('assessment_details')
        .select('*, student:students(nis, profile:profiles(full_name)), scores:indicator_scores(*), evidence:assessment_evidence(*)')
        .eq('assessment_id', assessmentId)),
      q(supabase.from('assessment_publications').select('*, actor:profiles(full_name)').eq('assessment_id', assessmentId).order('created_at', { ascending: false })),
    ])
    const history = details.length
      ? await q(supabase.from('grade_history').select('*, changer:profiles(full_name)').in('detail_id', details.map((d) => d.id)).order('created_at', { ascending: false }))
      : []
    const corrections = details.length
      ? await q(supabase.from('assessment_corrections').select('detail_id, status').in('detail_id', details.map((d) => d.id)))
      : []
    details.sort((x, y) => (x.student?.profile?.full_name ?? '').localeCompare(y.student?.profile?.full_name ?? ''))
    return { a, details, pubs, history, corrections }
  }, [assessmentId])

  const close = () => { onChanged?.(); onClose() }
  const a = data?.a
  const comp = a?.competency_id ? m.compById.get(a.competency_id) : null
  const inds = comp ? m.indicatorsByComp.get(comp.id) ?? [] : []
  const rub = comp ? m.rubricById.get(comp.rubric_id) : null
  const levels = comp ? m.levelsByRubric.get(comp.rubric_id) ?? [] : []
  const kkm = Number(m.subjectById.get(a?.subject_id)?.kkm ?? 75)
  const canEditDraft = a?.status === 'draft' && (isAdmin || a?.teacher_id === profile.id)
  const nameOf = new Map((data?.details ?? []).map((d) => [d.id, d.student?.profile?.full_name]))
  const pending = new Set((data?.corrections ?? []).filter((c) => c.status === 'diajukan').map((c) => c.detail_id))

  const setStatus = async (status) => {
    const { error } = await supabase.from('assessments').update({ status }).eq('id', assessmentId)
    if (error) throw error
    toast(status === 'published' ? 'Nilai dipublikasikan & siswa diberi notifikasi' : 'Publikasi dibatalkan, nilai kembali menjadi draft')
    reload()
    onChanged?.()
  }
  const hapus = async () => {
    const { error } = await supabase.from('assessments').delete().eq('id', assessmentId)
    if (error) throw error
    toast('Draft penilaian dihapus')
    close()
  }

  const levelLabel = (score) => levels.find((l) => Number(l.score) === Number(score))?.label

  return (
    <Modal open title={a ? a.title : 'Detail penilaian'} onClose={close} size="xl">
      {loading ? <div className="spinner" /> : error ? <ErrorBox error={error} onRetry={reload} /> : (
        <div className="stack" style={{ gap: 14 }}>
          <div className="row wrap" style={{ justifyContent: 'space-between' }}>
            <div className="meta" style={{ marginTop: 0 }}>
              <StatusBadge status={a.status} />
              <span>{m.subjectById.get(a.subject_id)?.name}</span>·<span>{m.classById.get(a.class_id)?.name}</span>·
              <span>{m.typeById.get(a.assessment_type_id)?.name}</span>·<span>{fmtTanggal(a.assessed_on)}</span>·
              <span>{m.teacherById.get(a.teacher_id)?.full_name ?? '–'}</span>
            </div>
            <div className="row" style={{ gap: 6 }}>
              {canEditDraft && !isAdmin && (
                <button className="btn btn-ghost btn-sm" onClick={() => navigate(`/${a.kind === 'kompetensi' ? 'penilaian-kompetensi' : 'input-nilai'}?id=${a.id}`)}><Pencil size={14} /> Edit draft</button>
              )}
              {canEditDraft && <button className="btn btn-danger btn-sm" onClick={() => setConfirm('hapus')}><Trash2 size={14} /> Hapus</button>}
              {a.status === 'draft' && (isAdmin || a.teacher_id === profile.id) && <button className="btn btn-primary btn-sm" onClick={() => setConfirm('publish')}><Send size={14} /> Publikasikan</button>}
              {a.status === 'published' && isAdmin && <button className="btn btn-ghost btn-sm" onClick={() => setConfirm('unpublish')}><Undo2 size={14} /> Batalkan publikasi</button>}
            </div>
          </div>
          {comp && <div className="alert alert-info"><b>{comp.code}</b> {comp.name} · Rubrik {rub?.name}</div>}
          {a.description && <p className="small">{a.description}</p>}

          <Tabs value={tab} onChange={setTab} items={[['nilai', `Nilai siswa (${data.details.length})`], ['riwayat', `Riwayat perubahan (${data.history.length})`], ['publikasi', 'Publikasi']]} />

          {tab === 'nilai' && (
            <div className="table-wrap" style={{ maxHeight: 460, overflow: 'auto' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Siswa</th>
                    {inds.map((i) => <th key={i.id} className="num" title={i.description}>{i.code}{i.is_required && '*'}</th>)}
                    <th className="num">Nilai</th><th>Status</th><th>Feedback</th><th>Bukti</th>
                    {!isAdmin && a.status === 'published' && <th />}
                  </tr>
                </thead>
                <tbody>
                  {data.details.map((d) => {
                    const byInd = new Map(d.scores.map((s) => [s.indicator_id, s]))
                    return (
                      <tr key={d.id}>
                        <td><div className="cell-user"><Avatar name={d.student?.profile?.full_name} size="sm" /><div>{d.student?.profile?.full_name}<small>{d.student?.nis}</small></div></div></td>
                        {inds.map((i) => {
                          const s = byInd.get(i.id)
                          const ok = s && Number(s.score) >= Number(i.passing_score)
                          return <td key={i.id} className="num" style={{ color: s ? (ok ? 'var(--good)' : 'var(--bad)') : undefined }} title={levelLabel(s?.score)}>{s ? fmt(s.score, 0) : '–'}</td>
                        })}
                        <td className="num strong">{fmt(d.score)}</td>
                        <td><ToneBadge score={d.score} kkm={comp ? 75 : kkm} /></td>
                        <td className="small" style={{ maxWidth: 240 }}>{d.feedback ?? <span className="muted">–</span>}</td>
                        <td>{d.evidence.map((e) => <button key={e.id} className="link" onClick={() => openFile('evidence', e.file_path)} title={e.file_name}><Paperclip size={13} /></button>)}</td>
                        {!isAdmin && a.status === 'published' && (
                          <td>{pending.has(d.id)
                            ? <span className="badge lv-cukup">Koreksi diajukan</span>
                            : <button className="btn btn-ghost btn-sm" onClick={() => setKoreksi(d)}><FilePen size={13} /> Ajukan koreksi</button>}</td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              <p className="small muted" style={{ marginTop: 8 }}>Rata-rata: <b>{fmt(avg(data.details.map((d) => d.score)))}</b>{inds.length > 0 && ' · * indikator wajib'}</p>
            </div>
          )}

          {tab === 'riwayat' && (
            <div className="table-wrap" style={{ maxHeight: 460, overflow: 'auto' }}>
              <table className="table">
                <thead><tr><th>Waktu</th><th>Siswa</th><th>Perubahan</th><th className="num">Lama</th><th className="num">Baru</th><th>Alasan</th><th>Oleh</th></tr></thead>
                <tbody>
                  {data.history.map((h) => (
                    <tr key={h.id}>
                      <td className="small">{fmtWaktu(h.created_at)}</td>
                      <td>{nameOf.get(h.detail_id)}</td>
                      <td><span className={`badge ${h.change_type === 'koreksi' ? 'lv-cukup' : 'lv-none'}`}>{CHANGE_LABEL[h.change_type]}{h.indicator_id ? ` · ${m.indicatorById.get(h.indicator_id)?.code ?? ''}` : ''}</span></td>
                      <td className="num">{fmt(h.old_score)}</td>
                      <td className="num strong">{fmt(h.new_score)}</td>
                      <td className="small">{h.reason ?? (h.old_feedback !== h.new_feedback && h.change_type !== 'input' ? 'Feedback diubah' : '–')}</td>
                      <td className="small">{h.changer?.full_name ?? 'Sistem'}</td>
                    </tr>
                  ))}
                  {data.history.length === 0 && <tr><td colSpan={7} className="center small muted">Belum ada riwayat.</td></tr>}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'publikasi' && (
            <ul className="activity">
              <li><div><span>Dibuat</span><small>{fmtWaktu(a.created_at)}</small></div></li>
              {data.pubs.map((p) => (
                <li key={p.id}><div><span>{p.action === 'publish' ? 'Dipublikasikan' : 'Publikasi dibatalkan'}</span><small>{p.actor?.full_name ?? 'Sistem'} · {fmtWaktu(p.created_at)}</small></div></li>
              ))}
            </ul>
          )}
        </div>
      )}

      <ConfirmModal open={confirm === 'publish'} onClose={() => setConfirm(null)} onConfirm={() => setStatus('published')} danger={false} confirmLabel="Publikasikan"
        title="Publikasikan nilai?" message="Siswa akan dapat melihat nilai & feedback ini dan menerima notifikasi. Setelah dipublikasikan, perubahan hanya lewat pengajuan koreksi." />
      <ConfirmModal open={confirm === 'unpublish'} onClose={() => setConfirm(null)} onConfirm={() => setStatus('draft')} confirmLabel="Batalkan publikasi"
        title="Batalkan publikasi?" message="Nilai akan disembunyikan dari siswa dan kembali menjadi draft yang dapat diedit guru." />
      <ConfirmModal open={confirm === 'hapus'} onClose={() => setConfirm(null)} onConfirm={hapus} title="Hapus draft penilaian?"
        message="Draft beserta seluruh nilai di dalamnya akan dihapus permanen." />
      {koreksi && <KoreksiModal detail={koreksi} assessment={a} inds={inds} rub={rub} levels={levels} onClose={() => setKoreksi(null)} onSaved={reload} />}
    </Modal>
  )
}

function KoreksiModal({ detail, assessment, inds, rub, levels, onClose, onSaved }) {
  const toast = useToast()
  const byInd = new Map(detail.scores.map((s) => [s.indicator_id, s]))
  const submit = async (v) => {
    if (!v.reason?.trim()) throw new Error('Alasan koreksi wajib diisi.')
    const row = { detail_id: detail.id, reason: v.reason.trim(), old_score: detail.score, old_feedback: detail.feedback, new_feedback: v.feedback !== (detail.feedback ?? '') ? v.feedback : null }
    if (assessment.kind === 'kompetensi') {
      const nw = {}
      const old = {}
      inds.forEach((i) => {
        old[i.id] = Number(byInd.get(i.id)?.score ?? null)
        if (v[`i_${i.id}`] !== '' && Number(v[`i_${i.id}`]) !== old[i.id]) nw[i.id] = Number(v[`i_${i.id}`])
      })
      if (!Object.keys(nw).length && row.new_feedback == null) throw new Error('Tidak ada perubahan yang diajukan.')
      row.old_indicator_scores = old
      row.new_indicator_scores = Object.keys(nw).length ? nw : null
    } else {
      const ns = Number(v.score)
      if (!(ns >= 0 && ns <= 100)) throw new Error('Nilai harus 0–100.')
      if (ns === Number(detail.score) && row.new_feedback == null) throw new Error('Tidak ada perubahan yang diajukan.')
      row.new_score = ns
    }
    const { error } = await supabase.from('assessment_corrections').insert(row)
    if (error) throw error
    toast('Pengajuan koreksi dikirim ke admin')
    onSaved()
  }
  return (
    <FormModal open title={`Ajukan koreksi — ${detail.student?.profile?.full_name}`} onClose={onClose} onSubmit={submit} submitLabel="Kirim pengajuan" size="lg">
      <p className="small muted">Nilai yang sudah dipublikasikan hanya dapat diubah setelah disetujui admin. Riwayat perubahan tetap tercatat.</p>
      <div className="form-grid">
        {assessment.kind === 'kompetensi' ? inds.map((i) => (
          <Field key={i.id} label={`${i.code} (sekarang: ${fmt(byInd.get(i.id)?.score, 0)})`} full>
            {rub.scale_type === 'level' ? (
              <select className="select" name={`i_${i.id}`} defaultValue={byInd.get(i.id)?.score ?? ''}>
                <option value="">–</option>{levels.map((l) => <option key={l.id} value={l.score}>{l.label} ({fmt(l.score, 0)})</option>)}
              </select>
            ) : <input className="input" type="number" min={rub.min_score} max={rub.max_score} name={`i_${i.id}`} defaultValue={byInd.get(i.id)?.score ?? ''} />}
          </Field>
        )) : (
          <Field label={`Nilai baru (sekarang: ${fmt(detail.score, 0)})`}><input className="input" type="number" min="0" max="100" step="0.5" name="score" defaultValue={detail.score ?? ''} required /></Field>
        )}
        <Field label="Feedback" full><textarea className="textarea" name="feedback" defaultValue={detail.feedback ?? ''} /></Field>
        <Field label="Alasan koreksi" full><textarea className="textarea" name="reason" required placeholder="Misal: salah input, hasil remedial, pemeriksaan ulang jawaban" /></Field>
      </div>
    </FormModal>
  )
}
