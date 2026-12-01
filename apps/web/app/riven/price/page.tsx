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
  buyoutPrice: number | null
  startingPrice: number | null
  isDirectSell: boolean
  seller: string
  status: 'online' | 'ingame' | 'offline'
  reputation: number
  reRolls: number | null
  modRank: number | null
  suspicious: boolean
  attributes: RowAttribute[]
}

interface Stats {
  count: number
  onlineCount: number
  min: number | null
  p25: number | null
  median: number | null
}

interface Samples {
  total: number
  buyout: number
  auction: number
  suspicious: number
}

const STATUS_LABEL: Record<Row['status'], string> = {
  online: '在线',
  ingame: '游戏中',
  offline: '离线',
}

const EXAMPLE_COMBOS = [
  { label: '绝路 + 暴击几率', weapon: 'rubico', positive: 'critical_chance' },
  { label: '太始弓 + 多重射击', weapon: 'nataruk', positive: 'multishot' },
  { label: '杀星 + 暴击几率', weapon: 'kulstar', positive: 'critical_chance' },
]

function formatValue(value: number, unit: string | null): string {
  if (unit === 'multiply') return `x${value}`
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  const suffix = unit === 'percent' ? '%' : unit === 'seconds' ? ' 秒' : ''
  return `${sign}${Math.abs(value)}${suffix}`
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
  const [samples, setSamples] = useState<Samples | null>(null)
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

  function clearResults() {
    setStats(null)
    setSamples(null)
    setRows([])
  }

  function pickWeapon(option: Weapon, pos: string[] = [], neg: string[] = []) {
    setWeapon(option)
    setQuery(option.nameZh)
    setPositive(pos)
    setNegative(neg)
    clearResults()
  }

  async function applyExample(example: (typeof EXAMPLE_COMBOS)[number]) {
    try {
      const response = await fetch(`/api/riven/meta?q=${encodeURIComponent(example.weapon)}`)
      const data = (await response.json()) as { weapons: Weapon[] }
      const found = data.weapons.find((option) => option.slug === example.weapon) ?? data.weapons[0]
      if (found) pickWeapon(found, [example.positive])
    } catch {
      setError('示例加载失败，直接搜武器名就行。')
    }
  }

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
      setSamples(data.samples as Samples)
      setRows(data.auctions as Row[])
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      clearResults()
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <div className="eyebrow">RIVEN PRICE · 紫卡估价</div>
      <h1>紫卡估价</h1>
      <p className="sub" style={{ marginBottom: 0 }}>
        想直接找在售的便宜紫卡？<a href="/riven/finder">去「紫卡找货」</a>
      </p>
      <p className="sub">
        选武器和词条，直接查 warframe.market 紫卡拍卖的在售价。统计只算一口价直售，竞拍单单独标记，数值异常的低 rank 挂单不计入分位。
      </p>

      {!weapon && (
        <div className="card-grid">
          <div className="card-link" style={{ cursor: 'default' }}>
            <span className="k">Data · 口径</span>
            <h3>只算一口价</h3>
            <p>分位与中位价只用直售一口价；竞拍起拍价单独计数，避免被虚低价格带偏。</p>
          </div>
          <div className="card-link" style={{ cursor: 'default' }}>
            <span className="k">Guard · 校验</span>
            <h3>异常挂单剔除</h3>
            <p>低 R 等级却出现满级数值的挂单会标灰并排除，不污染价格区间。</p>
          </div>
          <div className="card-link" style={{ cursor: 'default' }}>
            <span className="k">Rate · 限流</span>
            <h3>只读缓存</h3>
            <p>每个查询 90 秒缓存、不超过 2 请求/秒，遵守 warframe.market 的访问规则。</p>
          </div>
        </div>
      )}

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
            onKeyDown={(event) => {
              if (event.key === 'Enter' && weapons.length > 0) {
                event.preventDefault()
                pickWeapon(weapons[0])
              }
            }}
            placeholder="例如：绝路 / nataruk / 杀星"
          />
        </div>

        {!weapon && (
          <p className="hint" style={{ marginTop: 4 }}>
            试试：
            {EXAMPLE_COMBOS.map((example) => (
              <button
                key={example.label}
                className="chip"
                style={{ marginRight: 6 }}
                onClick={() => void applyExample(example)}
              >
                {example.label}
              </button>
            ))}
          </p>
        )}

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
                className="select"
              >
                <option value="price_asc">价格从低到高</option>
                <option value="price_desc">价格从高到低</option>
              </select>
              <button className="primary" onClick={search} disabled={loading} style={{ padding: '8px 18px' }}>
                {loading ? '查询中…' : '查价'}
              </button>
            </div>
          </>
        )}
      </div>

      {error && <div className="notice" style={{ marginTop: 18 }}>{error}</div>}

      {stats && samples && (
        <div className="panel" style={{ marginTop: 20 }}>
          <div className="chips">
            <span className="chip static">一口价 {samples.buyout}</span>
            <span className="chip static">竞拍 {samples.auction}</span>
            {samples.suspicious > 0 && <span className="chip static">异常 {samples.suspicious}</span>}
            <span className="chip static">在线 {stats.onlineCount}</span>
            <span className="chip static">最低 {stats.min ?? '—'}p</span>
            <span className="chip static">P25 {stats.p25 ?? '—'}p</span>
            <span className="chip static active">中位 {stats.median ?? '—'}p</span>
          </div>
          <p className="hint" style={{ marginTop: 10 }}>
            分位只算一口价直售、且剔除数值异常单；竞拍起拍价不参与统计。WM 固定最多返回 100 条，下表全部列出。
          </p>

          <div className="table-scroll">
            <table className="orders" style={{ marginTop: 12 }}>
              <thead>
                <tr>
                  <th>价格</th>
                  <th>类型</th>
                  <th>卖家</th>
                  <th>状态</th>
                  <th>词条</th>
                  <th>R 等级</th>
                  <th>重洗</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} style={row.suspicious ? { opacity: 0.55 } : undefined}>
                    <td>
                      {row.price === null ? '—' : `${row.price}p`}
                      {row.suspicious && (
                        <span
                          className="badge-suspicious"
                          title="低 R 等级却出现满级数值，疑似挂单标注错误"
                        >
                          异常
                        </span>
                      )}
                    </td>
                    <td>{row.isDirectSell ? '一口价' : '竞拍'}</td>
                    <td>
                      {row.seller}
                      <span className="hint" style={{ marginLeft: 6 }}>声望 {row.reputation}</span>
                    </td>
                    <td>{STATUS_LABEL[row.status]}</td>
                    <td>
                      {[...row.attributes]
                        .sort((a, b) => Number(b.positive) - Number(a.positive))
                        .map((attribute, index) => (
                          <div key={`${row.id}-${index}`} className="attr-line">
                            <span style={{ color: attribute.positive ? '#8fe3a4' : '#ff8f8f' }}>
                              {formatValue(attribute.value, attribute.unit)}
                            </span>{' '}
                            {attribute.nameZh}
                          </div>
                        ))}
                    </td>
                    <td>{row.modRank === null ? '—' : `R${row.modRank}`}</td>
                    <td>{row.reRolls ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  )
}
