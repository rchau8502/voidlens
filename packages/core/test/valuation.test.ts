import { describe, expect, it } from 'vitest'
import { valueRelic } from '../src/relics/valuation'
import type { RewardPrice } from '../src/relics/valuation'

const prices = new Map<string, RewardPrice>([
  ['mesa_prime_set', { platinum: 100, onlineSellers: 10 }],
  ['mesa_prime_blueprint', { platinum: 20, onlineSellers: 3 }],
])

describe('valueRelic', () => {
  it('weights each reward by rarity probability', () => {
    const result = valueRelic(
      [
        { slug: 'mesa_prime_set', zh: 'Mesa Prime 一套', en: 'Mesa Prime Set', rarity: 'rare' },
        { slug: 'mesa_prime_blueprint', zh: 'Mesa Prime 蓝图', en: 'Mesa Prime Blueprint', rarity: 'uncommon' },
        { zh: '未知奖励', en: 'Unknown', rarity: 'common' },
      ],
      prices,
      'intact',
    )
    expect(result.rewards[0]?.platinum).toBe(100)
    expect(result.rewards[0]?.probability).toBeCloseTo(0.02)
    expect(result.expectedValue).toBeCloseTo(100 * 0.02 + 20 * 0.11)
    expect(result.priced).toBe(2)
    expect(result.total).toBe(3)
  })

  it('changes expected value with refinement', () => {
    const rewards = [{ slug: 'mesa_prime_set', zh: 'Mesa Prime 一套', en: 'Mesa Prime Set', rarity: 'rare' as const }]
    const intact = valueRelic(rewards, prices, 'intact')
    const radiant = valueRelic(rewards, prices, 'radiant')
    expect(radiant.expectedValue).toBeCloseTo(10)
    expect(radiant.expectedValue).toBeGreaterThan(intact.expectedValue)
  })
})
