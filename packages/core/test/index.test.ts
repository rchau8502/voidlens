import { describe, expect, it } from 'vitest'
import { ItemIndex, normalizeName } from '../src/data'
import type { ItemIndexData } from '../src/data'
import type { ItemSummary } from '../src/types'

function item(partial: Partial<ItemSummary> & { slug: string; zh: string; en: string }): ItemSummary {
  return { id: partial.slug, tags: [], ...partial }
}

const data: ItemIndexData = {
  generatedAt: '2026-01-01T00:00:00Z',
  source: 'test',
  items: [
    item({ slug: 'mesa_prime_set', zh: 'Mesa Prime 一套', en: 'Mesa Prime Set', gameRef: '/Lotus/Powersuits/Cowgirl/MesaPrime' }),
    item({ slug: 'mesa_prime_blueprint', zh: 'Mesa Prime 蓝图', en: 'Mesa Prime Blueprint' }),
    item({ slug: 'forma_blueprint', zh: 'Forma 蓝图', en: 'Forma Blueprint' }),
    item({ slug: 'primed_continuity', zh: '高阶 持久力', en: 'Primed Continuity' }),
  ],
}

describe('normalizeName', () => {
  it('ignores width, case, spaces and separators', () => {
    expect(normalizeName('  Ｍｅｓａ·Prime 一套 ')).toBe('mesaprime一套')
    expect(normalizeName('Mesa Prime Set')).toBe(normalizeName('mesa prime set'))
  })
})

describe('ItemIndex', () => {
  const index = new ItemIndex(data)

  it('finds items by Chinese name', () => {
    expect(index.search('Mesa Prime 一套')[0]?.slug).toBe('mesa_prime_set')
  })

  it('finds items by English name and slug', () => {
    expect(index.search('forma blueprint')[0]?.slug).toBe('forma_blueprint')
    expect(index.search('primed continuity')[0]?.slug).toBe('primed_continuity')
  })

  it('ranks exact matches above prefix matches', () => {
    const results = index.search('Mesa Prime 蓝图')
    expect(results[0]?.slug).toBe('mesa_prime_blueprint')
  })

  it('resolves gameRef back to an item', () => {
    expect(index.byGameRef('/Lotus/Powersuits/Cowgirl/MesaPrime')?.slug).toBe('mesa_prime_set')
  })
})
