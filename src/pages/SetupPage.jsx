import { useEffect, useState } from 'react'

const MINUTE_SYNC_INTERVALS = [
  { label: '1 分钟', value: 1 },
  { label: '3 分钟', value: 3 },
  { label: '5 分钟', value: 5 },
  { label: '10 分钟', value: 10 },
  { label: '30 分钟', value: 30 },
]

const REALTIME_SYNC_INTERVALS = [
  { label: '2 秒', value: 2 },
  { label: '5 秒', value: 5 },
  { label: '10 秒', value: 10 },
  { label: '20 秒', value: 20 },
  { label: '30 秒', value: 30 },
]

const DEFAULT_CLI_PROXIES = [
  {
    id: 'local',
    name: '本地 CPA',
    description: '当前电脑或树莓派上的 CLI-Proxy',
    baseUrl: 'http://localhost:8317',
    apiKey: '',
    enabled: true,
    hasApiKey: false,
  },
  {
    id: 'server',
    name: '服务器 CPA',
    description: '远程服务器上的 CLI-Proxy',
    baseUrl: '',
    apiKey: '',
    enabled: false,
    hasApiKey: false,
  },
]

function createCliProxyDrafts(initialSettings) {
  const incoming = Array.isArray(initialSettings?.cliProxies) ? initialSettings.cliProxies : []

  return DEFAULT_CLI_PROXIES.map(defaultItem => {
    const matched = incoming.find(item => item.id === defaultItem.id)
    const legacyLocal = defaultItem.id === 'local' && initialSettings?.cliProxyUrl
      ? {
          baseUrl: initialSettings.cliProxyUrl,
          enabled: true,
          hasApiKey: true,
        }
      : null

    return {
      ...defaultItem,
      ...(matched || legacyLocal || {}),
      apiKey: '',
      hasApiKey: !!(matched?.hasApiKey || legacyLocal?.hasApiKey),
    }
  })
}

