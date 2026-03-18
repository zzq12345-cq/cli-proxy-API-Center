import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import ThemeToggle from '../components/ThemeToggle'

function ConfigPage() {
  const [sites, setSites] = useState([])
  const [loading, setLoading] = useState(true)
  const [editingSite, setEditingSite] = useState(null)
  const [showAddForm, setShowAddForm] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const navigate = useNavigate()

  const [formData, setFormData] = useState({
    name: '',
    'base-url': '',
    'api-key-entries': [{ 'api-key': '' }],
    models: []
  })

  const [newModel, setNewModel] = useState({ name: '', alias: '' })
  const [availableModels, setAvailableModels] = useState([])
  const [showNameSuggestions, setShowNameSuggestions] = useState(false)
  const [showAliasSuggestions, setShowAliasSuggestions] = useState(false)

  const getFilteredModels = (input) => {
    if (!input) return []
    const lower = input.toLowerCase()
    return availableModels
      .filter(m => m.toLowerCase().includes(lower))
      .slice(0, 5)
  }

  const fetchAvailableModels = async () => {
    try {
      const res = await fetch('/api/usage')
      if (res.ok) {
        const data = await res.json()
        const models = new Set()
        if (data.usage?.apis) {
          Object.values(data.usage.apis).forEach(api => {
            if (api.models) {
              Object.keys(api.models).forEach(m => models.add(m))
            }
          })
        }
        setAvailableModels([...models].sort())
      }
    } catch (e) {
      console.error('获取模型列表失败:', e)
    }
  }

  const fetchSites = async () => {
    try {
      const res = await fetch('/api/config/sites')
      if (res.ok) {
        const data = await res.json()
        setSites(data)
      }
    } catch (e) {
      console.error('加载站点失败:', e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchSites()
    fetchAvailableModels()
  }, [])

  const resetForm = () => {
    setFormData({
      name: '',
      'base-url': '',
      'api-key-entries': [{ 'api-key': '' }],
      models: []
    })
    setNewModel({ name: '', alias: '' })
    setError('')
  }

  const handleAddSite = async () => {
    setError('')
    if (!formData.name.trim() || !formData['base-url'].trim()) {
      setError('站点名称和地址不能为空')
      return
    }

    try {
      const res = await fetch('/api/config/sites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      })
      const data = await res.json()
      if (res.ok) {
        setSuccess('站点添加成功')
        setShowAddForm(false)
        resetForm()
        fetchSites()
        setTimeout(() => setSuccess(''), 3000)
      } else {
        setError(data.error || '添加失败')
      }
    } catch (e) {
      setError('添加失败: ' + e.message)
    }
  }

  const handleUpdateSite = async (siteName) => {
    setError('')
    try {
      const res = await fetch(`/api/config/sites/${encodeURIComponent(siteName)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      })
      const data = await res.json()
      if (res.ok) {
        setSuccess('站点更新成功')
        setEditingSite(null)
        resetForm()
        fetchSites()
        setTimeout(() => setSuccess(''), 3000)
      } else {
        setError(data.error || '更新失败')
      }
    } catch (e) {
      setError('更新失败: ' + e.message)
    }
  }

  const handleDeleteSite = async (siteName) => {
    if (!confirm(`确定要删除站点 "${siteName}" 吗？此操作将修改 cli-proxy 配置文件！`)) {
      return
    }

    try {
      const res = await fetch(`/api/config/sites/${encodeURIComponent(siteName)}`, {
        method: 'DELETE'
      })
      if (res.ok) {
        setSuccess('站点删除成功')
        fetchSites()
        setTimeout(() => setSuccess(''), 3000)
      } else {
        const data = await res.json()
        setError(data.error || '删除失败')
      }
    } catch (e) {
      setError('删除失败: ' + e.message)
    }
  }

  const startEditing = (site) => {
    setEditingSite(site.name)
    setFormData({
      name: site.name,
      'base-url': site['base-url'],
      'api-key-entries': site['api-key-entries'] || [{ 'api-key': '' }],
      models: site.models || []
    })
    setShowAddForm(false)
    setError('')
  }

  const addApiKey = () => {
    setFormData(prev => ({
      ...prev,
      'api-key-entries': [...prev['api-key-entries'], { 'api-key': '' }]
    }))
  }

  const removeApiKey = (index) => {
    setFormData(prev => ({
      ...prev,
      'api-key-entries': prev['api-key-entries'].filter((_, i) => i !== index)
    }))
  }

  const updateApiKey = (index, value) => {
    setFormData(prev => ({
      ...prev,
      'api-key-entries': prev['api-key-entries'].map((entry, i) =>
        i === index ? { 'api-key': value } : entry
      )
    }))
  }

  const addModel = () => {
    if (!newModel.name.trim()) return
    setFormData(prev => ({
      ...prev,
      models: [...prev.models, { name: newModel.name, alias: newModel.alias || '' }]
    }))
    setNewModel({ name: '', alias: '' })
  }

  const removeModel = (index) => {
    setFormData(prev => ({
      ...prev,
      models: prev.models.filter((_, i) => i !== index)
    }))
  }

  const updateModel = (index, field, value) => {
    setFormData(prev => ({
      ...prev,
      models: prev.models.map((model, i) =>
        i === index ? { ...model, [field]: value } : model
      )
    }))
  }

  const renderForm = (isEditing = false, originalName = '') => (
    <div className="xianxia-card space-y-6 rounded-[28px] p-6">
      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <label className="mb-2 block text-sm text-[var(--text-secondary)]">站点名称</label>
          <input
            type="text"
            value={formData.name}
            onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
            className="w-full rounded-2xl px-4 py-3 text-sm"
            placeholder="如: my-api"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm text-[var(--text-secondary)]">Base URL</label>
          <input
            type="text"
            value={formData['base-url']}
            onChange={e => setFormData(prev => ({ ...prev, 'base-url': e.target.value }))}
            className="w-full rounded-2xl px-4 py-3 text-sm"
            placeholder="如: https://api.example.com/v1"
          />
        </div>
      </div>

      <div>
        <label className="mb-2 block text-sm text-[var(--text-secondary)]">API Keys</label>
        <div className="space-y-2">
          {formData['api-key-entries'].map((entry, index) => (
            <div key={index} className="flex gap-2">
              <input
                type="text"
                value={entry['api-key']}
                onChange={e => updateApiKey(index, e.target.value)}
                className="flex-1 rounded-2xl px-4 py-3 font-mono text-sm"
                placeholder="sk-..."
              />
              {formData['api-key-entries'].length > 1 && (
                <button
                  onClick={() => removeApiKey(index)}
                  className="xianxia-danger-badge rounded-full px-3 transition-colors"
                >
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
              )}
            </div>
          ))}
          <button
            onClick={addApiKey}
            className="xianxia-chip inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-sm"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
            </svg>
            添加 API Key
          </button>
        </div>
      </div>

      <div>
        <label className="mb-2 block text-sm text-[var(--text-secondary)]">模型配置</label>
        <div className="space-y-2">
          {formData.models.map((model, index) => (
            <div key={index} className="xianxia-card flex items-center gap-2 rounded-2xl p-3">
              <div className="grid flex-1 grid-cols-2 gap-2">
                <input
                  type="text"
                  value={model.name}
                  onChange={e => updateModel(index, 'name', e.target.value)}
                  className="rounded-xl px-3 py-2 text-sm"
                  placeholder="模型名称"
                />
                <input
                  type="text"
                  value={model.alias || ''}
                  onChange={e => updateModel(index, 'alias', e.target.value)}
                  className="rounded-xl px-3 py-2 text-sm"
                  placeholder="别名 (可选)"
                />
              </div>
              <button
                onClick={() => removeModel(index)}
                className="xianxia-danger-badge rounded-full p-2 transition-colors"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          ))}

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={newModel.name}
                onChange={e => {
                  setNewModel(prev => ({ ...prev, name: e.target.value }))
                  setShowNameSuggestions(true)
                }}
                onFocus={() => setShowNameSuggestions(true)}
                onBlur={() => setTimeout(() => setShowNameSuggestions(false), 150)}
                className="w-full rounded-xl px-3 py-2 text-sm"
                placeholder="新模型名称"
              />
              {showNameSuggestions && getFilteredModels(newModel.name).length > 0 && (
                <div className="absolute z-10 mt-1 w-full overflow-hidden rounded-xl border border-[var(--paper-border)] bg-[var(--bg-card)] shadow-lg">
                  {getFilteredModels(newModel.name).map(m => (
                    <button
                      key={m}
                      type="button"
                      onMouseDown={() => {
                        setNewModel(prev => ({ ...prev, name: m }))
                        setShowNameSuggestions(false)
                      }}
                      className="w-full truncate px-3 py-2 text-left text-sm text-[var(--text-primary)] transition-colors hover:bg-white/10"
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="relative flex-1">
              <input
                type="text"
                value={newModel.alias}
                onChange={e => {
                  setNewModel(prev => ({ ...prev, alias: e.target.value }))
                  setShowAliasSuggestions(true)
                }}
                onFocus={() => setShowAliasSuggestions(true)}
                onBlur={() => setTimeout(() => setShowAliasSuggestions(false), 150)}
                className="w-full rounded-xl px-3 py-2 text-sm"
                placeholder="别名 (可选)"
              />
              {showAliasSuggestions && getFilteredModels(newModel.alias).length > 0 && (
                <div className="absolute z-10 mt-1 w-full overflow-hidden rounded-xl border border-[var(--paper-border)] bg-[var(--bg-card)] shadow-lg">
                  {getFilteredModels(newModel.alias).map(m => (
                    <button
                      key={m}
                      type="button"
                      onMouseDown={() => {
                        setNewModel(prev => ({ ...prev, alias: m }))
                        setShowAliasSuggestions(false)
                      }}
                      className="w-full truncate px-3 py-2 text-left text-sm text-[var(--text-primary)] transition-colors hover:bg-white/10"
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button onClick={addModel} className="xianxia-chip rounded-full px-4 py-2 text-sm">添加</button>
          </div>
        </div>
      </div>

      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}

      <div className="flex gap-3 pt-2">
        {isEditing ? (
          <>
            <button onClick={() => handleUpdateSite(originalName)} className="xianxia-primary-button flex-1 rounded-full px-6 py-3 text-sm font-medium">保存修改</button>
            <button onClick={() => { setEditingSite(null); resetForm(); }} className="xianxia-ghost-button rounded-full px-6 py-3 text-sm font-medium">取消</button>
          </>
        ) : (
          <>
            <button onClick={handleAddSite} className="xianxia-primary-button flex-1 rounded-full px-6 py-3 text-sm font-medium">添加站点</button>
            <button onClick={() => { setShowAddForm(false); resetForm(); }} className="xianxia-ghost-button rounded-full px-6 py-3 text-sm font-medium">取消</button>
          </>
        )}
      </div>
    </div>
  )

  return (
    <div className="xianxia-page min-h-screen bg-[var(--bg-primary)] px-6 pb-20 pt-10">
      <div className="mx-auto max-w-6xl space-y-8">
        <div className="xianxia-topbar flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <Link
              to="/"
              className="mb-4 inline-flex items-center gap-2 text-sm text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
              返回主页
            </Link>
            <h1 className="xianxia-title text-3xl text-[var(--text-primary)] md:text-4xl">站点配置管理</h1>
            <p className="mt-2 text-sm text-[var(--text-secondary)] md:text-base">编辑 cli-proxy config.yaml 中的 openai-compatibility 配置</p>
          </div>
          <ThemeToggle />
        </div>

        {success && (
          <div className="xianxia-success-badge flex items-center gap-2 rounded-full px-4 py-3">
            <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
            {success}
          </div>
        )}

        {loading ? (
          <div className="xianxia-shell text-center py-20">
            <div className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-[var(--border-color)] border-t-[var(--accent)]"></div>
            <p className="mt-4 text-[var(--text-secondary)]">加载中...</p>
          </div>
        ) : (
          <div className="space-y-4">
            {!showAddForm && !editingSite && (
              <button
                onClick={() => { setShowAddForm(true); resetForm(); }}
                className="xianxia-ghost-button flex w-full items-center justify-center gap-2 rounded-[28px] p-5 text-sm font-medium"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
                添加新站点
              </button>
            )}

            {showAddForm && renderForm(false)}

            {sites.map(site => (
              <div key={site.name} className="xianxia-shell overflow-hidden rounded-[28px]">
                {editingSite === site.name ? (
                  <div className="p-6">{renderForm(true, site.name)}</div>
                ) : (
                  <div className="p-6">
                    <div className="mb-4 flex items-start justify-between gap-4">
                      <div>
                        <h3 className="xianxia-title text-lg text-[var(--text-primary)]">{site.name}</h3>
                        <p className="mt-1 font-mono text-sm text-[var(--text-secondary)]">{site['base-url']}</p>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => startEditing(site)} className="xianxia-ghost-button inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm">
                          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                          编辑
                        </button>
                        <button onClick={() => handleDeleteSite(site.name)} className="xianxia-danger-badge inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm">
                          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                          删除
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="rounded-2xl p-4" style={{ background: 'rgba(255,255,255,0.2)' }}>
                        <h4 className="mb-2 flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                          </svg>
                          API Keys ({site['api-key-entries']?.length || 0})
                        </h4>
                        <div className="space-y-1">
                          {(site['api-key-entries'] || []).map((entry, i) => (
                            <p key={i} className="truncate font-mono text-xs text-[var(--text-tertiary)]">
                              {entry['api-key'] ? `${entry['api-key'].slice(0, 10)}...${entry['api-key'].slice(-4)}` : '(空)'}
                            </p>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-2xl p-4" style={{ background: 'rgba(255,255,255,0.2)' }}>
                        <h4 className="mb-2 flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
                          </svg>
                          模型 ({site.models?.length || 0})
                        </h4>
                        <div className="max-h-24 space-y-1 overflow-y-auto">
                          {(site.models || []).map((model, i) => (
                            <p key={i} className="text-xs text-[var(--text-primary)]">
                              {model.name}
                              {model.alias && <span className="text-[var(--text-tertiary)]"> → {model.alias}</span>}
                            </p>
                          ))}
                          {(!site.models || site.models.length === 0) && (
                            <p className="text-xs text-[var(--text-tertiary)]">暂无模型配置</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default ConfigPage
