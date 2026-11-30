import { describe, expect, it } from 'vitest'
import { ageText, findSnapshotEntry, freshnessOf, FRESHNESS_LABEL, searchLocalItems, snapshotStats } from '../src/offline'
import type { PriceSnapshot } from '../src/offline'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const NOW = Date.parse('2026-11-30T12:00:00Z')

describe('freshnessOf', () => {
  it('15 分钟内算实时', () => {
    expect(freshnessOf(new Date(NOW - 5 * MINUTE).toISOString(), NOW)).toBe('live')
    expect(freshnessOf(new Date(NOW - 15 * MINUTE).toISOString(), NOW)).toBe('live')
  })
  it('15 分钟到 6 小时算近期', () => {
    expect(freshnessOf(new Date(NOW - 16 * MINUTE).toISOString(), NOW)).toBe('recent')
    expect(freshnessOf(NOW - 6 * HOUR, NOW)).toBe('recent')
  })
  it('6 小时到 24 小时算当天', () => {
    expect(freshnessOf(NOW - 6 * HOUR - MINUTE, NOW)).toBe('stale')
    expect(freshnessOf(NOW - 24 * HOUR, NOW)).toBe('stale')
  })
  it('超过 24 小时或时间无法解析则灰显', () => {
    expect(freshnessOf(NOW - 25 * HOUR, NOW)).toBe('expired')
    expect(freshnessOf('not a date', NOW)).toBe('expired')
  })
  it('时钟偏斜（未来时间）按实时处理', () => {
    expect(freshnessOf(NOW + 10 * MINUTE, NOW)).toBe('live')
  })
  it('标签是中文字符串', () => {
    expect(FRESHNESS_LABEL.live).toBe('实时')
    expect(FRESHNESS_LABEL.expired).toBe('超过 24 小时')
  })
})

describe('ageText', () => {
  it('按量级给中文描述', () => {
    expect(ageText(NOW - 10_000, NOW)).toBe('刚刚')
    expect(ageText(NOW - 12 * MINUTE, NOW)).toBe('12 分钟前')
    expect(ageText(NOW - 3 * HOUR, NOW)).toBe('3 小时前')
    expect(ageText(NOW - 2 * 24 * HOUR, NOW)).toBe('2 天前')
    expect(ageText('bad', NOW)).toBe('时间未知')
  })
})

const snapshot: PriceSnapshot = {
  generatedAt: '2026-11-30T11:30:00Z',
  source: 'test',
  count: 1,
  prices: {
    rubico_prime_set: {
      sell: { min: 40, p25: 48, median: 55, count: 36 },
      buy: { max: 40, median: 32, count: 9 },
      onlineSellers: 12,
      updatedAt: '2026-11-30T11:30:00Z',
    },
  },
}

describe('快照映射', () => {
  it('命中条目时产出完整 PriceStats', () => {
    const stats = snapshotStats(
      { slug: 'rubico_prime_set', id: 'abc', zh: '绝路 Prime 一套', en: 'Rubico Prime Set' },
      findSnapshotEntry(snapshot, 'rubico_prime_set'),
    )
    expect(stats).not.toBeNull()
    expect(stats!.sell?.median).toBe(55)
    expect(stats!.buy?.max).toBe(40)
    expect(stats!.onlineSellers).toBe(12)
    expect(stats!.zh).toBe('绝路 Prime 一套')
  })
  it('没有条目时返回 null，交给上层提示「暂无快照」', () => {
    expect(findSnapshotEntry(snapshot, 'nope')).toBeNull()
    expect(snapshotStats({ slug: 'x', id: 'y', zh: '中', en: 'EN' }, null)).toBeNull()
    expect(findSnapshotEntry(null, 'rubico_prime_set')).toBeNull()
  })
})

describe('离线本地搜索', () => {
  const items = [
    { slug: 'rubico_prime_set', zh: '绝路 Prime 一套', en: 'Rubico Prime Set', tags: ['set'] },
    { slug: 'forma_blueprint', zh: 'Forma 蓝图', en: 'Forma Blueprint', tags: ['blueprint'] },
    { slug: 'forma', zh: 'Forma', en: 'Forma', tags: ['resource'] },
  ]
  it('中文前缀优先于中段命中', () => {
    expect(searchLocalItems(items, 'Forma')[0]!.slug).toBe('forma')
    expect(searchLocalItems(items, '绝路')[0]!.slug).toBe('rubico_prime_set')
  })
  it('英文与 slug 也能搜，大小写无关', () => {
    expect(searchLocalItems(items, 'rubico')[0]!.slug).toBe('rubico_prime_set')
    expect(searchLocalItems(items, 'PRIME SET')[0]!.slug).toBe('rubico_prime_set')
  })
  it('空查询与无命中返回空数组', () => {
    expect(searchLocalItems(items, '   ')).toEqual([])
    expect(searchLocalItems(items, '不存在的东西')).toEqual([])
  })
  it('遵守 limit', () => {
    expect(searchLocalItems(items, 'a', 1).length).toBeLessThanOrEqual(1)
  })
})
