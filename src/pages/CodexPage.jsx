import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import ThemeToggle from '../components/ThemeToggle'

const ITEMS_PER_PAGE = 12

function CodexPage() {
  const [accounts, setAccounts] = useState([])
  const [loading, setLoading] = useState(true)
  const [checkingStatus, setCheckingStatus] = useState(false)
  const [checkingQuota, setCheckingQuota] = useState(false)
  const [results, setResults] = useState(null)
  const [page, setPage] = useState(1)
  const [showQuotaModal, setShowQuotaModal] = useState(false)
  const [showStatusResult, setShowStatusResult] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [showCleanModal, setShowCleanModal] = useState(false)
  const [cleanThreshold, setCleanThreshold] = useState({ quota: 20, days: 5 })

  const fetchAccounts = async () => {
    try {
      const res = await fetch('/api/codex/accounts')
      if (res.ok) {
        const data = await res.json()
        setAccounts(data)
      }
    } catch (e) {
      console.error('获取账号失败:', e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchAccounts()
  }, [])

  const handleCheckStatus = async () => {
    setCheckingStatus(true)
    setResults(null)

    try {
      const res = await fetch('/api/codex/check', { method: 'POST' })
      if (res.ok) {
        const data = await res.json()
        setResults({ type: 'status', ...data })
        if (data.invalidAccounts) {
          const invalidEmails = new Set(data.invalidAccounts.map(a => a.email))
          setAccounts(prev => prev.map(acc => ({
            ...acc,
            checkStatus: invalidEmails.has(acc.email) ? 'invalid' : 'valid'
          })))
        }
        setShowStatusResult({
          valid: data.valid || 0,
          invalid: data.invalid || 0,
          invalidAccounts: data.invalidAccounts || []
        })
      }
    } catch (e) {
      console.error('检查失败:', e)
    } finally {
      setCheckingStatus(false)
    }
  }

  const getCleanableAccounts = () => {
    const now = Date.now() / 1000
    const thresholdSeconds = cleanThreshold.days * 24 * 60 * 60
    return accounts.filter(acc => {
      if (acc.quota === undefined) return false
      if (acc.quota > cleanThreshold.quota) return false
      if (!acc.resetAt) return false
      const resetInSeconds = acc.resetAt - now
      return resetInSeconds > thresholdSeconds
    })
  }

  const handleCleanLowQuota = async () => {
    const toClean = getCleanableAccounts()
    if (toClean.length === 0) return

    setDeleting(true)
    try {
      const authIndexes = toClean.map(a => a.authIndex)
      const res = await fetch('/api/codex/delete-by-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ authIndexes })
      })
      if (res.ok) {
        const data = await res.json()
        setShowCleanModal(false)
        fetchAccounts()
        setResults({ type: 'clean', deleted: data.deleted })
      }
    } catch (e) {
      console.error('清除失败:', e)
    } finally {
      setDeleting(false)
    }
  }

  const handleDeleteInvalid = async () => {
    if (!showStatusResult?.invalidAccounts?.length) return
    setDeleting(true)

    try {
      const names = showStatusResult.invalidAccounts.map(a => a.name).filter(Boolean)
      const res = await fetch('/api/codex/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ names })
      })
      if (res.ok) {
        const data = await res.json()
        setShowStatusResult(null)
        fetchAccounts()
        setResults({ type: 'delete', deleted: data.deleted })
      }
    } catch (e) {
      console.error('删除失败:', e)
    } finally {
      setDeleting(false)
    }
  }

  const handleCheckQuota = async (pageCount) => {
    setShowQuotaModal(false)
    setCheckingQuota(true)
    setResults(null)

    let startIdx, endIdx
    if (pageCount === 'all') {
      startIdx = 0
      endIdx = accounts.length
    } else {
      const pages = parseInt(pageCount)
      startIdx = (page - 1) * ITEMS_PER_PAGE
      endIdx = Math.min(startIdx + pages * ITEMS_PER_PAGE, accounts.length)
    }

    const authIndexes = accounts.slice(startIdx, endIdx).map(a => a.authIndex).filter(Boolean)

    try {
      const res = await fetch('/api/codex/quota', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ authIndexes })
      })
      if (res.ok) {
        const data = await res.json()
        setResults({ type: 'quota', ...data })
        if (data.quotas) {
          setAccounts(prev => prev.map(acc => {
            const quota = data.quotas.find(q => q.authIndex === acc.authIndex)
            return quota ? {
              ...acc,
              quota: quota.completionQuota,
              usedPercent: quota.usedPercent,
              resetAt: quota.resetAt
            } : acc
          }))
        }
      }
    } catch (e) {
      console.error('检查配额失败:', e)
    } finally {
      setCheckingQuota(false)
    }
  }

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
            <h1 className="xianxia-title text-3xl text-[var(--text-primary)] md:text-4xl">CodeX 账号管理</h1>
            <p className="mt-2 text-sm text-[var(--text-secondary)] md:text-base">管理和检查 CodeX 账号有效性</p>
          </div>
          <ThemeToggle />
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={handleCheckStatus}
            disabled={checkingStatus || checkingQuota || accounts.length === 0}
            className="xianxia-primary-button inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50"
          >
            {checkingStatus ? (
              <>
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"></div>
                检查中...
              </>
            ) : (
              <>
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                检查账号状态
              </>
            )}
          </button>
          <button
            onClick={() => setShowQuotaModal(true)}
            disabled={checkingStatus || checkingQuota || accounts.length === 0}
            className="xianxia-ghost-button inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50"
          >
            {checkingQuota ? (
              <>
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--border-color)] border-t-[var(--accent)]"></div>
                检查中...
              </>
            ) : (
              <>
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
                检查账号配额
              </>
            )}
          </button>
          <button
            onClick={() => setShowCleanModal(true)}
            disabled={checkingStatus || checkingQuota || deleting}
            className="xianxia-danger-badge inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
            清除低配额
          </button>
        </div>

        {loading ? (
          <div className="xianxia-shell text-center py-20">
            <div className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-[var(--border-color)] border-t-[var(--accent)]"></div>
            <p className="mt-4 text-[var(--text-secondary)]">加载中...</p>
          </div>
        ) : accounts.length === 0 ? (
          <div className="xianxia-hero text-center py-20">
            <svg className="mx-auto mb-4 h-16 w-16 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
            </svg>
            <p className="xianxia-title text-xl text-[var(--text-primary)]">暂无 CodeX 账号</p>
            <p className="mt-3 text-sm text-[var(--text-secondary)]">请在 CLI-Proxy 中配置 CodeX 账号</p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <p className="text-sm text-[var(--text-secondary)]">共 {accounts.length} 个账号</p>
              {accounts.length > ITEMS_PER_PAGE && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="xianxia-ghost-button rounded-full px-3 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    上一页
                  </button>
                  <span className="text-sm text-[var(--text-secondary)]">
                    {page} / {Math.ceil(accounts.length / ITEMS_PER_PAGE)}
                  </span>
                  <button
                    onClick={() => setPage(p => Math.min(Math.ceil(accounts.length / ITEMS_PER_PAGE), p + 1))}
                    disabled={page >= Math.ceil(accounts.length / ITEMS_PER_PAGE)}
                    className="xianxia-ghost-button rounded-full px-3 py-1 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    下一页
                  </button>
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
              {accounts.slice((page - 1) * ITEMS_PER_PAGE, page * ITEMS_PER_PAGE).map((account, idx) => (
                <div
                  key={idx}
                  className={`xianxia-card flex min-h-[120px] flex-col rounded-[24px] p-5 transition-colors ${
                    account.checkStatus === 'invalid' ? 'border-[var(--danger)]/50' :
                    account.checkStatus === 'valid' ? 'border-[var(--success)]/50' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="flex-1 break-all font-mono text-sm text-[var(--text-primary)]" title={account.email}>
                      {account.email}
                    </p>
                    {account.checkStatus === 'valid' && (
                      <span className="xianxia-success-badge shrink-0 rounded-full px-2 py-0.5 text-xs">有效</span>
                    )}
                    {account.checkStatus === 'invalid' && (
                      <span className="xianxia-danger-badge shrink-0 rounded-full px-2 py-0.5 text-xs">无效</span>
                    )}
                  </div>
                  <div className="flex-1" />
                  <div className="mt-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs text-[var(--text-secondary)]">{account.planType || 'free'}</span>
                      {account.quota !== undefined && (
                        <span className="text-xs text-[var(--text-secondary)]">
                          剩余 {account.quota}%
                        </span>
                      )}
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-tertiary)]">
                      {account.quota !== undefined ? (
                        <div
                          className={`h-full rounded-full transition-all ${account.quota > 50 ? 'bg-[var(--success)]' : account.quota > 20 ? 'bg-[var(--warning)]' : 'bg-[var(--danger)]'}`}
                          style={{ width: `${account.quota}%` }}
                        />
                      ) : (
                        <div className="h-full w-full bg-[var(--bg-tertiary)]" />
                      )}
                    </div>
                    {account.resetAt && (
                      <p className="mt-1 text-[10px] text-[var(--text-tertiary)]">
                        重置: {new Date(account.resetAt * 1000).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {showQuotaModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setShowQuotaModal(false)}>
            <div className="xianxia-modal mx-4 w-full max-w-sm" onClick={e => e.stopPropagation()}>
              <h3 className="xianxia-title mb-2 text-lg text-[var(--text-primary)]">检查账号配额</h3>
              <p className="mb-4 text-sm text-[var(--text-secondary)]">选择要检查的范围（从当前页开始）</p>
              <p className="mb-4 text-xs text-[var(--warning)]">建议不要一次性检查太多，以免请求过多</p>
              <div className="space-y-2">
                <button onClick={() => handleCheckQuota(1)} className="xianxia-ghost-button w-full rounded-2xl px-4 py-3 text-left text-sm">检查 1 页 <span className="ml-2 text-[var(--text-secondary)]">({Math.min(ITEMS_PER_PAGE, accounts.length - (page - 1) * ITEMS_PER_PAGE)} 个账号)</span></button>
                <button onClick={() => handleCheckQuota(3)} className="xianxia-ghost-button w-full rounded-2xl px-4 py-3 text-left text-sm">检查 3 页 <span className="ml-2 text-[var(--text-secondary)]">({Math.min(ITEMS_PER_PAGE * 3, accounts.length - (page - 1) * ITEMS_PER_PAGE)} 个账号)</span></button>
                <button onClick={() => handleCheckQuota(5)} className="xianxia-ghost-button w-full rounded-2xl px-4 py-3 text-left text-sm">检查 5 页 <span className="ml-2 text-[var(--text-secondary)]">({Math.min(ITEMS_PER_PAGE * 5, accounts.length - (page - 1) * ITEMS_PER_PAGE)} 个账号)</span></button>
                <button onClick={() => handleCheckQuota('all')} className="xianxia-danger-badge w-full rounded-2xl px-4 py-3 text-left text-sm">检查全部 <span className="ml-2">({accounts.length} 个账号)</span></button>
              </div>
              <button onClick={() => setShowQuotaModal(false)} className="mt-4 w-full py-2 text-sm text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]">取消</button>
            </div>
          </div>
        )}

        {showStatusResult && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setShowStatusResult(null)}>
            <div className="xianxia-modal mx-4 w-full max-w-sm" onClick={e => e.stopPropagation()}>
              <h3 className="xianxia-title mb-4 text-lg text-[var(--text-primary)]">检查完成</h3>
              <div className="mb-6 space-y-3">
                <div className="xianxia-success-badge flex items-center justify-between rounded-2xl p-3">
                  <span>存活账号</span>
                  <span className="text-xl font-semibold">{showStatusResult.valid}</span>
                </div>
                <div className="xianxia-danger-badge flex items-center justify-between rounded-2xl p-3">
                  <span>死亡账号</span>
                  <span className="text-xl font-semibold">{showStatusResult.invalid}</span>
                </div>
              </div>
              {showStatusResult.invalid > 0 ? (
                <div className="space-y-2">
                  <button onClick={handleDeleteInvalid} disabled={deleting} className="xianxia-danger-badge w-full rounded-full py-3 text-sm font-medium disabled:opacity-50">
                    {deleting ? '删除中...' : `删除死号 (${showStatusResult.invalid} 个)`}
                  </button>
                  <button onClick={() => setShowStatusResult(null)} className="xianxia-ghost-button w-full rounded-full py-3 text-sm font-medium">暂不处理</button>
                </div>
              ) : (
                <button onClick={() => setShowStatusResult(null)} className="xianxia-primary-button w-full rounded-full py-3 text-sm font-medium">确定</button>
              )}
            </div>
          </div>
        )}

        {showCleanModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setShowCleanModal(false)}>
            <div className="xianxia-modal mx-4 w-full max-w-md" onClick={e => e.stopPropagation()}>
              <h3 className="xianxia-title mb-4 text-lg text-[var(--text-primary)]">清除低配额账号</h3>

              <div className="xianxia-muted-badge mb-4 rounded-2xl p-3">
                <div className="flex justify-between text-sm">
                  <span>总账号数</span>
                  <span className="font-medium">{accounts.length}</span>
                </div>
                <div className="mt-1 flex justify-between text-sm">
                  <span>已查配额</span>
                  <span className="font-medium">{accounts.filter(a => a.quota !== undefined).length}</span>
                </div>
              </div>

              <p className="mb-4 text-sm text-[var(--text-secondary)]">清除配额低且短期内不会恢复的账号：</p>

              <div className="mb-6 space-y-4">
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="text-sm text-[var(--text-primary)]">剩余配额</label>
                    <span className="text-sm font-semibold text-[var(--danger)]">&lt; {cleanThreshold.quota}%</span>
                  </div>
                  <input type="range" min="0" max="50" value={cleanThreshold.quota} onChange={e => setCleanThreshold(prev => ({ ...prev, quota: parseInt(e.target.value) }))} className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-tertiary)] [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[var(--accent)]" />
                </div>
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="text-sm text-[var(--text-primary)]">恢复还需</label>
                    <span className="text-sm font-semibold text-[var(--danger)]">&gt; {cleanThreshold.days} 天</span>
                  </div>
                  <input type="range" min="1" max="7" value={cleanThreshold.days} onChange={e => setCleanThreshold(prev => ({ ...prev, days: parseInt(e.target.value) }))} className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[var(--bg-tertiary)] [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[var(--accent)]" />
                </div>
              </div>

              <div className="xianxia-danger-badge mb-4 rounded-2xl p-3">
                <p className="text-sm">
                  符合条件: <span className="font-semibold">{getCleanableAccounts().length}</span> 个账号将被删除
                </p>
              </div>

              <div className="space-y-2">
                <button onClick={handleCleanLowQuota} disabled={deleting || getCleanableAccounts().length === 0} className="xianxia-danger-badge w-full rounded-full py-3 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50">
                  {deleting ? '删除中...' : `确认清除 (${getCleanableAccounts().length} 个)`}
                </button>
                <button onClick={() => setShowCleanModal(false)} className="xianxia-ghost-button w-full rounded-full py-3 text-sm font-medium">取消</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default CodexPage
