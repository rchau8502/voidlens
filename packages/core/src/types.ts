export interface LocaleName {
  name: string
  icon?: string
  thumb?: string
}

export interface WfmItem {
  id: string
  slug: string
  gameRef?: string
  tags: string[]
  maxRank?: number
  i18n: Record<string, LocaleName>
}

export interface WfmUser {
  id: string
  ingameName: string
  slug: string
  reputation?: number
  platform: string
  crossplay: boolean
  locale: string
  status: string
  lastSeen?: string
}

export interface WfmOrder {
  id: string
  type: 'sell' | 'buy'
  platinum: number
  quantity: number
  perTrade?: number
  visible: boolean
  createdAt: string
  updatedAt: string
  itemId: string
  user: WfmUser
}

/** 精简后的物品条目，用于本地搜索索引。 */
export interface ItemSummary {
  slug: string
  id: string
  gameRef?: string
  tags: string[]
  zh: string
  en: string
  thumb?: string
}

export interface PriceStats {
  slug: string
  itemId: string
  zh: string
  en: string
  /** 在售（sell）报价统计；无有效报价时为 null。 */
  sell: {
    min: number
    p25: number
    median: number
    count: number
  } | null
  /** 求购（buy）报价统计；无有效报价时为 null。 */
  buy: {
    max: number
    median: number
    count: number
  } | null
  /** 在售卖家中当前在线（online / ingame）的人数。 */
  onlineSellers: number
  updatedAt: string
}
