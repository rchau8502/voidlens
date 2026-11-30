'use client'

import { useEffect, useMemo, useState } from 'react'
import { fetchJsonWithCache, prefetchSnapshot, relicCacheKey } from '../../lib/client-cache'
import { DataFreshness } from '../ui/data-freshness'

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

const RARITY_LABEL: Record<string, string> = { common: '普通', uncommon: '罕见', rare: '稀有' }

const ERA_ORDER = ['古纪', '前纪', '中纪', '后纪', '安魂', '先锋']

const collator = new Intl.Collator('zh-Hans', { numeric: true, sensitivity: 'base' })

function sortKey(relic: RelicListItem): [number, string] {
  const eraIndex = ERA_ORDER.indexOf(relic.eraZh)
  const rest = relic.zh.replace(new RegExp(`^${relic.eraZh}\\s*`), '')
  return [eraIndex === -1 ? ERA_ORDER.length : eraIndex, rest]
}

export default function RelicsPage() {
  const [relics, setRelics] = useState<RelicListItem[]>([])
  const [loaded, setLoaded] = useState(false)
  const [era, setEra] = useState<string>('全部')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<RelicListItem | null>(null)
  const [detail, setDetail] = useState<RelicDetail | null>(null)
  const [refinement, setRefinement] = useState<'intact' | 'radiant'>('radiant')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [source, setSource] = useState<'live' | 'cache'>('live')
  const [asOf, setAsOf] = useState<number | null>(null)

  useEffect(() => {
    void prefetchSnapshot()
    fetchJsonWithCache<{ relics: RelicListItem[] }>('/api/relics')
      .then((result) => {
        setRelics(result.data.relics ?? [])
        setLoaded(true)
      })
      .catch(() => {
        setError('遗物数据加载失败')
        setLoaded(true)
      })
  }, [])

  const eras = useMemo(() => {
    const set = new Set(relics.map((relic) => relic.eraZh))
    return ['全部', ...ERA_ORDER.filter((item) => set.has(item))]
  }, [relics])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return relics
      .filter((relic) => {
        if (era !== '全部' && relic.eraZh !== era) return false
        if (!q) return true
        return relic.zh.toLowerCase().includes(q) || relic.slug.includes(q)
      })
      .sort((a, b) => {
        const [ea, ra] = sortKey(a)
        const [eb, rb] = sortKey(b)
        return ea !== eb ? ea - eb : collator.compare(ra, rb)
      })
  }, [relics, era, query])

  async function choose(relic: RelicListItem) {
    setSelected(relic)
    setDetail(null)
    setError('')
    setLoading(true)
    try {
      const result = await fetchJsonWithCache<RelicDetail & { error?: string }>(relicCacheKey(relic.slug))
      setDetail(result.data)
      setSource(result.source)
      setAsOf(result.asOf)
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
      <div className="eyebrow">RELIC PLANNER · 遗物规划</div>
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
            {!loaded && (
              <div aria-hidden="true">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="skeleton skeleton-row" />
                ))}
              </div>
            )}
            {loaded && filtered.slice(0, 300).map((relic) => (
              <div
                key={relic.slug}
                className={`relic-row${selected?.slug === relic.slug ? ' active' : ''}`}
                onClick={() => void choose(relic)}
              >
                <span>{relic.zh}</span>
              </div>
            ))}
            {loaded && filtered.length === 0 && <div className="loading">没有匹配的遗物。</div>}
          </div>
          <p className="small" style={{ marginTop: 8 }}>
            共 {filtered.length} 个，列表最多显示 300 个；用搜索缩小范围。
          </p>
        </div>

        <div>
          {loading && <div className="loading">正在计算期望值（要读 6 组奖励的实时价格，约 2–3 秒）…</div>}
          {error && <div className="notice">读取失败：{error}</div>}
          {!selected && !loading && (
            <div className="empty">
              <strong>选择一个遗物开始</strong>
              左侧按纪元筛选或搜索名字；选中后这里显示六个奖励的中文名、单件中位价和期望值。
            </div>
          )}

          {detail && valuation && (
            <div className="panel">
              <h2>
                {detail.relic.zh}
                {asOf !== null && <DataFreshness asOf={asOf} source={source} />}
              </h2>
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

              <div className="table-scroll">
                <table className="orders">
                  <thead>
                    <tr>
                      <th>奖励</th>
                      <th>稀有度</th>
                      <th>概率</th>
                      <th>单价</th>
                      <th>在线</th>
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
                        <td>{reward.onlineSellers}</td>
                        <td>{reward.expected.toFixed(1)} p</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="small" style={{ marginTop: 12 }}>
                期望 = Σ 概率 × 在售中位价；实际成交价会波动，「在线」列是当前 48 小时内活跃的卖家数，越低越难按中位价成交。
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
