import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!url || !key) console.error('VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY belum diatur.')

export const supabase = createClient(url, key)

/** Domain email login internal: siswa = NIS, guru = NIP, admin = username. */
export const LOGIN_DOMAIN = 'akun.sekolah.sch.id'
/** Ubah NIS/NIP/username menjadi email login. Input yang sudah berupa email dipakai apa adanya. */
export const loginEmail = (id) => {
  const v = String(id ?? '').trim().toLowerCase()
  return v.includes('@') ? v : `${v}@${LOGIN_DOMAIN}`
}

/** Jalankan query & lempar error bila gagal. */
export async function q(promise) {
  const { data, error } = await promise
  if (error) throw error
  return data
}

/**
 * Ambil semua baris (melewati batas 1000 baris/permintaan). Halaman diambil paralel per gelombang
 * agar data besar tetap cepat. Builder harus punya urutan stabil (order by id).
 */
export async function fetchAll(build, pageSize = 1000, parallel = 4) {
  // Halaman pertama dulu: sebagian besar data cukup satu halaman, jadi tidak perlu permintaan paralel.
  const first = await build().range(0, pageSize - 1)
  if (first.error) throw first.error
  const out = [...first.data]
  if (first.data.length < pageSize) return out
  for (let page = 1; ; page += parallel) {
    const res = await Promise.all(
      Array.from({ length: parallel }, (_, i) => build().range((page + i) * pageSize, (page + i + 1) * pageSize - 1)),
    )
    for (const { data, error } of res) {
      if (error) throw error
      out.push(...data)
    }
    if (res.some((r) => r.data.length < pageSize)) break
  }
  return out
}

export async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw error
  return data
}

/** Edge Function manajemen akun (khusus admin). */
export async function kelolaAkun(payload) {
  const { data, error } = await supabase.functions.invoke('kelola-akun', { body: payload })
  if (error) {
    let msg = error.message
    try {
      const body = await error.context?.json?.()
      if (body?.error) msg = body.error
    } catch { /* abaikan */ }
    throw new Error(msg)
  }
  if (data?.error) throw new Error(data.error)
  return data
}

const DETAIL_SELECT =
  'id, student_id, score, feedback, updated_at, assessment:assessments!inner(id, kind, title, subject_id, class_id, semester_id, assessment_type_id, competency_id, assessed_on, status, teacher_id, published_at)'

const DETAIL_SELECT_LITE =
  'id, student_id, score, assessment:assessments!inner(kind, subject_id, class_id, semester_id, assessment_type_id, assessed_on, status, teacher_id)'

/** Nilai per siswa beserta header penilaiannya (RLS menentukan apa yang terlihat). f.lite = kolom minimal untuk agregasi. */
export function fetchDetails(f = {}) {
  return fetchAll(() => {
    let b = supabase.from('assessment_details').select(f.lite ? DETAIL_SELECT_LITE : DETAIL_SELECT).order('id')
    if (f.semesterId) b = b.eq('assessment.semester_id', f.semesterId)
    if (f.semesterIds) b = b.in('assessment.semester_id', f.semesterIds)
    if (f.classId) b = b.eq('assessment.class_id', f.classId)
    if (f.subjectId) b = b.eq('assessment.subject_id', f.subjectId)
    if (f.teacherId) b = b.eq('assessment.teacher_id', f.teacherId)
    if (f.kind) b = b.eq('assessment.kind', f.kind)
    if (f.status) b = b.eq('assessment.status', f.status)
    if (f.studentId) b = b.eq('student_id', f.studentId)
    if (f.studentIds) b = b.in('student_id', f.studentIds)
    return b
  })
}

/** Header penilaian + jumlah nilai terisi. */
export function fetchAssessments(f = {}) {
  return fetchAll(() => {
    let b = supabase.from('assessments').select('*, details:assessment_details(count)').order('assessed_on', { ascending: false }).order('id')
    if (f.semesterId) b = b.eq('semester_id', f.semesterId)
    if (f.classId) b = b.eq('class_id', f.classId)
    if (f.subjectId) b = b.eq('subject_id', f.subjectId)
    if (f.teacherId) b = b.eq('teacher_id', f.teacherId)
    if (f.kind) b = b.eq('kind', f.kind)
    if (f.status) b = b.eq('status', f.status)
    return b
  })
}

export async function uploadFile(bucket, path, file) {
  const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: false, contentType: file.type })
  if (error) throw error
  return path
}
export async function openFile(bucket, path) {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 300)
  if (error) throw error
  window.open(data.signedUrl, '_blank', 'noopener')
}
export const safeName = (name) => name.normalize('NFKD').replace(/[^\w.-]+/g, '_').slice(-80)

/** Mode demo (presentasi): masuk sebagai guru/siswa tanpa mengetik password. Admin tidak tersedia. */
async function demoCall(body) {
  const { data, error } = await supabase.functions.invoke('demo-login', { body })
  if (error) {
    let msg = error.message
    try {
      const b = await error.context?.json?.()
      if (b?.error) msg = b.error
    } catch { /* abaikan */ }
    throw new Error(msg)
  }
  if (data?.error) throw new Error(data.error)
  return data
}
export const daftarAkunDemo = () => demoCall({ action: 'list' })
export async function masukDemo(loginId) {
  const { token_hash } = await demoCall({ action: 'login', login_id: loginId })
  const { error } = await supabase.auth.verifyOtp({ token_hash, type: 'magiclink' })
  if (error) throw error
}
