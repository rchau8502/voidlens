import type { ItemSummary, PriceStats } from '../types'

/** 离线快照里一条价格：字段与实时 PriceStats 对齐，只少了物品名（用索引补）。 */
export interface SnapshotEntry {
  sell: PriceStats['sell']
  buy: PriceStats['buy']
  onlineSellers: number
  updatedAt: string
}

/** scripts/snapshot-prices.mjs 的产物。 */
export interface PriceSnapshot {
  generatedAt: string
  source: string
  count: number
  prices: Record<string, SnapshotEntry>
}

export type Freshness = 'live' | 'recent' | 'stale' | 'expired'

const MINUTE = 60_000

/** 时效阈值：15 分钟内算实时，6 小时内算近期，24 小时内算当天，再久灰显。 */
export const FRESHNESS_MS: Record<Exclude<Freshness, 'expired'>, number> = {
  live: 15 * MINUTE,
  recent: 6 * 60 * MINUTE,
  stale: 24 * 60 * MINUTE,
}

export const FRESHNESS_LABEL: Record<Freshness, string> = {
  live: '实时',
  recent: '6 小时内',
  stale: '24 小时内',
  expired: '超过 24 小时',
}

function toMillis(value: string | number | Date): number {
  if (value instanceof Date) return value.getTime()
  if (typeof value === 'number') return value
  return Date.parse(value)
}

export function freshnessOf(asOf: string | number | Date, now = Date.now()): Freshness {
  const ts = toMillis(asOf)
  if (Number.isNaN(ts)) return 'expired'
  const age = Math.max(0, now - ts)
  if (age <= FRESHNESS_MS.live) return 'live'
  if (age <= FRESHNESS_MS.recent) return 'recent'
  if (age <= FRESHNESS_MS.stale) return 'stale'
  return 'expired'
}

/** 「刚刚 / 12 分钟前 / 3 小时前 / 2 天前」，用于角标。 */
export function ageText(asOf: string | number | Date, now = Date.now()): string {
  const ts = toMillis(asOf)
  if (Number.isNaN(ts)) return '时间未知'
  const age = Math.max(0, now - ts)
  if (age < MINUTE) return '刚刚'
  if (age < 60 * MINUTE) return `${Math.floor(age / MINUTE)} 分钟前`
  if (age < 24 * 60 * MINUTE) return `${Math.floor(age / (60 * MINUTE))} 小时前`
  return `${Math.floor(age / (24 * 60 * MINUTE))} 天前`
}

export function findSnapshotEntry(snapshot: PriceSnapshot | null | undefined, slug: string): SnapshotEntry | null {
  if (!snapshot || !slug) return null
  return snapshot.prices[slug] ?? null
}

/** 把快照条目套到物品上，产出与实时接口同形状的 PriceStats；缺条目返回 null。 */
export function snapshotStats(
  item: Pick<ItemSummary, 'slug' | 'id' | 'zh' | 'en'>,
  entry: SnapshotEntry | null | undefined,
): PriceStats | null {
  if (!entry) return null
  return {
    slug: item.slug,
    itemId: item.id,
    zh: item.zh,
    en: item.en,
    sell: entry.sell,
    buy: entry.buy,
    onlineSellers: entry.onlineSellers,
    updatedAt: entry.updatedAt,
  }
}

/** 离线时的本地搜索：中文名 / 英文名 / slug 子串匹配，完全包含在前缀优先。 */
export function searchLocalItems(
  items: Array<Pick<ItemSummary, 'slug' | 'zh' | 'en' | 'tags'>>,
  query: string,
  limit = 20,
): Array<Pick<ItemSummary, 'slug' | 'zh' | 'en' | 'tags'>> {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const scored: Array<{ score: number; item: (typeof items)[number] }> = []
  for (const item of items) {
    const zh = item.zh.toLowerCase()
    const en = item.en.toLowerCase()
    const slug = item.slug.toLowerCase()
    let score = -1
    if (zh.startsWith(q) || en.startsWith(q) || slug.startsWith(q)) score = 3
    else if (zh.includes(q) || en.includes(q) || slug.includes(q)) score = 1
    if (score > 0) scored.push({ score, item })
  }
  scored.sort((a, b) => b.score - a.score || a.item.zh.localeCompare(b.item.zh, 'zh-Hans'))
  return scored.slice(0, Math.max(1, limit)).map((entry) => entry.item)
}
