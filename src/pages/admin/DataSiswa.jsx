import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Pencil, Upload, ArrowRightLeft, Download, Trash2, FileSpreadsheet, FileText } from 'lucide-react'
import { supabase, fetchAll, kelolaAkun, rpc } from '../../lib/supabase'
import { useMaster } from '../../context/MasterContext'
import AccountModal from '../../components/AccountModal'
import { Avatar, DataTable, DeptTag, ErrorBox, ExportButtons, Field, FormModal, Loading, Modal, StatusBadge, useAsync, useToast } from '../../components/ui'
import { GENDER, STUDENT_STATUS, randomPassword } from '../../lib/utils'
import { exportExcel, exportPDF, downloadTemplate } from '../../lib/exporter'
import { TEMPLATE_COLS, bacaFileSiswa, kunciKelas } from '../../lib/imporSiswa'


export default function DataSiswa() {
  const navigate = useNavigate()
  const toast = useToast()
  const { master: m } = useMaster()
  const [f, setF] = useState({ dept: '', kelas: '', status: 'aktif', tahun: '' })
  const [add, setAdd] = useState(false)
  const [edit, setEdit] = useState(null)
  const [pindah, setPindah] = useState(null)
  const [imp, setImp] = useState(null) // {pilih:true} | {raw, file} | {results}
  const [opt, setOpt] = useState({ kelas: '', password: '' })
  const [sel, setSel] = useState(new Set())
  const [hapus, setHapus] = useState(null) // {busy, done, total}
  const kelasAktif = m.classes.filter((c) => c.academic_year_id === m.activeYear?.id)

  const { data, loading, error, reload } = useAsync(
    () => fetchAll(() => supabase.from('students').select('*, profile:profiles(full_name, email, is_active, phone)').order('profile_id')), [])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const rows = data
    .map((s) => ({ ...s, cls: m.classById.get(s.current_class_id), dept: m.deptById.get(s.department_id), name: s.profile?.full_name ?? '–' }))
    .filter((s) => (!f.dept || s.department_id === f.dept) && (!f.kelas || s.current_class_id === f.kelas)
      && (!f.status || s.status === f.status) && (!f.tahun || String(s.entry_year) === f.tahun))
  const years = [...new Set(data.map((s) => s.entry_year).filter(Boolean))].sort((a, b) => b - a)

  const simpan = async (v) => {
    const [{ error: e1 }, { error: e2 }] = await Promise.all([
      supabase.from('profiles').update({ full_name: v.full_name.trim() }).eq('id', edit.profile_id),
      supabase.from('students').update({
        nis: v.nis || null, nisn: v.nisn || null, entry_year: v.entry_year ? Number(v.entry_year) : null,
        gender: v.gender || null, status: v.status, birth_place: v.birth_place || null, birth_date: v.birth_date || null,
        department_id: v.department_id || null,
      }).eq('profile_id', edit.profile_id),
    ])
    if (e1 || e2) throw new Error((e1 ?? e2).message.includes('duplicate') ? 'NIS/NISN sudah dipakai siswa lain.' : (e1 ?? e2).message)
    toast('Data siswa diperbarui')
    reload()
  }

  const doPindah = async (v) => {
    if (v.class_id === '__keluar') await rpc('remove_student_from_class', { p_student: pindah.profile_id, p_note: v.note || null })
    else await rpc('move_student_class', { p_student: pindah.profile_id, p_class: v.class_id, p_note: v.note || null })
    toast('Kelas siswa diperbarui. Riwayat nilai di kelas lama tetap tersimpan.')
    reload()
  }

  const templat = () => downloadTemplate('template-impor-siswa', TEMPLATE_COLS,
    ['Nama Siswa', '260101', kelasAktif[0]?.name ?? 'X RPL 1', 'L', '0012345678', String(new Date().getFullYear())])

  const onFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const raw = await bacaFileSiswa(file)
      setImp({ raw, file: file.name })
    } catch (err) {
      toast(`Gagal membaca file: ${err.message}`, 'error')
    }
  }

  // Validasi dihitung ulang setiap kali pilihan kelas default berubah
  const kelasByKey = new Map(kelasAktif.map((c) => [kunciKelas(c.name), c]))
  const nisTerdaftar = new Set(data.map((s) => String(s.nis ?? '')).filter(Boolean))
  const impRows = (() => {
    if (!imp?.raw) return []
    const seen = new Set()
    const def = m.classById.get(opt.kelas)
    return imp.raw.map((r, i) => {
      const errs = []
      const nis = String(r.nis ?? '').trim()
      const cls = r.kelas ? kelasByKey.get(kunciKelas(r.kelas)) ?? null : def ?? null
      if (!r.nama) errs.push('nama kosong')
      if (!nis) errs.push('NIS kosong')
      else if (!/^[A-Za-z0-9._-]+$/.test(nis)) errs.push('NIS hanya huruf/angka')
      else if (nisTerdaftar.has(nis)) errs.push('NIS sudah terdaftar')
      else if (seen.has(nis)) errs.push('NIS ganda di file')
      seen.add(nis)
      if (r.kelas && !cls) errs.push(`kelas "${r.kelas}" tidak ada di tahun ajaran aktif`)
      const jk = String(r.jenis_kelamin ?? '').trim().toUpperCase()[0]
      return {
        line: i + 1, errs, kelas: cls?.name ?? '',
        account: {
          full_name: r.nama, role: 'siswa',
          student: { nis, nisn: r.nisn || null, class_id: cls?.id ?? null, department_id: cls?.department_id ?? null,
            entry_year: Number(r.tahun_masuk) || null, gender: ['L', 'P'].includes(jk) ? jk : null, status: 'aktif' },
        },
      }
    })
  })()
  const siap = impRows.filter((r) => !r.errs.length)

  const doImport = async () => {
    if (opt.password && opt.password.length < 8) return toast('Password awal minimal 8 karakter.', 'error')
    setImp((s) => ({ ...s, busy: true }))
    const accounts = siap.map((r) => ({ ...r.account, password: opt.password || randomPassword() }))
    try {
      const res = await kelolaAkun({ action: 'bulk_create', accounts })
      const byNis = new Map(accounts.map((a) => [a.student.nis, a]))
      setImp({ results: res.results.map((r) => ({ ...r, password: byNis.get(r.login)?.password, nama: byNis.get(r.login)?.full_name })) })
      reload()
    } catch (err) {
      toast(err.message, 'error')
      setImp((s) => ({ ...s, busy: false }))
    }
  }

  const doHapus = async () => {
    const ids = [...sel]
    setHapus({ busy: true, done: 0, total: ids.length })
    const gagal = []
    let done = 0
    // 4 permintaan sekaligus agar cepat tapi tidak membebani server
    for (let i = 0; i < ids.length; i += 4) {
      await Promise.all(ids.slice(i, i + 4).map(async (id) => {
        try { await kelolaAkun({ action: 'delete', id }) } catch (e) { gagal.push(e.message) }
        done++
        setHapus((h) => ({ ...h, done }))
      }))
    }
    setHapus(null)
    setSel(new Set())
    toast(gagal.length ? `${ids.length - gagal.length} siswa dihapus, ${gagal.length} gagal: ${gagal[0]}` : `${ids.length} siswa dihapus`, gagal.length ? 'error' : undefined)
    reload()
  }

  const exportCols = ['NIS', 'NISN', 'Nama', 'Program', 'Kelas', 'Tahun masuk', 'L/P', 'Status']
  const exportRows = () => rows.map((s) => [s.nis ?? '', s.nisn ?? '', s.name, s.dept?.code ?? '', s.cls?.name ?? '', s.entry_year ?? '', s.gender ?? '', s.status])

  return (
    <div className="card">
      <div className="card-head" style={{ flexWrap: 'wrap' }}>
        <div><div className="card-title">Data siswa</div><div className="card-sub">{rows.length} dari {data.length} siswa</div></div>
        <div className="row wrap">
          <ExportButtons
            onExcel={() => exportExcel('data-siswa', [{ name: 'Siswa', columns: exportCols, rows: exportRows() }])}
            onPdf={() => exportPDF('data-siswa', { title: 'Data Siswa', meta: [`Dicetak dari filter aktif · ${rows.length} siswa`], columns: exportCols, rows: exportRows() })} />
          {sel.size > 0 && (
            <button className="btn btn-danger btn-sm" onClick={() => setHapus({ confirm: true })}><Trash2 size={15} /> Hapus {sel.size} siswa</button>
          )}
          <button className="btn btn-ghost btn-sm" onClick={templat}><Download size={15} /> Template impor</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setImp({ pilih: true })}><Upload size={15} /> Impor siswa</button>
          <button className="btn btn-primary" onClick={() => setAdd(true)}><Plus size={16} /> Tambah siswa</button>
        </div>
      </div>

      <div className="kelas-menu" role="tablist" aria-label="Pilih kelas">
        <button type="button" className={!f.kelas ? 'active' : ''} onClick={() => { setF({ ...f, kelas: '' }); setSel(new Set()) }}>
          Semua kelas <span>{data.filter((s) => !f.dept || s.department_id === f.dept).length}</span>
        </button>
        {kelasAktif.filter((c) => !f.dept || c.department_id === f.dept).map((c) => {
          const n = data.filter((s) => s.current_class_id === c.id).length
          return (
            <button key={c.id} type="button" className={f.kelas === c.id ? 'active' : ''} onClick={() => { setF({ ...f, kelas: c.id }); setSel(new Set()) }}>
              {c.name} <span>{n}</span>
            </button>
          )
        })}
      </div>

      <DataTable
        selected={sel}
        onSelectedChange={setSel}
        rows={rows}
        search={(s) => `${s.name} ${s.nis ?? ''} ${s.nisn ?? ''}`}
        searchPlaceholder="Cari nama, NIS, NISN…"
        onRowClick={(s) => navigate(`/siswa/${s.profile_id}`)}
        rowKey={(s) => s.profile_id}
        toolbar={<>
          <select className="select select-sm" value={f.dept} onChange={(e) => setF({ ...f, dept: e.target.value, kelas: '' })} aria-label="Program keahlian">
            <option value="">Semua program</option>{m.departments.map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}
          </select>
          <select className="select select-sm" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} aria-label="Status">
            <option value="">Semua status</option>{STUDENT_STATUS.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
          </select>
          <select className="select select-sm" value={f.tahun} onChange={(e) => setF({ ...f, tahun: e.target.value })} aria-label="Tahun masuk">
            <option value="">Semua angkatan</option>{years.map((y) => <option key={y} value={y}>Masuk {y}</option>)}
          </select>
        </>}
        columns={[
          { key: 'name', label: 'Siswa', sort: (s) => s.name, render: (s) => (
            <div className="cell-user"><Avatar name={s.name} size="sm" /><div>{s.name}<small>NIS {s.nis ?? '–'} · NISN {s.nisn ?? '–'}</small></div></div>
          ) },
          { key: 'dept', label: 'Program', sort: (s) => s.dept?.code, render: (s) => (s.dept ? <DeptTag code={s.dept.code} /> : '–') },
          { key: 'kelas', label: 'Kelas', sort: (s) => s.cls?.name, render: (s) => s.cls?.name ?? <span className="muted small">Belum ada kelas</span> },
          { key: 'tahun', label: 'Masuk', className: 'num', sort: (s) => s.entry_year, render: (s) => s.entry_year ?? '–' },
          { key: 'status', label: 'Status', render: (s) => <StatusBadge status={s.status} /> },
          { key: 'act', label: '', render: (s) => (
            <div className="row" style={{ gap: 4, justifyContent: 'flex-end' }} onClick={(e) => e.stopPropagation()}>
              <button className="btn btn-ghost btn-icon" title="Ubah data" onClick={() => setEdit(s)}><Pencil size={14} /></button>
              <button className="btn btn-ghost btn-icon" title="Pindah kelas" onClick={() => setPindah(s)}><ArrowRightLeft size={14} /></button>
            </div>
          ) },
        ]}
      />

      <AccountModal open={add} onClose={() => setAdd(false)} defaultRole="siswa" lockRole
        onCreated={(a) => { toast(`Akun siswa dibuat — login dengan NIS ${a.student?.nis}`); reload() }} />

      <FormModal open={!!edit} title={`Ubah data siswa — ${edit?.name ?? ''}`} onClose={() => setEdit(null)} onSubmit={simpan} size="lg">
        {edit && (
          <div className="form-grid">
            <Field label="Nama lengkap" full><input className="input" name="full_name" defaultValue={edit.name} required /></Field>
            <Field label="NIS"><input className="input" name="nis" defaultValue={edit.nis ?? ''} /></Field>
            <Field label="NISN"><input className="input" name="nisn" defaultValue={edit.nisn ?? ''} /></Field>
            <Field label="Program keahlian">
              <select className="select" name="department_id" defaultValue={edit.department_id ?? ''}>
                <option value="">–</option>{m.departments.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.name}</option>)}
              </select>
            </Field>
            <Field label="Tahun masuk"><input className="input" name="entry_year" type="number" defaultValue={edit.entry_year ?? ''} /></Field>
            <Field label="Status">
              <select className="select" name="status" defaultValue={edit.status}>{STUDENT_STATUS.map((s) => <option key={s} value={s}>{s}</option>)}</select>
            </Field>
            <Field label="Jenis kelamin">
              <select className="select" name="gender" defaultValue={edit.gender ?? ''}><option value="">–</option>{Object.entries(GENDER).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </Field>
            <Field label="Tempat lahir"><input className="input" name="birth_place" defaultValue={edit.birth_place ?? ''} /></Field>
            <Field label="Tanggal lahir"><input className="input" name="birth_date" type="date" defaultValue={edit.birth_date ?? ''} /></Field>
            <p className="small muted full">Untuk mengubah kelas gunakan tombol <b>Pindah kelas</b> agar riwayat keanggotaan tercatat.</p>
          </div>
        )}
      </FormModal>

      <FormModal open={!!pindah} title={`Pindah kelas — ${pindah?.name ?? ''}`} onClose={() => setPindah(null)} onSubmit={doPindah} submitLabel="Pindahkan">
        {pindah && (
          <>
            <p className="small">Kelas saat ini: <b>{pindah.cls?.name ?? 'Belum ada'}</b></p>
            <Field label="Kelas tujuan">
              <select className="select" name="class_id" required defaultValue="">
                <option value="" disabled>Pilih kelas…</option>
                {kelasAktif.filter((c) => c.id !== pindah.current_class_id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                {pindah.current_class_id && <option value="__keluar">— Keluarkan dari kelas —</option>}
              </select>
            </Field>
            <Field label="Catatan"><input className="input" name="note" placeholder="Misal: pindah rombel atas permintaan orang tua" /></Field>
            <p className="small muted">Nilai di kelas lama tidak dihapus dan tetap tampil di riwayat siswa.</p>
          </>
        )}
      </FormModal>

      <Modal open={!!imp} title="Impor data siswa" onClose={() => !imp?.busy && setImp(null)} size="xl"
        footer={imp?.results ? (
          <>
            <button className="btn btn-ghost" onClick={() => exportExcel('akun-siswa-hasil-impor', [{ name: 'Akun', columns: ['Nama', 'NIS (login)', 'Password awal', 'Status'], rows: imp.results.map((r) => [r.nama, r.login, r.ok ? r.password : '', r.ok ? 'Berhasil' : r.error]) }])}>
              <Download size={15} /> Unduh daftar akun
            </button>
            <button className="btn btn-primary" onClick={() => setImp(null)}>Selesai</button>
          </>
        ) : imp?.raw ? (
          <>
            <button className="btn btn-ghost" disabled={imp.busy} onClick={() => setImp({ pilih: true })}>Ganti file</button>
            <button className="btn btn-primary" disabled={imp.busy || !siap.length} onClick={doImport}>
              {imp.busy ? 'Mengimpor…' : `Impor ${siap.length} siswa`}
            </button>
          </>
        ) : null}>
        {imp && !imp.results && (
          <div className="form-grid" style={{ marginBottom: 14 }}>
            <Field label="Kelas untuk siswa tanpa kolom kelas">
              <select className="select" value={opt.kelas} onChange={(e) => setOpt({ ...opt, kelas: e.target.value })}>
                <option value="">— Ikuti kolom kelas di file —</option>
                {kelasAktif.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Password awal (sama untuk semua)">
              <input className="input" type="text" autoComplete="off" value={opt.password} onChange={(e) => setOpt({ ...opt, password: e.target.value })}
                placeholder="Kosongkan = dibuat acak per siswa" />
            </Field>
          </div>
        )}
        {imp?.pilih && (
          <div className="impor-pilih">
            <p className="small muted">Unggah daftar siswa berisi <b>nama</b>, <b>NIS</b>, dan <b>kelas</b>. NIS dipakai untuk login.</p>
            <div className="row wrap" style={{ gap: 10 }}>
              <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
                <FileSpreadsheet size={16} /> Pilih file Excel / CSV / PDF
                <input type="file" accept=".xlsx,.xls,.csv,.pdf" hidden onChange={onFile} />
              </label>
              <button className="btn btn-ghost" onClick={templat}><Download size={15} /> Unduh template Excel</button>
            </div>
            <ul className="small muted" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
              <li><b>Excel/CSV:</b> judul kolom boleh "Nama"/"Nama Siswa", "NIS"/"No Induk", "Kelas"/"Rombel". Kolom lain diabaikan.</li>
              <li><FileText size={12} style={{ verticalAlign: -1 }} /> <b>PDF:</b> daftar siswa berbentuk tabel (bukan hasil scan). Kelas dibaca dari tiap baris atau dari judul "Kelas: XII RPL 1".</li>
              <li>Jika file tidak punya kolom kelas, pilih kelasnya di atas.</li>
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
                <thead><tr><th>No</th><th>Nama</th><th>NIS (login)</th><th>Kelas</th><th>Keterangan</th></tr></thead>
                <tbody>
                  {impRows.map((r) => (
                    <tr key={r.line}>
                      <td>{r.line}</td><td>{r.account.full_name}</td><td>{r.account.student.nis}</td><td>{r.kelas || <span className="muted small">–</span>}</td>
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
            <p style={{ marginBottom: 10 }}><b>{imp.results.filter((r) => r.ok).length}</b> akun berhasil dibuat, <b>{imp.results.filter((r) => !r.ok).length}</b> gagal. Unduh daftar akun untuk dibagikan ke siswa secara langsung.</p>
            <div className="table-wrap" style={{ maxHeight: 380, overflow: 'auto' }}>
              <table className="table">
                <thead><tr><th>NIS</th><th>Status</th></tr></thead>
                <tbody>{imp.results.map((r) => <tr key={r.login}><td>{r.login}</td><td>{r.ok ? <span className="badge lv-mahir">Berhasil</span> : <span className="badge lv-perlu_bimbingan">{r.error}</span>}</td></tr>)}</tbody>
              </table>
            </div>
          </>
        )}
      </Modal>

      <Modal open={!!hapus} title={`Hapus ${sel.size} siswa?`} onClose={() => !hapus?.busy && setHapus(null)}
        footer={<>
          <button className="btn btn-ghost" disabled={hapus?.busy} onClick={() => setHapus(null)}>Batal</button>
          <button className="btn btn-danger" disabled={hapus?.busy} onClick={doHapus}>
            <Trash2 size={15} /> {hapus?.busy ? `Menghapus ${hapus.done}/${hapus.total}…` : 'Hapus permanen'}
          </button>
        </>}>
        <p>Akun <b>{sel.size} siswa</b> terpilih akan dihapus <b>permanen</b> beserta seluruh nilai, kompetensi, portofolio, dan catatannya. Tindakan ini <b>tidak bisa dibatalkan</b>.</p>
        <p className="small muted" style={{ marginTop: 8 }}>
          {data.filter((s) => sel.has(s.profile_id)).slice(0, 6).map((s) => s.profile?.full_name).join(', ')}{sel.size > 6 ? `, dan ${sel.size - 6} lainnya` : ''}
        </p>
        <p className="small muted" style={{ marginTop: 8 }}>Siswa yang pindah atau lulus sebaiknya cukup diubah statusnya agar riwayat nilainya tetap ada.</p>
      </Modal>
    </div>
  )
}
