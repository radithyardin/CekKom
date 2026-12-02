import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useMaster } from '../../context/MasterContext'
import { ErrorBox, Loading, StatCard, useAsync } from '../../components/ui'
import { CompetencyList, MiniProgress, competencySummary, loadStudentData, splitBySubjectGroup } from '../../components/StudentViews'
import { Target, CheckCircle2, CircleAlert, CircleDashed } from 'lucide-react'
import { fmt } from '../../lib/utils'

export default function KompetensiSaya() {
  const { profile } = useAuth()
  const { master: m } = useMaster()
  const st = profile.student
  const cls = m.classById.get(st?.current_class_id)
  const [subject, setSubject] = useState('')
  const [status, setStatus] = useState('')
  const { data, loading, error, reload } = useAsync(() => loadStudentData(profile.id), [profile.id])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  const s = competencySummary(m, st, cls?.grade, data.progress)
  const subjects = [...new Set(s.targets.map((c) => c.subject_id))].map((id) => m.subjectById.get(id))
  const unmet = data.progress.filter((p) => s.targets.some((c) => c.id === p.competency_id)).reduce((n, p) => n + (p.unmet_indicator_ids?.length ?? 0), 0)

  return (
    <>
      <div className="grid grid-4">
        <StatCard icon={Target} tone="violet" label="Progress kompetensi" value={fmt(s.persen, 0)} unit="%" hint={`${s.tercapai} dari ${s.targets.length} target`} />
        <StatCard icon={CheckCircle2} tone="teal" label="Tercapai" value={s.tercapai} />
        <StatCard icon={CircleAlert} tone="pink" label="Belum tercapai" value={s.dinilai - s.tercapai} hint={`${unmet} indikator perlu ditingkatkan`} />
        <StatCard icon={CircleDashed} tone="amber" label="Belum dinilai" value={s.targets.length - s.dinilai} />
      </div>
      <div className="card">
        <div style={{ marginBottom: 16 }}><MiniProgress value={s.persen ?? 0} label="Persentase kompetensi tercapai (semua indikator wajib tuntas)" /></div>
        <div className="toolbar" style={{ marginBottom: 14 }}>
          <select className="select select-sm" value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Mapel">
            <option value="">Semua mata pelajaran</option>
            {splitBySubjectGroup(m, subjects, (x) => x.id).map((g) => (
              <optgroup key={g.key} label={g.label}>{g.items.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>
            ))}
          </select>
          <select className="select select-sm" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
            <option value="">Semua status</option><option value="tercapai">Tercapai</option><option value="belum">Belum tercapai</option><option value="belum_dinilai">Belum dinilai</option>
          </select>
        </div>
        <CompetencyList student={st} grade={cls?.grade} progress={data.progress} compDetails={data.comp} subjectFilter={subject} statusFilter={status} />
        <p className="small muted" style={{ marginTop: 12 }}>Klik kompetensi untuk melihat skor setiap indikator. Kompetensi dinyatakan tercapai bila seluruh indikator wajib sudah memenuhi standar, bukan dari rata-rata nilai.</p>
      </div>
    </>
  )
}
