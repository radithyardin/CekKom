import { useNavigate } from 'react-router-dom'
import { Users, BookMarked } from 'lucide-react'
import { supabase, fetchAll } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useMaster } from '../../context/MasterContext'
import { DeptTag, Empty, ErrorBox, Loading, useAsync } from '../../components/ui'
import { groupBy } from '../../lib/utils'

export default function KelasSaya() {
  const navigate = useNavigate()
  const { profile: me } = useAuth()
  const { master: m } = useMaster()
  const sem = m.activeSemester

  const { data, loading, error, reload } = useAsync(async () => {
    const asg = await fetchAll(() => supabase.from('teacher_assignments').select('*').eq('teacher_id', me.id).eq('semester_id', sem?.id).order('id'))
    const wali = m.classes.filter((c) => c.homeroom_teacher_id === me.id && c.academic_year_id === m.activeYear?.id).map((c) => c.id)
    const ids = [...new Set([...asg.map((a) => a.class_id), ...wali])]
    const members = ids.length ? await fetchAll(() => supabase.from('class_members').select('class_id').in('class_id', ids).eq('is_active', true).order('id')) : []
    return { asg, ids, wali, members }
  }, [me.id, sem?.id])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!data.ids.length) return <div className="card"><Empty title="Belum ada kelas yang ditugaskan pada semester aktif" /></div>

  const count = groupBy(data.members, (x) => x.class_id)
  const asgBy = groupBy(data.asg, (a) => a.class_id)
  const classes = data.ids.map((id) => m.classById.get(id)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, 'id', { numeric: true }))

  return (
    <div className="grid grid-3">
      {classes.map((c) => (
        <button key={c.id} className="card class-card" onClick={() => navigate(`/kelas-saya/${c.id}`)}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div className="row"><h3 style={{ fontSize: 20 }}>{c.name}</h3><DeptTag code={m.deptById.get(c.department_id)?.code} /></div>
            {data.wali.includes(c.id) && <span className="badge lv-cakap no-dot">Wali kelas</span>}
          </div>
          <div className="small muted row" style={{ gap: 6, marginTop: 8 }}><Users size={14} /> {count.get(c.id)?.length ?? 0} siswa aktif</div>
          <div className="small row" style={{ gap: 6, marginTop: 6, alignItems: 'flex-start' }}>
            <BookMarked size={14} style={{ marginTop: 2 }} />
            <span>{(asgBy.get(c.id) ?? []).map((a) => m.subjectById.get(a.subject_id)?.name).join(', ') || <span className="muted">Hanya sebagai wali kelas</span>}</span>
          </div>
        </button>
      ))}
    </div>
  )
}
