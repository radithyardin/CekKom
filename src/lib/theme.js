// Tema terang/gelap. Pilihan disimpan di localStorage; default mengikuti pengaturan perangkat.
import { useEffect, useState } from 'react'

const KEY = 'tema'
export const temaAwal = () => {
  const saved = localStorage.getItem(KEY)
  if (saved === 'light' || saved === 'dark') return saved
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

const listeners = new Set()
export function setTema(t) {
  document.documentElement.dataset.theme = t
  localStorage.setItem(KEY, t)
  listeners.forEach((fn) => fn(t))
}

export function useTema() {
  const [tema, set] = useState(() => document.documentElement.dataset.theme || temaAwal())
  useEffect(() => {
    listeners.add(set)
    return () => listeners.delete(set)
  }, [])
  return [tema, () => setTema(tema === 'dark' ? 'light' : 'dark')]
}
