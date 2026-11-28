import type { ItemSummary, PriceStats, WfmItem, WfmOrder } from '../types'
import { TokenBucket } from './ratelimit'

export interface WfmClientOptions {
  baseUrl?: string
  userAgent?: string
  fetchImpl?: typeof fetch
  requestsPerSecond?: number
  itemsTtlMs?: number
  ordersTtlMs?: number
  now?: () => number
}

const DEFAULT_BASE_URL = 'https://api.warframe.market/v2'
const DEFAULT_USER_AGENT = 'voidlens/0.1 (+https://github.com/rchau8502/voidlens)'
const HOUR = 60 * 60 * 1000

interface CacheEntry<T> {
  expiresAt: number
  promise: Promise<T>
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function percentile(sorted: number[], ratio: number): number {
  if (sorted.length === 0) return 0
  const position = Math.min(sorted.length - 1, Math.max(0, (sorted.length - 1) * ratio))
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  const low = sorted[lower] ?? 0
  const high = sorted[upper] ?? low
  return Math.round((low + (high - low) * (position - lower)) * 100) / 100
}

/** 判断订单所属用户是否在 48 小时内活跃（WM 的 /orders 只保证 lastSeen 在 48h 内或有缺失）。 */
export function isActiveOrder(order: WfmOrder, now = Date.now()): boolean {
  const lastSeen = order.user.lastSeen
  if (!lastSeen) return true
  const ts = Date.parse(lastSeen)
  if (Number.isNaN(ts)) return true
  return now - ts <= 48 * HOUR
}

export function summarizeOrders(item: ItemSummary, orders: WfmOrder[], now = Date.now()): PriceStats {
  const active = orders.filter((order) => order.visible && order.quantity > 0 && isActiveOrder(order, now))
  const sells = active
    .filter((order) => order.type === 'sell')
    .map((order) => order.platinum)
    .sort((a, b) => a - b)
  const buys = active
    .filter((order) => order.type === 'buy')
    .map((order) => order.platinum)
    .sort((a, b) => b - a)

  const sellers = new Set(
    active
      .filter((order) => order.type === 'sell' && (order.user.status === 'online' || order.user.status === 'ingame'))
      .map((order) => order.user.id),
  )

  return {
    slug: item.slug,
    itemId: item.id,
    zh: item.zh,
    en: item.en,
    sell:
      sells.length > 0
        ? {
            min: sells[0] ?? 0,
            p25: percentile(sells, 0.25),
            median: percentile(sells, 0.5),
            count: sells.length,
          }
        : null,
    buy:
      buys.length > 0
        ? {
            max: buys[0] ?? 0,
            median: percentile(buys, 0.5),
            count: buys.length,
          }
        : null,
    onlineSellers: sellers.size,
    updatedAt: new Date(now).toISOString(),
  }
}

/**
 * warframe.market v2 只读客户端。
 * - 令牌桶限速（默认 2.5 req/s，官方上限 3 req/s）
 * - 内存缓存 + single-flight，避免同一 key 并发打爆
 * - 429/509/5xx 退避重试
 */
export class WfmClient {
  private readonly baseUrl: string
  private readonly userAgent: string
  private readonly fetchImpl: typeof fetch
  private readonly bucket: TokenBucket
  private readonly itemsTtlMs: number
  private readonly ordersTtlMs: number
  private readonly now: () => number
  private readonly cache = new Map<string, CacheEntry<unknown>>()

  constructor(options: WfmClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, '')
    this.userAgent = options.userAgent ?? DEFAULT_USER_AGENT
    this.fetchImpl = options.fetchImpl ?? fetch
    this.now = options.now ?? (() => Date.now())
    this.itemsTtlMs = options.itemsTtlMs ?? 6 * HOUR
    this.ordersTtlMs = options.ordersTtlMs ?? 60 * 1000
    this.bucket = new TokenBucket({ refillPerSecond: options.requestsPerSecond ?? 2.5 })
  }

  private async request<T>(path: string, language?: string): Promise<T> {
    const url = `${this.baseUrl}${path}`
    const headers: Record<string, string> = { Accept: 'application/json', 'User-Agent': this.userAgent }
    if (language) headers.Language = language

    let lastError: unknown
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await this.bucket.take()
      const response = await this.fetchImpl(url, { headers })
      if (response.ok) {
        const body = (await response.json()) as { data: T }
        return body.data
      }
      lastError = new Error(`warframe.market ${response.status} ${path}`)
      const retryable = response.status === 429 || response.status === 509 || response.status >= 500
      if (!retryable) break
      await sleep(400 * 2 ** attempt + Math.random() * 250)
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError))
  }

  private memo<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
    const cached = this.cache.get(key) as CacheEntry<T> | undefined
    if (cached && cached.expiresAt > this.now()) return cached.promise
    if (cached) this.cache.delete(key)
    const promise = load().catch((error: unknown) => {
      this.cache.delete(key)
      throw error
    })
    this.cache.set(key, { expiresAt: this.now() + ttlMs, promise })
    return promise
  }

  /** 全量物品目录（含本地化名），默认中文。 */
  getItems(language = 'zh-hans'): Promise<WfmItem[]> {
    return this.memo(`items:${language}`, this.itemsTtlMs, () => this.request<WfmItem[]>('/items', language))
  }

  /** 单个物品的全部订单（含离线卖家，需自行过滤）。 */
  getOrders(slug: string): Promise<WfmOrder[]> {
    return this.memo(`orders:${slug}`, this.ordersTtlMs, () =>
      this.request<WfmOrder[]>(`/orders/item/${encodeURIComponent(slug)}`),
    )
  }

  async getPriceStats(item: ItemSummary): Promise<PriceStats> {
    const orders = await this.getOrders(item.slug)
    return summarizeOrders(item, orders, this.now())
  }
}
