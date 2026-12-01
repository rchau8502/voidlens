'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'

interface Attribute {
  slug: string
  nameEn: string
  nameZh: string
  unit: string | null
  positiveOnly: boolean
  exclusiveTo: string[]
}

interface Weapon {
  slug: string
  nameEn: string
  nameZh: string
  rivenType: string | null
}

interface RowAttribute {
  slug: string
  nameZh: string
  value: number
  unit: string | null
  positive: boolean
}

interface Row {
  id: string
  price: number | null
  isDirectSell: boolean
  seller: string
  status: 'online' | 'ingame' | 'offline'
  reputation: number
  reRolls: number | null
  modRank: number | null
  attributes: RowAttribute[]
}

const STATUS_LABEL: Record<Row['status'], string> = { online: '在线', ingame: '游戏中', offline: '离线' }
const MAX_POS = 3

function formatValue(value: number, unit: string | null): string {
  if (unit === 'multiply') return `x${value}`
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  const suffix = unit === 'percent' ? '%' : unit === 'seconds' ? ' 秒' : ''
  return `${sign}${Math.abs(value)}${suffix}`
}

function tradeLine(weapon: Weapon, row: Row): string {
  const stats = row.attributes.map((attribute) => attribute.nameZh).join('、')
  return `你好！我看到你挂的 ${weapon.nameZh} 紫卡（${stats}），${row.price}p 还在吗？`
}

