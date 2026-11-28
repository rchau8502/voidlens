import { TokenBucket } from './ratelimit'

/** 紫卡拍卖里的一条在售记录（v1 /auctions/search 返回）。 */
export interface RivenAuctionAttribute {
  urlName: string
  value: number
  positive: boolean
}

export interface RivenAuctionOwner {
  ingameName: string
  slug: string
  reputation: number
  platform: string | null
  locale: string | null
  status: 'online' | 'ingame' | 'offline'
  lastSeen: string | null
}

export interface RivenAuction {
  id: string
  buyoutPrice: number | null
  startingPrice: number | null
  isDirectSell: boolean
  topBid: number | null
  visible: boolean
  closed: boolean
  private: boolean
  platform: string | null
  crossplay: boolean
  note: string | null
  owner: RivenAuctionOwner
  weaponUrlName: string
  name: string | null
  attributes: RivenAuctionAttribute[]
  modRank: number | null
  reRolls: number | null
  masteryLevel: number | null
  polarity: string | null
}

export interface RivenAuctionStats {
  count: number
  onlineCount: number
  min: number | null
  p25: number | null
  median: number | null
}

export interface RivenAuctionQuery {
  weapon: string
  positive?: string[]
  negative?: string[]
  sortBy?: 'price_asc' | 'price_desc'
}

interface RawAuction {
  id: string
  buyout_price?: number | null
  starting_price?: number | null
  is_direct_sell?: boolean
  top_bid?: number | null
  visible?: boolean
  closed?: boolean
  private?: boolean
  platform?: string | null
  crossplay?: boolean
  note?: string | null
  owner?: {
    ingame_name?: string
    slug?: string
    reputation?: number
    platform?: string | null
    locale?: string | null
    status?: string
    last_seen?: string | null
  }
  item?: {
    weapon_url_name?: string
    name?: string | null
    attributes?: Array<{ url_name?: string; value?: number; positive?: boolean }>
    mod_rank?: number | null
    re_rolls?: number | null
    mastery_level?: number | null
    polarity?: string | null
  }
}

export interface WfmAuctionsClientOptions {
  baseUrl?: string
  userAgent?: string
  fetchImpl?: typeof fetch
  requestsPerSecond?: number
  ttlMs?: number
  now?: () => number
  sleep?: (ms: number) => Promise<void>
}

const DEFAULT_BASE_URL = 'https://api.warframe.market'
const DEFAULT_USER_AGENT = 'voidlens/0.1 (+https://github.com/rchau8502/voidlens)'

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function percentile(sorted: number[], ratio: number): number | null {
  if (sorted.length === 0) return null
  const position = Math.min(sorted.length - 1, Math.max(0, (sorted.length - 1) * ratio))
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  const low = sorted[lower] ?? 0
  const high = sorted[upper] ?? low
  return Math.round((low + (high - low) * (position - lower)) * 100) / 100
}

/** 一口价（直售）或起拍价，两者都没有的记录无法估值。 */
export function auctionPrice(auction: RivenAuction): number | null {
  if (auction.isDirectSell && auction.buyoutPrice && auction.buyoutPrice > 0) return auction.buyoutPrice
  if (auction.startingPrice && auction.startingPrice > 0) return auction.startingPrice
  if (auction.buyoutPrice && auction.buyoutPrice > 0) return auction.buyoutPrice
  return null
}

export interface SummarizeOptions {
  /** buyout：只统计一口价直售（社区看紫卡的默认口径）；any：一口价 + 竞拍起拍价。 */
  mode?: 'any' | 'buyout'
}

export function summarizeAuctions(
  auctions: RivenAuction[],
  options: SummarizeOptions = {},
): RivenAuctionStats {
  const mode = options.mode ?? 'any'
  const eligible =
    mode === 'buyout'
      ? auctions.filter((auction) => auction.isDirectSell && auction.buyoutPrice !== null && auction.buyoutPrice > 0)
      : auctions
  const priced = eligible.map(auctionPrice).filter((price): price is number => price !== null)
  const sorted = [...priced].sort((a, b) => a - b)
  const online = eligible.filter((auction) => auction.owner.status !== 'offline').length
  return {
    count: eligible.length,
    onlineCount: online,
    min: sorted[0] ?? null,
    p25: percentile(sorted, 0.25),
    median: percentile(sorted, 0.5),
  }
}

