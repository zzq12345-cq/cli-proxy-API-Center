import { useState, useEffect } from 'react'

function SiteManager({ onClose, onUpdate }) {
  const [configSites, setConfigSites] = useState([])
  const [managedSites, setManagedSites] = useState([])
  const [loading, setLoading] = useState(true)
  const [editingSite, setEditingSite] = useState(null)
  const [directUrl, setDirectUrl] = useState('')

  const fetchData = async () => {
    try {
      const [configRes, sitesRes] = await Promise.all([
        fetch('/api/config-sites'),
        fetch('/api/sites')
      ])
      const configData = await configRes.json()
      const sitesData = await sitesRes.json()
      setConfigSites(configData)
      setManagedSites(sitesData)
    } catch (e) {
      console.error('加载数据失败:', e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [])

  const handleAddSite = async (site, customDirectUrl = '') => {
    try {
      const res = await fetch('/api/sites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: site.name, directUrl: customDirectUrl })
      })
      if (res.ok) {
        setEditingSite(null)
        setDirectUrl('')
        fetchData()
        onUpdate()
      }
    } catch (e) {
      console.error('添加失败:', e)
    }
  }

  const handleUpdateDirectUrl = async (siteName) => {
    try {
      await fetch(`/api/sites/${encodeURIComponent(siteName)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ directUrl })
      })
      setEditingSite(null)
      setDirectUrl('')
      fetchData()
      onUpdate()
    } catch (e) {
      console.error('更新失败:', e)
    }
  }

  const startEditing = (site) => {
    setEditingSite(site.name)
    setDirectUrl(site.directUrl || '')
  }

  const handleRemove = async (siteName) => {
    try {
      await fetch(`/api/sites/${encodeURIComponent(siteName)}`, {
        method: 'DELETE'
      })
      fetchData()
      onUpdate()
    } catch (e) {
      console.error('删除失败:', e)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50" onClick={onClose}></div>

      <div className="xianxia-modal relative w-full max-w-xl max-h-[80vh] overflow-hidden flex flex-col">
        {/* 头部 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--paper-border)]">
          <h2 className="xianxia-title text-lg text-[var(--text-primary)]">签到管理</h2>
          <button
            onClick={onClose}
            className="xianxia-ghost-button flex h-8 w-8 items-center justify-center rounded-full"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="xianxia-shell text-center py-10">
              <div className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-[var(--border-color)] border-t-[var(--accent)]"></div>
            </div>
          ) : (
            <>
              {/* 已添加的签到站点 */}
              <div>
                <h3 className="mb-3 text-sm font-medium text-[var(--text-secondary)]">已添加的签到站点</h3>
                {managedSites.length === 0 ? (
                  <p className="py-4 text-center text-sm text-[var(--text-tertiary)]">暂无站点，请从下方配置列表添加</p>
                ) : (
                  <div className="space-y-2">
                    {managedSites.map(site => (
                      <div key={site.name} className="xianxia-card rounded-2xl p-4">
                        <div className="mb-2 flex items-center justify-between">
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-[var(--text-primary)]">{site.name}</p>
                            <p className="truncate text-xs text-[var(--text-secondary)]">{site.baseUrl}</p>
                          </div>
                          <button
                            onClick={() => handleRemove(site.name)}
                            className="ml-3 rounded-lg px-3 py-1.5 text-sm text-[var(--danger)] transition-colors hover:bg-[var(--danger)]/10"
                          >
                            移除
                          </button>
                        </div>
                        {editingSite === site.name ? (
                          <div className="mt-3 flex gap-2">
                            <input
                              type="text"
                              placeholder="直达链接 (签到页面地址)"
                              value={directUrl}
                              onChange={e => setDirectUrl(e.target.value)}
                              className="flex-1 rounded-xl px-3 py-2 text-sm"
                            />
                            <button
                              onClick={() => handleUpdateDirectUrl(site.name)}
                              className="rounded-xl px-3 py-2 text-sm text-white transition-colors bg-[var(--accent)] hover:bg-[var(--accent-hover)]"
                            >
                              保存
                            </button>
                            <button
                              onClick={() => { setEditingSite(null); setDirectUrl(''); }}
                              className="rounded-xl px-3 py-2 text-sm text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-secondary)]"
                            >
                              取消
                            </button>
                          </div>
                        ) : (
                          <div className="mt-2 flex items-center gap-2">
                            <span className="text-xs text-[var(--text-secondary)]">直达链接:</span>
                            {site.directUrl ? (
                              <span className="flex-1 truncate text-xs text-[var(--text-primary)]">{site.directUrl}</span>
                            ) : (
                              <span className="text-xs text-[var(--text-tertiary)]">未设置</span>
                            )}
                            <button
                              onClick={() => startEditing(site)}
                              className="text-xs text-[var(--accent)] hover:underline"
                            >
                              编辑
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 从配置导入 */}
              <div>
                <h3 className="mb-3 text-sm font-medium text-[var(--text-secondary)]">从 cli-proxy 配置添加</h3>
                <div className="space-y-2">
                  {configSites.map(site => (
                    <div key={site.name} className="xianxia-card rounded-2xl p-3">
                      <div className="flex items-center justify-between">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-[var(--text-primary)]">{site.name}</p>
                          <p className="truncate text-xs text-[var(--text-secondary)]">{site.baseUrl}</p>
                        </div>
                        {site.added ? (
                          <span className="xianxia-badge ml-3">已添加</span>
                        ) : editingSite === `add-${site.name}` ? (
                          <button
                            onClick={() => { setEditingSite(null); setDirectUrl(''); }}
                            className="ml-3 rounded-lg px-3 py-1.5 text-sm text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-secondary)]"
                          >
                            取消
                          </button>
                        ) : (
                          <button
                            onClick={() => { setEditingSite(`add-${site.name}`); setDirectUrl(''); }}
                            className="xianxia-ghost-button ml-3 rounded-lg px-3 py-1.5 text-sm"
                          >
                            添加
                          </button>
                        )}
                      </div>
                      {editingSite === `add-${site.name}` && (
                        <div className="mt-3 flex gap-2">
                          <input
                            type="text"
                            placeholder="直达链接 (可选，如签到页面地址)"
                            value={directUrl}
                            onChange={e => setDirectUrl(e.target.value)}
                            className="flex-1 rounded-xl px-3 py-2 text-sm"
                          />
                          <button
                            onClick={() => handleAddSite(site, directUrl)}
                            className="rounded-xl px-4 py-2 text-sm text-white transition-colors bg-[var(--accent)] hover:bg-[var(--accent-hover)]"
                          >
                            确认添加
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default SiteManager
