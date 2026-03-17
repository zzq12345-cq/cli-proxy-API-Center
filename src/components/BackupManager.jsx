import { useState, useEffect } from 'react'

function BackupManager({ onClose }) {
  const [backups, setBackups] = useState([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [restoring, setRestoring] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [error, setError] = useState('')

  const fetchBackups = async () => {
    try {
      const res = await fetch('/api/backup/list')
      if (res.ok) {
        setBackups(await res.json())
      }
    } catch (e) {
      console.error('获取备份列表失败:', e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchBackups()
  }, [])

  const handleCreateBackup = async () => {
    setCreating(true)
    setError('')
    try {
      const res = await fetch('/api/backup/create', { method: 'POST' })
      if (res.ok) {
        await fetchBackups()
      } else {
        const data = await res.json()
        setError(data.error || '创建备份失败')
      }
    } catch (e) {
      setError('创建备份失败: ' + e.message)
    } finally {
      setCreating(false)
    }
  }

  const handleRestore = async (filename) => {
    if (!confirm(`确定要从 ${filename} 恢复吗？当前配置将被覆盖。`)) {
      return
    }

    setRestoring(filename)
    setError('')
    try {
      const res = await fetch('/api/backup/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename })
      })
      if (res.ok) {
        alert('恢复成功！页面将刷新以应用更改。')
        window.location.reload()
      } else {
        const data = await res.json()
        setError(data.error || '恢复失败')
      }
    } catch (e) {
      setError('恢复失败: ' + e.message)
    } finally {
      setRestoring(null)
    }
  }

  const handleDelete = async (filename) => {
    if (!confirm(`确定要删除备份 ${filename} 吗？`)) {
      return
    }

    setDeleting(filename)
    try {
      const res = await fetch(`/api/backup/${encodeURIComponent(filename)}`, {
        method: 'DELETE'
      })
      if (res.ok) {
        await fetchBackups()
      }
    } catch (e) {
      console.error('删除失败:', e)
    } finally {
      setDeleting(null)
    }
  }

  const handleDownload = (filename) => {
    window.open(`/api/backup/download/${encodeURIComponent(filename)}`, '_blank')
  }

  const formatSize = (bytes) => {
    if (bytes < 1024) return bytes + ' B'
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
  }

  const formatDate = (isoString) => {
    return new Date(isoString).toLocaleString('zh-CN')
  }

  if (loading) {
    return (
      <div className="p-6 text-center">
        <div className="inline-block w-6 h-6 border-2 border-[var(--border-color)] border-t-[var(--accent)] rounded-full animate-spin"></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* 创建备份 */}
      <div className="flex items-center justify-between">
        <div>
          <h4 className="text-sm font-medium text-[var(--text-primary)]">创建备份</h4>
          <p className="text-xs text-[var(--text-secondary)] mt-1">备份当前所有配置和数据</p>
        </div>
        <button
          onClick={handleCreateBackup}
          disabled={creating}
          className="px-4 py-2 text-sm font-medium text-white bg-[var(--accent)] rounded-lg hover:bg-[var(--accent-hover)] transition-colors disabled:opacity-50"
        >
          {creating ? '创建中...' : '创建备份'}
        </button>
      </div>

      {error && (
        <div className="p-3 bg-[var(--danger)]/10 border border-[var(--danger)]/30 rounded-lg">
          <p className="text-sm text-[var(--danger)]">{error}</p>
        </div>
      )}

      {/* 备份列表 */}
      <div>
        <h4 className="text-sm font-medium text-[var(--text-secondary)] mb-3">备份列表</h4>
        <div className="space-y-2 max-h-80 overflow-y-auto">
          {backups.map(backup => (
            <div
              key={backup.filename}
              className="flex items-center justify-between p-3 bg-[var(--bg-secondary)] rounded-lg"
            >
              <div>
                <p className="text-sm font-medium text-[var(--text-primary)]">{backup.filename}</p>
                <p className="text-xs text-[var(--text-tertiary)]">
                  {formatDate(backup.createdAt)} · {formatSize(backup.size)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleDownload(backup.filename)}
                  className="p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] rounded-lg transition-colors"
                  title="下载"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                </button>
                <button
                  onClick={() => handleRestore(backup.filename)}
                  disabled={restoring === backup.filename}
                  className="p-2 text-[var(--success)] hover:bg-[var(--success)]/10 rounded-lg transition-colors disabled:opacity-50"
                  title="恢复"
                >
                  {restoring === backup.filename ? (
                    <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                  )}
                </button>
                <button
                  onClick={() => handleDelete(backup.filename)}
                  disabled={deleting === backup.filename}
                  className="p-2 text-[var(--danger)] hover:bg-[var(--danger)]/10 rounded-lg transition-colors disabled:opacity-50"
                  title="删除"
                >
                  {deleting === backup.filename ? (
                    <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  )}
                </button>
              </div>
            </div>
          ))}
          {backups.length === 0 && (
            <p className="text-center text-[var(--text-tertiary)] py-8">暂无备份</p>
          )}
        </div>
      </div>
    </div>
  )
}

export default BackupManager
