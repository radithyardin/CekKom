export const ROLE_LABEL = { admin: 'Admin', guru: 'Guru', siswa: 'Siswa' }
export const TERM_LABEL = { ganjil: 'Ganjil', genap: 'Genap' }
export const GRADES = ['X', 'XI', 'XII']
export const STUDENT_STATUS = ['aktif', 'lulus', 'pindah', 'keluar', 'cuti']
export const GENDER = { L: 'Laki-laki', P: 'Perempuan' }
export const NOTE_TYPE = { evaluasi: 'Catatan evaluasi', saran: 'Saran perbaikan', rekomendasi: 'Rekomendasi' }
export const KATEGORI_KOMPETENSI = ['Logika', 'Praktik', 'Analisis', 'Kolaborasi', 'Komunikasi', 'Sikap']

export const avg = (arr) => {
  const v = arr.filter((x) => x != null && !Number.isNaN(x))
  return v.length ? v.reduce((a, b) => a + Number(b), 0) / v.length : null
}
export const sum = (arr) => arr.reduce((a, b) => a + (Number(b) || 0), 0)
export const round1 = (n) => (n == null ? null : Math.round(n * 10) / 10)
export const fmt = (n, d = 1) => (n == null || Number.isNaN(Number(n)) ? '–' : Number(n).toFixed(d).replace('.', ','))
export const pct = (a, b) => (b ? (a / b) * 100 : null)

/** Kategori capaian nilai 0–100 relatif terhadap KKM. */
export function scoreTone(score, kkm = 75) {
  if (score == null) return null
  if (score >= Math.max(kkm + 15, 90)) return 'mahir'
  if (score >= kkm) return 'cakap'
  if (score >= kkm - 15) return 'cukup'
  return 'perlu_bimbingan'
}
export const TONE_LABEL = { mahir: 'Sangat baik', cakap: 'Tuntas', cukup: 'Belum tuntas', perlu_bimbingan: 'Perlu perhatian' }
export const TONE_COLOR = { mahir: '#14a39a', cakap: '#5b8def', cukup: '#f5a524', perlu_bimbingan: '#f27a85' }

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const BULAN_PANJANG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']

export function fmtTanggal(iso, long = false) {
  if (!iso) return '–'
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return `${d} ${(long ? BULAN_PANJANG : BULAN)[m - 1]} ${y}`
}
export function fmtWaktu(iso) {
  if (!iso) return '–'
  const d = new Date(iso)
  return d.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}
export function relatif(iso) {
  if (!iso) return ''
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'baru saja'
  if (s < 3600) return `${Math.floor(s / 60)} menit lalu`
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} hari lalu`
  return fmtTanggal(iso)
}
export const bulanLabel = (ym) => {
  const [y, m] = ym.split('-').map(Number)
  return `${BULAN[m - 1]} ${String(y).slice(2)}`
}
export function todayISO() {
  const t = new Date()
  t.setMinutes(t.getMinutes() - t.getTimezoneOffset())
  return t.toISOString().slice(0, 10)
}

export const initials = (name = '') =>
  name.replace(/,.*$/, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?'

const AVATAR_GRADIENTS = [
  ['#f6a07d', '#e26b7a'], ['#7fe0d6', '#1a9c97'], ['#b4a7ff', '#7c6cf0'],
  ['#ffd19a', '#f59e3b'], ['#a9c6ff', '#5b8def'], ['#ffb3d9', '#ee5fa7'],
]
export function avatarStyle(seed = '') {
  let h = 0
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0
  const [a, b] = AVATAR_GRADIENTS[h % AVATAR_GRADIENTS.length]
  return { background: `linear-gradient(135deg, ${a}, ${b})` }
}

export const gradeOrder = (g) => GRADES.indexOf(g)
export const sortClasses = (a, b) =>
  gradeOrder(a.grade) - gradeOrder(b.grade) || a.name.localeCompare(b.name, 'id', { numeric: true })
export const byName = (a, b) => (a.full_name ?? a.name ?? '').localeCompare(b.full_name ?? b.name ?? '', 'id')

export function groupBy(arr, keyFn) {
  const m = new Map()
  for (const x of arr) {
    const k = keyFn(x)
    if (!m.has(k)) m.set(k, [])
    m.get(k).push(x)
  }
  return m
}

/** Rata-rata bulanan dari baris {date, score}. */
export function trenBulanan(rows, dateKey = 'date', scoreKey = 'score') {
  const m = new Map()
  for (const r of rows) {
    if (r[scoreKey] == null || !r[dateKey]) continue
    const k = r[dateKey].slice(0, 7)
    const e = m.get(k) || { s: 0, n: 0 }
    e.s += Number(r[scoreKey])
    e.n++
    m.set(k, e)
  }
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, e]) => ({ bulan: bulanLabel(k), rata: round1(e.s / e.n) }))
}

export function randomPassword() {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  const a = new Uint32Array(10)
  crypto.getRandomValues(a)
  return [...a].map((x) => c[x % c.length]).join('')
}

/** Singkatan mapel untuk judul kolom/grafik yang sempit (pengganti kode mapel).
 *  "Bahasa Indonesia" → "BI", "Pemrograman Berorientasi Objek (Java)" → "Java". */
export function singkatMapel(name = '') {
  const inParen = name.match(/\(([^)]+)\)/)?.[1]?.trim()
  if (inParen && inParen.length <= 10) return inParen
  const words = name.replace(/\(.*?\)/g, '').split(/\s+/).filter((w) => w && !['dan', '&', 'di', 'ke'].includes(w.toLowerCase()))
  if (words.length === 1) return words[0].length > 12 ? `${words[0].slice(0, 10)}.` : words[0]
  if (words[0].toLowerCase() === 'bahasa') return `B. ${words.slice(1).join(' ').slice(0, 4)}`
  return words.map((w) => w[0].toUpperCase()).join('')
}

/** Kode internal mapel (wajib unik di database), dibuat otomatis dari nama. */
export function kodeMapelOtomatis(name, usedCodes = []) {
  const base = (singkatMapel(name).replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'MAPEL').slice(0, 12)
  const taken = new Set(usedCodes.map((c) => String(c).toUpperCase()))
  if (!taken.has(base)) return base
  let n = 2
  while (taken.has(`${base}${n}`)) n++
  return `${base}${n}`
}
