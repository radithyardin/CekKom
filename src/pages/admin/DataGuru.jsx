import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Pencil, ClipboardList, Upload, Download, FileSpreadsheet, FileText } from 'lucide-react'
import { supabase, fetchAll, kelolaAkun } from '../../lib/supabase'
import { useMaster } from '../../context/MasterContext'
import AccountModal from '../../components/AccountModal'
import { Avatar, DataTable, ErrorBox, ExportButtons, Field, FormModal, Loading, Modal, StatusBadge, useAsync, useToast } from '../../components/ui'
import { GENDER, groupBy, randomPassword } from '../../lib/utils'
import { exportExcel, exportPDF, downloadTemplate } from '../../lib/exporter'
import { TEMPLATE_COLS_GURU, bacaFileGuru } from '../../lib/imporSiswa'

export default function DataGuru() {
  const navigate = useNavigate()
  const toast = useToast()
  const { master: m } = useMaster()
  const [add, setAdd] = useState(false)
  const [edit, setEdit] = useState(null)
  const [imp, setImp] = useState(null) // {pilih:true} | {raw, file, busy?} | {results}
  const [pw, setPw] = useState('')
  const sem = m.activeSemester

  const { data, loading, error, reload } = useAsync(
    () => fetchAll(() => supabase.from('teacher_assignments').select('teacher_id, subject_id, class_id').eq('semester_id', sem?.id).order('id')), [sem?.id])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const byTeacher = groupBy(data, (a) => a.teacher_id)
  const homeroom = groupBy(m.classes.filter((c) => c.academic_year_id === m.activeYear?.id && c.homeroom_teacher_id), (c) => c.homeroom_teacher_id)
  const rows = m.teachers.map((t) => {
    const asg = byTeacher.get(t.id) ?? []
    return {
      ...t,
      subjects: [...new Set(asg.map((a) => a.subject_id))].map((id) => m.subjectById.get(id)?.name).filter(Boolean),
      classes: new Set(asg.map((a) => a.class_id)).size,
      wali: (homeroom.get(t.id) ?? []).map((c) => c.name),
    }
  })

  const simpan = async (f) => {
    const [{ error: e1 }, { error: e2 }] = await Promise.all([
      supabase.from('profiles').update({ full_name: f.full_name.trim(), phone: f.phone || null }).eq('id', edit.id),
      supabase.from('teachers').update({ nip: f.nip || null, gender: f.gender || null, specialization: f.specialization || null }).eq('profile_id', edit.id),
    ])
    if (e1 || e2) throw e1 ?? e2
    toast('Data guru diperbarui')
    await m.reload()
  }

  // ---- Impor guru dari Excel / CSV / PDF
  const templat = () => downloadTemplate('template-impor-guru', TEMPLATE_COLS_GURU, ['Nama Guru, S.Pd.', '198701012010011001', 'P', 'Matematika', '081234567890'])

  const onFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      setImp({ raw: await bacaFileGuru(file), file: file.name })
    } catch (err) {
      toast(`Gagal membaca file: ${err.message}`, 'error')
    }
  }

  // NIP dipakai untuk login, jadi dicek ganda terhadap guru & akun yang sudah ada
  const nipTerdaftar = new Set(m.teachers.map((t) => String(t.nip ?? '').toLowerCase()).filter(Boolean))
  const impRows = (() => {
    if (!imp?.raw) return []
    const seen = new Set()
    return imp.raw.map((r, i) => {
      const errs = []
      const nip = String(r.nip ?? '').replace(/\s/g, '')
      const key = nip.toLowerCase()
      if (!r.nama) errs.push('nama kosong')
      if (!nip) errs.push('NIP kosong')
      else if (/e\+/i.test(nip)) errs.push('NIP terpotong oleh Excel (ubah format kolom NIP jadi Teks)')
      else if (!/^[A-Za-z0-9._-]+$/.test(nip)) errs.push('NIP hanya huruf/angka')
      else if (nipTerdaftar.has(key)) errs.push('NIP sudah terdaftar')
      else if (seen.has(key)) errs.push('NIP ganda di file')
      seen.add(key)
      const jk = String(r.jenis_kelamin ?? '').trim().toUpperCase()[0]
      return {
        line: i + 1, errs,
        account: {
          full_name: r.nama, role: 'guru', phone: r.telepon || null,
          teacher: { nip, gender: ['L', 'P'].includes(jk) ? jk : null, specialization: r.bidang || null },
        },
      }
    })
  })()
  const siap = impRows.filter((r) => !r.errs.length)

  const doImport = async () => {
    if (pw && pw.length < 8) return toast('Password awal minimal 8 karakter.', 'error')
    setImp((s) => ({ ...s, busy: true }))
    const accounts = siap.map((r) => ({ ...r.account, password: pw || randomPassword() }))
    try {
      const res = await kelolaAkun({ action: 'bulk_create', accounts })
      const byNip = new Map(accounts.map((a) => [a.teacher.nip, a]))
      setImp({ results: res.results.map((r) => ({ ...r, password: byNip.get(r.login)?.password, nama: byNip.get(r.login)?.full_name })) })
      await m.reload()
      reload()
    } catch (err) {
      toast(err.message, 'error')
      setImp((s) => ({ ...s, busy: false }))
    }
  }

  const cols = ['Nama', 'NIP', 'Login', 'Bidang', 'Mata pelajaran diampu', 'Jumlah kelas', 'Wali kelas']
  const toRows = () => rows.map((t) => [t.full_name, t.nip ?? '', t.nip ?? '', t.specialization ?? '', t.subjects.join(', '), t.classes, t.wali.join(', ')])

  return (
    <div className="card">
      <div className="card-head" style={{ flexWrap: 'wrap' }}>
        <div><div className="card-title">Daftar guru</div><div className="card-sub">Penugasan mengikuti semester aktif: {sem?.label}</div></div>
        <div className="row wrap">
          <ExportButtons
            onExcel={() => exportExcel('data-guru', [{ name: 'Guru', columns: cols, rows: toRows() }])}
            onPdf={() => exportPDF('data-guru', { title: 'Data Guru', meta: [`Semester ${sem?.label}`], columns: cols, rows: toRows() })} />
          <button className="btn btn-ghost btn-sm" onClick={templat}><Download size={15} /> Template impor</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setImp({ pilih: true })}><Upload size={15} /> Impor guru</button>
          <button className="btn btn-primary" onClick={() => setAdd(true)}><Plus size={16} /> Tambah guru</button>
        </div>
      </div>
      <DataTable
        rows={rows}
        search={(t) => `${t.full_name} ${t.nip ?? ''} ${t.subjects.join(' ')}`}
        searchPlaceholder="Cari nama, NIP, mapel…"
        columns={[
          { key: 'name', label: 'Guru', sort: (t) => t.full_name, render: (t) => (
            <div className="cell-user"><Avatar name={t.full_name} size="sm" /><div>{t.full_name}<small>Login: NIP {t.nip ?? '–'}</small></div></div>
          ) },
          { key: 'nip', label: 'NIP', className: 'small', render: (t) => t.nip ?? '–' },
          { key: 'subjects', label: 'Mata pelajaran diampu', render: (t) => t.subjects.length ? <span className="small">{t.subjects.join(', ')}</span> : <span className="small muted">Belum ada penugasan</span> },
          { key: 'classes', label: 'Kelas', className: 'num', sort: (t) => t.classes, render: (t) => t.classes },
          { key: 'wali', label: 'Wali kelas', className: 'small', render: (t) => t.wali.join(', ') || '–' },
          { key: 'status', label: 'Status', render: (t) => <StatusBadge status={t.profile?.is_active ? 'aktif' : 'nonaktif'} /> },
          { key: 'act', label: '', render: (t) => (
            <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost btn-icon" title="Ubah data guru" onClick={() => setEdit(t)}><Pencil size={14} /></button>
              <button className="btn btn-ghost btn-icon" title="Kelola penugasan" onClick={() => navigate(`/penugasan?guru=${t.id}`)}><ClipboardList size={14} /></button>
            </div>
          ) },
        ]}
      />

      <AccountModal open={add} onClose={() => setAdd(false)} defaultRole="guru" lockRole
        onCreated={async (a) => { toast(`Akun guru dibuat — login dengan NIP ${a.teacher?.nip}`); await m.reload(); reload() }} />

      <Modal open={!!imp} title="Impor data guru" onClose={() => !imp?.busy && setImp(null)} size="xl"
        footer={imp?.results ? (
          <>
            <button className="btn btn-ghost" onClick={() => exportExcel('akun-guru-hasil-impor', [{ name: 'Akun', columns: ['Nama', 'NIP (login)', 'Password awal', 'Status'], rows: imp.results.map((r) => [r.nama, r.login, r.ok ? r.password : '', r.ok ? 'Berhasil' : r.error]) }])}>
              <Download size={15} /> Unduh daftar akun
            </button>
            <button className="btn btn-primary" onClick={() => setImp(null)}>Selesai</button>
          </>
        ) : imp?.raw ? (
          <>
            <button className="btn btn-ghost" disabled={imp.busy} onClick={() => setImp({ pilih: true })}>Ganti file</button>
            <button className="btn btn-primary" disabled={imp.busy || !siap.length} onClick={doImport}>
              {imp.busy ? 'Mengimpor…' : `Impor ${siap.length} guru`}
            </button>
          </>
        ) : null}>
        {imp && !imp.results && (
          <div className="form-grid" style={{ marginBottom: 14 }}>
            <Field label="Password awal (sama untuk semua)" full>
              <input className="input" type="text" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)}
                placeholder="Kosongkan = dibuat acak per guru" />
            </Field>
          </div>
        )}
        {imp?.pilih && (
          <div className="impor-pilih">
            <p className="small muted">Unggah daftar guru berisi <b>nama</b> dan <b>NIP</b>. NIP dipakai untuk login. Jenis kelamin, bidang, dan telepon boleh dikosongkan.</p>
            <div className="row wrap" style={{ gap: 10 }}>
              <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
                <FileSpreadsheet size={16} /> Pilih file Excel / CSV / PDF
                <input type="file" accept=".xlsx,.xls,.csv,.pdf" hidden onChange={onFile} />
              </label>
              <button className="btn btn-ghost" onClick={templat}><Download size={15} /> Unduh template Excel</button>
            </div>
            <ul className="small muted" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
              <li><b>Excel/CSV:</b> judul kolom boleh "Nama"/"Nama Guru", "NIP"/"NUPTK", "Bidang"/"Mapel", "L/P", "No HP". Kolom lain diabaikan.</li>
              <li><FileText size={12} style={{ verticalAlign: -1 }} /> <b>PDF:</b> daftar guru berbentuk tabel (bukan hasil scan). Tiap baris berisi nama dan NIP.</li>
              <li>Mata pelajaran dan kelas yang diajar diatur setelahnya di menu <b>Penugasan Guru</b>.</li>
            </ul>
          </div>
        )}
        {imp?.raw && (
          <>
            <p className="small muted" style={{ marginBottom: 10 }}>
              File <b>{imp.file}</b>: {impRows.length} baris terbaca, <b>{siap.length}</b> siap diimpor. Baris bermasalah dilewati.
            </p>
            <div className="table-wrap" style={{ maxHeight: 360, overflow: 'auto' }}>
              <table className="table">
                <thead><tr><th>No</th><th>Nama</th><th>NIP (login)</th><th>L/P</th><th>Bidang</th><th>Keterangan</th></tr></thead>
                <tbody>
                  {impRows.map((r) => (
                    <tr key={r.line}>
                      <td>{r.line}</td><td>{r.account.full_name}</td><td>{r.account.teacher.nip}</td>
                      <td>{r.account.teacher.gender ?? '–'}</td><td className="small">{r.account.teacher.specialization ?? '–'}</td>
                      <td>{r.errs.length ? <span className="badge lv-perlu_bimbingan">{r.errs.join(', ')}</span> : <span className="badge lv-mahir">Siap</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {imp?.results && (
          <>
            <p style={{ marginBottom: 10 }}><b>{imp.results.filter((r) => r.ok).length}</b> akun berhasil dibuat, <b>{imp.results.filter((r) => !r.ok).length}</b> gagal. Unduh daftar akun untuk dibagikan ke guru secara langsung.</p>
            <div className="table-wrap" style={{ maxHeight: 380, overflow: 'auto' }}>
              <table className="table">
                <thead><tr><th>NIP</th><th>Status</th></tr></thead>
                <tbody>{imp.results.map((r) => <tr key={r.login}><td>{r.login}</td><td>{r.ok ? <span className="badge lv-mahir">Berhasil</span> : <span className="badge lv-perlu_bimbingan">{r.error}</span>}</td></tr>)}</tbody>
              </table>
            </div>
          </>
        )}
      </Modal>

      <FormModal open={!!edit} title="Ubah data guru" onClose={() => setEdit(null)} onSubmit={simpan}>
        {edit && (
          <div className="form-grid">
            <Field label="Nama lengkap" full><input className="input" name="full_name" defaultValue={edit.full_name} required /></Field>
            <Field label="NIP / ID pegawai"><input className="input" name="nip" defaultValue={edit.nip ?? ''} /></Field>
            <Field label="Jenis kelamin">
              <select className="select" name="gender" defaultValue={edit.gender ?? ''}><option value="">–</option>{Object.entries(GENDER).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </Field>
            <Field label="Bidang / spesialisasi"><input className="input" name="specialization" defaultValue={edit.specialization ?? ''} /></Field>
            <Field label="No. telepon"><input className="input" name="phone" defaultValue={edit.profile?.phone ?? ''} /></Field>
          </div>
        )}
      </FormModal>
    </div>
  )
}
