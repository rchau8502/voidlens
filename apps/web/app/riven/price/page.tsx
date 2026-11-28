'use client'

import { useEffect, useMemo, useState } from 'react'

interface Attribute {
  slug: string
  nameEn: string
  nameZh: string
  unit: string | null
  exclusiveTo: string[]
  positiveOnly: boolean
}

interface Weapon {
  slug: string
  nameEn: string
  nameZh: string
  rivenType: string | null
}

interface Row {
  id: string
  price: number | null
  isDirectSell: boolean
  seller: string
  status: 'online' | 'ingame' | 'offline'
  reputation: number
  reRolls: number | null
  attributes: Array<{ nameZh: string; value: number; unit: string | null; positive: boolean }>
}

interface Stats {
  count: number
  onlineCount: number
  min: number | null
  p25: number | null
  median: number | null
}

const STATUS_LABEL: Record<Row['status'], string> = {
  online: '在线',
  ingame: '游戏中',
  offline: '离线',
}

export default function RivenPricePage() {
  const [attributes, setAttributes] = useState<Attribute[]>([])
  const [weapons, setWeapons] = useState<Weapon[]>([])
  const [query, setQuery] = useState('')
  const [weapon, setWeapon] = useState<Weapon | null>(null)
  const [positive, setPositive] = useState<string[]>([])
  const [negative, setNegative] = useState<string[]>([])
  const [sort, setSort] = useState<'price_asc' | 'price_desc'>('price_asc')
  const [stats, setStats] = useState<Stats | null>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/riven/meta')
      .then((response) => response.json())
      .then((data: { attributes: Attribute[]; weapons: Weapon[] }) => {
        setAttributes(data.attributes)
        setWeapons(data.weapons)
      })
      .catch(() => setError('字典加载失败，刷新试试。'))
  }, [])

  useEffect(() => {
    if (weapon && query === weapon.nameZh) return
    const timer = setTimeout(() => {
      fetch(`/api/riven/meta?q=${encodeURIComponent(query)}`)
        .then((response) => response.json())
        .then((data: { weapons: Weapon[] }) => setWeapons(data.weapons))
        .catch(() => {})
    }, 250)
    return () => clearTimeout(timer)
  }, [query, weapon])

  const visibleAttributes = useMemo(() => {
    const type = weapon?.rivenType
    if (!type) return attributes
    return attributes.filter((attribute) => attribute.exclusiveTo.length === 0 || attribute.exclusiveTo.includes(type))
  }, [attributes, weapon])

  const positiveOptions = visibleAttributes
  const negativeOptions = visibleAttributes.filter((attribute) => !attribute.positiveOnly)

  function toggle(list: string[], slug: string, max: number, setter: (next: string[]) => void) {
    if (list.includes(slug)) {
      setter(list.filter((item) => item !== slug))
    } else if (list.length < max) {
      setter([...list, slug])
    }
  }

  async function search() {
    if (!weapon) return
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({ weapon: weapon.slug, pos: positive.join(','), neg: negative.join(','), sort })
      const response = await fetch(`/api/riven/auctions?${params.toString()}`)
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? '查询失败')
      setStats(data.stats as Stats)
      setRows(data.auctions as Row[])
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setStats(null)
      setRows([])
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <h1>紫卡估价</h1>
      <p className="sub">
        选武器和词条，直接查 warframe.market 紫卡拍卖的在售价。价格取一口价（直售）或起拍价，统计最低价、P25、中位价。
      </p>

      <div className="panel" style={{ maxWidth: 760, marginLeft: 0 }}>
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
            placeholder="例如：绝路 / nataruk / 杀星"
          />
        </div>
        {!weapon && weapons.length > 0 && (
          <div className="chips" style={{ marginTop: 10 }}>
            {weapons.map((option) => (
              <button
                key={option.slug}
                className="chip"
                onClick={() => {
                  setWeapon(option)
                  setQuery(option.nameZh)
                  setPositive([])
                  setNegative([])
                  setStats(null)
                  setRows([])
                }}
              >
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
              <div className="hint">正面词条（最多 3 个，AND 匹配）</div>
              <div className="chips" style={{ marginTop: 8 }}>
                {positiveOptions.map((attribute) => (
                  <button
                    key={attribute.slug}
                    className={`chip${positive.includes(attribute.slug) ? ' active' : ''}`}
                    onClick={() => toggle(positive, attribute.slug, 3, setPositive)}
                  >
                    {attribute.nameZh}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ marginTop: 14 }}>
              <div className="hint">负面词条（最多 1 个，可不选）</div>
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
                value={sort}
                onChange={(event) => setSort(event.target.value === 'price_desc' ? 'price_desc' : 'price_asc')}
                style={{ padding: '8px 10px', borderRadius: 8, background: '#16161f', color: '#e8e8f0', border: '1px solid #2a2a3a' }}
              >
                <option value="price_asc">价格从低到高</option>
                <option value="price_desc">价格从高到低</option>
              </select>
              <button className="chip active" onClick={search} disabled={loading} style={{ padding: '8px 18px' }}>
                {loading ? '查询中…' : '查价'}
              </button>
            </div>
          </>
        )}
      </div>

      {error && <div className="notice" style={{ marginTop: 18 }}>{error}</div>}

      {stats && (
        <div className="panel" style={{ marginTop: 20 }}>
          <div className="chips">
            <span className="chip">在售 {stats.count} 条</span>
            <span className="chip">在线 {stats.onlineCount}</span>
            <span className="chip">最低 {stats.min ?? '—'}p</span>
            <span className="chip">P25 {stats.p25 ?? '—'}p</span>
            <span className="chip active">中位 {stats.median ?? '—'}p</span>
          </div>
          <p className="hint" style={{ marginTop: 10 }}>
            WM 拍卖固定最多返回 100 条、没有分页；下面是按价格排序的前 20 条。
          </p>

          <table className="orders" style={{ marginTop: 12 }}>
            <thead>
              <tr>
                <th>价格</th>
                <th>卖家</th>
                <th>状态</th>
                <th>词条</th>
                <th>重洗</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.price === null ? '—' : `${row.price}p`}</td>
                  <td>
                    {row.seller}
                    <span className="hint" style={{ marginLeft: 6 }}>声望 {row.reputation}</span>
                  </td>
                  <td>{STATUS_LABEL[row.status]}</td>
                  <td>
                    {row.attributes.map((attribute, index) => (
                      <span key={`${row.id}-${index}`} style={{ marginRight: 8, whiteSpace: 'nowrap' }}>
                        <span style={{ color: attribute.positive ? '#8fe3a4' : '#ff8f8f' }}>
                          {attribute.positive ? '+' : '−'}
                          {attribute.value}
                          {attribute.unit === 'percent' ? '%' : ''}
                        </span>
                        {attribute.nameZh}
                      </span>
                    ))}
                  </td>
                  <td>{row.reRolls ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
