import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import ThemeToggle from './components/ThemeToggle'

function App({ openCodeEnabled }) {
  const [usage, setUsage] = useState(null)
  const [loading, setLoading] = useState(true)
  const [lastExport, setLastExport] = useState(null)
  const [activeTab, setActiveTab] = useState('requests')
  const [keyProviderCache, setKeyProviderCache] = useState({})
  const [modelPricing, setModelPricing] = useState({})
  const [showPricingModal, setShowPricingModal] = useState(false)
  const [selectedModel, setSelectedModel] = useState('')
  const [inputPrice, setInputPrice] = useState('')
  const [outputPrice, setOutputPrice] = useState('')
  const [requestChartMode, setRequestChartMode] = useState('hourly')
  const [tokenChartMode, setTokenChartMode] = useState('hourly')
  const [modelCompareChartMode, setModelCompareChartMode] = useState('hourly')
  const [selectedModelsForChart, setSelectedModelsForChart] = useState([])
  const [showModelSelectModal, setShowModelSelectModal] = useState(false)
  const [modelCompareExpanded, setModelCompareExpanded] = useState(false)
  const [modelSortBy, setModelSortBy] = useState('tokens')
  const [requestPage, setRequestPage] = useState(1)
  const [openaiProviders, setOpenaiProviders] = useState([])
  const [editingProvider, setEditingProvider] = useState(null)
  const [providerForm, setProviderForm] = useState({ name: '', baseUrl: '', apiKeys: '', models: '' })
  const [syncSettings, setSyncSettings] = useState({
    syncInterval: 5,
    realtimeSync: false,
    realtimeIntervalSeconds: 5
  })
  const [syncSaving, setSyncSaving] = useState(false)
  const [syncError, setSyncError] = useState('')
  const [instanceOptions, setInstanceOptions] = useState([{ id: 'all', name: '全部实例', enabled: true }])
  const [selectedInstance, setSelectedInstance] = useState('all')

  const MODEL_COLORS = [
    '#5d8f88', '#6f9781', '#a45c5c', '#6a8fa8', '#b38a49',
    '#7f7aa8', '#b07a88', '#7e9ea7', '#8fa58d', '#b98a5d'
  ]
  const REQUESTS_PER_PAGE = 50
  const MINUTE_SYNC_INTERVALS = [
    { label: '1 分钟', value: 1 },
    { label: '3 分钟', value: 3 },
    { label: '5 分钟', value: 5 },
    { label: '10 分钟', value: 10 },
    { label: '30 分钟', value: 30 }
  ]
  const REALTIME_SYNC_INTERVALS = [
    { label: '2 秒', value: 2 },
    { label: '5 秒', value: 5 },
    { label: '10 秒', value: 10 },
    { label: '20 秒', value: 20 },
    { label: '30 秒', value: 30 }
  ]

  const chartStroke = 'var(--accent)'
  const chartGrid = 'var(--border-color)'
  const chartText = 'var(--text-secondary)'
  const chartCardStyle = { fontSize: 12, borderRadius: 16, border: '1px solid var(--paper-border)', background: 'rgba(250, 247, 240, 0.92)' }

  const buildUsageUrl = (instanceId = selectedInstance) => {
    const params = new URLSearchParams({ sync: '1' })
    if (instanceId && instanceId !== 'all') {
      params.set('instance', instanceId)
    }
    return `/api/usage?${params.toString()}`
  }

  const fetchUsage = async (instanceId = selectedInstance) => {
    try {
      const res = await fetch(buildUsageUrl(instanceId))
      if (res.ok) {
        const data = await res.json()
        setUsage(data.usage || null)
        setLastExport(data.lastExport)
        setKeyProviderCache(data.keyProviderCache || {})
        setModelPricing(data.modelPricing || {})
        setInstanceOptions(Array.isArray(data.instances) && data.instances.length > 0
          ? data.instances
          : [{ id: 'all', name: '全部实例', enabled: true }]
        )

        const responseInstanceId = data.selectedInstance || 'all'
        if (responseInstanceId !== instanceId) {
          setSelectedInstance(responseInstanceId)
        }
      }
    } catch (e) {
      console.error('获取使用记录失败:', e)
    } finally {
      setLoading(false)
    }
  }

  const fetchSyncSettings = async () => {
    try {
      const res = await fetch('/api/settings')
      if (!res.ok) return
      const data = await res.json()
      if (!data.configured) return
      setSyncSettings({
        syncInterval: Number(data.syncInterval) || 5,
        realtimeSync: !!data.realtimeSync,
        realtimeIntervalSeconds: Number(data.realtimeIntervalSeconds) || 5
      })
    } catch (e) {
      console.error('获取同步设置失败:', e)
    }
  }

  useEffect(() => {
    fetchSyncSettings()
  }, [])

  useEffect(() => {
    setLoading(true)
    fetchUsage(selectedInstance)
    const timer = setInterval(() => {
      fetchUsage(selectedInstance)
    }, 30000)
    return () => clearInterval(timer)
  }, [selectedInstance])

  useEffect(() => {
    const es = new EventSource('/api/usage/stream')
    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        if (data?.type === 'usage-updated') {
          fetchUsage(selectedInstance)
        }
      } catch (e) {
        console.warn('SSE 消息解析失败:', e)
      }
    }
    es.onerror = () => {}
    return () => {
      es.close()
    }
  }, [selectedInstance])

  const handleUpdateSyncSettings = async (patch) => {
    if (syncSaving) return
    const nextSettings = { ...syncSettings, ...patch }

    setSyncSettings(nextSettings)
    setSyncError('')
    setSyncSaving(true)

    try {
      const res = await fetch('/api/settings/sync', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextSettings)
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || '同步设置保存失败')
      }
      setSyncSettings({
        syncInterval: Number(data.syncInterval) || 5,
        realtimeSync: !!data.realtimeSync,
        realtimeIntervalSeconds: Number(data.realtimeIntervalSeconds) || 5
      })
    } catch (e) {
      setSyncError(e.message || '同步设置保存失败')
      fetchSyncSettings()
    } finally {
      setSyncSaving(false)
    }
  }

  const formatNumber = (num) => {
    if (!num) return '0'
    return num.toLocaleString()
  }

  const formatTokens = (num) => {
    if (!num || num === 0) return '0'
    if (num >= 1000000) {
      return (num / 1000000).toFixed(2) + 'M'
    }
    if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'K'
    }
    return num.toString()
  }

  const getAvailableModels = () => {
    if (!usage?.apis) return []
    const models = new Set()
    Object.values(usage.apis).forEach(api => {
      if (api.models) {
        Object.keys(api.models).forEach(name => models.add(name))
      }
    })
    return Array.from(models).sort()
  }

  const handleSavePricing = async () => {
    if (!selectedModel) return
    try {
      const res = await fetch('/api/pricing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: selectedModel,
          inputPrice: inputPrice,
          outputPrice: outputPrice
        })
      })
      if (res.ok) {
        const data = await res.json()
        setModelPricing(data.pricing)
        setSelectedModel('')
        setInputPrice('')
        setOutputPrice('')
      }
    } catch (e) {
      console.error('保存计费失败:', e)
    }
  }

  const handleDeletePricing = async (model) => {
    try {
      const res = await fetch(`/api/pricing/${encodeURIComponent(model)}`, { method: 'DELETE' })
      if (res.ok) {
        const newPricing = { ...modelPricing }
        delete newPricing[model]
        setModelPricing(newPricing)
      }
    } catch (e) {
      console.error('删除计费失败:', e)
    }
  }

  const calculateCost = (inputTokens, outputTokens, model) => {
    const pricing = modelPricing[model]
    if (!pricing) return null
    const inputCost = (inputTokens || 0) / 1000000 * pricing.inputPrice
    const outputCost = (outputTokens || 0) / 1000000 * pricing.outputPrice
    return inputCost + outputCost
  }

  const getHourlyChartData = () => {
    const data = []
    for (let i = 0; i < 24; i++) {
      const hour = i.toString().padStart(2, '0')
      data.push({
        label: `${hour}:00`,
        requests: usage?.requests_by_hour?.[hour] || 0,
        tokens: usage?.tokens_by_hour?.[hour] || 0
      })
    }
    return data
  }

  const getDailyChartData = () => {
    const data = []
    const today = new Date()
    for (let i = 29; i >= 0; i--) {
      const date = new Date(today)
      date.setDate(date.getDate() - i)
      const dateStr = date.toISOString().split('T')[0]
      data.push({
        label: dateStr.slice(5),
        requests: usage?.requests_by_day?.[dateStr] || 0,
        tokens: usage?.tokens_by_day?.[dateStr] || 0
      })
    }
    return data
  }

  const requestChartData = requestChartMode === 'hourly' ? getHourlyChartData() : getDailyChartData()
  const tokenChartData = tokenChartMode === 'hourly' ? getHourlyChartData() : getDailyChartData()

  const getModelChartData = (mode) => {
    if (selectedModelsForChart.length === 0) return []

    const data = []
    if (mode === 'hourly') {
      for (let i = 0; i < 24; i++) {
        const hour = i.toString().padStart(2, '0')
        const point = { label: `${hour}:00` }
        selectedModelsForChart.forEach(model => {
          point[model] = 0
        })
        data.push(point)
      }
    } else {
      const today = new Date()
      for (let i = 29; i >= 0; i--) {
        const date = new Date(today)
        date.setDate(date.getDate() - i)
        const dateStr = date.toISOString().split('T')[0]
        const point = { label: dateStr.slice(5) }
        selectedModelsForChart.forEach(model => {
          point[model] = 0
        })
        data.push(point)
      }
    }

    if (usage?.apis) {
      Object.values(usage.apis).forEach(api => {
        if (api.models) {
          selectedModelsForChart.forEach(modelName => {
            const modelData = api.models[modelName]
            if (modelData?.details) {
              modelData.details.forEach(detail => {
                const ts = new Date(detail.timestamp)
                if (mode === 'hourly') {
                  const hour = ts.getHours().toString().padStart(2, '0')
                  const idx = data.findIndex(d => d.label === `${hour}:00`)
                  if (idx >= 0) {
                    data[idx][modelName] += detail.tokens?.total_tokens || 0
                  }
                } else {
                  const dateStr = ts.toISOString().split('T')[0].slice(5)
                  const idx = data.findIndex(d => d.label === dateStr)
                  if (idx >= 0) {
                    data[idx][modelName] += detail.tokens?.total_tokens || 0
                  }
                }
              })
            }
          })
        }
      })
    }
    return data
  }

  const modelCompareData = getModelChartData(modelCompareChartMode)

  const toggleModelForChart = (model) => {
    setSelectedModelsForChart(prev =>
      prev.includes(model)
        ? prev.filter(m => m !== model)
        : [...prev, model]
    )
  }

  const formatTime = (isoString) => {
    if (!isoString) return '-'
    return new Date(isoString).toLocaleString('zh-CN')
  }

  const formatRelativeTime = (isoString) => {
    if (!isoString) return '-'
    const date = new Date(isoString)
    const now = new Date()
    const diff = now - date
    const minutes = Math.floor(diff / 60000)
    const hours = Math.floor(diff / 3600000)
    if (minutes < 1) return '刚刚'
    if (minutes < 60) return `${minutes}分钟前`
    if (hours < 24) return `${hours}小时前`
    return date.toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  }

  const getRequestDetails = () => {
    if (!usage?.apis) return []
    const requests = []
    Object.entries(usage.apis).forEach(([apiKey, api]) => {
      if (api.models) {
        Object.entries(api.models).forEach(([modelName, modelData]) => {
          if (modelData.details) {
            modelData.details.forEach(detail => {
              requests.push({
                model: modelName,
                source: detail.source || '',
                authIndex: detail.auth_index || '',
                timestamp: detail.timestamp,
                tokens: detail.tokens || {},
                failed: detail.failed,
                apiKey: apiKey,
                instanceId: detail.instance_id || 'default',
                instanceName: detail.instance_name || '默认实例'
              })
            })
          }
        })
      }
    })
    return requests.sort((a, b) => {
      const timeA = new Date(a.timestamp).getTime() || 0
      const timeB = new Date(b.timestamp).getTime() || 0
      return timeB - timeA
    })
  }

  const getModelStats = () => {
    if (!usage?.apis) return []
    const modelMap = new Map()
    Object.values(usage.apis).forEach(api => {
      if (api.models) {
        Object.entries(api.models).forEach(([name, data]) => {
          const details = data.details || []
          const failed = details.filter(d => d.failed).length
          const success = details.length - failed
          const timestamps = details.map(d => new Date(d.timestamp).getTime()).filter(t => !isNaN(t))
          const lastUsed = timestamps.length > 0 ? Math.max(...timestamps) : null

          if (!modelMap.has(name)) {
            modelMap.set(name, {
              name,
              requests: 0,
              tokens: 0,
              failed: 0,
              success: 0,
              lastUsed: null
            })
          }

          const current = modelMap.get(name)
          current.requests += data.requests || details.length || 0
          current.tokens += data.total_tokens || 0
          current.failed += failed
          current.success += success
          if (lastUsed && (!current.lastUsed || lastUsed > current.lastUsed)) {
            current.lastUsed = lastUsed
          }
        })
      }
    })
    const models = Array.from(modelMap.values())
    if (modelSortBy === 'recent') {
      return models.sort((a, b) => (b.lastUsed || 0) - (a.lastUsed || 0))
    }
    return models.sort((a, b) => b.tokens - a.tokens)
  }

  const getDailyStats = () => {
    if (!usage?.requests_by_day) return []
    return Object.entries(usage.requests_by_day)
      .map(([date, count]) => ({ date, count, tokens: usage.tokens_by_day?.[date] || 0 }))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 7)
  }

  const requestDetails = getRequestDetails()
  const totalRequestPages = Math.max(1, Math.ceil(requestDetails.length / REQUESTS_PER_PAGE))
  const pagedRequestDetails = requestDetails.slice(
    (requestPage - 1) * REQUESTS_PER_PAGE,
    requestPage * REQUESTS_PER_PAGE
  )
  const modelStats = getModelStats()
  const dailyStats = getDailyStats()
  const currentInstance = instanceOptions.find(item => item.id === selectedInstance)
  const currentInstanceLabel = currentInstance?.name || '全部实例'

  useEffect(() => {
    setRequestPage(1)
  }, [activeTab, requestDetails.length, selectedInstance])

  const navLinks = [
    { to: '/checkin', label: '签到中心', primary: false, icon: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /> },
    { to: '/analytics', label: '数据分析', primary: false, icon: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /> },
    { to: '/codex', label: 'CodeX 管理', primary: false, icon: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" /> },
    ...(openCodeEnabled ? [{ to: '/opencode', label: 'OpenCode', primary: false, icon: <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 6h16M4 12h16M4 18h7" /> }] : []),
    { to: '/config', label: '站点管理', primary: true, icon: <><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></> }
  ]

  const renderChartMode = (value, onChange) => (
    <div className="xianxia-tab-group">
      <button onClick={() => onChange('hourly')} className={`xianxia-tab rounded-full px-3 py-1.5 text-xs font-medium ${value === 'hourly' ? 'xianxia-tab-active' : ''}`}>24小时</button>
      <button onClick={() => onChange('daily')} className={`xianxia-tab rounded-full px-3 py-1.5 text-xs font-medium ${value === 'daily' ? 'xianxia-tab-active' : ''}`}>30天</button>
    </div>
  )

  return (
    <div className="xianxia-page min-h-screen bg-[var(--bg-primary)] px-6 pb-20 pt-10">
      <div className="mx-auto max-w-7xl space-y-8">
        <div className="xianxia-topbar flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-3">
            {navLinks.map(link => (
              <Link
                key={link.to}
                to={link.to}
                className={`${link.primary ? 'xianxia-primary-button text-white' : 'xianxia-ghost-button'} inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium`}
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  {link.icon}
                </svg>
                {link.label}
              </Link>
            ))}
          </div>
          <ThemeToggle showColorPicker />
        </div>

        <div className="xianxia-hero">
          <p className="text-xs uppercase tracking-[0.34em] text-[var(--text-tertiary)]">灵脉总览</p>
          <div className="mt-4 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="xianxia-title text-4xl text-[var(--text-primary)]">使用统计</h1>
              <p className="mt-3 max-w-3xl text-sm leading-7 text-[var(--text-secondary)] md:text-base">
                CLI Proxy API 使用记录 · 当前视图：{currentInstanceLabel} · 最后更新：{formatTime(lastExport)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {instanceOptions.map(instance => {
                const selected = selectedInstance === instance.id
                return (
                  <button
                    key={instance.id}
                    onClick={() => setSelectedInstance(instance.id)}
                    className={`rounded-full px-4 py-2 text-sm ${selected ? 'xianxia-chip xianxia-chip-active' : 'xianxia-chip'}`}
                  >
                    <span>{instance.name}</span>
                    {typeof instance.totalRequests === 'number' && (
                      <span className={`ml-2 rounded-full px-2 py-0.5 text-[10px] ${selected ? 'bg-white/15 text-white' : 'xianxia-muted-badge'}`}>
                        {formatNumber(instance.totalRequests)}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
          <p className="mt-4 text-xs text-[var(--text-secondary)]">
            “全部实例” 会合并本地和服务器两个 CPA 的统计；站点管理等单实例功能仍默认使用第一个启用实例。
          </p>
        </div>

        <div className="xianxia-shell p-5 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-[var(--text-primary)]">自动同步频率</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                {syncSettings.realtimeSync
                  ? `实时模式：每 ${syncSettings.realtimeIntervalSeconds} 秒同步一次`
                  : `普通模式：每 ${syncSettings.syncInterval} 分钟同步一次`}
              </p>
            </div>
            <div className="xianxia-tab-group">
              <button
                onClick={() => handleUpdateSyncSettings({ realtimeSync: true })}
                disabled={syncSaving}
                className={`xianxia-tab rounded-full px-4 py-2 text-xs font-medium ${syncSettings.realtimeSync ? 'xianxia-tab-active' : ''}`}
              >
                秒级实时
              </button>
              <button
                onClick={() => handleUpdateSyncSettings({ realtimeSync: false })}
                disabled={syncSaving}
                className={`xianxia-tab rounded-full px-4 py-2 text-xs font-medium ${!syncSettings.realtimeSync ? 'xianxia-tab-active' : ''}`}
              >
                分钟级普通
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {(syncSettings.realtimeSync ? REALTIME_SYNC_INTERVALS : MINUTE_SYNC_INTERVALS).map(item => {
              const selected = syncSettings.realtimeSync
                ? syncSettings.realtimeIntervalSeconds === item.value
                : syncSettings.syncInterval === item.value
              return (
                <button
                  key={item.value}
                  onClick={() => handleUpdateSyncSettings(
                    syncSettings.realtimeSync
                      ? { realtimeIntervalSeconds: item.value }
                      : { syncInterval: item.value }
                  )}
                  disabled={syncSaving}
                  className={`rounded-full px-4 py-2 text-xs font-medium ${selected ? 'xianxia-chip xianxia-chip-active' : 'xianxia-chip'}`}
                >
                  {item.label}
                </button>
              )
            })}
          </div>

          {syncError ? (
            <p className="mt-3 text-xs text-[var(--danger)]">{syncError}</p>
          ) : (
            <p className="mt-3 text-xs text-[var(--text-secondary)]">
              切换后会立即重置下一次同步时间，无需重启服务{syncSaving ? '（保存中...）' : ''}
            </p>
          )}
        </div>

        {loading && (
          <div className="xianxia-shell text-center py-20">
            <div className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-[var(--border-color)] border-t-[var(--accent)]"></div>
            <p className="mt-4 text-[var(--text-secondary)]">加载中...</p>
          </div>
        )}

        {!loading && (
          <>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
              <div className="xianxia-stat-card p-6">
                <p className="text-sm text-[var(--text-secondary)]">总请求数</p>
                <p className="mt-2 text-3xl font-semibold text-[var(--text-primary)]">{formatNumber(usage?.total_requests)}</p>
              </div>
              <div className="xianxia-stat-card p-6">
                <p className="text-sm text-[var(--text-secondary)]">成功请求</p>
                <p className="mt-2 text-3xl font-semibold text-[var(--success)]">{formatNumber(usage?.success_count)}</p>
              </div>
              <div className="xianxia-stat-card p-6">
                <p className="text-sm text-[var(--text-secondary)]">失败请求</p>
                <p className="mt-2 text-3xl font-semibold text-[var(--danger)]">{formatNumber(usage?.failure_count)}</p>
              </div>
              <div className="xianxia-stat-card p-6">
                <p className="text-sm text-[var(--text-secondary)]">总 Token 数</p>
                <div className="mt-2 flex items-end justify-between gap-4">
                  <p className="text-3xl font-semibold text-[var(--text-primary)]">{formatTokens(usage?.total_tokens)}</p>
                  <div className="text-right text-[11px] leading-tight text-[var(--text-secondary)]">
                    <p>思考 {formatTokens((() => { let t = 0; if (usage?.apis) Object.values(usage.apis).forEach(a => { if (a.models) Object.values(a.models).forEach(m => { (m.details || []).forEach(d => { t += d.tokens?.reasoning_tokens || 0 }) }) }); return t })())}</p>
                    <p>缓存 {formatTokens((() => { let t = 0; if (usage?.apis) Object.values(usage.apis).forEach(a => { if (a.models) Object.values(a.models).forEach(m => { (m.details || []).forEach(d => { t += d.tokens?.cached_tokens || 0 }) }) }); return t })())}</p>
                  </div>
                </div>
              </div>
              <div className="xianxia-stat-card p-6">
                <p className="text-sm text-[var(--text-secondary)]">总消耗金额</p>
                <p className="mt-2 text-3xl font-semibold text-[var(--text-primary)]">
                  ${(() => {
                    let total = 0
                    if (usage?.apis) {
                      Object.values(usage.apis).forEach(api => {
                        if (api.models) {
                          Object.entries(api.models).forEach(([modelName, modelData]) => {
                            if (modelData.details) {
                              modelData.details.forEach(detail => {
                                const cost = calculateCost(detail.tokens?.input_tokens, detail.tokens?.output_tokens, modelName)
                                if (cost) total += cost
                              })
                            }
                          })
                        }
                      })
                    }
                    return total.toFixed(4)
                  })()}
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="xianxia-card p-6">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h3 className="xianxia-title text-lg text-[var(--text-primary)]">请求趋势</h3>
                  {renderChartMode(requestChartMode, setRequestChartMode)}
                </div>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={requestChartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} />
                      <XAxis dataKey="label" tick={{ fontSize: 10 }} stroke={chartText} />
                      <YAxis tick={{ fontSize: 10 }} stroke={chartText} width={35} />
                      <Tooltip contentStyle={chartCardStyle} formatter={(value) => [value, '请求数']} />
                      <Line type="monotone" dataKey="requests" stroke={chartStroke} strokeWidth={2.5} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="xianxia-card p-6">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h3 className="xianxia-title text-lg text-[var(--text-primary)]">Token 使用趋势</h3>
                  {renderChartMode(tokenChartMode, setTokenChartMode)}
                </div>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={tokenChartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} />
                      <XAxis dataKey="label" tick={{ fontSize: 10 }} stroke={chartText} />
                      <YAxis tick={{ fontSize: 10 }} stroke={chartText} width={40} tickFormatter={(v) => v >= 1000000 ? (v/1000000).toFixed(1)+'M' : v >= 1000 ? (v/1000).toFixed(0)+'K' : v} />
                      <Tooltip contentStyle={chartCardStyle} formatter={(value) => [formatTokens(value), 'Tokens']} />
                      <Line type="monotone" dataKey="tokens" stroke="var(--success)" strokeWidth={2.5} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="xianxia-shell overflow-hidden">
              <button
                onClick={() => setModelCompareExpanded(!modelCompareExpanded)}
                className="flex w-full items-center justify-between px-6 py-4 transition-colors hover:bg-white/10"
              >
                <div className="flex items-center gap-3">
                  <h3 className="xianxia-title text-lg text-[var(--text-primary)]">模型 Token 对比</h3>
                  {selectedModelsForChart.length > 0 && (
                    <span className="xianxia-muted-badge text-xs">{selectedModelsForChart.length} 个模型</span>
                  )}
                </div>
                <svg className={`h-5 w-5 text-[var(--text-secondary)] transition-transform ${modelCompareExpanded ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {modelCompareExpanded && (
                <div className="border-t border-[var(--paper-border)] px-6 pb-6">
                  <div className="flex items-center justify-between gap-3 py-4">
                    <button
                      onClick={() => setShowModelSelectModal(true)}
                      className="xianxia-ghost-button inline-flex rounded-full px-4 py-2 text-xs font-medium"
                    >
                      选择模型
                    </button>
                    {renderChartMode(modelCompareChartMode, setModelCompareChartMode)}
                  </div>

                  {selectedModelsForChart.length === 0 ? (
                    <div className="flex h-56 items-center justify-center text-sm text-[var(--text-secondary)]">
                      <button onClick={() => setShowModelSelectModal(true)} className="transition-colors hover:text-[var(--text-primary)]">
                        点击选择模型添加到对比图表
                      </button>
                    </div>
                  ) : (
                    <div className="h-56">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={modelCompareData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke={chartGrid} />
                          <XAxis dataKey="label" tick={{ fontSize: 10 }} stroke={chartText} />
                          <YAxis tick={{ fontSize: 10 }} stroke={chartText} width={45} tickFormatter={(v) => v >= 1000000 ? (v/1000000).toFixed(1)+'M' : v >= 1000 ? (v/1000).toFixed(0)+'K' : v} />
                          <Tooltip contentStyle={chartCardStyle} formatter={(value, name) => [formatTokens(value), name]} />
                          {selectedModelsForChart.map((model, idx) => (
                            <Line
                              key={model}
                              type="monotone"
                              dataKey={model}
                              stroke={MODEL_COLORS[idx % MODEL_COLORS.length]}
                              strokeWidth={2.5}
                              dot={false}
                            />
                          ))}
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}

                  {selectedModelsForChart.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--paper-border)] pt-4">
                      {selectedModelsForChart.map((model, idx) => (
                        <button
                          key={model}
                          onClick={() => toggleModelForChart(model)}
                          className="xianxia-chip inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs"
                        >
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: MODEL_COLORS[idx % MODEL_COLORS.length] }}></span>
                          <span>{model}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="xianxia-tab-group w-fit">
              <button onClick={() => setActiveTab('requests')} className={`xianxia-tab rounded-full px-4 py-2 text-sm font-medium ${activeTab === 'requests' ? 'xianxia-tab-active' : ''}`}>请求记录</button>
              <button onClick={() => setActiveTab('models')} className={`xianxia-tab rounded-full px-4 py-2 text-sm font-medium ${activeTab === 'models' ? 'xianxia-tab-active' : ''}`}>模型统计</button>
              <button onClick={() => setActiveTab('daily')} className={`xianxia-tab rounded-full px-4 py-2 text-sm font-medium ${activeTab === 'daily' ? 'xianxia-tab-active' : ''}`}>每日统计</button>
              <button onClick={() => setActiveTab('pricing')} className={`xianxia-tab rounded-full px-4 py-2 text-sm font-medium ${activeTab === 'pricing' ? 'xianxia-tab-active' : ''}`}>模型计费</button>
            </div>

            {activeTab === 'requests' && (
              <div className="xianxia-table-shell overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="border-b border-[var(--paper-border)]">
                      <tr>
                        {['时间', '模型', '来源账号', '输入', '输出', '缓存', '总计', '状态'].map((title, index) => (
                          <th key={title} className={`px-4 py-3 text-xs font-medium uppercase tracking-wider text-[var(--text-secondary)] ${index >= 3 && index <= 6 ? 'text-right' : index === 7 ? 'text-center' : 'text-left'}`}>{title}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--paper-border)]">
                      {requestDetails.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-4 py-12 text-center text-[var(--text-secondary)]">暂无请求记录</td>
                        </tr>
                      ) : (
                        pagedRequestDetails.map((req, idx) => (
                          <tr key={idx}>
                            <td className="px-4 py-3">
                              <p className="text-sm font-medium text-[var(--text-primary)]">{formatTime(req.timestamp)}</p>
                              <p className="text-xs text-[var(--text-secondary)]">{formatRelativeTime(req.timestamp)}</p>
                            </td>
                            <td className="px-4 py-3">
                              <div>
                                <span className="xianxia-muted-badge text-xs font-medium">{req.model}</span>
                                {selectedInstance === 'all' && (
                                  <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{req.instanceName}</p>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              {(() => {
                                const cacheInfo = (
                                  (req.instanceId && req.authIndex && keyProviderCache[`${req.instanceId}:${req.authIndex}`]) ||
                                  (req.instanceId && req.source && keyProviderCache[`${req.instanceId}:${req.source}`]) ||
                                  keyProviderCache[req.authIndex] ||
                                  keyProviderCache[req.source]
                                )
                                const isApiKey = cacheInfo?.channel === 'api-key'

                                if (cacheInfo) {
                                  return (
                                    <div className="flex items-center gap-2">
                                      <span className="max-w-[180px] truncate text-sm text-[var(--text-primary)]" title={req.source}>
                                        {isApiKey ? cacheInfo.provider : req.source}
                                      </span>
                                      <span className="xianxia-muted-badge text-[10px] uppercase">{isApiKey ? 'api-key' : cacheInfo.channel}</span>
                                    </div>
                                  )
                                }
                                return (
                                  <span className="max-w-[200px] truncate text-sm text-[var(--text-primary)]" title={req.source}>
                                    {req.source}
                                  </span>
                                )
                              })()}
                            </td>
                            <td className="px-4 py-3 text-right text-sm text-[var(--text-secondary)]">{formatTokens(req.tokens.input_tokens)}</td>
                            <td className="px-4 py-3 text-right text-sm text-[var(--text-secondary)]">{formatTokens(req.tokens.output_tokens)}</td>
                            <td className={`px-4 py-3 text-right text-sm ${req.tokens.cached_tokens > 0 ? 'font-medium text-[var(--success)]' : 'text-[var(--text-secondary)]'}`}>{formatTokens(req.tokens.cached_tokens || 0)}</td>
                            <td className="px-4 py-3 text-right text-sm font-medium text-[var(--text-primary)]">{formatTokens(req.tokens.total_tokens)}</td>
                            <td className="px-4 py-3 text-center">
                              {req.failed ? (
                                <span className="xianxia-danger-badge text-xs font-medium">失败</span>
                              ) : (
                                <span className="xianxia-success-badge text-xs font-medium">成功</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                {requestDetails.length > 0 && (
                  <div className="flex items-center justify-between border-t border-[var(--paper-border)] px-4 py-3">
                    <p className="text-xs text-[var(--text-secondary)]">第 {requestPage} / {totalRequestPages} 页 · 共 {requestDetails.length} 条</p>
                    <div className="flex items-center gap-2">
                      <button onClick={() => setRequestPage(p => Math.max(1, p - 1))} disabled={requestPage === 1} className="xianxia-ghost-button rounded-full px-3 py-1.5 text-xs">上一页</button>
                      <button onClick={() => setRequestPage(p => Math.min(totalRequestPages, p + 1))} disabled={requestPage === totalRequestPages} className="xianxia-ghost-button rounded-full px-3 py-1.5 text-xs">下一页</button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'models' && (
              <div className="xianxia-shell p-6">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <span className="text-sm text-[var(--text-secondary)]">共 {modelStats.length} 个模型</span>
                  <div className="xianxia-tab-group">
                    <button onClick={() => setModelSortBy('tokens')} className={`xianxia-tab rounded-full px-3 py-1.5 text-xs font-medium ${modelSortBy === 'tokens' ? 'xianxia-tab-active' : ''}`}>按用量</button>
                    <button onClick={() => setModelSortBy('recent')} className={`xianxia-tab rounded-full px-3 py-1.5 text-xs font-medium ${modelSortBy === 'recent' ? 'xianxia-tab-active' : ''}`}>按最近</button>
                  </div>
                </div>
                {modelStats.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[var(--text-secondary)]">暂无数据</p>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {modelStats.map(model => (
                      <div key={model.name} className="xianxia-card p-4">
                        <p className="truncate text-sm font-medium text-[var(--text-primary)]">{model.name}</p>
                        <div className="mt-3 flex items-end justify-between gap-4">
                          <div>
                            <p className="text-2xl font-semibold text-[var(--text-primary)]">{model.requests}</p>
                            <p className="text-xs text-[var(--text-secondary)]">次请求</p>
                          </div>
                          <div className="text-right">
                            <p className="text-lg font-medium text-[var(--text-secondary)]">{formatTokens(model.tokens)}</p>
                            <p className="text-xs text-[var(--text-secondary)]">tokens</p>
                          </div>
                        </div>
                        <div className="mt-3 space-y-1 text-xs">
                          <p className="text-[var(--success)]">{model.success} 次成功</p>
                          {model.failed > 0 && <p className="text-[var(--danger)]">{model.failed} 次失败</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'daily' && (
              <div className="xianxia-shell p-6">
                {dailyStats.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[var(--text-secondary)]">暂无数据</p>
                ) : (
                  <div className="space-y-3">
                    {dailyStats.map(day => (
                      <div key={day.date} className="xianxia-card flex items-center justify-between p-4">
                        <div>
                          <p className="text-base font-medium text-[var(--text-primary)]">{day.date}</p>
                          <p className="text-sm text-[var(--text-secondary)]">{formatTokens(day.tokens)} tokens</p>
                        </div>
                        <div className="text-right">
                          <p className="text-2xl font-semibold text-[var(--text-primary)]">{day.count}</p>
                          <p className="text-xs text-[var(--text-secondary)]">次请求</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'pricing' && (
              <div className="xianxia-shell p-6">
                <div className="mb-6">
                  <h3 className="xianxia-title mb-3 text-lg text-[var(--text-primary)]">设置模型费用</h3>
                  <div className="flex flex-col gap-3 xl:flex-row xl:items-end">
                    <div className="flex-1">
                      <label className="mb-1 block text-xs text-[var(--text-secondary)]">选择模型</label>
                      <select
                        value={selectedModel}
                        onChange={e => {
                          setSelectedModel(e.target.value)
                          const existing = modelPricing[e.target.value]
                          if (existing) {
                            setInputPrice(existing.inputPrice.toString())
                            setOutputPrice(existing.outputPrice.toString())
                          } else {
                            setInputPrice('')
                            setOutputPrice('')
                          }
                        }}
                        className="w-full rounded-2xl px-3 py-2 text-sm"
                      >
                        <option value="">选择模型...</option>
                        {getAvailableModels().map(model => (
                          <option key={model} value={model}>{model}</option>
                        ))}
                      </select>
                    </div>
                    <div className="xl:w-32">
                      <label className="mb-1 block text-xs text-[var(--text-secondary)]">输入 ($/M)</label>
                      <input type="number" step="0.01" value={inputPrice} onChange={e => setInputPrice(e.target.value)} placeholder="0.00" className="w-full rounded-2xl px-3 py-2 text-sm" />
                    </div>
                    <div className="xl:w-32">
                      <label className="mb-1 block text-xs text-[var(--text-secondary)]">输出 ($/M)</label>
                      <input type="number" step="0.01" value={outputPrice} onChange={e => setOutputPrice(e.target.value)} placeholder="0.00" className="w-full rounded-2xl px-3 py-2 text-sm" />
                    </div>
                    <button onClick={handleSavePricing} disabled={!selectedModel} className="xianxia-primary-button rounded-full px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50">保存</button>
                  </div>
                </div>

                {Object.keys(modelPricing).length > 0 ? (
                  <div>
                    <h3 className="xianxia-title mb-3 text-lg text-[var(--text-primary)]">已设置的模型 ({Object.keys(modelPricing).length})</h3>
                    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {Object.entries(modelPricing).map(([model, pricing]) => (
                        <div key={model} className="xianxia-card flex items-center justify-between gap-3 p-4">
                          <div>
                            <p className="truncate text-sm font-medium text-[var(--text-primary)]">{model}</p>
                            <p className="mt-1 text-xs text-[var(--text-secondary)]">输入: ${pricing.inputPrice}/M · 输出: ${pricing.outputPrice}/M</p>
                          </div>
                          <button onClick={() => handleDeletePricing(model)} className="xianxia-danger-badge text-xs font-medium">删除</button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-[var(--text-secondary)]">暂未设置模型价格。</p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export default App
