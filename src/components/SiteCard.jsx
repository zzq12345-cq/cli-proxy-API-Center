import { useState } from 'react'

function SiteCard({ site, onCheckin, index }) {
  const [loading, setLoading] = useState(false)

  const handleGoToSite = () => {
    let url = site.directUrl || site.baseUrl
    if (!site.directUrl && (url.endsWith('/v1') || url.endsWith('/v1/'))) {
      url = url.replace(/\/v1\/?$/, '')
    }
    window.open(url, '_blank')
  }

  const handleToggleCheckin = async () => {
    setLoading(true)
    await onCheckin(site.name, !site.checkedIn)
    setLoading(false)
  }

  return (
    <div
      className={`border rounded-xl p-5 transition-all duration-200 ${
        site.checkedIn
          ? 'border-[var(--success)] bg-[var(--success)]/5'
          : 'border-[var(--border-color)] hover:border-[var(--text-tertiary)] bg-[var(--bg-card)]'
      }`}
    >
      {/* 站点信息 */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[var(--bg-secondary)] flex items-center justify-center text-[var(--text-primary)] font-semibold">
            {site.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <h3 className="font-semibold text-[var(--text-primary)] flex items-center gap-2">
              {site.name}
              {site.checkedIn && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--success)]/10 text-[var(--success)] font-medium">
                  已完成
                </span>
              )}
            </h3>
            <p className="text-[var(--text-secondary)] text-sm truncate max-w-[200px]" title={site.baseUrl}>
              {site.baseUrl}
            </p>
          </div>
        </div>
      </div>

      {/* 操作按钮 */}
      <div className="flex gap-2">
        <button
          onClick={handleGoToSite}
          className="flex-1 px-4 py-2.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white rounded-lg font-medium transition-colors text-sm flex items-center justify-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
          </svg>
          去签到
        </button>

        <button
          onClick={handleToggleCheckin}
          disabled={loading}
          className={`flex-1 px-4 py-2.5 rounded-lg font-medium transition-colors text-sm flex items-center justify-center gap-2 ${
            site.checkedIn
              ? 'border border-[var(--border-color)] text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]'
              : 'bg-[var(--success)] hover:opacity-90 text-white'
          } ${loading ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          {loading ? (
            <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
          ) : site.checkedIn ? (
            <>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
              </svg>
              取消
            </>
          ) : (
            <>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M5 13l4 4L19 7" />
              </svg>
              完成
            </>
          )}
        </button>
      </div>
    </div>
  )
}

export default SiteCard
