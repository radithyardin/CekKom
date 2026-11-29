import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  console.error('VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY belum diatur.')
}

export const supabase = createClient(url, key)

/** Ambil semua baris (melewati batas 1000 baris PostgREST) dengan paginasi. */
export async function fetchAll(build, pageSize = 1000) {
  const out = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await build().range(from, from + pageSize - 1)
    if (error) throw error
    out.push(...data)
    if (data.length < pageSize) break
  }
  return out
}

/** Panggil Edge Function kelola-akun (khusus admin). */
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
