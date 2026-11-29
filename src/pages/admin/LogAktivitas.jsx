import { useState } from 'react'
import { supabase, q } from '../../lib/supabase'
import { Avatar, DataTable, ErrorBox, ExportButtons, Loading, useAsync } from '../../components/ui'
import { fmtWaktu } from '../../lib/utils'
import { exportExcel } from '../../lib/exporter'

const ACTION_LABEL = {
  create: 'Tambah', insert: 'Tambah', update: 'Ubah', delete: 'Hapus', publish: 'Publikasi', unpublish: 'Batal publikasi',
  request_correction: 'Ajukan koreksi', approve_correction: 'Setujui koreksi', reject_correction: 'Tolak koreksi',
  move_class: 'Pindah kelas', import: 'Impor', activate: 'Aktifkan akun', deactivate: 'Nonaktifkan akun',
  reset_password: 'Reset password', update_role: 'Ubah role', upload: 'Unggah', feedback: 'Feedback',
}

export default function LogAktivitas() {
  const [action, setAction] = useState('')
  const [days, setDays] = useState('30')
  const { data, loading, error, reload } = useAsync(() => {
    let b = supabase.from('activity_logs').select('*, actor:profiles(full_name, role)').order('created_at', { ascending: false }).limit(1000)
    if (action) b = b.eq('action', action)
    if (days) b = b.gte('created_at', new Date(Date.now() - Number(days) * 86400000).toISOString())
    return q(b)
  }, [action, days])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  return (
    <div className="card">
      <DataTable
        rows={data}
        pageSize={20}
        search={(l) => `${l.description} ${l.actor?.full_name ?? ''}`}
        searchPlaceholder="Cari aktivitas atau pengguna…"
        toolbar={<>
          <select className="select select-sm" value={action} onChange={(e) => setAction(e.target.value)} aria-label="Jenis aktivitas">
            <option value="">Semua aktivitas</option>{Object.entries(ACTION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select className="select select-sm" value={days} onChange={(e) => setDays(e.target.value)} aria-label="Rentang waktu">
            <option value="7">7 hari terakhir</option><option value="30">30 hari terakhir</option><option value="90">90 hari terakhir</option><option value="">Semua waktu</option>
          </select>
          <span className="spacer" />
          <ExportButtons onExcel={() => exportExcel('log-aktivitas', [{ name: 'Log', columns: ['Waktu', 'Pengguna', 'Aktivitas', 'Keterangan'],
            rows: data.map((l) => [fmtWaktu(l.created_at), l.actor?.full_name ?? 'Sistem', ACTION_LABEL[l.action] ?? l.action, l.description]) }])} />
        </>}
        columns={[
          { key: 'w', label: 'Waktu', className: 'small', render: (l) => fmtWaktu(l.created_at) },
          { key: 'u', label: 'Pengguna', render: (l) => <div className="cell-user"><Avatar name={l.actor?.full_name ?? 'Sistem'} size="sm" />{l.actor?.full_name ?? 'Sistem'}</div> },
          { key: 'a', label: 'Aktivitas', render: (l) => <span className="badge no-dot lv-none">{ACTION_LABEL[l.action] ?? l.action}</span> },
          { key: 'd', label: 'Keterangan', className: 'small', render: (l) => l.description },
        ]}
      />
      <p className="small muted" style={{ marginTop: 8 }}>Menampilkan maksimal 1.000 aktivitas terbaru sesuai filter.</p>
    </div>
  )
}
