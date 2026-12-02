import { cloneElement, createContext, isValidElement, useCallback, useContext, useEffect, useId, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, CheckCircle2, AlertCircle, Inbox, Search, ChevronLeft, ChevronRight, ArrowUpDown, FileSpreadsheet, FileText } from 'lucide-react'
import { avatarStyle, initials, scoreTone, fmt, TONE_LABEL, TONE_COLOR } from '../lib/utils'

export function Avatar({ name, size = '' }) {
  return <span className={`avatar ${size}`} style={avatarStyle(name ?? '')} aria-hidden>{initials(name)}</span>
}

export function DeptTag({ code }) {
  return <span className={`jur jur-${code || 'UMUM'}`}>{code || 'UMUM'}</span>
}

export function ToneBadge({ score, kkm = 75, label }) {
  const t = scoreTone(score, kkm)
  if (!t) return <span className="badge lv-none">Belum ada nilai</span>
  return <span className={`badge lv-${t}`}>{label ?? TONE_LABEL[t]}</span>
}

export function StatusBadge({ status }) {
  const map = {
    draft: ['lv-cukup', 'Draft'], published: ['lv-mahir', 'Dipublikasikan'],
    diajukan: ['lv-cukup', 'Diajukan'], disetujui: ['lv-mahir', 'Disetujui'], ditolak: ['lv-perlu_bimbingan', 'Ditolak'],
    tercapai: ['lv-mahir', 'Tercapai'], belum: ['lv-perlu_bimbingan', 'Belum tercapai'],
    aktif: ['lv-mahir', 'Aktif'], nonaktif: ['lv-none', 'Nonaktif'], lulus: ['lv-cakap', 'Lulus'],
    pindah: ['lv-cukup', 'Pindah'], keluar: ['lv-perlu_bimbingan', 'Keluar'], cuti: ['lv-cukup', 'Cuti'],
    missing: ['lv-perlu_bimbingan', 'Belum diinput'], belum_dinilai: ['lv-none', 'Belum dinilai'],
  }
  const [cls, label] = map[status] ?? ['lv-none', status]
  return <span className={`badge ${cls}`}>{label}</span>
}

export function ScoreBar({ value, kkm = 75, max = 100 }) {
  const p = value == null ? 0 : Math.max(0, Math.min(100, (value / max) * 100))
  const t = scoreTone(max === 100 ? value : p, kkm)
  return (
    <div className="score-cell">
      <div className="bar"><span style={{ width: `${p}%`, background: t ? TONE_COLOR[t] : undefined }} /></div>
      <b>{value == null ? '–' : fmt(value, Number.isInteger(Number(value)) ? 0 : 1)}</b>
    </div>
  )
}

export function Progress({ value, color }) {
  return <div className="bar"><span style={{ width: `${Math.max(0, Math.min(100, value ?? 0))}%`, background: color }} /></div>
}

export function StatCard({ icon: Icon, tone = 'teal', label, value, unit, hint, onClick }) {
  return (
    <div className={`card stat ${onClick ? 'clickable-card' : ''}`} onClick={onClick}>
      <div className="stat-top">
        <span className={`chip-icon chip-${tone}`}><Icon size={18} strokeWidth={2.2} /></span>
        <span className="stat-label">{label}</span>
      </div>
      <div className="stat-value">{value}{unit && <small>{unit}</small>}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  )
}

