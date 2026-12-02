import { Moon, Sun } from 'lucide-react'
import { useTema } from '../lib/theme'

/** Tombol ganti tema terang/gelap. */
export default function ThemeToggle({ className = '' }) {
  const [tema, ganti] = useTema()
  const gelap = tema === 'dark'
  return (
    <button type="button" className={`icon-btn theme-toggle ${className}`} onClick={ganti}
      aria-label={gelap ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'} title={gelap ? 'Tema terang' : 'Tema gelap'}>
      {gelap ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  )
}
