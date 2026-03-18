import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import ThemeToggle from '../components/ThemeToggle'
import CostAnalytics from '../components/CostAnalytics'
import UsageHeatmap from '../components/UsageHeatmap'
import TokenAnalytics from '../components/TokenAnalytics'

function AnalyticsPage() {
  const [activeTab, setActiveTab] = useState('cost')
  const [instanceOptions, setInstanceOptions] = useState([{ id: 'all', name: '全部实例' }])
  const [selectedInstance, setSelectedInstance] = useState('all')

  useEffect(() => {
    fetch('/api/usage')
      .then(res => res.json())
      .then(data => {
        if (data.instances && data.instances.length > 0) {
          setInstanceOptions(data.instances)
        }
      })
      .catch(e => console.error('获取实例列表失败:', e))
  }, [])

  const tabs = [
    { id: 'cost', label: '成本统计', icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    )},
    { id: 'heatmap', label: '使用热力图', icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
      </svg>
    )},
    { id: 'tokens', label: 'Token 分析', icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z" />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z" />
      </svg>
    )}
  ]

  return (
    <div className="xianxia-page min-h-screen bg-[var(--bg-primary)] px-6 pb-20 pt-10">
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
            <h1 className="xianxia-title text-3xl text-[var(--text-primary)] md:text-4xl">数据分析</h1>
            <p className="xianxia-subtitle mt-2 text-sm md:text-base">API 使用统计与成本分析</p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <select
              value={selectedInstance}
              onChange={e => setSelectedInstance(e.target.value)}
              className="rounded-2xl px-4 py-3 text-sm"
            >
              {instanceOptions.map(inst => (
                <option key={inst.id} value={inst.id}>{inst.name}</option>
              ))}
            </select>
            <ThemeToggle showColorPicker />
          </div>
        </div>

        <div className="xianxia-hero">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.35em] text-[var(--text-tertiary)]">灵脉观测</p>
              <h2 className="xianxia-title mt-3 text-2xl text-[var(--text-primary)] md:text-3xl">仙门账册与流转图卷</h2>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--text-secondary)] md:text-base">
                保留现代分析结构，只将外观重塑为清冷水墨与仙门题匾的气质。筛选实例后，可在下方查看成本、热力与 Token 走势。
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {tabs.map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`xianxia-tab flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium ${
                    activeTab === tab.id ? 'xianxia-tab-active' : ''
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="xianxia-shell p-6 md:p-7">
          {activeTab === 'cost' && <CostAnalytics instanceId={selectedInstance} />}
          {activeTab === 'heatmap' && <UsageHeatmap instanceId={selectedInstance} />}
          {activeTab === 'tokens' && <TokenAnalytics instanceId={selectedInstance} />}
        </div>
      </div>
    </div>
  )
}

export default AnalyticsPage
