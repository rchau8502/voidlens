import { describe, expect, it } from 'vitest'
import {
  diceCoefficient,
  levenshtein,
  matchOcr,
  normalizeOcrText,
  similarity,
} from '../src/ocr/match'
import type { ItemSummary } from '../src/types'

const items: ItemSummary[] = [
  {
    slug: 'mesa_prime_set',
    id: '1',
    tags: ['set'],
    zh: 'Mesa Prime 一套',
    en: 'Mesa Prime Set',
  },
  {
    slug: 'mesa_prime_chassis_blueprint',
    id: '2',
    tags: ['prime'],
    zh: 'Mesa Prime 机体 蓝图',
    en: 'Mesa Prime Chassis Blueprint',
  },
  {
    slug: 'braton_prime_stock',
    id: '3',
    tags: ['prime'],
    zh: '布莱顿 Prime 枪托',
    en: 'Braton Prime Stock',
  },
  {
    slug: 'kronen_prime_blade',
    id: '4',
    tags: ['prime'],
    zh: '科隆 Prime 刀刃',
    en: 'Kronen Prime Blade',
  },
  {
    slug: 'axi_a1_relic',
    id: '5',
    gameRef: '/Lotus/Types/Game/Projections/T4VoidProjectionE',
    tags: ['relic'],
    zh: '后纪 A1 遗物',
    en: 'Axi A1 Relic',
  },
]

describe('normalizeOcrText', () => {
  it('去掉空白、噪声符号与分隔符，统一全半角大小写', () => {
    expect(normalizeOcrText('  Mesa Prime 机体 蓝图 ')).toBe('mesaprime机体蓝图')
    expect(normalizeOcrText('｜Mesa·Prime｜')).toBe('mesaprime')
    expect(normalizeOcrText('（Mesa Prime）')).toBe('mesaprime')
    expect(normalizeOcrText(' ＭＥＳＡ ')).toBe('mesa')
  })
})

describe('levenshtein / dice', () => {
  it('计算编辑距离', () => {
    expect(levenshtein('prime', 'prlme')).toBe(1)
    expect(levenshtein('', 'abc')).toBe(3)
    expect(levenshtein('same', 'same')).toBe(0)
  })

  it('bigram 相似度对拉丁单字符错误不敏感', () => {
    expect(diceCoefficient('史提托双枪prime枪管', '史提托双枪prime枪管')).toBe(1)
    expect(diceCoefficient('史提托双枪prime枪管', '史提托双枪prlme枪管')).toBeGreaterThan(0.8)
  })
})

describe('similarity', () => {
  it('完全一致为 1', () => {
    expect(similarity('后纪 A1 遗物', '后纪 A1 遗物')).toBe(1)
  })

  it('单字符 OCR 错误仍保持高相似度', () => {
    expect(similarity('Mesa Prlme 机体 蓝图', 'Mesa Prime 机体 蓝图')).toBeGreaterThanOrEqual(0.88)
  })

  it('截断的名字有 0.85 包含兜底', () => {
    expect(similarity('布莱顿Prime枪', '布莱顿 Prime 枪托')).toBeGreaterThanOrEqual(0.85)
  })

  it('无关文本很低', () => {
    expect(similarity('zzz qqq', 'Mesa Prime 一套')).toBeLessThan(0.4)
  })
})

describe('matchOcr', () => {
  it('精确命中：高置信、未纠正', () => {
    const best = matchOcr('Mesa Prime 一套', items)[0]!
    expect(best.item.slug).toBe('mesa_prime_set')
    expect(best.confidence).toBe('high')
    expect(best.corrected).toBe(false)
  })

  it('OCR 错一个字母仍能命中并标记已纠正', () => {
    const best = matchOcr('Mesa Prlme 机体 蓝图', items)[0]!
    expect(best.item.slug).toBe('mesa_prime_chassis_blueprint')
    expect(best.confidence).toBe('high')
    expect(best.corrected).toBe(true)
  })

  it('带噪声/空格的遗物名', () => {
    const best = matchOcr(' 后纪A1遗物 ', items)[0]!
    expect(best.item.slug).toBe('axi_a1_relic')
    expect(best.confidence).toBe('high')
  })

  it('截断的名字给中置信度，交给用户点选', () => {
    const best = matchOcr('布莱顿Prime枪', items)[0]!
    expect(best.item.slug).toBe('braton_prime_stock')
    expect(best.confidence).toBe('medium')
  })

  it('乱码不硬猜：低置信度或没有结果', () => {
    const matches = matchOcr('zzz qqq', items)
    expect(matches.length === 0 || matches[0]!.confidence === 'low').toBe(true)
  })

  it('返回数量受 limit 限制', () => {
    expect(matchOcr('Prime', items, 2)).toHaveLength(2)
  })
})
