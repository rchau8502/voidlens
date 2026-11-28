import { describe, expect, it } from 'vitest'
import { isActiveOrder, summarizeOrders } from '../src/wfm/client'
import type { ItemSummary, WfmOrder } from '../src/types'

function order(partial: Partial<WfmOrder> & { id: string; type: 'sell' | 'buy'; platinum: number }): WfmOrder {
  return {
    quantity: 1,
    visible: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    itemId: 'item',
    user: {
      id: `u-${partial.id}`,
      ingameName: 'tester',
      slug: 'tester',
      platform: 'pc',
      crossplay: true,
      locale: 'en',
      status: 'online',
      lastSeen: '2026-11-27T00:00:00Z',
    },
    ...partial,
  }
}

const now = Date.parse('2026-11-27T12:00:00Z')
const item: ItemSummary = { slug: 'mesa_prime_set', id: 'abc', tags: [], zh: 'Mesa Prime 一套', en: 'Mesa Prime Set' }

describe('summarizeOrders', () => {
  it('computes sell/buy stats and online sellers', () => {
    const orders: WfmOrder[] = [
      order({ id: '1', type: 'sell', platinum: 50 }),
      order({ id: '2', type: 'sell', platinum: 60 }),
      order({ id: '3', type: 'sell', platinum: 70 }),
      order({ id: '4', type: 'sell', platinum: 80 }),
      order({ id: '5', type: 'buy', platinum: 40 }),
      order({ id: '6', type: 'buy', platinum: 30 }),
    ]
    const stats = summarizeOrders(item, orders, now)
    expect(stats.sell?.min).toBe(50)
    expect(stats.sell?.median).toBe(65)
    expect(stats.sell?.count).toBe(4)
    expect(stats.buy?.max).toBe(40)
    expect(stats.onlineSellers).toBe(4)
  })

  it('drops invisible, empty and stale (>48h) orders', () => {
    const stale = order({
      id: 'stale',
      type: 'sell',
      platinum: 1,
      user: { ...order({ id: 'x', type: 'sell', platinum: 1 }).user, lastSeen: '2026-11-01T00:00:00Z' },
    })
    const invisible = order({ id: 'inv', type: 'sell', platinum: 2, visible: false })
    const empty = order({ id: 'empty', type: 'sell', platinum: 3, quantity: 0 })
    const stats = summarizeOrders(item, [stale, invisible, empty], now)
    expect(stats.sell).toBeNull()
  })
})

describe('isActiveOrder', () => {
  it('treats missing lastSeen as active', () => {
    const o = order({ id: '1', type: 'sell', platinum: 1 })
    delete o.user.lastSeen
    expect(isActiveOrder(o, now)).toBe(true)
  })
})
