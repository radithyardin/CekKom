import { useState } from 'react'
import { ExternalLink, FileText, MessageSquarePlus } from 'lucide-react'
import { supabase, q, openFile } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useMaster } from '../../context/MasterContext'
import { Avatar, DataTable, ErrorBox, Field, FormModal, Loading, Modal, useAsync, useToast } from '../../components/ui'
import { fmtTanggal } from '../../lib/utils'

export default function PortofolioSiswa() {
  const toast = useToast()
  const { profile: me } = useAuth()
  const { master: m } = useMaster()
  const [f, setF] = useState({ kelas: '', mapel: '' })
  const [view, setView] = useState(null)
  const [fb, setFb] = useState(null)

  const { data, loading, error, reload } = useAsync(() => q(supabase.from('portfolios')
    .select('*, student:students(nis, current_class_id, profile:profiles(full_name)), feedback:portfolio_feedback(*, teacher:profiles(full_name))')
    .order('created_at', { ascending: false })), [])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  const rows = data.filter((p) => (!f.kelas || p.student?.current_class_id === f.kelas) && (!f.mapel || p.subject_id === f.mapel))
  const classes = [...new Set(data.map((p) => p.student?.current_class_id))].map((id) => m.classById.get(id)).filter(Boolean)

  const kirim = async (v) => {
    const { error } = await supabase.from('portfolio_feedback').insert({ portfolio_id: fb.id, teacher_id: me.id, feedback: v.feedback.trim(), competency_id: v.competency_id || null })
    if (error) throw error
    toast('Feedback dikirim ke siswa')
    reload()
  }

  return (
    <div className="card">
      <DataTable
        rows={rows}
        search={(p) => `${p.title} ${p.student?.profile?.full_name}`}
        searchPlaceholder="Cari judul atau siswa…"
        empty={<div className="empty">Belum ada portofolio dari siswa yang Anda ampu.</div>}
        toolbar={<>
          <select className="select select-sm" value={f.kelas} onChange={(e) => setF({ ...f, kelas: e.target.value })} aria-label="Kelas"><option value="">Semua kelas</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select className="select select-sm" value={f.mapel} onChange={(e) => setF({ ...f, mapel: e.target.value })} aria-label="Mapel"><option value="">Semua mapel</option>{m.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        </>}
        onRowClick={setView}
        columns={[
          { key: 's', label: 'Siswa', render: (p) => <div className="cell-user"><Avatar name={p.student?.profile?.full_name} size="sm" /><div>{p.student?.profile?.full_name}<small>{m.classById.get(p.student?.current_class_id)?.name}</small></div></div> },
          { key: 't', label: 'Karya', render: (p) => <div><b style={{ fontWeight: 500 }}>{p.title}</b><div className="small muted">{m.subjectById.get(p.subject_id)?.name ?? 'Umum'}{p.competency_id ? ` · ${m.compById.get(p.competency_id)?.code}` : ''}</div></div> },
          { key: 'd', label: 'Diunggah', className: 'small', render: (p) => fmtTanggal(p.created_at) },
          { key: 'f', label: 'Feedback', className: 'num', render: (p) => p.feedback.length },
          { key: 'a', label: '', render: (p) => <button className="btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); setFb(p) }}><MessageSquarePlus size={14} /> Beri feedback</button> },
        ]}
      />

      <Modal open={!!view} title={view?.title ?? ''} onClose={() => setView(null)} size="lg"
        footer={<button className="btn btn-primary" onClick={() => { setFb(view); setView(null) }}><MessageSquarePlus size={14} /> Beri feedback</button>}>
        {view && (
          <div className="stack" style={{ gap: 12 }}>
            <div className="meta" style={{ marginTop: 0 }}>{view.student?.profile?.full_name} · {m.subjectById.get(view.subject_id)?.name ?? 'Umum'}{view.competency_id ? ` · ${m.compById.get(view.competency_id)?.name}` : ''} · {fmtTanggal(view.created_at)}</div>
            {view.description && <p>{view.description}</p>}
            <div className="row">
              {view.file_path && <button className="btn btn-ghost btn-sm" onClick={() => openFile('portfolios', view.file_path)}><FileText size={14} /> {view.file_name}</button>}
              {view.link_url && <a className="btn btn-ghost btn-sm" href={view.link_url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Buka tautan</a>}
            </div>
            <h4>Feedback</h4>
            {view.feedback.length === 0 ? <p className="small muted">Belum ada feedback.</p> : view.feedback.map((x) => (
              <div key={x.id} className="feedback"><span>{x.feedback}</span><small>{x.teacher?.full_name} · {fmtTanggal(x.created_at)}{x.competency_id ? ` · ${m.compById.get(x.competency_id)?.code}` : ''}</small></div>
            ))}
          </div>
        )}
      </Modal>

      <FormModal open={!!fb} title={`Feedback — ${fb?.title ?? ''}`} onClose={() => setFb(null)} onSubmit={kirim} submitLabel="Kirim">
        <Field label="Hubungkan dengan kompetensi (opsional)">
          <select className="select" name="competency_id" defaultValue={fb?.competency_id ?? ''}>
            <option value="">–</option>
            {m.competencies.filter((c) => !c.is_archived && (!fb?.subject_id || c.subject_id === fb.subject_id)).map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
          </select>
        </Field>
        <Field label="Feedback"><textarea className="textarea" name="feedback" required /></Field>
      </FormModal>
    </div>
  )
}
