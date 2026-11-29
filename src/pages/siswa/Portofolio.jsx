import { useState } from 'react'
import { Plus, Trash2, FileText, ExternalLink, MessageSquareText } from 'lucide-react'
import { supabase, q, uploadFile, safeName, openFile } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { useMaster } from '../../context/MasterContext'
import { ConfirmModal, Empty, ErrorBox, Field, FormModal, Loading, useAsync, useToast } from '../../components/ui'
import { targetCompetencies } from '../../lib/grading'
import { fmtTanggal } from '../../lib/utils'

export default function Portofolio() {
  const toast = useToast()
  const { profile } = useAuth()
  const { master: m } = useMaster()
  const st = profile.student
  const cls = m.classById.get(st?.current_class_id)
  const [add, setAdd] = useState(false)
  const [hapus, setHapus] = useState(null)
  const [subject, setSubject] = useState('')

  const { data, loading, error, reload } = useAsync(() => q(supabase.from('portfolios')
    .select('*, feedback:portfolio_feedback(*, teacher:profiles(full_name))').eq('student_id', profile.id).order('created_at', { ascending: false })), [profile.id])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const subjects = m.subjectsForClass(cls)
  const comps = targetCompetencies(m, st, cls?.grade).filter((c) => !subject || c.subject_id === subject)

  const simpan = async (v, fd) => {
    const file = fd.get('file')
    const hasFile = file && file.size > 0
    if (!hasFile && !v.link_url) throw new Error('Unggah file atau isi tautan karya.')
    if (hasFile && file.size > 10 * 1024 * 1024) throw new Error('Ukuran file maksimal 10 MB.')
    if (v.link_url && !/^https?:\/\//i.test(v.link_url)) throw new Error('Tautan harus diawali http:// atau https://')
    let path = null
    if (hasFile) path = await uploadFile('portfolios', `${profile.id}/${Date.now()}-${safeName(file.name)}`, file)
    const { error } = await supabase.from('portfolios').insert({
      student_id: profile.id, title: v.title.trim(), description: v.description || null, subject_id: v.subject_id || null,
      competency_id: v.competency_id || null, file_path: path, file_name: hasFile ? file.name : null, mime_type: hasFile ? file.type : null, link_url: v.link_url || null,
    })
    if (error) {
      if (path) await supabase.storage.from('portfolios').remove([path])
      throw error
    }
    toast('Portofolio diunggah')
    reload()
  }
  const doHapus = async () => {
    if (hapus.file_path) await supabase.storage.from('portfolios').remove([hapus.file_path])
    const { error } = await supabase.from('portfolios').delete().eq('id', hapus.id)
    if (error) throw error
    toast('Portofolio dihapus')
    reload()
  }

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <p className="small muted">Unggah hasil karya (dokumen/gambar, maks 10 MB) atau tautan, lalu hubungkan dengan mata pelajaran & kompetensi.</p>
        <button className="btn btn-primary" onClick={() => setAdd(true)}><Plus size={16} /> Unggah karya</button>
      </div>
      {data.length === 0 ? <div className="card"><Empty title="Belum ada portofolio">Mulai unggah karya terbaikmu.</Empty></div> : (
        <div className="grid grid-2">
          {data.map((p) => (
            <div key={p.id} className="card mapel-card">
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <h3 style={{ fontSize: 16 }}>{p.title}</h3>
                  <div className="small muted">{m.subjectById.get(p.subject_id)?.name ?? 'Umum'}{p.competency_id ? ` · ${m.compById.get(p.competency_id)?.code} ${m.compById.get(p.competency_id)?.name}` : ''} · {fmtTanggal(p.created_at)}</div>
                </div>
                <button className="btn btn-danger btn-icon" onClick={() => setHapus(p)} aria-label="Hapus portofolio"><Trash2 size={14} /></button>
              </div>
              {p.description && <p className="small">{p.description}</p>}
              <div className="row">
                {p.file_path && <button className="btn btn-ghost btn-sm" onClick={() => openFile('portfolios', p.file_path)}><FileText size={14} /> {p.file_name}</button>}
                {p.link_url && <a className="btn btn-ghost btn-sm" href={p.link_url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Tautan</a>}
              </div>
              <div className="stack" style={{ gap: 8 }}>
                <span className="small" style={{ fontWeight: 600 }}><MessageSquareText size={13} style={{ verticalAlign: -2 }} /> Feedback guru ({p.feedback.length})</span>
                {p.feedback.length === 0 ? <span className="small muted">Belum ada feedback.</span> : p.feedback.map((f) => (
                  <div key={f.id} className="feedback"><span className="small">{f.feedback}</span><small>{f.teacher?.full_name} · {fmtTanggal(f.created_at)}</small></div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <FormModal open={add} title="Unggah karya ke portofolio" onClose={() => setAdd(false)} onSubmit={simpan} submitLabel="Unggah" size="lg">
        <div className="form-grid">
          <Field label="Judul karya" full><input className="input" name="title" required maxLength={150} /></Field>
          <Field label="Mata pelajaran">
            <select className="select" name="subject_id" value={subject} onChange={(e) => setSubject(e.target.value)}>
              <option value="">Umum</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <Field label="Kompetensi terkait">
            <select className="select" name="competency_id" defaultValue=""><option value="">–</option>{comps.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}</select>
          </Field>
          <Field label="File (dokumen/gambar, maks 10 MB)" full><input className="input" type="file" name="file" accept="image/*,application/pdf,.doc,.docx,.ppt,.pptx,.xlsx,.zip" /></Field>
          <Field label="Atau tautan (Drive, GitHub, Behance…)" full><input className="input" name="link_url" type="url" placeholder="https://" /></Field>
          <Field label="Deskripsi karya" full><textarea className="textarea" name="description" placeholder="Ceritakan proses, alat, dan hasil karyamu" /></Field>
        </div>
      </FormModal>
      <ConfirmModal open={!!hapus} onClose={() => setHapus(null)} onConfirm={doHapus} title="Hapus portofolio?" message={`"${hapus?.title}" beserta file dan feedback-nya akan dihapus permanen.`} />
    </>
  )
}
