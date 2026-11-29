import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Gauge, Target, CheckCircle2, CircleAlert, MessageSquareText } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useMaster } from '../../context/MasterContext'
import { CtaCard, DeptTag, Empty, ErrorBox, Loading, StatCard, ToneBadge, useAsync } from '../../components/ui'
import { StackStat, TrendChart, GroupBars } from '../../components/Charts'
import { competencySummary, loadStudentData, semesterComparison, MiniProgress } from '../../components/StudentViews'
import { avg, fmt, fmtTanggal, trenBulanan, NOTE_TYPE } from '../../lib/utils'

export default function SiswaDashboard() {
  const navigate = useNavigate()
  const { profile } = useAuth()
  const { master: m } = useMaster()
  const st = profile.student
  const cls = m.classById.get(st?.current_class_id)
  const dept = m.deptById.get(st?.department_id)
  const sem = m.activeSemester

  const { data, loading, error, reload } = useAsync(() => loadStudentData(profile.id), [profile.id])

  const v = useMemo(() => {
    if (!data) return null
    const sems = semesterComparison(data.details, m)
    const cur = sems.find((s) => s.semId === sem?.id)
    const byCat = (g) => avg((cur?.finals ?? []).filter((f) => m.catById.get(m.subjectById.get(f.sid)?.category_id)?.group_type === g).map((f) => f.final))
    const comp = competencySummary(m, st, cls?.grade, data.progress)
    const terbaru = [...data.details].filter((d) => d.assessment.status === 'published')
      .sort((a, b) => (b.assessment.published_at ?? '').localeCompare(a.assessment.published_at ?? '')).slice(0, 6)
    const feedback = [
      ...data.details.filter((d) => d.feedback).map((d) => ({ id: d.id, at: d.assessment.published_at ?? d.assessment.assessed_on, text: d.feedback, src: `${d.assessment.title} · ${m.subjectById.get(d.assessment.subject_id)?.name}`, by: m.teacherById.get(d.assessment.teacher_id)?.full_name })),
      ...data.comp.filter((d) => d.feedback).map((d) => ({ id: d.id, at: d.assessment.assessed_on, text: d.feedback, src: d.assessment.title, by: m.teacherById.get(d.assessment.teacher_id)?.full_name })),
      ...data.notes.map((n) => ({ id: n.id, at: n.created_at, text: n.content, src: NOTE_TYPE[n.note_type], by: n.teacher?.full_name })),
    ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 4)
    const tren = trenBulanan(data.details.filter((d) => d.assessment.status === 'published' && d.assessment.kind === 'akademik').map((d) => ({ date: d.assessment.assessed_on, score: d.score })))
    return { sems, cur, umum: byCat('umum'), kejuruan: byCat('kejuruan'), comp, terbaru, feedback, tren }
  }, [data, m, st, cls, sem?.id])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  return (
    <>
      <div className="grid grid-main">
        <div className="stack">
          <div className="card">
            <div className="card-head"><span className="card-title">Identitas siswa</span><button className="link" onClick={() => navigate('/profil')}>Profil saya</button></div>
            <dl className="kv">
              <dt>Nama</dt><dd>{profile.full_name}</dd>
              <dt>NIS / NISN</dt><dd>{st?.nis ?? '–'} / {st?.nisn ?? '–'}</dd>
              <dt>Program keahlian</dt><dd>{dept ? <span className="row" style={{ gap: 6 }}><DeptTag code={dept.code} />{dept.name}</span> : '–'}</dd>
              <dt>Kelas</dt><dd>{cls?.name ?? 'Belum ditentukan'}</dd>
              <dt>Tahun ajaran aktif</dt><dd>{sem?.label ?? '–'}</dd>
            </dl>
          </div>

          <div className="card">
            <div className="card-head"><span className="card-title">Penilaian terbaru</span><button className="link" onClick={() => navigate('/nilai')}>Semua nilai</button></div>
            {v.terbaru.length === 0 ? <Empty title="Belum ada nilai yang dipublikasikan" /> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Penilaian</th><th>Mapel</th><th className="num">Nilai</th><th>Status</th></tr></thead>
                  <tbody>
                    {v.terbaru.map((d) => (
                      <tr key={d.id}>
                        <td><b style={{ fontWeight: 500 }}>{d.assessment.title}</b><div className="small muted">{fmtTanggal(d.assessment.assessed_on)}</div></td>
                        <td className="small">{m.subjectById.get(d.assessment.subject_id)?.name}</td>
                        <td className="num strong">{fmt(d.score, 0)}</td>
                        <td><ToneBadge score={d.score} kkm={Number(m.subjectById.get(d.assessment.subject_id)?.kkm ?? 75)} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-head"><span className="card-title">Feedback terbaru dari guru</span><button className="link" onClick={() => navigate('/feedback')}>Lihat semua</button></div>
            {v.feedback.length === 0 ? <Empty title="Belum ada feedback" /> : (
              <div className="stack" style={{ gap: 10 }}>
                {v.feedback.map((x) => (
                  <div key={x.id} className="feedback">
                    <span className="small" style={{ fontWeight: 500 }}><MessageSquareText size={13} color="#1a8f8c" style={{ verticalAlign: -2, marginRight: 6 }} />{x.src}</span>
                    <span className="small">“{x.text}”</span>
                    <small>{x.by ?? 'Guru'} · {fmtTanggal(x.at)}</small>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="stack">
          <div className="card">
            <div className="card-head"><span className="card-title">Perkembangan kompetensi</span><button className="link" onClick={() => navigate('/kompetensi-saya')}>Detail</button></div>
            <StackStat items={[
              { label: 'Tercapai', value: v.comp.tercapai, color: '#14a39a' },
              { label: 'Belum tercapai', value: v.comp.dinilai - v.comp.tercapai, color: '#f27a85' },
              { label: 'Belum dinilai', value: v.comp.targets.length - v.comp.dinilai, color: '#c3d3d4' },
            ]} />
            <div style={{ marginTop: 14 }}><MiniProgress value={v.comp.persen ?? 0} label="Progress kompetensi (tercapai ÷ target)" /></div>
          </div>
          <div className="grid grid-2">
            <StatCard icon={Gauge} tone="violet" label="Rata-rata nilai" value={fmt(v.cur?.rata)} hint={sem?.label} onClick={() => navigate('/nilai')} />
            <StatCard icon={Target} tone="pink" label="Progress kompetensi" value={fmt(v.comp.persen, 0)} unit="%" hint={`${v.comp.targets.length} kompetensi target`} />
            <StatCard icon={CheckCircle2} tone="teal" label="Kompetensi tercapai" value={v.comp.tercapai} />
            <StatCard icon={CircleAlert} tone="amber" label="Belum tercapai" value={v.comp.belum} hint="Termasuk yang belum dinilai" />
          </div>
          <div className="card">
            <div className="card-head"><span className="card-title">Rata-rata per kategori</span></div>
            <div className="stack" style={{ gap: 12 }}>
              <MiniProgress value={v.umum ?? 0} label={`Mata pelajaran umum · ${fmt(v.umum)}`} />
              <MiniProgress value={v.kejuruan ?? 0} label={`Mata pelajaran kejuruan · ${fmt(v.kejuruan)}`} />
            </div>
          </div>
          <CtaCard kicker="Terus berkembang" title="Unggah karya terbaikmu ke portofolio" action="Buka portofolio" onAction={() => navigate('/portofolio')} />
        </div>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div className="card-head"><div><div className="card-title">Grafik perkembangan nilai</div><div className="card-sub">Rata-rata nilai per bulan</div></div></div>
          {v.tren.length ? <TrendChart data={v.tren} /> : <Empty />}
        </div>
        <div className="card">
          <div className="card-head"><div><div className="card-title">Perbandingan antarsemester</div><div className="card-sub">Rata-rata nilai akhir & % mapel tuntas</div></div><button className="link" onClick={() => navigate('/riwayat')}>Riwayat</button></div>
          {v.sems.length ? <GroupBars data={v.sems} xKey="label" bars={[{ key: 'rata', name: 'Rata-rata' }, { key: 'tuntas', name: '% Tuntas' }]} height={230} /> : <Empty />}
        </div>
      </div>
    </>
  )
}
