import { Moon, Sun } from 'lucide-react'
import { useTheme } from './ThemeProvider'

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme()
  const nextTheme = theme === 'light' ? 'sombre' : 'clair'

  return (
    <button
      className="theme-toggle"
      type="button"
      aria-label={`Activer le thème ${nextTheme}`}
      title={`Activer le thème ${nextTheme}`}
      onClick={toggleTheme}
    >
      {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
    </button>
  )
}
