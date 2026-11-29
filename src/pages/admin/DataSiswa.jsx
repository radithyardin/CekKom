import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Pencil, Upload, ArrowRightLeft, Download } from 'lucide-react'
import { supabase, fetchAll, kelolaAkun, rpc } from '../../lib/supabase'
import { useMaster } from '../../context/MasterContext'
import AccountModal from '../../components/AccountModal'
import { Avatar, DataTable, DeptTag, ErrorBox, ExportButtons, Field, FormModal, Loading, Modal, StatusBadge, useAsync, useToast } from '../../components/ui'
import { GENDER, STUDENT_STATUS, randomPassword } from '../../lib/utils'
import { exportExcel, exportPDF, readSheet, downloadTemplate } from '../../lib/exporter'

const IMPORT_COLS = ['nama', 'email', 'password', 'nis', 'nisn', 'kelas', 'tahun_masuk', 'jenis_kelamin']

export default function DataSiswa() {
  const navigate = useNavigate()
  const toast = useToast()
  const { master: m } = useMaster()
  const [f, setF] = useState({ dept: '', kelas: '', status: 'aktif', tahun: '' })
  const [add, setAdd] = useState(false)
  const [edit, setEdit] = useState(null)
  const [pindah, setPindah] = useState(null)
  const [imp, setImp] = useState(null) // {rows, errors} | {results}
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

  const onFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const raw = await readSheet(file)
      const byName = new Map(kelasAktif.map((c) => [c.name.toLowerCase().trim(), c]))
      const parsed = raw.map((r, i) => {
        const g = (k) => String(r[k] ?? '').trim()
        const cls = byName.get(g('kelas').toLowerCase())
        const errs = []
        if (!g('nama')) errs.push('nama kosong')
        if (!/^\S+@\S+\.\S+$/.test(g('email'))) errs.push('email tidak valid')
        if (g('kelas') && !cls) errs.push(`kelas "${g('kelas')}" tidak ada di TA aktif`)
        if (g('password') && g('password').length < 8) errs.push('password < 8 karakter')
        return {
          line: i + 2, errs,
          account: {
            full_name: g('nama'), email: g('email').toLowerCase(), password: g('password') || randomPassword(), role: 'siswa',
            student: { nis: g('nis'), nisn: g('nisn'), class_id: cls?.id ?? null, entry_year: Number(g('tahun_masuk')) || null,
              gender: ['L', 'P'].includes(g('jenis_kelamin').toUpperCase()) ? g('jenis_kelamin').toUpperCase() : null, status: 'aktif' },
          },
          kelas: cls?.name ?? '',
        }
      })
      setImp({ rows: parsed })
    } catch (err) {
      toast(`Gagal membaca file: ${err.message}`, 'error')
    }
  }

  const doImport = async () => {
    const ok = imp.rows.filter((r) => r.errs.length === 0)
    setImp((s) => ({ ...s, busy: true }))
    try {
      const res = await kelolaAkun({ action: 'bulk_create', accounts: ok.map((r) => r.account) })
      const byEmail = new Map(ok.map((r) => [r.account.email, r.account]))
      setImp({ results: res.results.map((r) => ({ ...r, password: byEmail.get(r.email)?.password, nama: byEmail.get(r.email)?.full_name })) })
      reload()
    } catch (err) {
      toast(err.message, 'error')
      setImp((s) => ({ ...s, busy: false }))
    }
  }

  const exportCols = ['NIS', 'NISN', 'Nama', 'Email', 'Program', 'Kelas', 'Tahun masuk', 'L/P', 'Status']
  const exportRows = () => rows.map((s) => [s.nis ?? '', s.nisn ?? '', s.name, s.profile?.email ?? '', s.dept?.code ?? '', s.cls?.name ?? '', s.entry_year ?? '', s.gender ?? '', s.status])

  return (
    <div className="card">
      <div className="card-head" style={{ flexWrap: 'wrap' }}>
        <div><div className="card-title">Data siswa</div><div className="card-sub">{rows.length} dari {data.length} siswa</div></div>
        <div className="row wrap">
          <ExportButtons
            onExcel={() => exportExcel('data-siswa', [{ name: 'Siswa', columns: exportCols, rows: exportRows() }])}
            onPdf={() => exportPDF('data-siswa', { title: 'Data Siswa', meta: [`Dicetak dari filter aktif · ${rows.length} siswa`], columns: exportCols, rows: exportRows() })} />
          <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer' }}>
            <Upload size={15} /> Impor
            <input type="file" accept=".xlsx,.xls,.csv" hidden onChange={onFile} />
          </label>
          <button className="btn btn-primary" onClick={() => setAdd(true)}><Plus size={16} /> Tambah siswa</button>
        </div>
      </div>

      <DataTable
        rows={rows}
        search={(s) => `${s.name} ${s.nis ?? ''} ${s.nisn ?? ''} ${s.profile?.email ?? ''}`}
        searchPlaceholder="Cari nama, NIS, NISN…"
        onRowClick={(s) => navigate(`/siswa/${s.profile_id}`)}
        rowKey={(s) => s.profile_id}
        toolbar={<>
          <select className="select select-sm" value={f.dept} onChange={(e) => setF({ ...f, dept: e.target.value, kelas: '' })} aria-label="Program keahlian">
            <option value="">Semua program</option>{m.departments.map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}
          </select>
          <select className="select select-sm" value={f.kelas} onChange={(e) => setF({ ...f, kelas: e.target.value })} aria-label="Kelas">
            <option value="">Semua kelas</option>
            {kelasAktif.filter((c) => !f.dept || c.department_id === f.dept).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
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
        onCreated={(a) => { toast(`Akun siswa ${a.email} dibuat`); reload() }} />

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

      <Modal open={!!imp} title="Impor data siswa" onClose={() => setImp(null)} size="xl"
        footer={imp?.rows ? (
          <>
            <button className="btn btn-ghost" onClick={() => downloadTemplate('template-impor-siswa', IMPORT_COLS, ['Nama Siswa', 'nama@sekolah.sch.id', '', '260001', '0012345678', kelasAktif[0]?.name ?? 'X RPL 1', '2026', 'L'])}><Download size={15} /> Template</button>
            <button className="btn btn-primary" disabled={imp.busy || !imp.rows.some((r) => !r.errs.length)} onClick={doImport}>
              {imp.busy ? 'Mengimpor…' : `Impor ${imp.rows.filter((r) => !r.errs.length).length} siswa`}
            </button>
          </>
        ) : (
          <>
            <button className="btn btn-ghost" onClick={() => exportExcel('akun-siswa-hasil-impor', [{ name: 'Akun', columns: ['Nama', 'Email', 'Password awal', 'Status'], rows: imp.results.map((r) => [r.nama, r.email, r.ok ? r.password : '', r.ok ? 'Berhasil' : r.error]) }])}>
              <Download size={15} /> Unduh daftar akun
            </button>
            <button className="btn btn-primary" onClick={() => setImp(null)}>Selesai</button>
          </>
        )}>
        {imp?.rows && (
          <>
            <p className="small muted" style={{ marginBottom: 10 }}>Kolom: {IMPORT_COLS.join(', ')}. Password kosong akan dibuatkan otomatis. Baris bermasalah dilewati.</p>
            <div className="table-wrap" style={{ maxHeight: 380, overflow: 'auto' }}>
              <table className="table">
                <thead><tr><th>Baris</th><th>Nama</th><th>Email</th><th>NIS</th><th>Kelas</th><th>Keterangan</th></tr></thead>
                <tbody>
                  {imp.rows.map((r) => (
                    <tr key={r.line}>
                      <td>{r.line}</td><td>{r.account.full_name}</td><td className="small">{r.account.email}</td><td>{r.account.student.nis}</td><td>{r.kelas}</td>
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
                <thead><tr><th>Email</th><th>Status</th></tr></thead>
                <tbody>{imp.results.map((r) => <tr key={r.email}><td>{r.email}</td><td>{r.ok ? <span className="badge lv-mahir">Berhasil</span> : <span className="badge lv-perlu_bimbingan">{r.error}</span>}</td></tr>)}</tbody>
              </table>
            </div>
          </>
        )}
      </Modal>
    </div>
  )
}
