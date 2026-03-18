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
    <div className="xianxia-card h-full rounded-[26px] p-5 transition-transform duration-200 hover:-translate-y-1">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--accent)]/12 text-sm font-semibold text-[var(--accent)] shadow-sm">
            {site.name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="xianxia-title text-lg text-[var(--text-primary)] tracking-[0.12em]">
                {site.name}
              </h3>
              {site.checkedIn && (
                <span className="xianxia-badge text-[11px] font-medium">
                  已完成
                </span>
              )}
            </div>
            <p className="mt-1 truncate text-sm text-[var(--text-secondary)]" title={site.baseUrl}>
              {site.baseUrl}
            </p>
          </div>
        </div>
        <span className="xianxia-muted-badge text-[10px] uppercase tracking-[0.18em]">
          #{String(index + 1).padStart(2, '0')}
        </span>
      </div>

      <div className="mb-5 xianxia-divider" />

      <div className="grid gap-2 sm:grid-cols-2">
        <button
          onClick={handleGoToSite}
          className="xianxia-primary-button flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
          </svg>
          去签到
        </button>

        <button
          onClick={handleToggleCheckin}
          disabled={loading}
          className={`flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium ${
            site.checkedIn ? 'xianxia-ghost-button' : 'xianxia-chip xianxia-chip-active'
          } ${loading ? 'cursor-not-allowed opacity-60' : ''}`}
        >
          {loading ? (
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
          ) : site.checkedIn ? (
            <>
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
              </svg>
              取消
            </>
          ) : (
            <>
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
