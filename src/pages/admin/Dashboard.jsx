import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { GraduationCap, Users, Layers, School, BookOpen, Gauge, FileClock, AlertTriangle } from 'lucide-react'
import { supabase, q, fetchAll, fetchDetails, fetchAssessments } from '../../lib/supabase'
import { useMaster } from '../../context/MasterContext'
import { StatCard, CtaCard, Loading, ErrorBox, Avatar, DeptTag, ScoreBar, Empty, useAsync } from '../../components/ui'
import { TrendChart, ScoreBars, GroupBars, StackStat } from '../../components/Charts'
import { buildFinals, summarizeStudents } from '../../lib/grading'
import { avg, fmt, pct, relatif, trenBulanan, groupBy } from '../../lib/utils'

export default function AdminDashboard() {
  const navigate = useNavigate()
  const { master: m } = useMaster()
  const sem = m.activeSemester

  const { data, loading, error, reload } = useAsync(async () => {
    const [studentCount, students, details, assessments, members, progress, logs] = await Promise.all([
      supabase.from('students').select('profile_id', { count: 'exact', head: true }).eq('status', 'aktif').then((r) => r.count ?? 0),
      fetchAll(() => supabase.from('students').select('profile_id, department_id, current_class_id, profile:profiles(full_name)').order('profile_id')),
      fetchDetails({ semesterId: sem?.id, lite: true }),
      fetchAssessments({ semesterId: sem?.id }),
      fetchAll(() => supabase.from('class_members').select('class_id').eq('is_active', true).order('id')),
      fetchAll(() => supabase.from('competency_progress').select('student_id, status').order('id')),
      q(supabase.from('activity_logs').select('*, actor:profiles(full_name)').order('created_at', { ascending: false }).limit(8)),
    ])
    return { studentCount, students, details, assessments, members, progress, logs }
  }, [sem?.id])

  const v = useMemo(() => {
    if (!data) return null
    const studentById = new Map(data.students.map((s) => [s.profile_id, s]))
    const finals = buildFinals(data.details, m)
    const fl = [...finals.values()]
    const perSiswa = summarizeStudents(finals)
    const membersByClass = groupBy(data.members, (x) => x.class_id)
    const missing = data.assessments.reduce((s, a) => s + Math.max(0, (membersByClass.get(a.class_id)?.length ?? 0) - (a.details?.[0]?.count ?? 0)), 0)
    const perSubject = [...groupBy(fl, (f) => f.subject_id)].map(([sid, list]) => ({
      nama: m.subjectById.get(sid)?.name ?? '–', rata: avg(list.map((f) => f.final)), kkm: Number(m.subjectById.get(sid)?.kkm ?? 75),
    })).sort((a, b) => b.rata - a.rata)
    const progByStudent = groupBy(data.progress, (p) => p.student_id)
    const perDept = m.departments.map((d) => {
      const f = fl.filter((x) => studentById.get(x.student_id)?.department_id === d.id)
      const pr = data.progress.filter((p) => studentById.get(p.student_id)?.department_id === d.id)
      return {
        label: d.code,
        nilai: avg(f.map((x) => x.final)),
        tuntas: pct(f.filter((x) => x.final >= x.kkm).length, f.length),
        kompetensi: pct(pr.filter((p) => p.status === 'tercapai').length, pr.length),
      }
    })
    const perhatian = [...perSiswa.values()]
      .filter((s) => s.below >= 2 || s.avg < 70)
      .map((s) => ({ ...s, st: studentById.get(s.student_id), prog: progByStudent.get(s.student_id) ?? [] }))
      .sort((a, b) => b.below - a.below || a.avg - b.avg)
    return {
      finals: fl, perSubject, perDept, perhatian, missing,
      rata: avg(fl.map((f) => f.final)),
      tuntas: pct(fl.filter((f) => f.final >= f.kkm).length, fl.length),
      published: data.assessments.filter((a) => a.status === 'published').length,
      draft: data.assessments.filter((a) => a.status === 'draft').length,
      prog: { tercapai: data.progress.filter((p) => p.status === 'tercapai').length, belum: data.progress.filter((p) => p.status === 'belum').length },
      tren: trenBulanan(data.details.filter((d) => d.assessment.status === 'published' && d.assessment.kind === 'akademik')
        .map((d) => ({ date: d.assessment.assessed_on, score: d.score }))),
      trenKomp: trenBulanan(data.details.filter((d) => d.assessment.status === 'published' && d.assessment.kind === 'kompetensi')
        .map((d) => ({ date: d.assessment.assessed_on, score: d.score }))),
    }
  }, [data, m])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const kelasAktif = m.classes.filter((c) => c.academic_year_id === m.activeYear?.id).length
  const trenGabung = v.tren.map((t) => ({ ...t, kompetensi: v.trenKomp.find((k) => k.bulan === t.bulan)?.rata ?? null }))

  return (
    <>
      <div className="grid grid-5">
        <StatCard icon={GraduationCap} tone="teal" label="Siswa aktif" value={data.studentCount} onClick={() => navigate('/siswa')} />
        <StatCard icon={Users} tone="violet" label="Guru" value={m.teachers.length} onClick={() => navigate('/guru')} />
        <StatCard icon={Layers} tone="pink" label="Program keahlian" value={m.departments.length} onClick={() => navigate('/program')} />
        <StatCard icon={School} tone="amber" label="Kelas aktif" value={kelasAktif} hint={`TA ${m.activeYear?.name ?? '–'}`} onClick={() => navigate('/kelas')} />
        <StatCard icon={BookOpen} tone="blue" label="Mata pelajaran" value={m.subjects.length} onClick={() => navigate('/mapel')} />
      </div>

      <div className="grid grid-main">
        <div className="stack">
          <div className="card">
            <div className="card-head">
              <div><div className="card-title">Ringkasan nilai {sem?.label}</div><div className="card-sub">Nilai akhir = rata-rata tertimbang per jenis penilaian (hanya yang dipublikasikan)</div></div>
              <button className="link" onClick={() => navigate('/monitoring')}>Monitoring</button>
            </div>
            <div className="grid grid-2" style={{ gap: 14 }}>
              <StatCard icon={Gauge} tone="violet" label="Rata-rata nilai akhir" value={fmt(v.rata)} hint={`${v.finals.length} nilai mapel siswa`} />
              <StatCard icon={Gauge} tone="teal" label="Tuntas KKM" value={fmt(v.tuntas, 0)} unit="%" hint="Nilai akhir ≥ KKM mapel" />
              <StatCard icon={FileClock} tone="amber" label="Penilaian draft" value={v.draft} hint={`${v.published} sudah dipublikasikan`} onClick={() => navigate('/monitoring?status=draft')} />
              <StatCard icon={AlertTriangle} tone="pink" label="Nilai belum diinput" value={v.missing} hint="Siswa tanpa nilai pada penilaian" onClick={() => navigate('/monitoring?tab=belum')} />
            </div>
          </div>
          <div className="card">
            <div className="card-head"><div><div className="card-title">Nilai rata-rata per mata pelajaran</div><div className="card-sub">Garis merah = KKM 75</div></div></div>
            {v.perSubject.length ? <ScoreBars data={v.perSubject} labelWidth={190} /> : <Empty />}
          </div>
        </div>

        <div className="stack">
          <div className="card">
            <div className="card-head">
              <span className="card-title">Perkembangan kompetensi</span>
              <button className="link" onClick={() => navigate('/laporan?jenis=kompetensi')}>Laporan</button>
            </div>
            <StackStat items={[
              { label: 'Tercapai', value: v.prog.tercapai, color: '#14a39a' },
              { label: 'Belum tercapai', value: v.prog.belum, color: '#f27a85' },
            ]} />
            <p className="small muted" style={{ marginTop: 10 }}>Tercapai = seluruh indikator wajib memenuhi standar ketuntasan (bukan sekadar rata-rata).</p>
          </div>
          <div className="card">
            <div className="card-head"><div><div className="card-title">Statistik per program keahlian</div><div className="card-sub">Rata-rata nilai, % tuntas KKM, % kompetensi tercapai</div></div></div>
            <GroupBars data={v.perDept} bars={[{ key: 'nilai', name: 'Rata-rata nilai' }, { key: 'tuntas', name: '% Tuntas' }, { key: 'kompetensi', name: '% Kompetensi' }]} />
          </div>
          <CtaCard kicker="Data master" title="Atur penugasan guru semester ini" action="Ke penugasan" onAction={() => navigate('/penugasan')} />
        </div>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div className="card-head"><div><div className="card-title">Tren nilai bulanan</div><div className="card-sub">Akademik vs penilaian kompetensi (dipublikasikan)</div></div></div>
          {trenGabung.length ? <TrendChart data={trenGabung} lines={[{ key: 'rata', name: 'Akademik' }, { key: 'kompetensi', name: 'Kompetensi' }]} /> : <Empty />}
        </div>
        <div className="card">
          <div className="card-head"><span className="card-title">Aktivitas terbaru</span><button className="link" onClick={() => navigate('/log')}>Lihat semua</button></div>
          {data.logs.length === 0 ? <Empty /> : (
            <ul className="activity">
              {data.logs.map((l) => (
                <li key={l.id}>
                  <Avatar name={l.actor?.full_name ?? 'Sistem'} size="sm" />
                  <div><span>{l.description}</span><small>{l.actor?.full_name ?? 'Sistem'} · {relatif(l.created_at)}</small></div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <div><div className="card-title">Siswa yang membutuhkan perhatian</div><div className="card-sub">≥ 2 mapel di bawah KKM atau rata-rata &lt; 70 pada semester aktif</div></div>
          <button className="link" onClick={() => navigate('/laporan?jenis=perhatian')}>Laporan lengkap</button>
        </div>
        {v.perhatian.length === 0 ? <Empty title="Tidak ada siswa yang perlu perhatian khusus 🎉" /> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Siswa</th><th>Kelas</th><th className="num">Mapel &lt; KKM</th><th>Rata-rata</th><th className="num">Kompetensi tercapai</th></tr></thead>
              <tbody>
                {v.perhatian.slice(0, 8).map((s) => {
                  const cls = m.classById.get(s.st?.current_class_id)
                  return (
                    <tr key={s.student_id} className="clickable" onClick={() => navigate(`/siswa/${s.student_id}`)}>
                      <td><div className="cell-user"><Avatar name={s.st?.profile?.full_name} size="sm" />{s.st?.profile?.full_name}</div></td>
                      <td><div className="row">{cls?.name ?? '–'}{cls && <DeptTag code={m.deptById.get(cls.department_id)?.code} />}</div></td>
                      <td className="num strong" style={{ color: '#c4404f' }}>{s.below}</td>
                      <td style={{ width: 190 }}><ScoreBar value={s.avg == null ? null : Math.round(s.avg * 10) / 10} /></td>
                      <td className="num">{s.prog.filter((p) => p.status === 'tercapai').length}/{s.prog.length}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}
