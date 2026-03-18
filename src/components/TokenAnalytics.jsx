import { useState, useEffect } from 'react'
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts'

function TokenAnalytics({ instanceId }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [range, setRange] = useState('7d')

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams({ range, ...(instanceId && instanceId !== 'all' && { instanceId }) })
        const res = await fetch(`/api/analytics/tokens?${params}`)
        if (res.ok) {
          setData(await res.json())
        }
      } catch (e) {
        console.error('获取Token统计失败:', e)
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [range, instanceId])

  const formatNumber = (num) => {
    if (!num) return '0'
    if (num >= 1000000) return (num / 1000000).toFixed(2) + 'M'
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K'
    return num.toString()
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--border-color)] border-t-[var(--accent)]" />
      </div>
    )
  }

  if (!data) return null

  return (
    <div className="space-y-6">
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

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div className="xianxia-stat-card p-4">
          <p className="text-xs text-[var(--text-tertiary)]">总 Token</p>
          <p className="mt-2 text-xl font-semibold text-[var(--text-primary)]">{formatNumber(data.summary.totalTokens)}</p>
        </div>
        <div className="xianxia-stat-card p-4">
          <p className="text-xs text-[var(--text-tertiary)]">输入 Token</p>
          <p className="mt-2 text-xl font-semibold text-[var(--accent)]">{formatNumber(data.summary.totalInput)}</p>
        </div>
        <div className="xianxia-stat-card p-4">
          <p className="text-xs text-[var(--text-tertiary)]">输出 Token</p>
          <p className="mt-2 text-xl font-semibold text-[var(--success)]">{formatNumber(data.summary.totalOutput)}</p>
        </div>
        <div className="xianxia-stat-card p-4">
          <p className="text-xs text-[var(--text-tertiary)]">缓存命中率</p>
          <p className="mt-2 text-xl font-semibold text-[var(--warning)]">{data.summary.cacheHitRate.toFixed(1)}%</p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="xianxia-card p-5">
          <h4 className="xianxia-title mb-4 text-lg text-[var(--text-primary)]">输入/输出分布</h4>
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie
                data={data.tokenDistribution}
                cx="50%"
                cy="50%"
                innerRadius={50}
                outerRadius={82}
                paddingAngle={2}
                dataKey="value"
              >
                {data.tokenDistribution.map((entry, index) => (
                  <Cell key={index} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip formatter={(value) => formatNumber(value)} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {data.cacheDistribution.length > 0 && (
          <div className="xianxia-card p-5">
            <h4 className="xianxia-title mb-4 text-lg text-[var(--text-primary)]">缓存命中分布</h4>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={data.cacheDistribution}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={82}
                  paddingAngle={2}
                  dataKey="value"
                >
                  {data.cacheDistribution.map((entry, index) => (
                    <Cell key={index} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => formatNumber(value)} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="xianxia-card p-5">
        <h4 className="xianxia-title mb-4 text-lg text-[var(--text-primary)]">模型 Token 消耗 Top 10</h4>
        <ResponsiveContainer width="100%" height={320}>
          <BarChart data={data.modelTokenData.slice(0, 10)} layout="vertical">
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
            <XAxis type="number" tickFormatter={(v) => formatNumber(v)} stroke="var(--text-tertiary)" />
            <YAxis dataKey="model" type="category" width={120} stroke="var(--text-tertiary)" tick={{ fontSize: 11 }} />
            <Tooltip formatter={(value) => formatNumber(value)} />
            <Bar dataKey="input" stackId="a" fill="var(--accent)" name="输入" radius={[0, 0, 0, 0]} />
            <Bar dataKey="output" stackId="a" fill="var(--success)" name="输出" radius={[0, 8, 8, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

export default TokenAnalytics
