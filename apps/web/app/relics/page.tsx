'use client'

import { useEffect, useMemo, useState } from 'react'

interface RelicListItem {
  slug: string
  zh: string
  era: string
  eraZh: string
}

interface PricedReward {
  slug?: string
  zh: string
  en: string
  rarity: 'common' | 'uncommon' | 'rare'
  probability: number
  platinum: number | null
  onlineSellers: number
  expected: number
}

interface RelicValuation {
  refinement: 'intact' | 'exceptional' | 'flawless' | 'radiant'
  expectedValue: number
  priced: number
  total: number
  rewards: PricedReward[]
}

interface RelicDetail {
  relic: { slug: string; zh: string; en: string; eraZh: string }
  intact: RelicValuation
  radiant: RelicValuation
}

const RARITY_LABEL: Record<string, string> = { common: '普通', uncommon: '稀有', rare: '传说' }

export default function RelicsPage() {
  const [relics, setRelics] = useState<RelicListItem[]>([])
  const [era, setEra] = useState<string>('全部')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<RelicListItem | null>(null)
  const [detail, setDetail] = useState<RelicDetail | null>(null)
  const [refinement, setRefinement] = useState<'intact' | 'radiant'>('radiant')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/relics')
      .then((response) => response.json())
      .then((data: { relics: RelicListItem[] }) => setRelics(data.relics ?? []))
      .catch(() => setError('遗物数据加载失败'))
  }, [])

  const eras = useMemo(() => {
    const set = new Set(relics.map((relic) => relic.eraZh))
    return ['全部', ...Array.from(set)]
  }, [relics])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return relics.filter((relic) => {
      if (era !== '全部' && relic.eraZh !== era) return false
      if (!q) return true
      return relic.zh.toLowerCase().includes(q) || relic.slug.includes(q)
    })
  }, [relics, era, query])

  async function choose(relic: RelicListItem) {
    setSelected(relic)
    setDetail(null)
    setError('')
    setLoading(true)
    try {
      const response = await fetch(`/api/relics?slug=${encodeURIComponent(relic.slug)}`)
      const data = (await response.json()) as RelicDetail & { error?: string }
      if (!response.ok) throw new Error(data.error ?? '请求失败')
      setDetail(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : '请求失败')
    } finally {
      setLoading(false)
    }
  }

  const valuation = detail ? (refinement === 'radiant' ? detail.radiant : detail.intact) : null
  const bestReward = valuation?.rewards.reduce<PricedReward | null>((best, reward) => {
    if (reward.platinum === null) return best
    return best === null || reward.platinum > (best.platinum ?? 0) ? reward : best
  }, null)

  return (
    <div>
      <h1>遗物规划</h1>
      <p className="sub">
        选一个遗物，看每组奖励的中文名、单件价格和开核桃期望值（完整 / 光辉）。价格取 warframe.market 在售中位价。
      </p>

      <div className="chips">
        {eras.map((item) => (
          <span key={item} className={`chip${era === item ? ' active' : ''}`} onClick={() => setEra(item)}>
            {item}
          </span>
        ))}
      </div>

      <div className="two-col">
        <div>
          <div className="search-box" style={{ marginBottom: 10 }}>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索遗物，如：后纪 A1"
              style={{ padding: '10px 12px', fontSize: 14 }}
            />
          </div>
          <div className="relic-list">
            {filtered.slice(0, 300).map((relic) => (
              <div
                key={relic.slug}
                className={`relic-row${selected?.slug === relic.slug ? ' active' : ''}`}
                onClick={() => void choose(relic)}
              >
                <span>{relic.zh}</span>
                <span className="era">{relic.eraZh}</span>
              </div>
            ))}
            {filtered.length === 0 && <div className="loading">没有匹配的遗物。</div>}
          </div>
          <p className="small" style={{ marginTop: 8 }}>
            共 {filtered.length} 个，列表最多显示 300 个；用搜索缩小范围。
          </p>
        </div>

        <div>
          {loading && <div className="loading">正在计算期望值（要读 6 组奖励的实时价格，约 2–3 秒）…</div>}
          {error && <div className="notice">读取失败：{error}</div>}
          {!selected && !loading && <div className="notice">左侧选一个遗物开始。</div>}

          {detail && valuation && (
            <div className="panel">
              <h2>{detail.relic.zh}</h2>
              <div className="en-name">
                {detail.relic.en} · {detail.relic.eraZh}
              </div>

              <div className="tabs">
                <button className={refinement === 'intact' ? 'active' : ''} onClick={() => setRefinement('intact')}>
                  完整（Intact）
                </button>
                <button className={refinement === 'radiant' ? 'active' : ''} onClick={() => setRefinement('radiant')}>
                  光辉（Radiant）
                </button>
              </div>

              <div>
                <span className="muted">开一次期望</span>
                <div className="ev">{valuation.expectedValue.toFixed(1)} p</div>
                <span className="small">
                  {valuation.priced}/{valuation.total} 组奖励有 WM 价格；没价格的按 0 计。
                </span>
              </div>

              {bestReward && (
                <p className="muted" style={{ marginTop: 10 }}>
                  最值：{bestReward.zh} · {bestReward.platinum}p · 概率 {(bestReward.probability * 100).toFixed(2)}%
                </p>
              )}

              <table className="orders">
                <thead>
                  <tr>
                    <th>奖励</th>
                    <th>稀有度</th>
                    <th>概率</th>
                    <th>单价</th>
                    <th>期望</th>
                  </tr>
                </thead>
                <tbody>
                  {valuation.rewards.map((reward) => (
                    <tr key={`${reward.zh}-${reward.rarity}`}>
                      <td>
                        {reward.zh}
                        <div className="small">{reward.en}</div>
                      </td>
                      <td>
                        <span className={`rarity ${reward.rarity}`}>{RARITY_LABEL[reward.rarity]}</span>
                      </td>
                      <td>{(reward.probability * 100).toFixed(2)}%</td>
                      <td>{reward.platinum === null ? '—' : `${reward.platinum} p`}</td>
                      <td>{reward.expected.toFixed(1)} p</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <p className="small" style={{ marginTop: 12 }}>
                期望 = Σ 概率 × 在售中位价；实际成交价会波动，建议结合在线卖家数判断。
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
