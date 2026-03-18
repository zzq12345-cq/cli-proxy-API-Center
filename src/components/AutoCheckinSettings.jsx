import { useState, useEffect } from 'react'

function AutoCheckinSettings({ onClose }) {
  const [config, setConfig] = useState(null)
  const [sites, setSites] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [triggering, setTriggering] = useState(false)

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [configRes, sitesRes] = await Promise.all([
          fetch('/api/auto-checkin/config'),
          fetch('/api/sites')
        ])
        if (configRes.ok) {
          setConfig(await configRes.json())
        }
        if (sitesRes.ok) {
          setSites(await sitesRes.json())
        }
      } catch (e) {
        console.error('加载配置失败:', e)
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [])

  const handleSave = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/auto-checkin/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config)
      })
      if (res.ok) {
        onClose()
      }
    } catch (e) {
      console.error('保存失败:', e)
    } finally {
      setSaving(false)
    }
  }

  const handleTrigger = async () => {
    setTriggering(true)
    try {
      await fetch('/api/auto-checkin/trigger', { method: 'POST' })
      // Refresh sites after trigger
      const sitesRes = await fetch('/api/sites')
      if (sitesRes.ok) {
        setSites(await sitesRes.json())
      }
    } catch (e) {
      console.error('触发签到失败:', e)
    } finally {
      setTriggering(false)
    }
  }

  const toggleSite = (siteName) => {
    setConfig(prev => ({
      ...prev,
      siteEnabled: {
        ...prev.siteEnabled,
        [siteName]: !prev.siteEnabled[siteName]
      }
    }))
  }

  if (loading) {
    return (
      <div className="p-6 text-center">
        <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-[var(--border-color)] border-t-[var(--accent)]"></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* 开关和时间设置 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <label className="text-sm font-medium text-[var(--text-primary)]">启用自动签到</label>
          <button
            onClick={() => setConfig(prev => ({ ...prev, enabled: !prev.enabled }))}
            className={`relative h-6 w-11 rounded-full transition-colors ${
              config.enabled ? 'bg-[var(--success)]' : 'bg-[var(--bg-tertiary)]'
            }`}
          >
            <span
              className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-transform ${
                config.enabled ? 'left-6' : 'left-1'
              }`}
            />
          </button>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm text-[var(--text-secondary)]">签到时间</label>
          <input
            type="time"
            value={config.scheduleTime}
            onChange={e => setConfig(prev => ({ ...prev, scheduleTime: e.target.value }))}
            className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          />
        </div>
      </div>

      {/* 站点选择 */}
      <div>
        <h4 className="mb-3 text-sm font-medium text-[var(--text-secondary)]">选择签到站点</h4>
        <div className="max-h-60 space-y-2 overflow-y-auto">
          {sites.map(site => (
            <div
              key={site.name}
              className="xianxia-card flex items-center justify-between rounded-2xl p-3"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--bg-tertiary)] text-sm font-medium text-[var(--text-primary)]">
                  {site.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="text-sm font-medium text-[var(--text-primary)]">{site.name}</p>
                  <p className="text-xs text-[var(--text-tertiary)]">{site.baseUrl}</p>
                </div>
              </div>
              <button
                onClick={() => toggleSite(site.name)}
                className={`relative h-5 w-10 rounded-full transition-colors ${
                  config.siteEnabled[site.name] ? 'bg-[var(--success)]' : 'bg-[var(--bg-tertiary)]'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                    config.siteEnabled[site.name] ? 'left-5' : 'left-0.5'
                  }`}
                />
              </button>
            </div>
          ))}
          {sites.length === 0 && (
            <p className="py-4 text-center text-[var(--text-tertiary)]">暂无签到站点</p>
          )}
        </div>
      </div>

      {/* 上次运行时间 */}
      {config.lastRun && (
        <div className="text-xs text-[var(--text-tertiary)]">
          上次运行: {new Date(config.lastRun).toLocaleString('zh-CN')}
        </div>
      )}

      {/* 操作按钮 */}
      <div className="flex gap-3 border-t border-[var(--paper-border)] pt-4">
        <button
          onClick={handleTrigger}
          disabled={triggering}
          className="flex-1 rounded-xl border border-[var(--border-color)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-secondary)] disabled:opacity-50"
        >
          {triggering ? '签到中...' : '立即签到'}
        </button>
        <button
          onClick={handleSave}
          disabled={saving}
          className="xianxia-primary-button flex-1 rounded-xl px-4 py-2.5 text-sm font-medium disabled:opacity-50"
        >
          {saving ? '保存中...' : '保存配置'}
        </button>
      </div>
    </div>
  )
}

export default AutoCheckinSettings
