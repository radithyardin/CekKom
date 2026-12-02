import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useMaster } from '../../context/MasterContext'
import { DataTable, Empty, ErrorBox, Loading, StatusBadge, Tabs, ToneBadge, useAsync } from '../../components/ui'
import { GroupBars, TrendChart } from '../../components/Charts'
import { loadStudentData, semesterComparison } from '../../components/StudentViews'
import { NOTE_TYPE, fmt, fmtTanggal, groupBy, trenBulanan } from '../../lib/utils'

export default function Riwayat() {
  const { profile } = useAuth()
  const { master: m } = useMaster()
  const [tab, setTab] = useState('semester')
  const { data, loading, error, reload } = useAsync(() => loadStudentData(profile.id), [profile.id])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const sems = semesterComparison(data.details, m)
  const subjIds = [...new Set(sems.flatMap((s) => s.finals.map((f) => f.sid)))]
  const matrix = subjIds.map((sid) => ({ sid, name: m.subjectById.get(sid)?.name ?? '–', vals: sems.map((s) => s.finals.find((f) => f.sid === sid)?.final ?? null) }))
    .sort((a, b) => a.name.localeCompare(b.name))
  const pub = data.details.filter((d) => d.assessment.status === 'published').sort((a, b) => b.assessment.assessed_on.localeCompare(a.assessment.assessed_on))
  const komp = data.comp.filter((d) => d.assessment.status === 'published').sort((a, b) => b.assessment.assessed_on.localeCompare(a.assessment.assessed_on))
  const trenKomp = trenBulanan(komp.map((d) => ({ date: d.assessment.assessed_on, score: d.score })))

  return (
    <>
      <div className="card">
        <div className="card-head"><Tabs value={tab} onChange={setTab} items={[['semester', 'Perbandingan semester'], ['nilai', `Riwayat nilai (${pub.length})`], ['kompetensi', `Riwayat kompetensi (${komp.length})`], ['feedback', `Riwayat catatan (${data.notes.length})`]]} /></div>

        {tab === 'semester' && (sems.length === 0 ? <Empty /> : (
          <div className="stack">
            <GroupBars data={sems} xKey="label" bars={[{ key: 'rata', name: 'Rata-rata nilai akhir' }, { key: 'tuntas', name: '% Mapel tuntas' }]} />
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Mata pelajaran</th>{sems.map((s) => <th key={s.semId} className="num">{s.label}</th>)}<th className="num">Perubahan</th></tr></thead>
                <tbody>
                  {matrix.map((r) => {
                    const v = r.vals.filter((x) => x != null)
                    const d = v.length >= 2 ? v.at(-1) - v.at(-2) : null
                    return (
                      <tr key={r.sid}>
                        <td>{r.name}</td>
                        {r.vals.map((x, i) => <td key={i} className="num">{fmt(x)}</td>)}
                        <td className="num" style={{ color: d == null ? undefined : d >= 0 ? 'var(--good)' : 'var(--bad)', fontWeight: 600 }}>{d == null ? '–' : `${d >= 0 ? '+' : ''}${fmt(d)}`}</td>
                      </tr>
                    )
                  })}
                  <tr><td className="strong">Rata-rata</td>{sems.map((s) => <td key={s.semId} className="num strong">{fmt(s.rata)}</td>)}<td /></tr>
                </tbody>
              </table>
            </div>
          </div>
        ))}

        {tab === 'nilai' && pub.length === 0 && (
          <Empty title="Belum ada nilai yang dipublikasikan">Setiap nilai yang dipublikasikan guru (tugas, kuis, UTS, UAS, praktik, dan lainnya) akan tercatat di sini, dan Anda akan menerima notifikasi.</Empty>
        )}
        {tab === 'nilai' && pub.length > 0 && (
          <DataTable rows={pub} search={(d) => `${d.assessment.title} ${m.subjectById.get(d.assessment.subject_id)?.name}`} columns={[
            { key: 'd', label: 'Tanggal', className: 'small', sort: (d) => d.assessment.assessed_on, render: (d) => fmtTanggal(d.assessment.assessed_on) },
            { key: 's', label: 'Semester', className: 'small', render: (d) => m.semById.get(d.assessment.semester_id)?.label },
            { key: 'm', label: 'Mapel', render: (d) => m.subjectById.get(d.assessment.subject_id)?.name },
            { key: 't', label: 'Penilaian', render: (d) => <div>{d.assessment.title}<div className="small muted">{m.typeById.get(d.assessment.assessment_type_id)?.name}</div></div> },
            { key: 'n', label: 'Nilai', className: 'num', sort: (d) => Number(d.score), render: (d) => <b>{fmt(d.score, 0)}</b> },
            { key: 'st', label: '', render: (d) => <ToneBadge score={d.score} kkm={Number(m.subjectById.get(d.assessment.subject_id)?.kkm ?? 75)} /> },
          ]} />
        )}

        {tab === 'kompetensi' && (
          <div className="stack">
            {trenKomp.length > 1 && <TrendChart data={trenKomp} height={200} />}
            <DataTable rows={komp} columns={[
              { key: 'd', label: 'Tanggal', className: 'small', render: (d) => fmtTanggal(d.assessment.assessed_on) },
              { key: 'c', label: 'Kompetensi', render: (d) => { const c = m.compById.get(d.assessment.competency_id); return <div><span className="code">{c?.code}</span> {c?.name}<div className="small muted">{m.subjectById.get(d.assessment.subject_id)?.name}</div></div> } },
              { key: 'i', label: 'Indikator wajib tuntas', className: 'num', render: (d) => {
                const inds = (m.indicatorsByComp.get(d.assessment.competency_id) ?? []).filter((i) => i.is_required)
                const by = new Map(d.scores.map((s) => [s.indicator_id, Number(s.score)]))
                return `${inds.filter((i) => by.get(i.id) >= Number(i.passing_score)).length}/${inds.length}`
              } },
              { key: 'n', label: 'Capaian', className: 'num', render: (d) => `${fmt(d.score, 0)}%` },
              { key: 'f', label: 'Feedback', className: 'small', render: (d) => d.feedback ?? '–' },
            ]} />
          </div>
        )}

        {tab === 'feedback' && (data.notes.length === 0 ? <Empty /> : (
          <div className="stack" style={{ gap: 10 }}>
            {[...groupBy(data.notes, (n) => n.created_at.slice(0, 7))].map(([bulan, list]) => (
              <div key={bulan}>
                <h4 style={{ margin: '6px 0' }}>{fmtTanggal(`${bulan}-01`, true).split(' ').slice(1).join(' ')}</h4>
                {list.map((n) => (
                  <div key={n.id} className="feedback" style={{ marginBottom: 8 }}>
                    <StatusBadge status={NOTE_TYPE[n.note_type]} />
                    <span>{n.content}</span><small>{n.teacher?.full_name} · {fmtTanggal(n.created_at)}</small>
                  </div>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  )
}
