import { useState, useEffect } from 'react'

function ConfigManager({ onClose, onUpdate }) {
  const [sites, setSites] = useState([])
  const [loading, setLoading] = useState(true)
  const [editingSite, setEditingSite] = useState(null)
  const [showAddForm, setShowAddForm] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [formData, setFormData] = useState({
    name: '',
    'base-url': '',
    'api-key-entries': [{ 'api-key': '' }],
    models: []
  })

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
  }, [])

  const resetForm = () => {
    setFormData({
      name: '',
      'base-url': '',
      'api-key-entries': [{ 'api-key': '' }],
      models: []
    })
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
        onUpdate()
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
        onUpdate()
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
        onUpdate()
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

  const renderForm = (isEditing = false, originalName = '') => (
    <div className="space-y-4 rounded-xl bg-[var(--bg-secondary)] p-4">
      <div>
        <label className="mb-1 block text-sm text-[var(--text-secondary)]">站点名称</label>
        <input
          type="text"
          value={formData.name}
          onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
          className="w-full rounded-xl px-3 py-2 text-sm"
          placeholder="如: my-api"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm text-[var(--text-secondary)]">Base URL</label>
        <input
          type="text"
          value={formData['base-url']}
          onChange={e => setFormData(prev => ({ ...prev, 'base-url': e.target.value }))}
          className="w-full rounded-xl px-3 py-2 text-sm"
          placeholder="如: https://api.example.com/v1"
        />
      </div>
      <div>
        <label className="mb-1 block text-sm text-[var(--text-secondary)]">API Keys</label>
        <div className="space-y-2">
          {formData['api-key-entries'].map((entry, index) => (
            <div key={index} className="flex gap-2">
              <input
                type="text"
                value={entry['api-key']}
                onChange={e => updateApiKey(index, e.target.value)}
                className="flex-1 rounded-xl px-3 py-2 font-mono text-sm"
                placeholder="sk-..."
              />
              {formData['api-key-entries'].length > 1 && (
                <button
                  onClick={() => removeApiKey(index)}
                  className="rounded-lg px-2 text-[var(--danger)] transition-colors hover:bg-[var(--danger)]/10"
                >
                  ✕
                </button>
              )}
            </div>
          ))}
          <button
            onClick={addApiKey}
            className="text-sm text-[var(--accent)] hover:underline"
          >
            + 添加 API Key
          </button>
        </div>
      </div>

      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}

      <div className="flex gap-2 pt-2">
        {isEditing ? (
          <>
            <button
              onClick={() => handleUpdateSite(originalName)}
              className="xianxia-primary-button flex-1 rounded-xl px-4 py-2 text-sm font-medium"
            >
              保存修改
            </button>
            <button
              onClick={() => { setEditingSite(null); resetForm(); }}
              className="xianxia-ghost-button rounded-xl px-4 py-2 text-sm"
            >
              取消
            </button>
          </>
        ) : (
          <>
            <button
              onClick={handleAddSite}
              className="xianxia-primary-button flex-1 rounded-xl px-4 py-2 text-sm font-medium"
            >
              添加站点
            </button>
            <button
              onClick={() => { setShowAddForm(false); resetForm(); }}
              className="xianxia-ghost-button rounded-xl px-4 py-2 text-sm"
            >
              取消
            </button>
          </>
        )}
      </div>
    </div>
  )

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose}></div>

      <div className="xianxia-modal relative w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col">
        {/* 头部 */}
        <div className="flex items-center justify-between p-6 border-b border-[var(--paper-border)]">
          <div>
            <h2 className="xianxia-title text-lg text-[var(--text-primary)]">管理站点配置</h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">编辑 cli-proxy config.yaml</p>
          </div>
          <button
            onClick={onClose}
            className="xianxia-ghost-button flex h-8 w-8 items-center justify-center rounded-full"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* 警告提示 */}
        <div className="mx-6 mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
          <p className="flex items-center gap-2 text-sm text-amber-600 dark:text-amber-400">
            <svg className="h-4 w-4 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            此操作将直接修改 cli-proxy 配置文件，请谨慎操作
          </p>
        </div>

        {success && (
          <div className="mx-6 mt-4 rounded-xl border border-[var(--success)]/30 bg-[var(--success)]/10 p-3">
            <p className="text-sm text-[var(--success)]">{success}</p>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {loading ? (
            <div className="py-10 text-center">
              <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-[var(--border-color)] border-t-[var(--accent)]"></div>
            </div>
          ) : (
            <>
              {/* 添加新站点按钮 */}
              {!showAddForm && !editingSite && (
                <button
                  onClick={() => { setShowAddForm(true); resetForm(); }}
                  className="w-full rounded-xl border-2 border-dashed border-[var(--accent)]/30 p-4 text-[var(--accent)] transition-colors hover:bg-[var(--accent)]/10 flex items-center justify-center gap-2"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                  </svg>
                  添加新站点
                </button>
              )}

              {/* 添加表单 */}
              {showAddForm && renderForm(false)}

              {/* 站点列表 */}
              <div className="space-y-3">
                {sites.map(site => (
                  <div key={site.name} className="xianxia-card rounded-xl p-4">
                    {editingSite === site.name ? (
                      renderForm(true, site.name)
                    ) : (
                      <>
                        <div className="flex items-start justify-between">
                          <div className="min-w-0 flex-1">
                            <h4 className="font-medium text-[var(--text-primary)]">{site.name}</h4>
                            <p className="mt-1 truncate text-xs text-[var(--text-secondary)]">{site['base-url']}</p>
                            <p className="mt-1 text-xs text-[var(--text-tertiary)]">
                              {site['api-key-entries']?.length || 0} 个 API Key · {site.models?.length || 0} 个模型
                            </p>
                          </div>
                          <div className="ml-3 flex gap-2">
                            <button
                              onClick={() => startEditing(site)}
                              className="rounded-lg px-3 py-1.5 text-sm text-[var(--accent)] transition-colors hover:bg-[var(--accent)]/10"
                            >
                              编辑
                            </button>
                            <button
                              onClick={() => handleDeleteSite(site.name)}
                              className="rounded-lg px-3 py-1.5 text-sm text-[var(--danger)] transition-colors hover:bg-[var(--danger)]/10"
                            >
                              删除
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default ConfigManager
