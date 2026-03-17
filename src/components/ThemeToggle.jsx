import { useState } from 'react'
import { useTheme, THEME_PRESETS } from '../contexts/ThemeContext'

function ThemeToggle({ showColorPicker = false }) {
  const { theme, colorPreset, customAccent, toggleTheme, setColorTheme, setCustomColor, isDark } = useTheme()
  const [showColorMenu, setShowColorMenu] = useState(false)
  const [customColorInput, setCustomColorInput] = useState(customAccent || '#0d0d0d')

  const handleCustomColorChange = (e) => {
    const color = e.target.value
    setCustomColorInput(color)
    setCustomColor(color)
  }

  return (
    <div className="relative inline-flex items-center gap-2">
      {/* Theme Toggle Button */}
      <button
        onClick={toggleTheme}
        className="p-2 rounded-lg bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] transition-colors"
        title={isDark ? '切换到浅色模式' : '切换到深色模式'}
      >
        {isDark ? (
          <svg className="w-5 h-5 text-[var(--text-primary)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
          </svg>
        ) : (
          <svg className="w-5 h-5 text-[var(--text-primary)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
          </svg>
        )}
      </button>

      {/* Color Picker Toggle */}
      {showColorPicker && (
        <>
          <button
            onClick={() => setShowColorMenu(!showColorMenu)}
            className="p-2 rounded-lg bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] transition-colors"
            title="主题色设置"
          >
            <div
              className="w-5 h-5 rounded-full border-2 border-[var(--border-color)]"
              style={{ backgroundColor: customAccent || THEME_PRESETS[colorPreset]?.accent || 'var(--accent)' }}
            />
          </button>

          {/* Color Picker Dropdown */}
          {showColorMenu && (
            <>
              <div
                className="fixed inset-0 z-10"
                onClick={() => setShowColorMenu(false)}
              />
              <div className="absolute right-0 top-full mt-2 w-56 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-lg shadow-lg z-20 p-3">
                <div className="text-sm font-medium text-[var(--text-primary)] mb-3">主题色</div>

                {/* Preset Colors */}
                <div className="grid grid-cols-6 gap-2 mb-3">
                  {Object.entries(THEME_PRESETS).map(([key, preset]) => (
                    <button
                      key={key}
                      onClick={() => setColorTheme(key)}
                      className={`w-7 h-7 rounded-full border-2 transition-transform hover:scale-110 ${
                        colorPreset === key && !customAccent
                          ? 'border-[var(--text-primary)] ring-2 ring-[var(--text-primary)] ring-opacity-30'
                          : 'border-transparent'
                      }`}
                      style={{ backgroundColor: preset.accent }}
                      title={preset.name}
                    />
                  ))}
                </div>

                {/* Custom Color */}
                <div className="border-t border-[var(--border-color)] pt-3">
                  <label className="text-xs text-[var(--text-secondary)] block mb-2">自定义颜色</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={customColorInput}
                      onChange={handleCustomColorChange}
                      className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent"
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
                      className="flex-1 px-2 py-1 text-sm bg-[var(--bg-secondary)] border border-[var(--border-color)] rounded text-[var(--text-primary)]"
                      placeholder="#000000"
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
