'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { searchLocalItems } from '@voidlens/core'
import { fetchJsonWithCache, prefetchItems, prefetchSnapshot, priceCacheKey, readCachedItems, readCachedSnapshot, type OfflineItem } from '../lib/client-cache'
import { DataFreshness } from './ui/data-freshness'

interface ItemSummary {
  slug: string
  id: string
  zh: string
  en: string
  tags: string[]
}

interface PriceStats {
  sell: { min: number; p25: number; median: number; count: number } | null
  buy: { max: number; median: number; count: number } | null
  onlineSellers: number
  updatedAt: string
}

interface PriceResponse {
  item: ItemSummary
  stats: PriceStats
  source?: 'live' | 'snapshot'
  asOf?: string
  topSellers: Array<{
    name: string
    platinum: number
    quantity: number
    status: string
    crossplay: boolean
  }>
}

const STATUS_LABEL: Record<string, string> = { online: '在线', ingame: '游戏中', offline: '离线' }

const TAG_LABEL: Record<string, string> = {
  set: '套装',
  blueprint: '蓝图',
  mod: 'MOD',
  arcane: '赋能',
  relic: '遗物',
  warframe: '战甲',
  primary: '主武器',
  secondary: '副武器',
  melee: '近战武器',
  archgun: 'Archwing 武器',
  archwing: 'Archwing',
  companion: '同伴',
  resource: '资源',
  riven: '紫卡',
  prime: 'Prime',
  syndicate: '集团',
}

const EXAMPLES = ['Mesa Prime 一套', '战刃 Prime 刀刃', '持久力 Prime', '绝路 Prime 一套']

