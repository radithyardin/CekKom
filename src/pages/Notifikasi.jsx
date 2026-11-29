import { useNavigate } from 'react-router-dom'
import { CheckCheck, Trash2 } from 'lucide-react'
import { supabase, fetchAll, rpc } from '../lib/supabase'
import { DataTable, ErrorBox, Loading, useAsync, useToast } from '../components/ui'
import { fmtWaktu } from '../lib/utils'

export default function Notifikasi() {
  const navigate = useNavigate()
  const toast = useToast()
  const { data, loading, error, reload } = useAsync(
    () => fetchAll(() => supabase.from('notifications').select('*').order('created_at', { ascending: false }).order('id')), [])

  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />

  const readAll = async () => { await rpc('mark_notifications_read'); reload() }
  const hapusDibaca = async () => {
    await supabase.from('notifications').delete().eq('is_read', true)
    toast('Notifikasi yang sudah dibaca dihapus')
    reload()
  }
  const open = async (n) => {
    if (!n.is_read) await supabase.from('notifications').update({ is_read: true }).eq('id', n.id)
    if (n.link) navigate(n.link)
    else reload()
  }

  return (
    <div className="card">
      <DataTable
        rows={data}
        search={(n) => `${n.title} ${n.body ?? ''}`}
        searchPlaceholder="Cari notifikasi…"
        toolbar={<>
          <span className="spacer" />
          <button className="btn btn-ghost btn-sm" onClick={readAll}><CheckCheck size={15} /> Tandai semua dibaca</button>
          <button className="btn btn-ghost btn-sm" onClick={hapusDibaca}><Trash2 size={15} /> Hapus yang dibaca</button>
        </>}
        onRowClick={open}
        columns={[
          { key: 'title', label: 'Notifikasi', render: (n) => <div><b style={{ fontWeight: n.is_read ? 500 : 700 }}>{n.title}</b><div className="small muted">{n.body}</div></div> },
          { key: 'status', label: 'Status', render: (n) => (n.is_read ? <span className="small muted">Dibaca</span> : <span className="badge lv-cakap">Baru</span>) },
          { key: 'created_at', label: 'Waktu', className: 'small', render: (n) => fmtWaktu(n.created_at) },
        ]}
      />
    </div>
  )
}
