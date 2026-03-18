import { useState } from 'react'
import { useTheme, THEME_PRESETS } from '../contexts/ThemeContext'

function ThemeToggle({ showColorPicker = false }) {
  const { theme, colorPreset, customAccent, toggleTheme, setColorTheme, setCustomColor, isDark } = useTheme()
  const [showColorMenu, setShowColorMenu] = useState(false)
  const [customColorInput, setCustomColorInput] = useState(customAccent || '#5d8f88')

  const handleCustomColorChange = (e) => {
    const color = e.target.value
    setCustomColorInput(color)
    setCustomColor(color)
  }

  return (
    <div className="relative inline-flex items-center gap-2">
      <button
        onClick={toggleTheme}
        className="xianxia-ghost-button flex h-11 w-11 items-center justify-center rounded-full"
        title={isDark ? '切换到浅色模式' : '切换到深色模式'}
      >
        {isDark ? (
          <svg className="h-5 w-5 text-[var(--text-primary)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
          </svg>
        ) : (
          <svg className="h-5 w-5 text-[var(--text-primary)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
          </svg>
        )}
      </button>

      {showColorPicker && (
        <>
          <button
            onClick={() => setShowColorMenu(!showColorMenu)}
            className="xianxia-ghost-button flex h-11 w-11 items-center justify-center rounded-full"
            title="主题色设置"
          >
            <div
              className="h-5 w-5 rounded-full border-2 border-white/70 shadow-sm"
              style={{ backgroundColor: customAccent || THEME_PRESETS[colorPreset]?.accent || 'var(--accent)' }}
            />
          </button>

          {showColorMenu && (
            <>
              <div
                className="fixed inset-0 z-10"
                onClick={() => setShowColorMenu(false)}
              />
              <div className="xianxia-modal absolute right-0 top-full z-20 mt-2 w-64 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <div className="xianxia-title text-sm text-[var(--text-primary)]">灵韵色盘</div>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">切换仙门主色</p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 mb-4">
                  {Object.entries(THEME_PRESETS).map(([key, preset]) => (
                    <button
                      key={key}
                      onClick={() => setColorTheme(key)}
                      className={`rounded-2xl border px-2 py-2 text-center transition-all ${
                        colorPreset === key && !customAccent
                          ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--text-primary)]'
                          : 'border-[var(--paper-border)] bg-white/10 text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                      }`}
                      title={preset.name}
                    >
                      <div className="mx-auto mb-1 h-6 w-6 rounded-full border border-white/70" style={{ backgroundColor: preset.accent }} />
                      <div className="text-[11px]">{preset.name}</div>
                    </button>
                  ))}
                </div>

                <div className="xianxia-divider mb-4" />

                <div>
                  <label className="mb-2 block text-xs text-[var(--text-secondary)]">自定义颜色</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={customColorInput}
                      onChange={handleCustomColorChange}
                      className="h-10 w-10 cursor-pointer rounded-full border-0 bg-transparent p-0"
                    />
                    <input
                      type="text"
                      value={customColorInput}
                      onChange={(e) => setCustomColorInput(e.target.value)}
                      onBlur={() => {
                        if (/^#[0-9A-Fa-f]{6}$/.test(customColorInput)) {
                          setCustomColor(customColorInput)
                        }
                      }}
                      className="flex-1 rounded-2xl px-3 py-2 text-sm"
                      placeholder="#5d8f88"
                    />
                  </div>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}

export default ThemeToggle
