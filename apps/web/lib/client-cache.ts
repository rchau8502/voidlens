/** 浏览器侧的小缓存：网络优先，失败时回退到上一次成功结果，并带上时间戳。 */

export interface CachedRead<T> {
  data: T
  asOf: number
}

export interface FetchResult<T> extends CachedRead<T> {
  source: 'live' | 'cache'
}

const PREFIX = 'vl.cache.'
const DEFAULT_TIMEOUT_MS = 7000
const SNAPSHOT_KEY = '/api/offline/snapshot'
const ITEMS_KEY = '/api/items?all=1'

function storage(): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function readCached<T>(url: string): CachedRead<T> | null {
  const store = storage()
  if (!store) return null
  try {
    const raw = store.getItem(PREFIX + url)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CachedRead<T>
    if (!parsed || typeof parsed.asOf !== 'number') return null
    return parsed
  } catch {
    return null
  }
}

export function writeCached<T>(url: string, data: T, asOf = Date.now()): void {
  const store = storage()
  if (!store) return
  try {
    store.setItem(PREFIX + url, JSON.stringify({ data, asOf }))
  } catch {
    // 配额满或隐私模式：缓存只是加速，失败就算了
  }
}

export function clearCached(prefix = ''): void {
  const store = storage()
  if (!store) return
  for (const key of Object.keys(store)) {
    if (key.startsWith(PREFIX + prefix)) store.removeItem(key)
  }
}

async function fetchJson<T>(url: string, timeoutMs: number): Promise<{ data: T; replayed: boolean }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } })
    const data = (await response.json()) as T & { error?: string; offline?: boolean }
    if (!response.ok) {
      if ((data as { offline?: boolean }).offline) throw new Error('离线，且这件物品没有本地缓存')
      throw new Error((data as { error?: string }).error ?? `HTTP ${response.status}`)
    }
    const replayed = response.headers.get('x-vl-from-cache') === '1' || (typeof navigator !== 'undefined' && !navigator.onLine)
    return { data, replayed }
  } finally {
    clearTimeout(timer)
  }
}

export async function fetchJsonWithCache<T>(url: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<FetchResult<T>> {
  try {
    const { data, replayed } = await fetchJson<T>(url, timeoutMs)
    if (replayed) {
      const cached = readCached<T>(url)
      return { data, asOf: cached?.asOf ?? Date.now(), source: 'cache' }
    }
    const asOf = Date.now()
    writeCached(url, data, asOf)
    return { data, asOf, source: 'live' }
  } catch (error) {
    const cached = readCached<T>(url)
    if (cached) return { data: cached.data, asOf: cached.asOf, source: 'cache' }
    throw error
  }
}

/** 把全量价格快照拉到本地，断网时 /api 挂掉也能按住 slug 查缓存。 */
export async function prefetchSnapshot(): Promise<{ count: number; asOf: number } | null> {
  const store = storage()
  if (!store) return null
  try {
    if (sessionStorage.getItem('vl.snapshot.prefetched')) {
      const cached = readCached<{ count: number }>(SNAPSHOT_KEY)
      return cached ? { count: cached.data.count, asOf: cached.asOf } : null
    }
  } catch {
    // ignore
  }
  try {
    const { data } = await fetchJson<{ count: number }>(SNAPSHOT_KEY, 9000)
    writeCached(SNAPSHOT_KEY, data)
    try {
      sessionStorage.setItem('vl.snapshot.prefetched', '1')
    } catch {
      // ignore
    }
    return { count: data.count, asOf: Date.now() }
  } catch {
    return null
  }
}

export interface SnapshotFile {
  generatedAt: string
  count: number
  prices: Record<
    string,
    {
      sell: { min: number; p25: number; median: number; count: number } | null
      buy: { max: number; median: number; count: number } | null
      onlineSellers: number
      updatedAt: string
    }
  >
}

/** 已预取的每日快照（断网时用来兜底任何快照内的物品）。 */
export function readCachedSnapshot(): SnapshotFile | null {
  return readCached<SnapshotFile>(SNAPSHOT_KEY)?.data ?? null
}

export interface OfflineItem {
  slug: string
  zh: string
  en: string
  tags: string[]
}

/** 全量物品名索引（约 3,900 条），离线时用于本地搜索。 */
export async function prefetchItems(): Promise<OfflineItem[] | null> {
  const cached = readCached<{ items: OfflineItem[] }>(ITEMS_KEY)
  if (cached) return cached.data.items
  try {
    const { data } = await fetchJson<{ items: OfflineItem[] }>(ITEMS_KEY, 12000)
    writeCached(ITEMS_KEY, data)
    return data.items
  } catch {
    return null
  }
}

export function readCachedItems(): OfflineItem[] | null {
  return readCached<{ items: OfflineItem[] }>(ITEMS_KEY)?.data.items ?? null
}

/** 单条价格缓存：/api/price?slug=... 的 key 与请求 URL 一致。 */
export function priceCacheKey(slug: string): string {
  return `/api/price?slug=${encodeURIComponent(slug)}`
}

export function relicCacheKey(slug: string): string {
  return `/api/relics?slug=${encodeURIComponent(slug)}`
}
