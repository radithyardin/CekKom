// Membaca daftar siswa (nama, NIS, kelas) dari file Excel/CSV atau PDF.
// Hasil: [{ nama, nis, kelas, nisn, jenis_kelamin, tahun_masuk }]

/** Kolom template impor siswa (nama, nis, kelas wajib; sisanya opsional). */
export const TEMPLATE_COLS = ['nama', 'nis', 'kelas', 'jenis_kelamin', 'nisn', 'tahun_masuk']

/** Normalisasi nama kelas agar "XII RPL 1", "xii-rpl-1", "XII RPL1" dianggap sama. */
export const kunciKelas = (s = '') => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '')

// Header Excel sekolah sering beda-beda: "Nama Siswa", "No Induk", "Rombel", dst.
const ALIAS = {
  nama: ['nama', 'namasiswa', 'namalengkap', 'namapesertadidik', 'name'],
  nis: ['nis', 'noinduk', 'nomorinduk', 'nipd', 'nomorinduksiswa', 'noinduksiswa'],
  kelas: ['kelas', 'rombel', 'rombonganbelajar', 'class'],
  nisn: ['nisn'],
  jenis_kelamin: ['jeniskelamin', 'jk', 'lp', 'gender', 'kelamin'],
  tahun_masuk: ['tahunmasuk', 'angkatan', 'tahun'],
}
const normHeader = (h) => String(h).toLowerCase().replace(/[^a-z0-9]/g, '')
const fieldOf = (h) => Object.keys(ALIAS).find((f) => ALIAS[f].includes(normHeader(h)))

function dariBaris(obj) {
  const out = {}
  for (const [k, v] of Object.entries(obj)) {
    const f = fieldOf(k)
    if (f && !out[f]) out[f] = String(v ?? '').trim()
  }
  return out
}

/** Excel/CSV: cari baris header otomatis (tidak harus di baris pertama). */
export async function bacaExcel(file) {
  const XLSX = await import('xlsx')
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
  const ws = wb.Sheets[wb.SheetNames[0]]
  const grid = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false })
  const hi = grid.findIndex((r) => {
    const f = r.map(fieldOf)
    return f.includes('nama') && f.includes('nis')
  })
  if (hi < 0) throw new Error('Kolom "nama" dan "nis" tidak ditemukan. Gunakan template impor.')
  const header = grid[hi]
  return grid.slice(hi + 1)
    .map((r) => dariBaris(Object.fromEntries(header.map((h, i) => [h, r[i]]))))
    .filter((r) => r.nama || r.nis)
}

// Kelas SMK: X/XI/XII + kode jurusan + nomor rombel, misal "XII RPL 1"
const RE_KELAS = /\b(XII|XI|X|10|11|12)[\s.-]*([A-Z]{2,5})[\s.-]*(\d{1,2})?\b/
const RE_NIS = /\b\d{4,12}\b/g

/** PDF: susun teks per baris, lalu ambil NIS, nama, dan kelas tiap baris. */
export async function bacaPdf(file) {
  const pdfjs = await import('pdfjs-dist')
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = worker
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise

  const lines = []
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p)
    const { items } = await page.getTextContent()
    const rows = new Map()
    for (const it of items) {
      if (!it.str?.trim()) continue
      const y = Math.round(it.transform[5] / 3) * 3 // toleransi kecil untuk teks satu baris
      if (!rows.has(y)) rows.set(y, [])
      rows.get(y).push({ x: it.transform[4], s: it.str.trim() })
    }
    ;[...rows.entries()].sort((a, b) => b[0] - a[0])
      .forEach(([, cells]) => lines.push(cells.sort((a, b) => a.x - b.x).map((c) => c.s)))
  }
  if (!lines.length) throw new Error('PDF tidak berisi teks (mungkin hasil scan). Gunakan file Excel.')
  const out = parseBarisPdf(lines)
  if (!out.length) throw new Error('Tidak menemukan baris siswa (nama + NIS) di PDF ini.')
  return out
}

/** Ubah baris teks PDF (array sel per baris) menjadi data siswa. */
export function parseBarisPdf(lines) {
  const out = []
  let kelasJudul = '' // misal baris "Kelas : XII RPL 1" di atas tabel
  for (const cells of lines) {
    const text = cells.join(' ').replace(/\s+/g, ' ')
    const upper = text.toUpperCase()
    const nisList = text.match(RE_NIS) ?? []
    const mk = upper.match(RE_KELAS)

    if (!nisList.length) {
      if (/KELAS|ROMBEL/.test(upper) && mk) kelasJudul = mk[0]
      continue
    }
    if (/\bNAMA\b/.test(upper) && /\bNIS\b/.test(upper)) continue // baris header tabel

    // NISN = 10 digit; NIS = token angka lain (biasanya lebih pendek)
    const nisn = nisList.find((n) => n.length === 10) ?? ''
    const nis = nisList.find((n) => n !== nisn && !/^(19|20)\d{2}$/.test(n)) ?? (nisn && nisList.length === 1 ? '' : nisList[0])
    if (!nis) continue

    let jk = ''
    const nama = cells
      .filter((c) => {
        const u = c.toUpperCase()
        if (/^[LP]$/.test(u)) { jk = u; return false }
        if (/^\d+[.)]?$/.test(c)) return false // nomor urut / NIS / NISN
        if (mk && u.includes(mk[0])) return false
        return /[A-Za-z]/.test(c)
      })
      .join(' ')
      .replace(RE_NIS, '')
      .replace(/\s+/g, ' ')
      .trim()
    if (!nama) continue
    out.push({ nama, nis, nisn, kelas: mk?.[0] ?? kelasJudul, jenis_kelamin: jk })
  }
  return out
}

export const bacaFileSiswa = (file) => (/\.pdf$/i.test(file.name) ? bacaPdf(file) : bacaExcel(file))
