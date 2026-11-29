import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { X, CheckCircle2, AlertCircle, Inbox } from 'lucide-react'
import { LEVELS, avatarStyle, initials, levelOf, fmt } from '../lib/utils'

export function Avatar({ name, size = '' }) {
  return (
    <span className={`avatar ${size}`} style={avatarStyle(name)} aria-hidden>
      {initials(name)}
    </span>
  )
}

export function LevelBadge({ level, score }) {
  const lv = level ?? levelOf(score)
  if (!lv) return <span className="badge lv-none">Belum dinilai</span>
  return <span className={`badge lv-${lv}`}>{LEVELS[lv].label}</span>
}

export function JurusanTag({ kode }) {
  return <span className={`jur jur-${kode || 'UMUM'}`}>{kode || 'UMUM'}</span>
}

export function ScoreBar({ value, color }) {
  const pct = value == null ? 0 : Math.max(0, Math.min(100, value))
  const lv = levelOf(value)
  return (
    <div className="score-cell">
      <div className="bar">
        <span style={{ width: `${pct}%`, background: color ?? (lv ? LEVELS[lv].color : undefined) }} />
      </div>
      <b>{value == null ? '–' : fmt(value, Number.isInteger(value) ? 0 : 1)}</b>
    </div>
  )
}

export function StatCard({ icon: Icon, tone = 'teal', label, value, unit, hint }) {
  return (
    <div className="card stat">
      <div className="stat-top">
        <span className={`chip-icon chip-${tone}`}><Icon size={18} strokeWidth={2.2} /></span>
        <span className="stat-label">{label}</span>
      </div>
      <div className="stat-value">
        {value}
        {unit && <small>{unit}</small>}
      </div>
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

export function ErrorBox({ error }) {
  if (!error) return null
  return <div className="alert alert-error">{typeof error === 'string' ? error : error.message}</div>
}

export function Modal({ title, open, onClose, children, footer, wide }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose?.()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Tutup"><X size={18} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  )
}

/** Modal berbasis form: onSubmit menerima objek nilai form. */
export function FormModal({ title, open, onClose, onSubmit, submitLabel = 'Simpan', children, wide, danger }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  useEffect(() => { if (open) setError(null) }, [open])
  const handle = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await onSubmit(Object.fromEntries(new FormData(e.currentTarget)))
      onClose()
    } catch (err) {
      setError(err.message || String(err))
    } finally {
      setBusy(false)
    }
  }
  if (!open) return null
  return (
    <Modal title={title} open={open} onClose={onClose} wide={wide}>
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

export function ConfirmModal({ open, title = 'Konfirmasi', message, confirmLabel = 'Hapus', onConfirm, onClose }) {
  return (
    <FormModal open={open} title={title} onClose={onClose} onSubmit={onConfirm} submitLabel={confirmLabel} danger>
      <p>{message}</p>
    </FormModal>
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
    setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), 3200)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toast-area">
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
