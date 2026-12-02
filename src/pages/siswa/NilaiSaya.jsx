import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useMaster } from '../../context/MasterContext'
import { ErrorBox, Loading, Tabs, useAsync } from '../../components/ui'
import { SubjectScores, loadStudentData, semesterComparison } from '../../components/StudentViews'
import { fmt } from '../../lib/utils'

export default function NilaiSaya() {
  const { profile } = useAuth()
  const { master: m } = useMaster()
  const [yearId, setYearId] = useState(m.activeYear?.id)
  const [semId, setSemId] = useState(m.activeSemester?.id)
  const [cat, setCat] = useState('')
  const [typeId, setTypeId] = useState('')
  const { data, loading, error, reload } = useAsync(() => loadStudentData(profile.id), [profile.id])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const sems = m.semesters.filter((s) => s.academic_year_id === yearId)
  const cur = semesterComparison(data.details, m).find((s) => s.semId === semId)
  // Semester aktif: tampilkan semua mapel kelas, termasuk yang belum dinilai
  const active = m.activeSemester
  const subjectIds = semId === active?.id
    ? m.subjectsForClass(m.classById.get(profile.student?.current_class_id)).filter((s) => s.terms?.includes(active.term)).map((s) => s.id)
    : []

  return (
    <div className="card">
      <div className="card-head" style={{ flexWrap: 'wrap' }}>
        <Tabs value={cat} onChange={setCat} items={[['', 'Semua mapel'], ['umum', 'Mapel wajib'], ['kejuruan', 'Mapel jurusan']]} />
        <span className="small muted">Rata-rata semester: <b style={{ color: 'var(--ink)' }}>{fmt(cur?.rata)}</b> · {cur ? `${cur.finals.filter((f) => f.final >= f.kkm).length}/${cur.finals.length} mapel tuntas` : '–'}</span>
      </div>
      <div className="toolbar" style={{ marginBottom: 14 }}>
        <select className="select select-sm" value={yearId} onChange={(e) => { setYearId(e.target.value); setSemId(m.semesters.find((s) => s.academic_year_id === e.target.value)?.id) }} aria-label="Tahun ajaran">
          {m.years.map((y) => <option key={y.id} value={y.id}>TA {y.name}</option>)}
        </select>
        <select className="select select-sm" value={semId} onChange={(e) => setSemId(e.target.value)} aria-label="Semester">
          {sems.map((s) => <option key={s.id} value={s.id}>Semester {s.term === 'ganjil' ? 'Ganjil' : 'Genap'}</option>)}
        </select>
        <select className="select select-sm" value={typeId} onChange={(e) => setTypeId(e.target.value)} aria-label="Jenis penilaian">
          <option value="">Semua jenis penilaian</option>
          {[...new Set(m.assessmentTypes.map((t) => t.group_label))].map((g) => (
            <optgroup key={g} label={g}>{m.assessmentTypes.filter((t) => t.group_label === g).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>
          ))}
        </select>
      </div>
      <SubjectScores details={data.details} semId={semId} category={cat} typeId={typeId} subjectIds={subjectIds} />
      <p className="small muted" style={{ marginTop: 12 }}>Klik mata pelajaran untuk melihat rincian setiap penilaian. Hanya nilai yang sudah dipublikasikan guru yang ditampilkan. Nilai akhir dihitung dari rata-rata setiap jenis penilaian sesuai bobot mata pelajaran.</p>
    </div>
  )
}
