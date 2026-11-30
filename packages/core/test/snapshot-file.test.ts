import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { PriceSnapshot } from '../src/offline'

const FILE = join(__dirname, '..', '..', '..', 'apps', 'web', 'data', 'price-snapshot.json')
const hasSnapshot = existsSync(FILE)

function load(): PriceSnapshot {
  return JSON.parse(readFileSync(FILE, 'utf8')) as PriceSnapshot
}

describe.skipIf(!hasSnapshot)('每日价格快照文件', () => {
  it('至少有 500 个物品，够覆盖常查品', () => {
    const snapshot = load()
    expect(snapshot.count).toBeGreaterThanOrEqual(500)
    expect(Object.keys(snapshot.prices).length).toBe(snapshot.count)
  })

  it('generatedAt 可解析且不超过 7 天', () => {
    const ts = Date.parse(load().generatedAt)
    expect(Number.isNaN(ts)).toBe(false)
    expect(Date.now() - ts).toBeLessThan(7 * 24 * 60 * 60 * 1000)
  })

  it('每条都是「有卖价或买价」的合法结构', () => {
    for (const [slug, entry] of Object.entries(load().prices).slice(0, 200)) {
      expect(slug).toMatch(/^[a-z0-9_]+$/)
      expect(entry.sell !== null || entry.buy !== null).toBe(true)
      if (entry.sell) {
        expect(entry.sell.min).toBeGreaterThan(0)
        expect(entry.sell.min).toBeLessThanOrEqual(entry.sell.median)
        expect(entry.sell.count).toBeGreaterThan(0)
      }
      expect(entry.onlineSellers).toBeGreaterThanOrEqual(0)
      expect(Number.isNaN(Date.parse(entry.updatedAt))).toBe(false)
    }
  })
})
