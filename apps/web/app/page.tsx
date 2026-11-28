'use client'

import { useEffect, useState } from 'react'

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
  topSellers: Array<{
    name: string
    platinum: number
    quantity: number
    status: string
    crossplay: boolean
  }>
}

const STATUS_LABEL: Record<string, string> = { online: '在线', ingame: '游戏中', offline: '离线' }

const EXAMPLES = ['Mesa Prime 一套', '皇家拐刃 Prime 刀刃', 'Forma 蓝图', '高阶 持久力']

export default function PricePage() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<ItemSummary[]>([])
  const [selected, setSelected] = useState<ItemSummary | null>(null)
  const [price, setPrice] = useState<PriceResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const q = query.trim()
    if (!q) {
      setResults([])
      return
    }
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/items?q=${encodeURIComponent(q)}`)
        const data = (await response.json()) as { items: ItemSummary[] }
        setResults(data.items ?? [])
      } catch {
        setResults([])
      }
    }, 220)
    return () => clearTimeout(timer)
  }, [query])

  async function choose(item: ItemSummary) {
    setSelected(item)
    setPrice(null)
    setError('')
    setLoading(true)
    setCopied(false)
    try {
      const response = await fetch(`/api/price?slug=${encodeURIComponent(item.slug)}`)
      const data = (await response.json()) as PriceResponse & { error?: string }
      if (!response.ok) throw new Error(data.error ?? '请求失败')
      setPrice(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : '请求失败')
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

  return (
    <div>
      <h1>中文查价</h1>
      <p className="sub">输入中文或英文物品名，直接看 warframe.market 实时在售 / 求购，并生成中英交易话术。</p>

      <div className="search-box">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="例如：Mesa Prime 一套 / Mesa Prime Set / 皇家拐刃 Prime 刀刃"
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
              <span className="tag">{item.tags[0] ?? item.slug}</span>
            </div>
          ))}
        </div>
      )}

      {loading && <div className="loading">正在读取 warframe.market 订单…</div>}
      {error && <div className="notice">读取失败：{error}</div>}

      {price && !loading && (
        <div className="panel">
          <h2>{price.item.zh}</h2>
          <div className="en-name">{price.item.en}</div>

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
              {price.topSellers.length === 0 && (
                <tr>
                  <td colSpan={4} className="muted">
                    当前没有 48 小时内活跃的在售订单。
                  </td>
                </tr>
              )}
              {price.topSellers.map((seller, index) => (
                <tr key={`${seller.name}-${index}`}>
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
            数据更新：{new Date(price.stats.updatedAt).toLocaleTimeString('zh-CN')} · 仅统计 48 小时内活跃订单 · 只读，不代下单
          </p>
        </div>
      )}
    </div>
  )
}