export function CtaCard({ kicker, title, action, onAction }) {
  return (
    <div className="cta">
      <svg className="cta-art" viewBox="0 0 190 170" aria-hidden>
        <defs>
          <radialGradient id="ctaBall" cx="35%" cy="30%"><stop offset="0" stopColor="#e9ff8a" /><stop offset="1" stopColor="#7ccf2b" /></radialGradient>
          <linearGradient id="ctaBase" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3b5bff" /><stop offset="1" stopColor="#1c2fa8" /></linearGradient>
          <linearGradient id="ctaCube" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#cfe7e6" /></linearGradient>
        </defs>
        <ellipse cx="120" cy="150" rx="62" ry="16" fill="url(#ctaBase)" />
        <rect x="58" y="134" width="124" height="18" rx="8" fill="url(#ctaBase)" />
        <circle cx="132" cy="38" r="20" fill="url(#ctaBall)" />
        <rect x="60" y="70" width="34" height="34" rx="8" fill="url(#ctaCube)" transform="rotate(-18 77 87)" />
        <rect x="112" y="96" width="44" height="30" rx="9" fill="#fff" opacity="0.95" transform="rotate(12 134 111)" />
        <path d="M150 70a14 14 0 1 1 28 0a14 14 0 1 1 -28 0" fill="none" stroke="#c78bff" strokeWidth="5" />
        <circle cx="100" cy="128" r="6" fill="#ff6fb1" />
        <circle cx="168" cy="118" r="5" fill="#7ce0ff" />
      </svg>
      <span className="cta-kicker">{kicker}</span>
      <h3>{title}</h3>
      {action && <button className="btn btn-light btn-sm" onClick={onAction}>{action}</button>}
    </div>
  )
}

export function Loading({ label = 'Memuat data…' }) {
  return (
    <div className="page-loading">
      <div className="row" style={{ flexDirection: 'column', gap: 12 }}>
        <div className="spinner" />
        <span className="muted small">{label}</span>
      </div>
    </div>
  )
}

export function Empty({ title = 'Belum ada data', children }) {
  return (
    <div className="empty">
      <Inbox size={30} strokeWidth={1.6} />
      <strong style={{ color: 'var(--ink-2)', fontWeight: 500 }}>{title}</strong>
      {children && <span className="small">{children}</span>}
    </div>
  )
}

export function ErrorBox({ error, onRetry }) {
  if (!error) return null
  const msg = typeof error === 'string' ? error : error.message
  return (
    <div className="alert alert-error row" style={{ justifyContent: 'space-between' }}>
      <span><AlertCircle size={15} style={{ verticalAlign: -3, marginRight: 6 }} />{msg}</span>
      {onRetry && <button className="btn btn-ghost btn-sm" onClick={onRetry}>Coba lagi</button>}
    </div>
  )
}

