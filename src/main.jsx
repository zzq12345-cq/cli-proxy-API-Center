import React, { useEffect, useState } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import App from './App.jsx'
import ConfigPage from './pages/ConfigPage.jsx'
import CheckinPage from './pages/CheckinPage.jsx'
import SetupPage from './pages/SetupPage.jsx'
import CodexPage from './pages/CodexPage.jsx'
import OpenCodePage from './pages/OpenCodePage.jsx'
import AnalyticsPage from './pages/AnalyticsPage.jsx'
import { ThemeProvider } from './contexts/ThemeContext.jsx'
import './index.css'

function mapSettingsResponse(data) {
  return {
    cliProxyUrl: data.cliProxyUrl,
    cliProxies: Array.isArray(data.cliProxies) ? data.cliProxies : [],
    syncInterval: Number(data.syncInterval) || 5,
    realtimeSync: !!data.realtimeSync,
    realtimeIntervalSeconds: Number(data.realtimeIntervalSeconds) || 5,
    openCodeConfigPath: data.openCodeConfigPath || '',
  }
}

function Root() {
  const [configured, setConfigured] = useState(null)
  const [showSetup, setShowSetup] = useState(false)
  const [currentSettings, setCurrentSettings] = useState(null)

  useEffect(() => {
    fetch('/api/settings')
      .then(res => res.json())
      .then(data => {
        setConfigured(data.configured)
        if (data.configured) {
          setCurrentSettings(mapSettingsResponse(data))
        }
      })
      .catch(() => setConfigured(false))
  }, [])

  if (configured === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-primary)]">
        <div className="w-8 h-8 border-2 border-[var(--border-color)] border-t-[var(--accent)] rounded-full animate-spin"></div>
      </div>
    )
  }

  if (!configured || showSetup) {
    return (
      <SetupPage
        initialSettings={currentSettings}
        onComplete={() => {
          setConfigured(true)
          setShowSetup(false)
          fetch('/api/settings')
            .then(res => res.json())
            .then(data => {
              if (data.configured) {
                setCurrentSettings(mapSettingsResponse(data))
              }
            })
        }}
      />
    )
  }

  return (
    <BrowserRouter>
      <div className="min-h-screen flex flex-col">
        <div className="flex-1">
          <Routes>
            <Route path="/" element={<App openCodeEnabled={!!currentSettings?.openCodeConfigPath} />} />
            <Route path="/config" element={<ConfigPage />} />
            <Route path="/checkin" element={<CheckinPage />} />
            <Route path="/codex" element={<CodexPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            {currentSettings?.openCodeConfigPath && (
              <Route path="/opencode" element={<OpenCodePage />} />
            )}
          </Routes>
        </div>
        <footer className="py-4 text-center">
          <button
            onClick={() => setShowSetup(true)}
            className="text-xs text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors"
          >
            重新设置
          </button>
        </footer>
      </div>
    </BrowserRouter>
  )
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider>
      <Root />
    </ThemeProvider>
  </React.StrictMode>,
)
