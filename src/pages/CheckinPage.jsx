import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import SiteCard from '../components/SiteCard'
import SiteManager from '../components/SiteManager'
import AutoCheckinSettings from '../components/AutoCheckinSettings'
import BackupManager from '../components/BackupManager'
import ThemeToggle from '../components/ThemeToggle'

function CheckinPage() {
  const [sites, setSites] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showCheckinManager, setShowCheckinManager] = useState(false)
  const [showAutoCheckin, setShowAutoCheckin] = useState(false)
  const [showBackup, setShowBackup] = useState(false)

  const fetchSites = async () => {
    try {
      const res = await fetch('/api/sites')
      if (res.ok) {
        const data = await res.json()
        setSites(data)
      }
    } catch (e) {
      setError('加载站点失败')
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchSites()
  }, [])

  const handleCheckin = async (siteName) => {
    try {
      const res = await fetch(`/api/checkin/${encodeURIComponent(siteName)}`, {
        method: 'POST'
      })
      if (res.ok) {
        fetchSites()
      }
    } catch (e) {
      console.error('签到失败:', e)
    }
  }

  const checkedCount = sites.filter(s => s.checkedIn).length

  return (
    <div className="xianxia-page min-h-screen bg-[var(--bg-primary)] px-6 pb-24 pt-10">
      <div className="mx-auto max-w-7xl space-y-8">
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
            <h1 className="xianxia-title text-3xl text-[var(--text-primary)] md:text-4xl">签到中心</h1>
            <p className="mt-2 text-sm text-[var(--text-secondary)] md:text-base">
              {sites.length > 0 ? `今日已签到 ${checkedCount}/${sites.length} 个站点` : '管理你的 API 站点签到'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setShowAutoCheckin(true)}
              className="xianxia-ghost-button inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              自动签到
            </button>
            <button
              onClick={() => setShowBackup(true)}
              className="xianxia-ghost-button inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
              </svg>
              备份
            </button>
            <ThemeToggle />
          </div>
        </div>

        {loading && (
          <div className="xianxia-shell text-center py-20">
            <div className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-[var(--border-color)] border-t-[var(--accent)]"></div>
            <p className="mt-4 text-[var(--text-secondary)]">加载中...</p>
          </div>
        )}

        {error && (
          <div className="xianxia-shell text-center py-20 text-[var(--danger)]">
            <p>{error}</p>
          </div>
        )}

        {!loading && !error && sites.length === 0 && (
          <div className="xianxia-hero text-center py-20">
            <p className="xianxia-title text-xl text-[var(--text-primary)]">暂无签到站点</p>
            <p className="mt-3 text-sm text-[var(--text-secondary)]">点击右下角「签到管理」添加需要签到的站点</p>
          </div>
        )}

        {!loading && !error && sites.length > 0 && (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {sites.map((site, index) => (
              <SiteCard
                key={site.name}
                site={site}
                onCheckin={handleCheckin}
                index={index}
              />
            ))}
          </div>
        )}

        <button
          onClick={() => setShowCheckinManager(true)}
          className="xianxia-primary-button fixed bottom-8 right-8 inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-medium shadow-lg"
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
          </svg>
          签到管理
        </button>
      </div>

      {showCheckinManager && (
        <SiteManager
          onClose={() => setShowCheckinManager(false)}
          onUpdate={fetchSites}
        />
      )}

      {showAutoCheckin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowAutoCheckin(false)}></div>
          <div className="xianxia-modal relative w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--paper-border)] px-6 py-4">
              <h2 className="xianxia-title text-lg text-[var(--text-primary)]">自动签到设置</h2>
              <button
                onClick={() => setShowAutoCheckin(false)}
                className="xianxia-ghost-button flex h-8 w-8 items-center justify-center rounded-full"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="max-h-[70vh] overflow-y-auto p-6">
              <AutoCheckinSettings onClose={() => setShowAutoCheckin(false)} />
            </div>
          </div>
        </div>
      )}

      {showBackup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowBackup(false)}></div>
          <div className="xianxia-modal relative w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--paper-border)] px-6 py-4">
              <h2 className="xianxia-title text-lg text-[var(--text-primary)]">备份与恢复</h2>
              <button
                onClick={() => setShowBackup(false)}
                className="xianxia-ghost-button flex h-8 w-8 items-center justify-center rounded-full"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="max-h-[70vh] overflow-y-auto p-6">
              <BackupManager onClose={() => setShowBackup(false)} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default CheckinPage