export default function RivenFinderPage() {
  const [attributes, setAttributes] = useState<Attribute[]>([])
  const [query, setQuery] = useState('')
  const [weapons, setWeapons] = useState<Weapon[]>([])
  const [weapon, setWeapon] = useState<Weapon | null>(null)
  const [positive, setPositive] = useState<string[]>([])
  const [negative, setNegative] = useState<string[]>([])
  const [maxPrice, setMaxPrice] = useState('')
  const [onlyOnline, setOnlyOnline] = useState(false)
  const [onlyBuyout, setOnlyBuyout] = useState(true)
  const [sort, setSort] = useState<'price_asc' | 'price_desc'>('price_asc')
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [searched, setSearched] = useState(false)
  const [copied, setCopied] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      try {
        const response = await fetch('/api/riven/meta')
        if (!response.ok) return
        const data = (await response.json()) as { attributes: Attribute[] }
        setAttributes(data.attributes)
      } catch {
        /* 元数据失败时仍可手动输英文名 */
      }
    })()
  }, [])

  useEffect(() => {
    if (weapon || query.trim().length === 0) {
      setWeapons([])
      return
    }
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const response = await fetch(`/api/riven/meta?q=${encodeURIComponent(query.trim())}`)
          if (!response.ok) return
          const data = (await response.json()) as { weapons: Weapon[] }
          setWeapons(data.weapons.slice(0, 12))
        } catch {
          setWeapons([])
        }
      })()
    }, 180)
    return () => clearTimeout(timer)
  }, [query, weapon])

  const positiveOptions = useMemo(
    () =>
      attributes.filter(
        (attribute) =>
          !weapon ||
          attribute.exclusiveTo.length === 0 ||
          attribute.exclusiveTo.includes(weapon.rivenType ?? ''),
      ),
    [attributes, weapon],
  )
  const negativeOptions = useMemo(() => attributes.filter((attribute) => !attribute.positiveOnly), [attributes])

  const toggle = useCallback((current: string[], slug: string, limit: number, setter: (next: string[]) => void) => {
    if (current.includes(slug)) {
      setter(current.filter((value) => value !== slug))
      return
    }
    if (current.length >= limit) return
    setter([...current, slug])
  }, [])

  const pickWeapon = (option: Weapon) => {
    setWeapon(option)
    setQuery(option.nameZh)
    setWeapons([])
    setPositive([])
    setNegative([])
    setRows([])
    setSearched(false)
    setError('')
  }

  const search = async () => {
    if (!weapon) return
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({ weapon: weapon.slug, sort })
      if (positive.length) params.set('pos', positive.join(','))
      if (negative.length) params.set('neg', negative.join(','))
      const response = await fetch(`/api/riven/auctions?${params.toString()}`)
      const data = (await response.json()) as { rows?: Row[]; auctions?: Row[]; error?: string }
      if (!response.ok) throw new Error(data.error ?? `HTTP ${response.status}`)
      setRows(data.rows ?? data.auctions ?? [])
      setSearched(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setRows([])
    } finally {
      setLoading(false)
    }
  }

  const visible = useMemo(() => {
    const limit = Number.parseInt(maxPrice, 10)
    return rows.filter((row) => {
      if (onlyBuyout && !row.isDirectSell) return false
      if (onlyOnline && row.status === 'offline') return false
      if (Number.isFinite(limit) && row.price !== null && row.price > limit) return false
      return true
    })
  }, [rows, onlyOnline, onlyBuyout, maxPrice])

  const lowest = useMemo(() => {
    const prices = visible.map((row) => row.price).filter((price): price is number => price !== null)
    return prices.length ? Math.min(...prices) : null
  }, [visible])

  const copy = async (row: Row) => {
    if (!weapon) return
    try {
      await navigator.clipboard.writeText(tradeLine(weapon, row))
      setCopied(row.id)
      setTimeout(() => setCopied(null), 1600)
    } catch {
      setError('复制失败，请手动选中文字')
    }
  }

  return (
    <>
      <div className="eyebrow">RIVEN FINDER · 紫卡找货</div>
      <h1>紫卡找货</h1>
      <p className="sub">
        指定武器和词条，直接列出 warframe.market 目前在售的匹配紫卡，按价格排序，点开就能谈。与紫卡估价同源：只统计一口价直售，异常单已剔除。
      </p>

      <div className="panel" style={{ maxWidth: 860, marginLeft: 0 }}>
        <label className="hint" style={{ display: 'block', marginBottom: 6 }}>
          武器（中文或英文）
        </label>
        <div className="search-box">
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setWeapon(null)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && weapons.length > 0) {
                event.preventDefault()
                pickWeapon(weapons[0])
              }
            }}
            placeholder="例如：绝路 / torid / 杀星"
          />
        </div>

        {!weapon && weapons.length > 0 && (
          <div className="chips" style={{ marginTop: 10 }}>
            {weapons.map((option) => (
              <button key={option.slug} className="chip" onClick={() => pickWeapon(option)}>
                {option.nameZh}
                <span style={{ opacity: 0.5, marginLeft: 6, fontSize: 12 }}>{option.nameEn}</span>
              </button>
            ))}
          </div>
        )}
        {weapon && (
          <div className="hint" style={{ marginTop: 8 }}>
            已选：{weapon.nameZh}（{weapon.nameEn}）
          </div>
        )}

        {weapon && (
          <>
            <div style={{ marginTop: 18 }}>
              <div className="hint">想要的正面词条（最多 {MAX_POS} 个，AND 匹配）</div>
              <div className="chips" style={{ marginTop: 8 }}>
                {positiveOptions.map((attribute) => (
                  <button
                    key={attribute.slug}
                    className={`chip${positive.includes(attribute.slug) ? ' active' : ''}`}
                    onClick={() => toggle(positive, attribute.slug, MAX_POS, setPositive)}
                  >
                    {attribute.nameZh}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ marginTop: 14 }}>
              <div className="hint">允许的负面词条（最多 1 个，可不选）</div>
              <div className="chips" style={{ marginTop: 8 }}>
                {negativeOptions.map((attribute) => (
                  <button
                    key={attribute.slug}
                    className={`chip${negative.includes(attribute.slug) ? ' active' : ''}`}
                    onClick={() => toggle(negative, attribute.slug, 1, setNegative)}
                  >
                    {attribute.nameZh}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ marginTop: 18, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                className="select"
                value={sort}
                onChange={(event) => setSort(event.target.value === 'price_desc' ? 'price_desc' : 'price_asc')}
              >
                <option value="price_asc">价格从低到高</option>
                <option value="price_desc">价格从高到低</option>
              </select>
              <input
                className="input"
                style={{ width: 120 }}
                value={maxPrice}
                onChange={(event) => setMaxPrice(event.target.value.replace(/[^\d]/g, ''))}
                placeholder="最高价 p"
                inputMode="numeric"
              />
              <label className="hint" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input type="checkbox" checked={onlyOnline} onChange={(event) => setOnlyOnline(event.target.checked)} />
                只看一口价
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={onlyOnline}
                  onChange={(event) => setOnlyOnline(event.target.checked)}
                />
                只看在线
              </label>
              <button className="primary" onClick={() => void search()} disabled={loading} style={{ padding: '8px 18px' }}>
                {loading ? '查找中…' : '找货'}
              </button>
            </div>
          </>
        )}
      </div>

      {error && <div className="notice" style={{ marginTop: 18 }}>{error}</div>}

      {searched && !loading && visible.length === 0 && (
        <div className="panel" style={{ marginTop: 20 }}>
          <p className="hint">没有符合条件的在售紫卡。可以去掉负面词条、放宽最高价，或取消「只看在线」再试。</p>
        </div>
      )}

      {visible.length > 0 && (
        <div className="panel" style={{ marginTop: 20 }}>
          <div className="chips">
            <span className="chip static">命中 {visible.length}</span>
            <span className="chip static">在线 {visible.filter((row) => row.status !== 'offline').length}</span>
            {lowest !== null && <span className="chip static active">最低 {lowest}p</span>}
          </div>

          <div className="finder-list" style={{ marginTop: 14 }}>
            {visible.map((row) => (
              <article key={row.id} className="finder-row">
                <div className="finder-price">
                  <strong>{row.price === null ? '—' : `${row.price}p`}</strong>
                  <span className="hint">{row.isDirectSell ? '一口价' : '竞拍'}</span>
                </div>
                <div className="finder-stats">
                  {[...row.attributes]
                    .sort((a, b) => Number(b.positive) - Number(a.positive))
                    .map((attribute, index) => (
                      <span key={`${row.id}-${index}`} className={attribute.positive ? 'attr-pos' : 'attr-neg'}>
                        {formatValue(attribute.value, attribute.unit)} {attribute.nameZh}
                      </span>
                    ))}
                </div>
                <div className="finder-meta">
                  <span>{row.seller}</span>
                  <span className="hint">声望 {row.reputation}</span>
                  <span>{STATUS_LABEL[row.status]}</span>
                  <span>{row.modRank === null ? '—' : `R${row.modRank}`}</span>
                  <span className="hint">重洗 {row.reRolls ?? '—'}</span>
                </div>
                <div className="finder-actions">
                  <button className="chip" onClick={() => void copy(row)}>
                    {copied === row.id ? '已复制' : '复制话术'}
                  </button>
                  <a className="chip" href={`https://warframe.market/auction/${row.id}`} target="_blank" rel="noreferrer">
                    在 WM 打开 ↗
                  </a>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