export function Modal({ title, open, onClose, children, footer, size }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose?.()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  // Portal ke body: elemen ber-backdrop-filter membuat position:fixed relatif terhadap kartu.
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${size ?? ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Tutup"><X size={18} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

/** Modal berbasis form: onSubmit menerima objek nilai form (FormData). */
export function FormModal({ title, open, onClose, onSubmit, submitLabel = 'Simpan', children, size, danger }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const handle = async (e) => {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const values = {}
    for (const [k, v] of fd.entries()) {
      if (k in values) values[k] = [].concat(values[k], v)
      else values[k] = v
    }
    setBusy(true)
    setError(null)
    try {
      await onSubmit(values, fd)
      onClose()
    } catch (err) {
      setError(err.message || String(err))
    } finally {
      setBusy(false)
    }
  }
  if (!open) return null
  return (
    <Modal title={title} open={open} onClose={onClose} size={size}>
      <form onSubmit={handle} className="stack" style={{ gap: 16 }}>
        {children}
        <ErrorBox error={error} />
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Batal</button>
          <button type="submit" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={busy}>
            {busy ? 'Memproses…' : submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function ConfirmModal({ open, title = 'Konfirmasi', message, confirmLabel = 'Hapus', onConfirm, onClose, danger = true }) {
  return (
    <FormModal open={open} title={title} onClose={onClose} onSubmit={onConfirm} submitLabel={confirmLabel} danger={danger}>
      <p>{message}</p>
    </FormModal>
  )
}

export function Field({ label, children, full, hint }) {
  const autoId = useId()
  // Hubungkan label ke kontrol tunggal (input/select/textarea) agar dapat diakses pembaca layar
  const single = isValidElement(children) && ['input', 'select', 'textarea'].includes(children.type)
  const id = single ? children.props.id ?? autoId : undefined
  return (
    <div className={`field ${full ? 'full' : ''}`}>
      {label && <label htmlFor={id}>{label}</label>}
      {single ? cloneElement(children, { id }) : children}
      {hint && <span className="small muted">{hint}</span>}
    </div>
  )
}

export function Tabs({ value, onChange, items }) {
  return (
    <div className="tabs" role="tablist">
      {items.map(([k, label]) => (
        <button key={k} type="button" role="tab" aria-selected={value === k} className={value === k ? 'active' : ''} onClick={() => onChange(k)}>{label}</button>
      ))}
    </div>
  )
}

export function CheckGroup({ name, options, defaultValues = [] }) {
  return (
    <div className="check-group">
      {options.map(([v, label]) => (
        <label key={v} className="check">
          <input type="checkbox" name={name} value={v} defaultChecked={defaultValues.includes(v)} /> {label}
        </label>
      ))}
    </div>
  )
}

export function ExportButtons({ onExcel, onPdf }) {
  const [busy, setBusy] = useState(null)
  const run = async (k, fn) => {
    setBusy(k)
    try { await fn() } finally { setBusy(null) }
  }
  return (
    <div className="row" style={{ gap: 6 }}>
      {onExcel && <button className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => run('x', onExcel)}><FileSpreadsheet size={15} /> {busy === 'x' ? '…' : 'Excel'}</button>}
      {onPdf && <button className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => run('p', onPdf)}><FileText size={15} /> {busy === 'p' ? '…' : 'PDF'}</button>}
    </div>
  )
}

/**
 * Tabel dengan pencarian, sortir, dan pagination.
 * columns: [{key, label, render(row), sort(row) -> value, className, width}]
 */
export function DataTable({ rows, columns: cols, search, searchPlaceholder = 'Cari…', toolbar, pageSize = 15, onRowClick, empty, rowKey = (r) => r.id, initialSort, selected, onSelectedChange }) {
  const [term, setTerm] = useState('')
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState(initialSort ?? null) // {key, dir}

  const filtered = useMemo(() => {
    let out = rows
    const t = term.trim().toLowerCase()
    if (t && search) out = out.filter((r) => search(r).toLowerCase().includes(t))
    if (sort) {
      const col = cols.find((c) => c.key === sort.key)
      if (col?.sort) {
        out = [...out].sort((a, b) => {
          const x = col.sort(a)
          const y = col.sort(b)
          const c = x == null ? 1 : y == null ? -1 : typeof x === 'string' ? x.localeCompare(y, 'id', { numeric: true }) : x - y
          return sort.dir === 'asc' ? c : -c
        })
      }
    }
    return out
  }, [rows, term, search, sort, cols])

  // Pilih banyak baris (opsional): `selected` = Set kunci baris, `onSelectedChange` = setter
  const allKeys = filtered.map(rowKey)
  const allOn = selected && allKeys.length > 0 && allKeys.every((k) => selected.has(k))
  const toggleAll = () => {
    const next = new Set(selected)
    allKeys.forEach((k) => (allOn ? next.delete(k) : next.add(k)))
    onSelectedChange(next)
  }
  const toggleOne = (k) => {
    const next = new Set(selected)
    next.has(k) ? next.delete(k) : next.add(k)
    onSelectedChange(next)
  }
  const columns = selected ? [{
    key: '__sel', width: 36,
    label: <input type="checkbox" checked={allOn} onChange={toggleAll} onClick={(e) => e.stopPropagation()} aria-label="Pilih semua baris" />,
    render: (r) => <input type="checkbox" checked={selected.has(rowKey(r))} onChange={() => toggleOne(rowKey(r))} onClick={(e) => e.stopPropagation()} aria-label="Pilih baris" />,
  }, ...cols] : cols

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const cur = Math.min(page, pages)
  const view = filtered.slice((cur - 1) * pageSize, cur * pageSize)
  const toggleSort = (c) => {
    if (!c.sort) return
    setSort((s) => (s?.key === c.key ? { key: c.key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: c.key, dir: 'asc' }))
  }

  return (
    <div>
      {(search || toolbar) && (
        <div className="toolbar" style={{ marginBottom: 14 }}>
          {search && (
            <div className="search">
              <Search size={16} />
              <input className="input input-sm" placeholder={searchPlaceholder} value={term} onChange={(e) => { setTerm(e.target.value); setPage(1) }} aria-label={searchPlaceholder} />
            </div>
          )}
          {toolbar}
        </div>
      )}
      {filtered.length === 0 ? (empty ?? <Empty title={term ? 'Tidak ada data yang cocok' : 'Belum ada data'} />) : (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  {columns.map((c) => (
                    <th key={c.key} className={`${c.className ?? ''} ${c.sort ? 'sortable' : ''}`} style={{ width: c.width }} onClick={() => toggleSort(c)}>
                      {c.label}{c.sort && <ArrowUpDown size={11} style={{ marginLeft: 4, opacity: sort?.key === c.key ? 1 : 0.35 }} />}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {view.map((r) => (
                  <tr key={rowKey(r)} className={`${onRowClick ? 'clickable' : ''} ${selected?.has(rowKey(r)) ? 'selected' : ''}`} onClick={onRowClick ? () => onRowClick(r) : undefined}>
                    {columns.map((c) => <td key={c.key} className={c.className}>{c.render ? c.render(r) : r[c.key]}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pager">
            <span className="small muted">{(cur - 1) * pageSize + 1}–{Math.min(cur * pageSize, filtered.length)} dari {filtered.length}</span>
            <div className="row" style={{ gap: 4 }}>
              <button className="btn btn-ghost btn-icon" disabled={cur <= 1} onClick={() => setPage(cur - 1)} aria-label="Halaman sebelumnya"><ChevronLeft size={15} /></button>
              <span className="small">{cur} / {pages}</span>
              <button className="btn btn-ghost btn-icon" disabled={cur >= pages} onClick={() => setPage(cur + 1)} aria-label="Halaman berikutnya"><ChevronRight size={15} /></button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export function ChartTooltip({ active, payload, label, suffix = '' }) {
  if (!active || !payload?.length) return null
  return (
    <div className="tt">
      <b>{label ?? payload[0].payload?.nama}</b>
      {payload.map((p) => (
        <div key={p.dataKey} style={{ color: p.color || p.fill }}>
          {p.name}: <strong>{typeof p.value === 'number' ? fmt(p.value) : p.value}{suffix}</strong>
        </div>
      ))}
    </div>
  )
}

/* ---------- Toast ---------- */
const ToastCtx = createContext(() => {})
export function ToastProvider({ children }) {
  const [items, setItems] = useState([])
  const push = useCallback((msg, type = 'ok') => {
    const id = Math.random()
    setItems((l) => [...l, { id, msg, type }])
    setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), 3500)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toast-area" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            {t.type === 'error' ? <AlertCircle size={18} color="#e05563" /> : <CheckCircle2 size={18} color="#1a8f8c" />}
            {t.msg}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}
// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastCtx)

/** Hook muat data async dengan state loading/error/reload. */
// eslint-disable-next-line react-refresh/only-export-components
export function useAsync(fn, deps) {
  const [state, setState] = useState({ data: null, loading: true, error: null })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let alive = true
    setState((s) => ({ ...s, loading: true, error: null }))
    fn().then(
      (data) => alive && setState({ data, loading: false, error: null }),
      (error) => alive && setState({ data: null, loading: false, error }),
    )
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])
  return { ...state, reload: () => setTick((t) => t + 1) }
}
