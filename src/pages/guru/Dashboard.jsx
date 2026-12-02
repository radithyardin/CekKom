import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { School, Users, BookMarked, ClipboardX, FileClock } from 'lucide-react'
import { supabase, fetchAll, fetchAssessments, fetchDetails } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useMaster } from '../../context/MasterContext'
import { Avatar, CtaCard, DeptTag, Empty, ErrorBox, Loading, ScoreBar, StatCard, StatusBadge, useAsync } from '../../components/ui'
import { GroupBars, TrendChart } from '../../components/Charts'
import { buildFinals } from '../../lib/grading'
import { avg, fmtTanggal, groupBy, relatif, trenBulanan, singkatMapel } from '../../lib/utils'

export default function GuruDashboard() {
  const navigate = useNavigate()
  const { profile: me } = useAuth()
  const { master: m } = useMaster()
  const sem = m.activeSemester

  const { data, loading, error, reload } = useAsync(async () => {
    const asg = await fetchAll(() => supabase.from('teacher_assignments').select('*').eq('teacher_id', me.id).eq('semester_id', sem?.id).order('id'))
    const classIds = [...new Set(asg.map((a) => a.class_id))]
    const [assessments, members, details] = await Promise.all([
      fetchAssessments({ semesterId: sem?.id }),
      classIds.length ? fetchAll(() => supabase.from('class_members').select('class_id, student_id, student:students(nis, profile:profiles(full_name))').in('class_id', classIds).eq('is_active', true).order('id')) : [],
      fetchDetails({ semesterId: sem?.id, lite: true }),
    ])
    return { asg, assessments, members, details }
  }, [me.id, sem?.id])

  const v = useMemo(() => {
    if (!data) return null
    const mine = data.assessments.filter((a) => data.asg.some((x) => x.subject_id === a.subject_id && x.class_id === a.class_id))
    const byClass = groupBy(data.members, (x) => x.class_id)
    const missing = mine.reduce((n, a) => n + Math.max(0, (byClass.get(a.class_id)?.length ?? 0) - (a.details?.[0]?.count ?? 0)), 0)
    const keyed = new Set(mine.map((a) => `${a.subject_id}|${a.class_id}`))
    const tanpaNilai = data.asg.filter((x) => !keyed.has(`${x.subject_id}|${x.class_id}`))
    const finals = [...buildFinals(data.details, m).values()]
    const nameOf = new Map(data.members.map((x) => [x.student_id, x.student]))
    const evaluasi = finals.filter((f) => f.final < f.kkm && nameOf.has(f.student_id)).sort((a, b) => a.final - b.final)
    const perKelas = [...groupBy(finals, (f) => `${f.class_id}|${f.subject_id}`)].map(([k, l]) => {
      const [cid, sid] = k.split('|')
      return { label: `${m.classById.get(cid)?.name} · ${singkatMapel(m.subjectById.get(sid)?.name)}`, rata: avg(l.map((f) => f.final)) }
    }).sort((a, b) => a.label.localeCompare(b.label, 'id', { numeric: true }))
    return {
      classes: [...byClass.keys()].length || new Set(data.asg.map((a) => a.class_id)).size,
      students: new Set(data.members.map((x) => x.student_id)).size,
      subjects: new Set(data.asg.map((a) => a.subject_id)).size,
      missing, tanpaNilai,
      draft: mine.filter((a) => a.status === 'draft'),
      recent: [...mine].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 6),
      evaluasi, nameOf, perKelas,
      tren: trenBulanan(data.details.filter((d) => d.assessment.status === 'published' && d.assessment.kind === 'akademik').map((d) => ({ date: d.assessment.assessed_on, score: d.score }))),
    }
  }, [data, m])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!data.asg.length) return <div className="card"><Empty title="Belum ada penugasan pada semester aktif">Hubungi admin untuk penugasan kelas & mata pelajaran.</Empty></div>

  return (
    <>
      <div className="grid grid-5">
        <StatCard icon={School} tone="teal" label="Kelas diajar" value={v.classes} onClick={() => navigate('/kelas-saya')} />
        <StatCard icon={Users} tone="violet" label="Siswa diampu" value={v.students} />
        <StatCard icon={BookMarked} tone="blue" label="Mata pelajaran" value={v.subjects} onClick={() => navigate('/mapel-saya')} />
        <StatCard icon={ClipboardX} tone="pink" label="Belum diinput" value={v.missing + v.tanpaNilai.length} hint={`${v.missing} nilai siswa · ${v.tanpaNilai.length} kelas-mapel kosong`} />
        <StatCard icon={FileClock} tone="amber" label="Masih draft" value={v.draft.length} hint="Belum terlihat oleh siswa" onClick={() => navigate('/riwayat-penilaian?status=draft')} />
      </div>

      <div className="grid grid-main">
        <div className="stack">
          <div className="card">
            <div className="card-head"><span className="card-title">Aktivitas penilaian terbaru</span><button className="link" onClick={() => navigate('/riwayat-penilaian')}>Lihat semua</button></div>
            {v.recent.length === 0 ? <Empty title="Belum ada penilaian" /> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Penilaian</th><th>Kelas</th><th>Status</th><th>Diperbarui</th></tr></thead>
                  <tbody>
                    {v.recent.map((a) => (
                      <tr key={a.id} className="clickable" onClick={() => navigate(`/riwayat-penilaian?buka=${a.id}`)}>
                        <td><b style={{ fontWeight: 500 }}>{a.title}</b><div className="small muted">{m.subjectById.get(a.subject_id)?.name} · {fmtTanggal(a.assessed_on)}</div></td>
                        <td>{m.classById.get(a.class_id)?.name}</td>
                        <td><StatusBadge status={a.status} /></td>
                        <td className="small muted">{relatif(a.updated_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div className="card">
            <div className="card-head"><div><div className="card-title">Siswa yang membutuhkan evaluasi</div><div className="card-sub">Nilai akhir di bawah KKM pada mapel Anda</div></div><button className="link" onClick={() => navigate('/monitoring-siswa')}>Monitoring</button></div>
            {v.evaluasi.length === 0 ? <Empty title="Semua siswa di atas KKM 🎉" /> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Siswa</th><th>Kelas</th><th>Mapel</th><th>Nilai akhir</th></tr></thead>
                  <tbody>
                    {v.evaluasi.slice(0, 7).map((f) => (
                      <tr key={`${f.student_id}${f.subject_id}`} className="clickable" onClick={() => navigate(`/siswa/${f.student_id}`)}>
                        <td><div className="cell-user"><Avatar name={v.nameOf.get(f.student_id)?.profile?.full_name} size="sm" />{v.nameOf.get(f.student_id)?.profile?.full_name}</div></td>
                        <td>{m.classById.get(f.class_id)?.name}</td>
                        <td className="small">{m.subjectById.get(f.subject_id)?.name}</td>
                        <td style={{ width: 170 }}><ScoreBar value={Math.round(f.final * 10) / 10} kkm={f.kkm} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
        <div className="stack">
          <CtaCard kicker="Penilaian" title="Input nilai atau asesmen kompetensi" action="Mulai input nilai" onAction={() => navigate('/input-nilai')} />
          <div className="card">
            <div className="card-head"><span className="card-title">Kelas-mapel belum ada penilaian</span></div>
            {v.tanpaNilai.length === 0 ? <p className="small muted">Semua kelas sudah memiliki penilaian semester ini.</p> : (
              <div className="row wrap" style={{ gap: 6 }}>
                {v.tanpaNilai.map((x) => (
                  <button key={x.id} className="badge no-dot lv-perlu_bimbingan" style={{ border: 0, cursor: 'pointer' }} onClick={() => navigate(`/input-nilai?kelas=${x.class_id}&mapel=${x.subject_id}`)}>
                    {m.classById.get(x.class_id)?.name} · {m.subjectById.get(x.subject_id)?.name}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="card">
            <div className="card-head"><div><div className="card-title">Tren nilai siswa Anda</div><div className="card-sub">Rata-rata bulanan (dipublikasikan)</div></div></div>
            {v.tren.length ? <TrendChart data={v.tren} height={200} /> : <Empty />}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head"><div><div className="card-title">Ringkasan perkembangan per kelas & mapel</div><div className="card-sub">Rata-rata nilai akhir semester berjalan</div></div></div>
        {v.perKelas.length ? <GroupBars data={v.perKelas} bars={[{ key: 'rata', name: 'Rata-rata' }]} height={260} /> : <Empty />}
        <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>{[...new Set(data.asg.map((a) => m.classById.get(a.class_id)?.department_id))].map((d) => <DeptTag key={d} code={m.deptById.get(d)?.code} />)}</div>
      </div>
    </>
  )
}
