import { useState } from 'react'
import { supabase, q } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useMaster } from '../../context/MasterContext'
import { Avatar, Empty, ErrorBox, Loading, Tabs, ToneBadge, useAsync } from '../../components/ui'
import { loadStudentData } from '../../components/StudentViews'
import { NOTE_TYPE, fmt, fmtTanggal } from '../../lib/utils'

export default function Feedback() {
  const { profile } = useAuth()
  const { master: m } = useMaster()
  const [tab, setTab] = useState('semua')
  const { data, loading, error, reload } = useAsync(async () => {
    const [d, pf] = await Promise.all([
      loadStudentData(profile.id),
      q(supabase.from('portfolio_feedback').select('*, teacher:profiles(full_name), portfolio:portfolios!inner(title, student_id)').eq('portfolio.student_id', profile.id)),
    ])
    return { ...d, pf }
  }, [profile.id])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const items = [
    ...[...data.details, ...data.comp].filter((d) => d.feedback && d.assessment.status === 'published').map((d) => ({
      id: d.id, kind: 'komentar', at: d.assessment.published_at ?? d.assessment.assessed_on, text: d.feedback, by: m.teacherById.get(d.assessment.teacher_id)?.full_name,
      src: `${d.assessment.title} · ${m.subjectById.get(d.assessment.subject_id)?.name}`, score: d.score, kkm: Number(m.subjectById.get(d.assessment.subject_id)?.kkm ?? 75),
    })),
    ...data.notes.map((n) => ({ id: n.id, kind: n.note_type, at: n.created_at, text: n.content, by: n.teacher?.full_name, src: `${NOTE_TYPE[n.note_type]}${n.subject_id ? ` · ${m.subjectById.get(n.subject_id)?.name}` : ''}` })),
    ...data.pf.map((f) => ({ id: f.id, kind: 'portofolio', at: f.created_at, text: f.feedback, by: f.teacher?.full_name, src: `Portofolio: ${f.portfolio.title}${f.competency_id ? ` · ${m.compById.get(f.competency_id)?.code}` : ''}` })),
  ].sort((a, b) => b.at.localeCompare(a.at))
  const view = items.filter((x) => tab === 'semua' || (tab === 'catatan' ? ['evaluasi', 'saran', 'rekomendasi'].includes(x.kind) : x.kind === tab))
  const n = (k) => items.filter((x) => (k === 'catatan' ? ['evaluasi', 'saran', 'rekomendasi'].includes(x.kind) : x.kind === k)).length

  return (
    <div className="card">
      <div className="card-head">
        <Tabs value={tab} onChange={setTab} items={[['semua', `Semua (${items.length})`], ['komentar', `Komentar nilai (${n('komentar')})`], ['catatan', `Evaluasi & rekomendasi (${n('catatan')})`], ['portofolio', `Portofolio (${n('portofolio')})`]]} />
      </div>
      {view.length === 0 ? <Empty title="Belum ada feedback" /> : (
        <div className="stack" style={{ gap: 10 }}>
          {view.map((x) => (
            <div key={`${x.kind}${x.id}`} className="feedback row" style={{ alignItems: 'flex-start', gap: 12 }}>
              <Avatar name={x.by ?? 'Guru'} size="sm" />
              <div style={{ flex: 1 }}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <span className="small" style={{ fontWeight: 600 }}>{x.src}</span>
                  {x.score != null && <span className="row" style={{ gap: 6 }}><b>{fmt(x.score, 0)}</b><ToneBadge score={x.score} kkm={x.kkm} /></span>}
                </div>
                <p style={{ margin: '4px 0' }}>{x.text}</p>
                <small>{x.by ?? 'Guru'} · {fmtTanggal(x.at)}</small>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
