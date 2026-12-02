import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { TrendingDown, MessageSquarePlus, TrendingUp, Minus } from 'lucide-react'
import { supabase, fetchAll, fetchDetails } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useMaster } from '../../context/MasterContext'
import { Avatar, DataTable, ErrorBox, Field, FormModal, Loading, ScoreBar, useAsync, useToast } from '../../components/ui'
import { buildFinals } from '../../lib/grading'
import { NOTE_TYPE, fmt, groupBy } from '../../lib/utils'

export default function MonitoringSiswa() {
  const navigate = useNavigate()
  const toast = useToast()
  const { profile: me } = useAuth()
  const { master: m } = useMaster()
  const sem = m.activeSemester
  const [f, setF] = useState({ kelas: '', mapel: '', kondisi: '' })
  const [note, setNote] = useState(null)

  const { data, loading, error, reload } = useAsync(async () => {
    const asg = await fetchAll(() => supabase.from('teacher_assignments').select('*').eq('teacher_id', me.id).eq('semester_id', sem?.id).order('id'))
    const classIds = [...new Set(asg.map((a) => a.class_id))]
    const [members, details] = await Promise.all([
      classIds.length ? fetchAll(() => supabase.from('class_members').select('class_id, student_id, student:students(nis, profile:profiles(full_name))').in('class_id', classIds).eq('is_active', true).order('id')) : [],
      fetchDetails({ semesterId: sem?.id, lite: true }),
    ])
    const sids = [...new Set(members.map((x) => x.student_id))]
    const progress = sids.length ? await fetchAll(() => supabase.from('competency_progress').select('*').in('student_id', sids).order('id')) : []
    return { asg, members, details, progress }
  }, [me.id, sem?.id])

  const rows = useMemo(() => {
    if (!data) return []
    const finals = buildFinals(data.details, m)
    const pubBy = groupBy(data.details.filter((d) => d.assessment.status === 'published' && d.assessment.kind === 'akademik'), (d) => `${d.student_id}|${d.assessment.subject_id}`)
    const progBy = groupBy(data.progress, (p) => p.student_id)
    const out = []
    for (const a of data.asg) {
      const myComps = new Set(m.competencies.filter((c) => c.subject_id === a.subject_id).map((c) => c.id))
      for (const mb of data.members.filter((x) => x.class_id === a.class_id)) {
        const fin = finals.get(`${mb.student_id}|${a.subject_id}|${sem.id}`)
        const seq = (pubBy.get(`${mb.student_id}|${a.subject_id}`) ?? []).sort((x, y) => x.assessment.assessed_on.localeCompare(y.assessment.assessed_on))
        const last = seq.at(-1)?.score
        const prev = seq.length >= 2 ? avg2(seq.slice(-3, -1).map((d) => d.score)) : null
        const delta = last != null && prev != null ? Number(last) - prev : null
        const pr = (progBy.get(mb.student_id) ?? []).filter((p) => myComps.has(p.competency_id))
        const unmet = pr.reduce((n, p) => n + (p.unmet_indicator_ids?.length ?? 0), 0)
        out.push({
          key: `${mb.student_id}|${a.subject_id}`, sid: mb.student_id, st: mb.student, cls: a.class_id, subj: a.subject_id,
          final: fin?.final ?? null, kkm: Number(m.subjectById.get(a.subject_id)?.kkm ?? 75), delta, last,
          unmet, belum: pr.filter((p) => p.status === 'belum').length, dinilai: pr.length,
        })
      }
    }
    return out
  }, [data, m, sem?.id])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const view = rows.filter((r) => (!f.kelas || r.cls === f.kelas) && (!f.mapel || r.subj === f.mapel)
    && (!f.kondisi || (f.kondisi === 'kkm' ? r.final != null && r.final < r.kkm : f.kondisi === 'turun' ? r.delta != null && r.delta <= -10 : r.unmet > 0)))
  const classes = [...new Set(data.asg.map((a) => a.class_id))].map((id) => m.classById.get(id))
  const subjects = [...new Set(data.asg.map((a) => a.subject_id))].map((id) => m.subjectById.get(id))

  const addNote = async (v) => {
    const { error } = await supabase.from('student_notes').insert({ student_id: note.sid, teacher_id: me.id, subject_id: note.subj, note_type: v.note_type, content: v.content.trim() })
    if (error) throw error
    toast('Catatan dikirim ke siswa')
  }

  return (
    <div className="card">
      <div className="card-head"><div><div className="card-title">Perkembangan siswa pada mapel Anda</div><div className="card-sub">{sem?.label} · penurunan = nilai terakhir turun ≥ 10 poin dari rata-rata dua penilaian sebelumnya</div></div></div>
      <DataTable
        rows={view}
        rowKey={(r) => r.key}
        search={(r) => `${r.st?.profile?.full_name} ${r.st?.nis}`}
        searchPlaceholder="Cari siswa…"
        initialSort={{ key: 'final', dir: 'asc' }}
        toolbar={<>
          <select className="select select-sm" value={f.kelas} onChange={(e) => setF({ ...f, kelas: e.target.value })} aria-label="Kelas"><option value="">Semua kelas</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select className="select select-sm" value={f.mapel} onChange={(e) => setF({ ...f, mapel: e.target.value })} aria-label="Mapel"><option value="">Semua mapel</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          <select className="select select-sm" value={f.kondisi} onChange={(e) => setF({ ...f, kondisi: e.target.value })} aria-label="Kondisi">
            <option value="">Semua siswa</option><option value="kkm">Di bawah KKM</option><option value="turun">Mengalami penurunan</option><option value="indikator">Ada indikator belum tercapai</option>
          </select>
        </>}
        columns={[
          { key: 'n', label: 'Siswa', sort: (r) => r.st?.profile?.full_name, render: (r) => <button className="link-plain" onClick={() => navigate(`/siswa/${r.sid}`)}><div className="cell-user"><Avatar name={r.st?.profile?.full_name} size="sm" /><div>{r.st?.profile?.full_name}<small>{m.classById.get(r.cls)?.name}</small></div></div></button> },
          { key: 's', label: 'Mapel', className: 'small', render: (r) => m.subjectById.get(r.subj)?.name },
          { key: 'final', label: 'Nilai akhir', sort: (r) => r.final ?? 999, render: (r) => <div style={{ width: 160 }}><ScoreBar value={r.final == null ? null : Math.round(r.final * 10) / 10} kkm={r.kkm} /></div> },
          { key: 'd', label: 'Tren terakhir', sort: (r) => r.delta ?? 0, render: (r) => r.delta == null ? <span className="muted small">–</span> : (
            <span className="row" style={{ gap: 4, color: r.delta <= -10 ? 'var(--bad)' : r.delta >= 5 ? 'var(--good)' : undefined, fontWeight: 600 }}>
              {r.delta <= -10 ? <TrendingDown size={15} /> : r.delta >= 5 ? <TrendingUp size={15} /> : <Minus size={15} />}{r.delta > 0 ? '+' : ''}{fmt(r.delta)}
            </span>) },
          { key: 'u', label: 'Indikator belum tercapai', className: 'num', sort: (r) => r.unmet, render: (r) => (r.dinilai ? <span style={{ color: r.unmet ? 'var(--bad)' : undefined }}>{r.unmet} <span className="small muted">({r.belum}/{r.dinilai} kompetensi belum)</span></span> : <span className="muted small">belum dinilai</span>) },
          { key: 'a', label: '', render: (r) => <button className="btn btn-ghost btn-sm" onClick={() => setNote(r)}><MessageSquarePlus size={14} /> Catatan</button> },
        ]}
      />
      <FormModal open={!!note} title={`Catatan untuk ${note?.st?.profile?.full_name ?? ''}`} onClose={() => setNote(null)} onSubmit={addNote} submitLabel="Kirim catatan">
        <Field label="Jenis">
          <select className="select" name="note_type" defaultValue="rekomendasi">{Object.entries(NOTE_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </Field>
        <Field label={`Isi (mapel ${m.subjectById.get(note?.subj)?.name ?? ''})`}><textarea className="textarea" name="content" required placeholder="Evaluasi, saran perbaikan, atau rekomendasi peningkatan kompetensi…" /></Field>
      </FormModal>
    </div>
  )
}

const avg2 = (a) => (a.length ? a.reduce((s, x) => s + Number(x), 0) / a.length : null)