export function normalizeAuction(raw: RawAuction): RivenAuction {
  return {
    id: raw.id,
    buyoutPrice: raw.buyout_price ?? null,
    startingPrice: raw.starting_price ?? null,
    isDirectSell: Boolean(raw.is_direct_sell),
    topBid: raw.top_bid ?? null,
    visible: Boolean(raw.visible ?? true),
    closed: Boolean(raw.closed),
    private: Boolean(raw.private),
    platform: raw.platform ?? null,
    crossplay: Boolean(raw.crossplay),
    note: raw.note ?? null,
    owner: {
      ingameName: raw.owner?.ingame_name ?? 'unknown',
      slug: raw.owner?.slug ?? '',
      reputation: raw.owner?.reputation ?? 0,
      platform: raw.owner?.platform ?? null,
      locale: raw.owner?.locale ?? null,
      status:
        raw.owner?.status === 'online' || raw.owner?.status === 'ingame' ? raw.owner.status : 'offline',
      lastSeen: raw.owner?.last_seen ?? null,
    },
    weaponUrlName: raw.item?.weapon_url_name ?? '',
    name: raw.item?.name ?? null,
    attributes: (raw.item?.attributes ?? []).map((attribute) => ({
      urlName: attribute.url_name ?? '',
      value: attribute.value ?? 0,
      positive: Boolean(attribute.positive),
    })),
    modRank: raw.item?.mod_rank ?? null,
    reRolls: raw.item?.re_rolls ?? null,
    masteryLevel: raw.item?.mastery_level ?? null,
    polarity: raw.item?.polarity ?? null,
  }
}

export function buildAuctionPath(query: RivenAuctionQuery): string {
  const params = new URLSearchParams({ type: 'riven', weapon_url_name: query.weapon })
  if (query.positive && query.positive.length > 0) params.set('positive_stats', query.positive.join(','))
  if (query.negative && query.negative.length > 0) params.set('negative_stats', query.negative.join(','))
  params.set('sort_by', query.sortBy ?? 'price_asc')
  // URLSearchParams 会把逗号编码成 %2C，WM 两种都接受；保持逗号更易读。
  return `/v1/auctions/search?${params.toString().replace(/%2C/g, ',')}`
}

/**
 * 紫卡拍卖只读客户端（v1 /v1/auctions/search）。
 * 实测 4 个连续请求就会 429 且持续数分钟，因此默认 2 req/s + 长退避 + 90s 缓存。
 */
export class WfmAuctionsClient {
  private readonly baseUrl: string
  private readonly userAgent: string
  private readonly fetchImpl: typeof fetch
  private readonly bucket: TokenBucket
  private readonly ttlMs: number
  private readonly now: () => number
  private readonly sleep: (ms: number) => Promise<void>
  private readonly cache = new Map<string, { expiresAt: number; promise: Promise<RivenAuction[]> }>()

  constructor(options: WfmAuctionsClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, '')
    this.userAgent = options.userAgent ?? DEFAULT_USER_AGENT
    this.fetchImpl = options.fetchImpl ?? fetch
    this.now = options.now ?? (() => Date.now())
    this.sleep = options.sleep ?? defaultSleep
    this.ttlMs = options.ttlMs ?? 90_000
    this.bucket = new TokenBucket({ capacity: 4, refillPerSecond: options.requestsPerSecond ?? 2 })
  }

  private async request(path: string): Promise<RivenAuction[]> {
    const url = `${this.baseUrl}${path}`
    let lastError: unknown
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await this.bucket.take()
      const response = await this.fetchImpl(url, {
        headers: { Accept: 'application/json', 'User-Agent': this.userAgent },
      })
      if (response.ok) {
        const body = (await response.json()) as { payload?: { auctions?: RawAuction[] } }
        return (body.payload?.auctions ?? []).map(normalizeAuction)
      }
      lastError = new Error(`warframe.market auctions ${response.status}`)
      if (response.status !== 429 && response.status !== 509 && response.status < 500) break
      await this.sleep(2000 * 2 ** attempt + Math.random() * 300)
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError))
  }

  /** 最多返回 100 条（WM 固定上限，无分页）。 */
  search(query: RivenAuctionQuery): Promise<RivenAuction[]> {
    const path = buildAuctionPath(query)
    const cached = this.cache.get(path)
    if (cached && cached.expiresAt > this.now()) return cached.promise
    if (cached) this.cache.delete(path)
    const promise = this.request(path).catch((error: unknown) => {
      this.cache.delete(path)
      throw error
    })
    this.cache.set(path, { expiresAt: this.now() + this.ttlMs, promise })
    return promise
  }
}
