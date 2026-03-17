import { createContext, useContext, useEffect, useState } from 'react'

const THEME_PRESETS = {
  default: { accent: '#0d0d0d', accentHover: '#2d2d2d', name: '默认' },
  purple: { accent: '#a855f7', accentHover: '#9333ea', name: '紫色' },
  blue: { accent: '#3b82f6', accentHover: '#2563eb', name: '蓝色' },
  green: { accent: '#10a37f', accentHover: '#059669', name: '绿色' },
  orange: { accent: '#f97316', accentHover: '#ea580c', name: '橙色' },
  pink: { accent: '#ec4899', accentHover: '#db2777', name: '粉色' },
}

const ThemeContext = createContext(null)

function getSystemPreference() {
  if (typeof window === 'undefined') return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function getStoredPreferences() {
  if (typeof window === 'undefined') return null
  try {
    const stored = localStorage.getItem('theme-preferences')
    return stored ? JSON.parse(stored) : null
  } catch {
    return null
  }
}

function setStoredPreferences(preferences) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem('theme-preferences', JSON.stringify(preferences))
  } catch {
    // ignore
  }
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState('light')
  const [colorPreset, setColorPreset] = useState('default')
  const [customAccent, setCustomAccent] = useState(null)
  const [initialized, setInitialized] = useState(false)

  useEffect(() => {
    const stored = getStoredPreferences()
    if (stored) {
      setTheme(stored.theme || getSystemPreference())
      setColorPreset(stored.colorPreset || 'default')
      setCustomAccent(stored.customAccent || null)
    } else {
      setTheme(getSystemPreference())
    }
    setInitialized(true)
  }, [])

  useEffect(() => {
    if (!initialized) return

    const root = document.documentElement
    if (theme === 'dark') {
      root.setAttribute('data-theme', 'dark')
    } else {
      root.removeAttribute('data-theme')
    }

    const preset = THEME_PRESETS[colorPreset] || THEME_PRESETS.default
    const accent = customAccent || preset.accent
    const accentHover = customAccent ? adjustBrightness(customAccent, -20) : preset.accentHover

    root.style.setProperty('--accent', accent)
    root.style.setProperty('--accent-hover', accentHover)

    setStoredPreferences({ theme, colorPreset, customAccent })
  }, [theme, colorPreset, customAccent, initialized])

  useEffect(() => {
    if (typeof window === 'undefined') return

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = (e) => {
      const stored = getStoredPreferences()
      if (!stored?.theme) {
        setTheme(e.matches ? 'dark' : 'light')
      }
    }

    mediaQuery.addEventListener('change', handleChange)
    return () => mediaQuery.removeEventListener('change', handleChange)
  }, [])

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark')
  }

  const setColorTheme = (presetKey) => {
    setColorPreset(presetKey)
    setCustomAccent(null)
  }

  const setCustomColor = (color) => {
    setCustomAccent(color)
    setColorPreset('default')
  }

  const value = {
    theme,
    colorPreset,
    customAccent,
    toggleTheme,
    setColorTheme,
    setCustomColor,
    presets: THEME_PRESETS,
    isDark: theme === 'dark',
  }

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  )
}

function adjustBrightness(hex, percent) {
  const num = parseInt(hex.replace('#', ''), 16)
  const amt = Math.round(2.55 * percent)
  const R = Math.max(0, Math.min(255, (num >> 16) + amt))
  const G = Math.max(0, Math.min(255, ((num >> 8) & 0x00FF) + amt))
  const B = Math.max(0, Math.min(255, (num & 0x0000FF) + amt))
  return `#${(0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1)}`
}

export function useTheme() {
  const context = useContext(ThemeContext)
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider')
  }
  return context
}

export { THEME_PRESETS }
