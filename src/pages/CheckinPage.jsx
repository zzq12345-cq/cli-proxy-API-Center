import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import SiteCard from '../components/SiteCard'
import SiteManager from '../components/SiteManager'
import AutoCheckinSettings from '../components/AutoCheckinSettings'
import BackupManager from '../components/BackupManager'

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
    <div className="min-h-screen py-10 px-6 bg-[var(--bg-primary)]">
      <div className="max-w-7xl mx-auto">
        {/* 头部 */}
        <div className="flex items-start justify-between mb-8">
          <div>
            <Link
              to="/"
              className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-2 mb-4 transition-colors text-sm"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
              返回主页
            </Link>
            <h1 className="text-3xl font-semibold text-[var(--text-primary)]">签到中心</h1>
            <p className="text-[var(--text-secondary)] mt-2">
              {sites.length > 0 ? `今日已签到 ${checkedCount}/${sites.length} 个站点` : '管理你的API站点签到'}
            </p>
          </div>

          {/* 右上角操作按钮 */}
          <div className="flex gap-2">
            <button
              onClick={() => setShowAutoCheckin(true)}
              className="px-4 py-2 text-sm font-medium text-[var(--text-primary)] border border-[var(--border-color)] rounded-lg hover:bg-[var(--bg-secondary)] transition-colors inline-flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              自动签到
            </button>
            <button
              onClick={() => setShowBackup(true)}
              className="px-4 py-2 text-sm font-medium text-[var(--text-primary)] border border-[var(--border-color)] rounded-lg hover:bg-[var(--bg-secondary)] transition-colors inline-flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
              </svg>
              备份
            </button>
          </div>
        </div>

        {/* 加载状态 */}
        {loading && (
          <div className="text-center py-20">
            <div className="inline-block w-8 h-8 border-2 border-[var(--border-color)] border-t-[var(--accent)] rounded-full animate-spin"></div>
            <p className="mt-4 text-[var(--text-secondary)]">加载中...</p>
          </div>
        )}

        {/* 错误状态 */}
        {error && (
          <div className="text-center py-20 text-[var(--danger)]">
            <p>{error}</p>
          </div>
        )}

        {/* 空状态 */}
        {!loading && !error && sites.length === 0 && (
          <div className="text-center py-20 text-[var(--text-secondary)]">
            <p className="text-lg">暂无签到站点</p>
            <p className="text-sm mt-2">点击右下角"签到管理"添加需要签到的站点</p>
          </div>
        )}

        {/* 站点卡片网格 */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {sites.map((site, index) => (
            <SiteCard
              key={site.name}
              site={site}
              onCheckin={handleCheckin}
              index={index}
            />
          ))}
        </div>

        {/* 右下角签到管理按钮 */}
        <button
          onClick={() => setShowCheckinManager(true)}
          className="fixed bottom-8 right-8 px-5 py-3 bg-[var(--accent)] text-white rounded-full font-medium hover:bg-[var(--accent-hover)] transition-colors shadow-lg inline-flex items-center gap-2"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
          </svg>
          签到管理
        </button>
      </div>

      {/* 签到管理弹窗 */}
      {showCheckinManager && (
        <SiteManager
          onClose={() => setShowCheckinManager(false)}
          onUpdate={fetchSites}
        />
      )}

      {/* 自动签到设置弹窗 */}
      {showAutoCheckin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowAutoCheckin(false)}></div>
          <div className="relative bg-[var(--bg-card)] rounded-xl w-full max-w-md max-h-[80vh] overflow-hidden flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-color)]">
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">自动签到设置</h2>
              <button
                onClick={() => setShowAutoCheckin(false)}
                className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              <AutoCheckinSettings onClose={() => setShowAutoCheckin(false)} />
            </div>
          </div>
        </div>
      )}

      {/* 备份管理弹窗 */}
      {showBackup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowBackup(false)}></div>
          <div className="relative bg-[var(--bg-card)] rounded-xl w-full max-w-md max-h-[80vh] overflow-hidden flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-color)]">
              <h2 className="text-lg font-semibold text-[var(--text-primary)]">备份与恢复</h2>
              <button
                onClick={() => setShowBackup(false)}
                className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              <BackupManager onClose={() => setShowBackup(false)} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default CheckinPage
