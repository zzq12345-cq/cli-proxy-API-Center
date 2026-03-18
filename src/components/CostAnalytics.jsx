import { useState, useEffect } from 'react'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell } from 'recharts'

const COLORS = ['#6a8fa8', '#6f9781', '#b98a5d', '#a45c5c', '#7f7aa8', '#b07a88', '#5d8f88', '#8fa58d', '#8f724f', '#5f6f86']

function CostAnalytics({ instanceId }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [range, setRange] = useState('7d')
  const [budget, setBudget] = useState(null)
  const [showBudgetModal, setShowBudgetModal] = useState(false)
  const [budgetForm, setBudgetForm] = useState({ monthlyBudget: 0, alertThreshold: 80, enabled: false })

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams({ range, ...(instanceId && instanceId !== 'all' && { instanceId }) })
        const [costRes, budgetRes] = await Promise.all([
          fetch(`/api/analytics/cost?${params}`),
          fetch('/api/budget/config')
        ])
        if (costRes.ok) {
          setData(await costRes.json())
        }
        if (budgetRes.ok) {
          const budgetData = await budgetRes.json()
          setBudget(budgetData)
          setBudgetForm(budgetData)
        }
      } catch (e) {
        console.error('获取成本统计失败:', e)
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [range, instanceId])

  const formatCurrency = (value) => {
    if (!value || value === 0) return '$0.00'
    if (value < 0.01) return `$${value.toFixed(4)}`
    return `$${value.toFixed(2)}`
  }

  const formatNumber = (num) => {
    if (!num) return '0'
    if (num >= 1000000) return (num / 1000000).toFixed(2) + 'M'
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K'
    return num.toString()
  }

  const handleSaveBudget = async () => {
    try {
      const res = await fetch('/api/budget/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(budgetForm)
      })
      if (res.ok) {
        const result = await res.json()
        setBudget(result.config)
        setShowBudgetModal(false)
      }
    } catch (e) {
      console.error('保存预算失败:', e)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--border-color)] border-t-[var(--accent)]" />
      </div>
    )
  }

  if (!data) return null

  const { summary, dailyData, modelData, instanceData } = data

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="xianxia-tab-group">
          {['1d', '7d', '30d'].map(r => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`xianxia-tab rounded-full px-4 py-2 text-sm ${range === r ? 'xianxia-tab-active' : ''}`}
            >
              {r === '1d' ? '今天' : r === '7d' ? '7天' : '30天'}
            </button>
          ))}
        </div>
        <button
          onClick={() => setShowBudgetModal(true)}
          className="xianxia-ghost-button rounded-full px-4 py-2 text-sm"
        >
          预算设置
        </button>
      </div>

      {budget?.enabled && budget.monthlyBudget > 0 && (
        <div className="xianxia-card rounded-[24px] p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="text-sm text-[var(--text-secondary)]">本月预算</span>
            <span className="text-sm font-medium text-[var(--text-primary)]">
              {formatCurrency(summary.monthlyCost)} / {formatCurrency(budget.monthlyBudget)}
            </span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-[var(--bg-tertiary)]">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.min(100, summary.budgetUsedPercent)}%`,
                background: summary.budgetUsedPercent >= 100
                  ? 'var(--danger)'
                  : summary.budgetUsedPercent >= budget.alertThreshold
                    ? 'var(--warning)'
                    : 'var(--success)'
              }}
            />
          </div>
          <div className="mt-2 flex justify-between text-xs text-[var(--text-tertiary)]">
            <span>{summary.budgetUsedPercent.toFixed(1)}% 已使用</span>
            <span>剩余 {formatCurrency(budget.monthlyBudget - summary.monthlyCost)}</span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="xianxia-stat-card p-4">
          <p className="text-xs text-[var(--text-tertiary)]">总费用</p>
          <p className="mt-2 text-xl font-semibold text-[var(--text-primary)]">{formatCurrency(summary.totalCost)}</p>
        </div>
        <div className="xianxia-stat-card p-4">
          <p className="text-xs text-[var(--text-tertiary)]">本月费用</p>
          <p className="mt-2 text-xl font-semibold text-[var(--warning)]">{formatCurrency(summary.monthlyCost)}</p>
        </div>
        <div className="xianxia-stat-card p-4">
          <p className="text-xs text-[var(--text-tertiary)]">总 Token</p>
          <p className="mt-2 text-xl font-semibold text-[var(--text-primary)]">{formatNumber(summary.totalTokens)}</p>
        </div>
        <div className="xianxia-stat-card p-4">
          <p className="text-xs text-[var(--text-tertiary)]">请求数</p>
          <p className="mt-2 text-xl font-semibold text-[var(--text-primary)]">{formatNumber(summary.totalRequests)}</p>
        </div>
      </div>

      <div className="xianxia-card p-5">
        <h4 className="xianxia-title mb-4 text-lg text-[var(--text-primary)]">费用趋势</h4>
        <ResponsiveContainer width="100%" height={250}>
          <LineChart data={dailyData}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
            <XAxis dataKey="date" stroke="var(--text-tertiary)" tick={{ fontSize: 11 }} />
            <YAxis stroke="var(--text-tertiary)" tickFormatter={(v) => `$${v.toFixed(2)}`} />
            <Tooltip formatter={(value) => formatCurrency(value)} />
            <Line type="monotone" dataKey="cost" stroke="var(--accent)" strokeWidth={2.5} dot={{ r: 3, fill: 'var(--accent)' }} name="费用" />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="xianxia-card p-5">
        <h4 className="xianxia-title mb-4 text-lg text-[var(--text-primary)]">模型费用 Top 10</h4>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={modelData.slice(0, 10)} layout="vertical">
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
            <XAxis type="number" tickFormatter={(v) => formatCurrency(v)} stroke="var(--text-tertiary)" />
            <YAxis dataKey="model" type="category" width={120} stroke="var(--text-tertiary)" tick={{ fontSize: 11 }} />
            <Tooltip formatter={(value) => formatCurrency(value)} />
            <Bar dataKey="cost" fill="var(--accent)" name="费用" radius={[0, 8, 8, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {instanceData.length > 1 && (
        <div className="xianxia-card p-5">
          <h4 className="xianxia-title mb-4 text-lg text-[var(--text-primary)]">实例费用分布</h4>
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie
                data={instanceData}
                cx="50%"
                cy="50%"
                outerRadius={84}
                dataKey="cost"
                nameKey="instance"
                label={({ instance, percent }) => `${instance} ${(percent * 100).toFixed(0)}%`}
                labelLine={false}
              >
                {instanceData.map((entry, index) => (
                  <Cell key={index} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(value) => formatCurrency(value)} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      )}

      {showBudgetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowBudgetModal(false)}></div>
          <div className="xianxia-modal relative w-full max-w-sm p-6">
            <h3 className="xianxia-title mb-4 text-xl text-[var(--text-primary)]">预算设置</h3>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <label className="text-sm text-[var(--text-secondary)]">启用预算追踪</label>
                <button
                  onClick={() => setBudgetForm(prev => ({ ...prev, enabled: !prev.enabled }))}
                  className={`relative h-6 w-11 rounded-full transition-colors ${
                    budgetForm.enabled ? 'bg-[var(--success)]' : 'bg-[var(--bg-tertiary)]'
                  }`}
                >
                  <span
                    className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-transform ${
                      budgetForm.enabled ? 'left-6' : 'left-1'
                    }`}
                  />
                </button>
              </div>

              <div>
                <label className="mb-2 block text-sm text-[var(--text-secondary)]">月度预算 (美元)</label>
                <input
                  type="number"
                  step="0.01"
                  value={budgetForm.monthlyBudget}
                  onChange={e => setBudgetForm(prev => ({ ...prev, monthlyBudget: parseFloat(e.target.value) || 0 }))}
                  className="w-full rounded-2xl px-3 py-2"
                  placeholder="0.00"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm text-[var(--text-secondary)]">警告阈值 (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={budgetForm.alertThreshold}
                  onChange={e => setBudgetForm(prev => ({ ...prev, alertThreshold: parseInt(e.target.value) || 80 }))}
                  className="w-full rounded-2xl px-3 py-2"
                />
              </div>
            </div>

            <div className="mt-6 flex gap-3">
              <button
                onClick={() => setShowBudgetModal(false)}
                className="xianxia-ghost-button flex-1 rounded-full px-4 py-2 text-sm"
              >
                取消
              </button>
              <button
                onClick={handleSaveBudget}
                className="xianxia-primary-button flex-1 rounded-full px-4 py-2 text-sm"
              >
                保存
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default CostAnalytics
