import type { ItemSummary } from '../types'

export interface ItemIndexData {
  generatedAt: string
  source: string
  items: ItemSummary[]
}

/** 搜索归一化：全半角、大小写、空格与常见分隔符都不参与匹配。 */
export function normalizeName(input: string): string {
  return input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\u3000]+/g, '')
    .replace(/[·•・._\-'"“”‘’()（）[\]【】/]/g, '')
}

function scoreItem(query: string, item: ItemSummary): number {
  const zh = normalizeName(item.zh)
  const en = normalizeName(item.en)
  const slug = item.slug.replace(/_/g, '')
  if (zh === query || en === query || slug === query) return 100
  if (zh.startsWith(query)) return 90
  if (en.startsWith(query)) return 80
  if (slug.startsWith(query)) return 70
  if (zh.includes(query)) return 60
  if (en.includes(query)) return 50
  if (slug.includes(query)) return 40
  return 0
}

/** 本地物品索引：中文名 / 英文名 / slug 都可搜，gameRef 用来从遗物奖励反查物品。 */
export class ItemIndex {
  readonly items: ItemSummary[]
  private readonly bySlugMap = new Map<string, ItemSummary>()
  private readonly byGameRefMap = new Map<string, ItemSummary>()

  constructor(data: ItemIndexData) {
    this.items = data.items
    for (const item of data.items) {
      this.bySlugMap.set(item.slug, item)
      if (item.gameRef) this.byGameRefMap.set(item.gameRef, item)
    }
  }

  search(query: string, limit = 20): ItemSummary[] {
    const normalized = normalizeName(query)
    if (!normalized) return []
    const scored: Array<{ score: number; item: ItemSummary }> = []
    for (const item of this.items) {
      const score = scoreItem(normalized, item)
      if (score > 0) scored.push({ score, item })
    }
    scored.sort(
      (a, b) =>
        b.score - a.score ||
        a.item.zh.length - b.item.zh.length ||
        a.item.zh.localeCompare(b.item.zh, 'zh-Hans-CN'),
    )
    return scored.slice(0, limit).map((entry) => entry.item)
  }

  bySlug(slug: string): ItemSummary | undefined {
    return this.bySlugMap.get(slug)
  }

  byGameRef(gameRef: string): ItemSummary | undefined {
    return this.byGameRefMap.get(gameRef)
  }
}