export default function PricePage() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<ItemSummary[]>([])
  const [selected, setSelected] = useState<ItemSummary | null>(null)
  const [price, setPrice] = useState<PriceResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [onlineOnly, setOnlineOnly] = useState(false)
  const [source, setSource] = useState<'live' | 'cache' | 'snapshot'>('live')
  const [asOf, setAsOf] = useState<number | null>(null)

  const [offlineSearch, setOfflineSearch] = useState(false)
  const [snapshotNote, setSnapshotNote] = useState('')

  useEffect(() => {
    // 顺手把每日快照与物品索引拉进本地，断网后仍能搜索与查价
    void prefetchSnapshot()
    void prefetchItems()
  }, [])

  useEffect(() => {
    const q = query.trim()
    if (!q) {
      setResults([])
      return
    }
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/items?q=${encodeURIComponent(q)}`)
        const data = (await response.json()) as { items: ItemSummary[]; offline?: boolean }
        if (!response.ok || data.offline) throw new Error('offline')
        setResults(data.items ?? [])
        setOfflineSearch(false)
      } catch {
        const local = readCachedItems() ?? (await prefetchItems()) ?? []
        const hits = searchLocalItems(local as OfflineItem[], q) as ItemSummary[]
        setResults(hits)
        setOfflineSearch(hits.length > 0)
      }
    }, 220)
    return () => clearTimeout(timer)
  }, [query])

  async function choose(item: ItemSummary) {
    setSelected(item)
    setPrice(null)
    setError('')
    setSnapshotNote('')
    setLoading(true)
    setCopied(false)
    try {
      const result = await fetchJsonWithCache<PriceResponse & { error?: string }>(priceCacheKey(item.slug))
      setPrice(result.data)
      setSource(result.source === 'cache' ? 'cache' : (result.data.source ?? 'live'))
      setAsOf(result.asOf)
    } catch (err) {
      const snap = readCachedSnapshot()
      const entry = snap?.prices?.[item.slug]
      if (snap && entry) {
        setPrice({ item, stats: entry, topSellers: [], source: 'snapshot' })
        setSource('snapshot')
        setAsOf(Date.parse(snap.generatedAt))
        setSnapshotNote(
          `网络不可用，显示 ${new Date(snap.generatedAt).toLocaleString('zh-CN')} 的每日快照（不含最新订单）。`,
        )
      } else {
        setError(err instanceof Error ? err.message : '请求失败')
      }
    } finally {
      setLoading(false)
    }
  }

  async function copyScript() {
    if (!price || !price.stats.sell) return
    const priceOffer = price.stats.sell.min
    const zh = `你好！我想购买《${price.item.zh}》（${price.item.en}），出价 ${priceOffer}p，请问还在吗？`
    const en = `Hi! I'd like to buy ${price.item.en} for ${priceOffer}p. Is it still available?`
    await navigator.clipboard.writeText(`${zh}\n${en}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const sellers = price
    ? price.topSellers
        .map((seller, index) => ({ ...seller, index }))
        .filter((seller) => !onlineOnly || seller.status !== 'offline')
    : []

  return (
    <div>
      <div className="eyebrow">PRICE CHECK · 查价</div>
      <h1>中文查价</h1>
      <p className="sub">输入中文或英文物品名，直接看 warframe.market 实时在售 / 求购，并生成中英交易话术。</p>

      <div className="search-box">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && results.length > 0) {
              event.preventDefault()
              void choose(results[0])
            }
          }}
          placeholder="例如：Mesa Prime 一套 / Mesa Prime Set / 绝路 Prime 一套"
          autoFocus
        />
      </div>
      <p className="hint">
        试试：{EXAMPLES.map((example) => (
          <button
            key={example}
            className="chip"
            style={{ marginRight: 6 }}
            onClick={() => {
              setQuery(example)
            }}
          >
            {example}
          </button>
        ))}
      </p>

      {!query && !price && (
      <div className="card-grid">
        <Link href="/relics" className="card-link">
          <span className="k">Relic Planner</span>
          <h3>遗物规划</h3>
          <p>看每组奖励的中文名、单件价格和完整 / 光辉期望值。</p>
          <span className="go">→</span>
        </Link>
        <Link href="/riven" className="card-link">
          <span className="k">Riven Decode</span>
          <h3>紫卡词缀解析</h3>
          <p>粘贴拉丁名，还原中文词条顺序，按武器类别消歧。</p>
          <span className="go">→</span>
        </Link>
        <Link href="/riven/price" className="card-link">
          <span className="k">Riven Price</span>
          <h3>紫卡估价</h3>
          <p>选武器和词条，查 warframe.market 紫卡拍卖的一口价。</p>
          <span className="go">→</span>
        </Link>
      </div>
      )}

      {offlineSearch && (
        <p className="hint" style={{ marginTop: -4 }}>
          离线搜索：在本地缓存的 3,893 个物品名里找，价格来自上次同步。
        </p>
      )}

      {results.length > 0 && (
        <div className="results">
          {results.map((item) => (
            <div
              key={item.slug}
              className={`result-item${selected?.slug === item.slug ? ' active' : ''}`}
              onClick={() => void choose(item)}
            >
              <div>
                <strong>{item.zh}</strong>
                <span className="en">{item.en}</span>
              </div>
              <span className="tag">{TAG_LABEL[item.tags[0] ?? ''] ?? item.tags[0] ?? item.slug}</span>
            </div>
          ))}
        </div>
      )}

      {loading && <div className="loading">正在读取 warframe.market 订单…</div>}
      {error && <div className="notice">读取失败：{error}</div>}

      {price && !loading && (
        <div className="panel">
          <h2>
            {price.item.zh}
            {asOf !== null && <DataFreshness asOf={asOf} source={source} />}
          </h2>
          <div className="en-name">{price.item.en}</div>
          {source !== 'live' && (
            <p className="hint" style={{ marginTop: 6 }}>
              当前展示的是{source === 'snapshot' ? '每日快照' : '本地缓存'}，不含最新订单；联网后重新查询即可刷新。
            </p>
          )}

          <div className="metrics">
            <div className="metric">
              <div className="label">最低在售价</div>
              <div className="value gold">{price.stats.sell ? `${price.stats.sell.min} p` : '—'}</div>
            </div>
            <div className="metric">
              <div className="label">中位在售价</div>
              <div className="value">{price.stats.sell ? `${price.stats.sell.median} p` : '—'}</div>
            </div>
            <div className="metric">
              <div className="label">求购最高</div>
              <div className="value">{price.stats.buy ? `${price.stats.buy.max} p` : '—'}</div>
            </div>
            <div className="metric">
              <div className="label">在线卖家</div>
              <div className="value">{price.stats.onlineSellers}</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginTop: 16 }}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>在售报价（最便宜的 5 单）</h3>
            <label className="hint" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input type="checkbox" checked={onlineOnly} onChange={(event) => setOnlineOnly(event.target.checked)} />
              仅看在线
            </label>
          </div>

          <div className="table-scroll">
            <table className="orders">
              <thead>
                <tr>
                  <th>卖家</th>
                  <th>单价</th>
                  <th>数量</th>
                  <th>状态</th>
                </tr>
              </thead>
              <tbody>
                {sellers.length === 0 && (
                  <tr>
                    <td colSpan={4} className="muted">
                      {onlineOnly ? '当前没有在线的在售订单，取消勾选可看离线单。' : '当前没有 48 小时内活跃的在售订单。'}
                    </td>
                  </tr>
                )}
                {sellers.map((seller) => (
                  <tr key={`${seller.name}-${seller.index}`}>
                    <td>
                      {seller.name} {seller.crossplay ? '· 跨平台' : ''}
                    </td>
                    <td>{seller.platinum} p</td>
                    <td>{seller.quantity}</td>
                    <td>
                      <span className="status">
                        <i className={`dot ${seller.status}`} />
                        {STATUS_LABEL[seller.status] ?? seller.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="actions">
            <button className="primary" onClick={() => void copyScript()} disabled={!price.stats.sell}>
              {copied ? '已复制 ✓' : '复制交易话术（中英）'}
            </button>
            <a
              className="ghost"
              style={{ padding: '10px 16px', border: '1px solid var(--line)', borderRadius: 9, fontSize: 14 }}
              href={`https://warframe.market/items/${price.item.slug}`}
              target="_blank"
              rel="noreferrer"
            >
              去 warframe.market 看全部订单 ↗
            </a>
          </div>

          <div className="script">
            {price.stats.sell
              ? `你好！我想购买《${price.item.zh}》（${price.item.en}），出价 ${price.stats.sell.min}p，请问还在吗？
Hi! I'd like to buy ${price.item.en} for ${price.stats.sell.min}p. Is it still available?`
              : '没有在售订单，暂时生成不了话术。'}
          </div>

          <p className="small" style={{ marginTop: 12 }}>
            在售 {price.stats.sell?.count ?? 0} 单，此处只列最便宜的 5 单 · 数据更新：
            {new Date(price.stats.updatedAt).toLocaleTimeString('zh-CN')} · 仅统计 48 小时内活跃订单 · 只读，不代下单
          </p>
        </div>
      )}
    </div>
  )
}
