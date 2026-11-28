import { describe, expect, it, vi } from 'vitest'
import {
  WfmAuctionsClient,
  auctionPrice,
  buildAuctionPath,
  normalizeAuction,
  summarizeAuctions,
  type RivenAuction,
} from '../src/wfm/auctions'

function rawAuction(overrides: Record<string, unknown> = {}) {
  return {
    id: 'a1',
    buyout_price: 100,
    starting_price: null,
    is_direct_sell: true,
    top_bid: null,
    visible: true,
    closed: false,
    private: false,
    platform: 'pc',
    crossplay: true,
    owner: { ingame_name: 'tenno', slug: 'tenno', reputation: 5, status: 'online', last_seen: null },
    item: {
      weapon_url_name: 'nataruk',
      name: 'crita-vexitis',
      attributes: [{ url_name: 'critical_chance', value: 120.5, positive: true }],
      mod_rank: 8,
      re_rolls: 2,
      mastery_level: 10,
      polarity: 'madurai',
    },
    ...overrides,
  }
}

function auction(price: number, status: RivenAuction['owner']['status'] = 'online'): RivenAuction {
  return normalizeAuction(
    rawAuction({
      owner: { ingame_name: 't', slug: 't', reputation: 1, status, last_seen: null },
      item: { weapon_url_name: 'nataruk', attributes: [] },
      buyout_price: price,
    }),
  )
}

describe('buildAuctionPath', () => {
  it('拼接武器、正面/负面词条与排序', () => {
    const path = buildAuctionPath({
      weapon: 'nataruk',
      positive: ['critical_chance', 'critical_damage'],
      negative: ['recoil'],
      sortBy: 'price_desc',
    })
    expect(path).toContain('/v1/auctions/search?')
    expect(path).toContain('type=riven')
    expect(path).toContain('weapon_url_name=nataruk')
    expect(path).toContain('positive_stats=critical_chance,critical_damage')
    expect(path).toContain('negative_stats=recoil')
    expect(path).toContain('sort_by=price_desc')
  })
})

describe('summarizeAuctions', () => {
  it('取一口价/起拍价，算最低、P25、中位与在线数', () => {
    const stats = summarizeAuctions([auction(10), auction(20), auction(30, 'offline'), auction(40)])
    expect(stats.count).toBe(4)
    expect(stats.onlineCount).toBe(3)
    expect(stats.min).toBe(10)
    expect(stats.p25).toBe(17.5)
    expect(stats.median).toBe(25)
  })

  it('buyout 模式只统计一口价', () => {
    const auctionOnly = normalizeAuction(rawAuction({ is_direct_sell: false, buyout_price: null, starting_price: 1 }))
    const stats = summarizeAuctions([auction(10), auction(20), auctionOnly], { mode: 'buyout' })
    expect(stats.count).toBe(2)
    expect(stats.min).toBe(10)
    expect(stats.median).toBe(15)
  })

  it('没有价格时返回 null', () => {
    const bare = normalizeAuction(rawAuction({ buyout_price: null, starting_price: null }))
    expect(auctionPrice(bare)).toBeNull()
    expect(summarizeAuctions([bare]).min).toBeNull()
  })
})

describe('WfmAuctionsClient', () => {
  it('带 UA 请求、解析 payload.auctions，并缓存重复查询', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ payload: { auctions: [rawAuction()] } }),
    })) as unknown as typeof fetch

    const client = new WfmAuctionsClient({ fetchImpl, requestsPerSecond: 100 })
    const first = await client.search({ weapon: 'nataruk' })
    const second = await client.search({ weapon: 'nataruk' })

    expect(first).toHaveLength(1)
    expect(first[0]?.attributes[0]?.urlName).toBe('critical_chance')
    expect(second).toBe(first)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    const [, init] = (fetchImpl as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[0]!
    expect((init.headers as Record<string, string>)['User-Agent']).toContain('voidlens')
  })

  it('429 后退避重试', async () => {
    const responses = [
      { ok: false, status: 429, json: async () => ({}) },
      { ok: true, status: 200, json: async () => ({ payload: { auctions: [rawAuction()] } }) },
    ]
    const fetchImpl = vi.fn(async () => responses.shift()!) as unknown as typeof fetch
    const sleeps: number[] = []
    const client = new WfmAuctionsClient({
      fetchImpl,
      requestsPerSecond: 100,
      sleep: async (ms) => {
        sleeps.push(ms)
      },
    })
    const result = await client.search({ weapon: 'nataruk' })
    expect(result).toHaveLength(1)
    expect(sleeps).toHaveLength(1)
    expect(sleeps[0]).toBeGreaterThanOrEqual(2000)
  })
})