function SetupPage({ onComplete, initialSettings }) {
  const [cliProxies, setCliProxies] = useState(() => createCliProxyDrafts(initialSettings))
  const [syncInterval, setSyncInterval] = useState(initialSettings?.syncInterval || 5)
  const [realtimeSync, setRealtimeSync] = useState(initialSettings?.realtimeSync || false)
  const [realtimeIntervalSeconds, setRealtimeIntervalSeconds] = useState(initialSettings?.realtimeIntervalSeconds || 5)
  const [openCodeConfigPath, setOpenCodeConfigPath] = useState(initialSettings?.openCodeConfigPath || '')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!initialSettings) return

    setCliProxies(createCliProxyDrafts(initialSettings))
    if (initialSettings.syncInterval) setSyncInterval(initialSettings.syncInterval)
    if (initialSettings.realtimeSync !== undefined) setRealtimeSync(initialSettings.realtimeSync)
    if (initialSettings.realtimeIntervalSeconds) setRealtimeIntervalSeconds(initialSettings.realtimeIntervalSeconds)
    if (initialSettings.openCodeConfigPath !== undefined) setOpenCodeConfigPath(initialSettings.openCodeConfigPath)
  }, [initialSettings])

  const updateProxy = (id, field, value) => {
    setCliProxies(prev => prev.map(item => (
      item.id === id
        ? { ...item, [field]: value }
        : item
    )))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    const enabledProxies = cliProxies.filter(item => item.enabled)
    if (enabledProxies.length === 0) {
      setError('至少启用一个 CPA 实例')
      return
    }

    const invalidProxy = enabledProxies.find(item => !item.baseUrl.trim() || (!item.apiKey.trim() && !item.hasApiKey))
    if (invalidProxy) {
      setError(`${invalidProxy.name} 的地址和管理密码不能为空`)
      return
    }

    setLoading(true)

    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cliProxies: cliProxies.map(({ hasApiKey, ...item }) => ({
            ...item,
            baseUrl: item.baseUrl.trim(),
            apiKey: item.apiKey.trim(),
          })),
          syncInterval,
          realtimeSync,
          realtimeIntervalSeconds,
          openCodeConfigPath,
        })
      })

      const data = await res.json()
      if (res.ok) {
        onComplete()
      } else {
        setError(data.error || '保存失败')
      }
    } catch (err) {
      setError('连接失败: ' + err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] px-6 py-10">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-10">
          <h1 className="text-3xl font-semibold text-[var(--text-primary)]">欢迎使用 API Center</h1>
          <p className="text-[var(--text-secondary)] mt-2">一个面板同时监管本地和服务器两个 CPA 使用情况</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-8">
          <div className="grid gap-6 lg:grid-cols-2">
            {cliProxies.map(proxy => (
              <div key={proxy.id} className="border border-[var(--border-color)] rounded-2xl p-6 bg-[var(--bg-primary)]">
                <div className="flex items-start justify-between gap-4 mb-5">
                  <div>
                    <h2 className="text-lg font-semibold text-[var(--text-primary)]">{proxy.name}</h2>
                    <p className="text-sm text-[var(--text-secondary)] mt-1">{proxy.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateProxy(proxy.id, 'enabled', !proxy.enabled)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-full border transition-colors ${
                      proxy.enabled
                        ? 'bg-[var(--accent)] text-white border-[#0d0d0d]'
                        : 'bg-[var(--bg-primary)] text-[var(--text-secondary)] border-[var(--border-color)]'
                    }`}
                  >
                    {proxy.enabled ? '已启用' : '已停用'}
                  </button>
                </div>

                <div className={`space-y-4 ${proxy.enabled ? '' : 'opacity-60'}`}>
                  <div>
                    <label className="block text-sm text-[var(--text-secondary)] mb-2">CLI-Proxy 地址</label>
                    <input
                      type="text"
                      value={proxy.baseUrl}
                      onChange={e => updateProxy(proxy.id, 'baseUrl', e.target.value)}
                      className="w-full px-4 py-3 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                      placeholder={proxy.id === 'local' ? 'http://localhost:8317' : 'http://你的服务器:8317'}
                      disabled={!proxy.enabled}
                    />
                  </div>

                  <div>
                    <label className="block text-sm text-[var(--text-secondary)] mb-2">管理密码</label>
                    <input
                      type="password"
                      value={proxy.apiKey}
                      onChange={e => updateProxy(proxy.id, 'apiKey', e.target.value)}
                      className="w-full px-4 py-3 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                      placeholder={proxy.hasApiKey ? '已保存，留空则保持不变' : 'cli-proxy-admin'}
                      disabled={!proxy.enabled}
                    />
                    {proxy.hasApiKey && proxy.enabled && (
                      <p className="text-xs text-[var(--text-secondary)] mt-2">留空时会沿用已保存的密码</p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="border border-[var(--border-color)] rounded-2xl p-6 bg-[#fafafa] space-y-6">
            <div>
              <label className="block text-sm text-[var(--text-secondary)] mb-2">同步模式</label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setRealtimeSync(true)}
                  className={`px-4 py-2 rounded-lg border transition-colors ${
                    realtimeSync
                      ? 'bg-[var(--accent)] text-white border-[#0d0d0d]'
                      : 'bg-[var(--bg-primary)] text-[var(--text-primary)] border-[var(--border-color)] hover:border-[#0d0d0d]'
                  }`}
                >
                  实时同步
                </button>
                <button
                  type="button"
                  onClick={() => setRealtimeSync(false)}
                  className={`px-4 py-2 rounded-lg border transition-colors ${
                    !realtimeSync
                      ? 'bg-[var(--accent)] text-white border-[#0d0d0d]'
                      : 'bg-[var(--bg-primary)] text-[var(--text-primary)] border-[var(--border-color)] hover:border-[#0d0d0d]'
                  }`}
                >
                  普通同步
                </button>
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-2">实时模式延迟更低，但会增加两个 CPA 的管理接口请求频率</p>
            </div>

            {realtimeSync ? (
              <div>
                <label className="block text-sm text-[var(--text-secondary)] mb-2">实时同步间隔（秒）</label>
                <div className="flex flex-wrap gap-2">
                  {REALTIME_SYNC_INTERVALS.map(item => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setRealtimeIntervalSeconds(item.value)}
                      className={`px-4 py-2 rounded-lg border transition-colors ${
                        realtimeIntervalSeconds === item.value
                          ? 'bg-[var(--accent)] text-white border-[#0d0d0d]'
                          : 'bg-[var(--bg-primary)] text-[var(--text-primary)] border-[var(--border-color)] hover:border-[#0d0d0d]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-2">推荐 5 秒，兼顾实时性和性能</p>
              </div>
            ) : (
              <div>
                <label className="block text-sm text-[var(--text-secondary)] mb-2">普通同步间隔（分钟）</label>
                <div className="flex flex-wrap gap-2">
                  {MINUTE_SYNC_INTERVALS.map(item => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setSyncInterval(item.value)}
                      className={`px-4 py-2 rounded-lg border transition-colors ${
                        syncInterval === item.value
                          ? 'bg-[var(--accent)] text-white border-[#0d0d0d]'
                          : 'bg-[var(--bg-primary)] text-[var(--text-primary)] border-[var(--border-color)] hover:border-[#0d0d0d]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-2">从两个 CLI-Proxy 同步使用数据的频率</p>
              </div>
            )}

            <div>
              <label className="block text-sm text-[var(--text-secondary)] mb-2">OpenCode 配置目录 <span className="text-xs text-[#acacac]">(可选)</span></label>
              <input
                type="text"
                value={openCodeConfigPath}
                onChange={e => setOpenCodeConfigPath(e.target.value)}
                className="w-full px-4 py-3 bg-[var(--bg-primary)] border border-[var(--border-color)] rounded-lg text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                placeholder="如 C:\\Users\\你的用户名\\.config\\opencode"
              />
              <p className="text-xs text-[var(--text-secondary)] mt-2">第一个启用的实例仍会作为站点管理、CodeX 管理等单实例功能的主实例</p>
            </div>
          </div>

          {error && (
            <p className="text-[#ef4444] text-sm">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-[var(--accent)] text-white rounded-lg font-medium hover:bg-[var(--accent-hover)] disabled:opacity-50 transition-colors"
          >
            {loading ? '保存中...' : '开始使用'}
          </button>
        </form>
      </div>
    </div>
  )
}

export default SetupPage
