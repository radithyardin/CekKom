import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { supabase, fetchAll, rpc } from '../../lib/supabase'
import { useMaster } from '../../context/MasterContext'
import { DataTable, ErrorBox, Field, FormModal, Loading, StatusBadge, Tabs, useAsync, useToast } from '../../components/ui'
import { fmt, fmtWaktu } from '../../lib/utils'

export default function Koreksi() {
  const toast = useToast()
  const { master: m } = useMaster()
  const [tab, setTab] = useState('diajukan')
  const [review, setReview] = useState(null)

  const { data, loading, error, reload } = useAsync(() => fetchAll(() => supabase.from('assessment_corrections')
    .select('*, requester:profiles!assessment_corrections_requested_by_fkey(full_name), reviewer:profiles!assessment_corrections_reviewed_by_fkey(full_name), detail:assessment_details(score, feedback, student:students(nis, profile:profiles(full_name)), assessment:assessments(title, kind, subject_id, class_id, competency_id, status))')
    .order('created_at', { ascending: false }).order('id')), [])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const rows = data.filter((c) => tab === 'semua' || c.status === tab)
  const n = (s) => data.filter((c) => c.status === s).length

  const submit = async (v) => {
    await rpc('review_correction', { p_id: review.c.id, p_approve: review.approve, p_note: v.note || null })
    toast(review.approve ? 'Koreksi disetujui & nilai diperbarui' : 'Koreksi ditolak')
    reload()
  }

  const perubahan = (c) => {
    if (c.new_indicator_scores) {
      return Object.entries(c.new_indicator_scores).map(([id, v]) => `${m.indicatorById.get(id)?.code ?? 'Indikator'}: ${fmt(c.old_indicator_scores?.[id], 0)} → ${fmt(v, 0)}`).join(' · ')
    }
    return c.new_score != null ? `${fmt(c.old_score)} → ${fmt(c.new_score)}` : 'Feedback saja'
  }

  return (
    <div className="card">
      <div className="card-head">
        <Tabs value={tab} onChange={setTab} items={[['diajukan', `Menunggu (${n('diajukan')})`], ['disetujui', `Disetujui (${n('disetujui')})`], ['ditolak', `Ditolak (${n('ditolak')})`], ['semua', 'Semua']]} />
      </div>
      <DataTable
        rows={rows}
        search={(c) => `${c.detail?.student?.profile?.full_name} ${c.detail?.assessment?.title} ${c.requester?.full_name} ${c.reason}`}
        columns={[
          { key: 'w', label: 'Diajukan', className: 'small', sort: (c) => c.created_at, render: (c) => <div>{fmtWaktu(c.created_at)}<div className="muted">{c.requester?.full_name}</div></div> },
          { key: 's', label: 'Siswa', render: (c) => c.detail?.student?.profile?.full_name },
          { key: 'a', label: 'Penilaian', render: (c) => <div>{c.detail?.assessment?.title}<div className="small muted">{m.subjectById.get(c.detail?.assessment?.subject_id)?.name} · {m.classById.get(c.detail?.assessment?.class_id)?.name}</div></div> },
          { key: 'p', label: 'Perubahan', className: 'small', render: (c) => <div><b>{perubahan(c)}</b>{c.new_feedback && <div className="muted">Feedback baru: “{c.new_feedback}”</div>}</div> },
          { key: 'r', label: 'Alasan', className: 'small', render: (c) => c.reason },
          { key: 'st', label: 'Status', render: (c) => <div><StatusBadge status={c.status} />{c.reviewer && <div className="small muted">{c.reviewer.full_name}{c.review_note ? `: ${c.review_note}` : ''}</div>}</div> },
          { key: 'act', label: '', render: (c) => c.status === 'diajukan' && (
            <div className="row" style={{ gap: 4 }}>
              <button className="btn btn-primary btn-sm" onClick={() => setReview({ c, approve: true })}><Check size={14} /> Setujui</button>
              <button className="btn btn-danger btn-sm" onClick={() => setReview({ c, approve: false })}><X size={14} /> Tolak</button>
            </div>
          ) },
        ]}
      />
      <FormModal open={!!review} title={review?.approve ? 'Setujui koreksi nilai' : 'Tolak koreksi nilai'} onClose={() => setReview(null)} onSubmit={submit}
        submitLabel={review?.approve ? 'Setujui & terapkan' : 'Tolak'} danger={!review?.approve}>
        {review && (
          <>
            <p className="small">{review.c.detail?.student?.profile?.full_name} · {review.c.detail?.assessment?.title}: <b>{perubahan(review.c)}</b></p>
            {review.approve && <p className="small muted">Nilai akan diperbarui, perubahan tercatat di riwayat sebagai “koreksi”, progres kompetensi dihitung ulang, dan guru diberi notifikasi.</p>}
            <Field label="Catatan untuk guru (opsional)"><textarea className="textarea" name="note" /></Field>
          </>
        )}
      </FormModal>
    </div>
  )
}
