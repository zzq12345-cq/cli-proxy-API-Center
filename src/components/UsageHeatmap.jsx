import { useState, useEffect } from 'react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'

function UsageHeatmap({ instanceId }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [weeks, setWeeks] = useState(1)

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams({ weeks: weeks.toString(), ...(instanceId && instanceId !== 'all' && { instanceId }) })
        const res = await fetch(`/api/analytics/heatmap?${params}`)
        if (res.ok) {
          setData(await res.json())
        }
      } catch (e) {
        console.error('获取热力图数据失败:', e)
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [weeks, instanceId])

  const getIntensityColor = (intensity) => {
    if (intensity === 0) return 'var(--bg-tertiary)'
    if (intensity < 0.2) return '#dfe8e5'
    if (intensity < 0.4) return '#b7d1ca'
    if (intensity < 0.6) return '#8eb6ae'
    if (intensity < 0.8) return '#6f9781'
    return '#4f756f'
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
        {[1, 2, 4].map(w => (
          <button
            key={w}
            onClick={() => setWeeks(w)}
            className={`xianxia-tab rounded-full px-4 py-2 text-sm ${weeks === w ? 'xianxia-tab-active' : ''}`}
          >
            {w}周
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-4 text-sm">
        <span className="text-[var(--text-secondary)]">总请求: <span className="font-medium text-[var(--text-primary)]">{data.totalRequests.toLocaleString()}</span></span>
        <span className="text-[var(--text-secondary)]">峰值: <span className="font-medium text-[var(--text-primary)]">{data.maxCount.toLocaleString()}</span> 请求/小时</span>
      </div>

      <div className="xianxia-card overflow-x-auto p-5">
        <h4 className="xianxia-title mb-4 text-lg text-[var(--text-primary)]">一周请求热力图</h4>
        <div className="min-w-[600px]">
          <div className="mb-2 flex">
            <div className="w-12"></div>
            <div className="flex flex-1 text-xs text-[var(--text-tertiary)]">
              {[0, 4, 8, 12, 16, 20].map(h => (
                <div key={h} className="flex-1 text-center">{h}:00</div>
              ))}
            </div>
          </div>

          {data.heatmap.map((day, dayIndex) => (
            <div key={dayIndex} className="mb-1 flex items-center">
              <div className="w-12 text-xs text-[var(--text-secondary)]">{day.day}</div>
              <div className="flex flex-1 gap-0.5">
                {day.hours.map((hour, hourIndex) => (
                  <div
                    key={hourIndex}
                    className="h-6 flex-1 rounded-sm transition-transform hover:scale-110"
                    style={{ backgroundColor: getIntensityColor(hour.intensity) }}
                    title={`${day.day} ${hour.hour}:00 - ${hour.count} 请求`}
                  />
                ))}
              </div>
            </div>
          ))}

          <div className="mt-4 flex items-center justify-end gap-2">
            <span className="text-xs text-[var(--text-tertiary)]">少</span>
            <div className="flex gap-1">
              {[0, 0.2, 0.4, 0.6, 0.8, 1].map((intensity, i) => (
                <div
                  key={i}
                  className="h-4 w-4 rounded-sm"
                  style={{ backgroundColor: getIntensityColor(intensity) }}
                />
              ))}
            </div>
            <span className="text-xs text-[var(--text-tertiary)]">多</span>
          </div>
        </div>
      </div>

      <div className="xianxia-card p-5">
        <h4 className="xianxia-title mb-4 text-lg text-[var(--text-primary)]">24小时请求分布</h4>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={data.hourlySummary}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
            <XAxis dataKey="hour" stroke="var(--text-tertiary)" tick={{ fontSize: 10 }} />
            <YAxis stroke="var(--text-tertiary)" tickFormatter={(v) => v >= 1000 ? `${(v/1000).toFixed(0)}k` : v} />
            <Tooltip />
            <Bar dataKey="count" fill="var(--accent)" name="请求数" radius={[8, 8, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

export default UsageHeatmap
