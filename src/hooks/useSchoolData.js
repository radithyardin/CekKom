import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase, fetchAll } from '../lib/supabase'
import { avg, levelOf, sortKelas } from '../lib/utils'

const q = async (p) => {
  const { data, error } = await p
  if (error) throw error
  return data
}

/**
 * Memuat data sekolah untuk guru/admin: kelas, mapel, kompetensi, murid, nilai terkini (+ riwayat opsional).
 */
export function useSchoolData({ riwayat = false } = {}) {
  const [raw, setRaw] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [kelas, mapel, kompetensi, murid, penilaian, riw] = await Promise.all([
        q(supabase.from('kelas').select('*, wali:wali_kelas_id (id, nama_lengkap)')),
        q(supabase.from('mata_pelajaran').select('*, guru:guru_id (id, nama_lengkap)').order('kode_mapel')),
        q(supabase.from('kompetensi').select('*').order('kode_cp')),
        fetchAll(() => supabase.from('profiles').select('id, nama_lengkap, email, nisn_atau_nip, kelas_id').eq('role', 'murid').order('id')),
        fetchAll(() => supabase.from('penilaian_kompetensi')
          .select('id, murid_id, kompetensi_id, guru_id, skor_numerik, level, tanggal, catatan_umpan_balik').order('id')),
        riwayat
          ? fetchAll(() => supabase.from('riwayat_penilaian').select('murid_id, kompetensi_id, skor_numerik, tanggal').order('id'))
          : Promise.resolve([]),
      ])
      setRaw({ kelas: kelas.sort(sortKelas), mapel, kompetensi, murid, penilaian, riwayat: riw })
    } catch (e) {
      setError(e)
    } finally {
      setLoading(false)
    }
  }, [riwayat])

  useEffect(() => { load() }, [load])

  const data = useMemo(() => (raw ? derive(raw) : null), [raw])
  return { data, loading, error, reload: load }
}

function derive(raw) {
  const kelasById = new Map(raw.kelas.map((k) => [k.id, k]))
  const mapelById = new Map(raw.mapel.map((m) => [m.id, m]))
  const kompetensi = raw.kompetensi.map((k) => ({ ...k, mapel: mapelById.get(k.mapel_id) }))
  const kompById = new Map(kompetensi.map((k) => [k.id, k]))
  const murid = raw.murid
    .map((m) => ({ ...m, kelas: kelasById.get(m.kelas_id) ?? null }))
    .sort((a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap, 'id'))
  const muridById = new Map(murid.map((m) => [m.id, m]))
  const penByMurid = new Map()
  for (const p of raw.penilaian) {
    if (!penByMurid.has(p.murid_id)) penByMurid.set(p.murid_id, [])
    penByMurid.get(p.murid_id).push(p)
  }
  return { ...raw, kompetensi, kelasById, mapelById, kompById, murid, muridById, penByMurid }
}

/** Statistik per murid, opsional dibatasi ke sekumpulan kompetensi (Set id). */
export function statMurid(data, muridId, kompIds) {
  const list = (data.penByMurid.get(muridId) ?? []).filter((p) => !kompIds || kompIds.has(p.kompetensi_id))
  const skor = list.map((p) => p.skor_numerik)
  const rata = avg(skor)
  const tuntas = list.filter((p) => p.skor_numerik >= (data.kompById.get(p.kompetensi_id)?.kkm ?? 75)).length
  return { list, rata, tuntas, dinilai: list.length, level: levelOf(rata) }
}

/** Kompetensi yang relevan untuk sebuah kelas (mapel umum + mapel jurusan kelas). */
export const kompetensiUntukKelas = (data, kelas) =>
  data.kompetensi.filter((k) => !k.mapel?.jurusan || k.mapel.jurusan === kelas?.jurusan)

export const mapelUntukKelas = (mapel, kelas) => mapel.filter((m) => !m.jurusan || m.jurusan === kelas?.jurusan)
