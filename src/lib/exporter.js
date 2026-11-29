// Ekspor & impor Excel / PDF / CSV. Pustaka dimuat saat dibutuhkan agar bundle awal tetap kecil.

/** sheets: [{name, columns:[label], rows:[[...]]}] */
export async function exportExcel(filename, sheets) {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  for (const s of sheets) {
    const ws = XLSX.utils.aoa_to_sheet([s.columns, ...s.rows])
    ws['!cols'] = s.columns.map((c, i) => ({
      wch: Math.min(48, Math.max(String(c).length, ...s.rows.map((r) => String(r[i] ?? '').length)) + 2),
    }))
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31))
  }
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`)
}

/** Ekspor tabel ke PDF. meta: baris keterangan di bawah judul. */
export async function exportPDF(filename, { title, meta = [], columns, rows, landscape }) {
  const { jsPDF } = await import('jspdf')
  const { autoTable } = await import('jspdf-autotable')
  const doc = new jsPDF({ orientation: landscape ?? columns.length > 6 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' })
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.text(title, 40, 44)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(90)
  meta.forEach((m, i) => doc.text(m, 40, 62 + i * 12))
  autoTable(doc, {
    startY: 70 + meta.length * 12,
    head: [columns],
    body: rows.map((r) => r.map((c) => (c == null ? '' : String(c)))),
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [21, 122, 124], textColor: 255 },
    alternateRowStyles: { fillColor: [240, 247, 247] },
    margin: { left: 40, right: 40 },
  })
  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setFontSize(8)
    doc.setTextColor(140)
    doc.text(`Dicetak ${new Date().toLocaleString('id-ID')} · Halaman ${i}/${pages}`, 40, doc.internal.pageSize.getHeight() - 20)
  }
  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`)
}

/** Baca file .xlsx/.csv menjadi array objek (baris pertama = header). */
export async function readSheet(file) {
  const XLSX = await import('xlsx')
  const buf = await file.arrayBuffer()
  const wb = XLSX.read(buf, { type: 'array' })
  const ws = wb.Sheets[wb.SheetNames[0]]
  return XLSX.utils.sheet_to_json(ws, { defval: '', raw: false })
}

export async function downloadTemplate(filename, columns, example) {
  await exportExcel(filename, [{ name: 'Template', columns, rows: [example] }])
}
