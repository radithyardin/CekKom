export const JURUSAN = {
  AKL: 'Akuntansi dan Keuangan Lembaga',
  MP: 'Manajemen Perkantoran',
  BR: 'Bisnis Ritel',
  DKV: 'Desain Komunikasi Visual',
  RPL: 'Rekayasa Perangkat Lunak',
}
export const JURUSAN_KODE = Object.keys(JURUSAN)
export const TINGKAT = ['X', 'XI', 'XII']
export const KATEGORI = ['Logika', 'Praktik', 'Analisis', 'Kolaborasi', 'Komunikasi']

export const LEVELS = {
  mahir: { label: 'Mahir', color: '#14a39a', min: 90 },
  cakap: { label: 'Cakap', color: '#5b8def', min: 75 },
  cukup: { label: 'Cukup', color: '#f5a524', min: 60 },
  perlu_bimbingan: { label: 'Perlu Bimbingan', color: '#f27a85', min: 0 },
}
export const LEVEL_KEYS = ['mahir', 'cakap', 'cukup', 'perlu_bimbingan']

export const levelOf = (s) =>
  s == null ? null : s >= 90 ? 'mahir' : s >= 75 ? 'cakap' : s >= 60 ? 'cukup' : 'perlu_bimbingan'

export const ROLE_LABEL = { admin: 'Admin', guru: 'Guru', murid: 'Murid' }

export const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null)
export const round1 = (n) => (n == null ? null : Math.round(n * 10) / 10)
export const fmt = (n, d = 1) => (n == null || Number.isNaN(n) ? '–' : Number(n).toFixed(d).replace('.', ','))

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const BULAN_PANJANG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']

export function fmtTanggal(iso, long = false) {
  if (!iso) return '–'
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return `${d} ${(long ? BULAN_PANJANG : BULAN)[m - 1]} ${y}`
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
export function hariIni() {
  return new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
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

/** Rata-rata bulanan dari daftar riwayat {tanggal, skor_numerik}. */
export function trenBulanan(rows) {
  const map = new Map()
  for (const r of rows) {
    const k = r.tanggal.slice(0, 7)
    const e = map.get(k) || { sum: 0, n: 0 }
    e.sum += r.skor_numerik
    e.n++
    map.set(k, e)
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, e]) => ({ bulan: bulanLabel(k), rata: round1(e.sum / e.n) }))
}

export function hitungLevel(scores) {
  const c = { mahir: 0, cakap: 0, cukup: 0, perlu_bimbingan: 0 }
  for (const s of scores) c[levelOf(s)]++
  return c
}

export function downloadCSV(filename, rows) {
  const esc = (v) => {
    const s = v == null ? '' : String(v)
    return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = '﻿' + rows.map((r) => r.map(esc).join(';')).join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  URL.revokeObjectURL(a.href)
}

export const sortKelas = (a, b) =>
  TINGKAT.indexOf(a.tingkat) - TINGKAT.indexOf(b.tingkat) || a.nama_kelas.localeCompare(b.nama_kelas, 'id', { numeric: true })
