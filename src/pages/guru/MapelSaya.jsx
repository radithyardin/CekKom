import { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { supabase, fetchAll } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useMaster } from '../../context/MasterContext'
import { DeptTag, Empty, ErrorBox, Loading, useAsync } from '../../components/ui'
import { TERM_LABEL, fmt, groupBy } from '../../lib/utils'
import { weightsFor } from '../../lib/grading'

export default function MapelSaya() {
  const { profile: me } = useAuth()
  const { master: m } = useMaster()
  const sem = m.activeSemester
  const [open, setOpen] = useState(null)
  const { data, loading, error, reload } = useAsync(
    () => fetchAll(() => supabase.from('teacher_assignments').select('*').eq('teacher_id', me.id).eq('semester_id', sem?.id).order('id')), [me.id, sem?.id])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  const bySubj = groupBy(data, (a) => a.subject_id)
  if (!bySubj.size) return <div className="card"><Empty title="Belum ada mata pelajaran yang ditugaskan" /></div>

  return (
    <div className="stack">
      <p className="small muted">Kompetensi, indikator, dan rubrik dikelola oleh admin. Hubungi admin bila ada yang perlu disesuaikan.</p>
      {[...bySubj].map(([sid, asg]) => {
        const s = m.subjectById.get(sid)
        const classes = asg.map((a) => m.classById.get(a.class_id)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'id', { numeric: true }))
        const depts = new Set(classes.map((c) => c.department_id))
        const grades = new Set(classes.map((c) => c.grade))
        const comps = m.competencies.filter((c) => c.subject_id === sid && !c.is_archived && (!c.department_id || depts.has(c.department_id)) && (!c.grade || grades.has(c.grade)))
        const w = weightsFor(sid, m)
        return (
          <div key={sid} className="card">
            <div className="card-head" style={{ flexWrap: 'wrap' }}>
              <div><span className="code">{s.code}</span> <span className="card-title">{s.name}</span><div className="card-sub">{m.catById.get(s.category_id)?.name} · KKM {Number(s.kkm)} · {s.terms.map((t) => TERM_LABEL[t]).join(', ')}</div></div>
              <div className="row wrap" style={{ gap: 6 }}>{classes.map((c) => <span key={c.id} className="badge no-dot lv-none">{c.name}</span>)}</div>
            </div>
            <p className="small" style={{ marginBottom: 12 }}>
              <b>Bobot nilai akhir:</b> {m.assessmentTypes.filter((t) => w.get(t.id) > 0).map((t) => `${t.name} ${fmt(w.get(t.id), 0)}`).join(' · ')}
            </p>
            {comps.length === 0 ? <p className="small muted">Belum ada kompetensi untuk mapel ini.</p> : comps.map((c) => {
              const inds = m.indicatorsByComp.get(c.id) ?? []
              const rub = m.rubricById.get(c.rubric_id)
              const levels = m.levelsByRubric.get(c.rubric_id) ?? []
              const isOpen = open === c.id
              return (
                <div key={c.id} className="komp-item col" style={{ marginBottom: 8 }}>
                  <button className="komp-head" onClick={() => setOpen(isOpen ? null : c.id)} aria-expanded={isOpen}>
                    <div style={{ textAlign: 'left' }}>
                      <div className="row wrap" style={{ gap: 6 }}><span className="code">{c.code}</span>{c.department_id && <DeptTag code={m.deptById.get(c.department_id)?.code} />}<span className="small muted">{c.category} · {rub?.name} · {inds.length} indikator</span></div>
                      <h4 style={{ marginTop: 4 }}>{c.name}</h4>
                    </div>
                    {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  </button>
                  {isOpen && (
                    <div className="indicators">
                      {c.description && <p className="small muted">{c.description}</p>}
                      <div className="table-wrap">
                        <table className="table">
                          <thead><tr><th>Indikator</th><th className="num">Bobot</th><th>Standar</th>{rub.scale_type === 'level' ? levels.map((l) => <th key={l.id}>{l.label}</th>) : <th>Kriteria</th>}</tr></thead>
                          <tbody>
                            {inds.map((i) => (
                              <tr key={i.id}>
                                <td><span className="code">{i.code}</span> {i.description} {i.is_required ? <span className="badge lv-cakap no-dot">Wajib</span> : <span className="badge lv-none no-dot">Pendukung</span>}</td>
                                <td className="num">{fmt(i.weight, 0)}</td>
                                <td className="small">{rub.scale_type === 'level' ? levels.find((l) => Number(l.score) === Number(i.passing_score))?.label : `≥ ${fmt(i.passing_score, 0)}`}</td>
                                {rub.scale_type === 'level'
                                  ? levels.map((l) => <td key={l.id} className="small muted">{i.criteria?.[String(l.level_order)] ?? '–'}</td>)
                                  : <td className="small muted">{Object.entries(i.criteria ?? {}).map(([k, v]) => `${k}: ${v}`).join(' · ')}</td>}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}
