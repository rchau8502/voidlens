export type RelicRarity = 'common' | 'uncommon' | 'rare'
export type Refinement = 'intact' | 'exceptional' | 'flawless' | 'radiant'

export interface RelicReward {
  slug?: string
  zh: string
  en: string
  rarity: RelicRarity
}

export interface RewardPrice {
  platinum: number | null
  onlineSellers: number
}

export interface PricedReward extends RelicReward {
  probability: number
  platinum: number | null
  onlineSellers: number
  expected: number
}

export interface RelicValuation {
  refinement: Refinement
  expectedValue: number
  priced: number
  total: number
  rewards: PricedReward[]
}

/** 虚空遗物官方概率：由精炼等级与稀有度决定。 */
export const RELIC_PROBABILITIES: Record<Refinement, Record<RelicRarity, number>> = {
  intact: { common: 0.2533, uncommon: 0.11, rare: 0.02 },
  exceptional: { common: 0.2333, uncommon: 0.13, rare: 0.04 },
  flawless: { common: 0.2, uncommon: 0.17, rare: 0.06 },
  radiant: { common: 0.1667, uncommon: 0.2, rare: 0.1 },
}

export const REFINEMENT_LABELS: Record<Refinement, string> = {
  intact: '完整',
  exceptional: '优良',
  flawless: '无瑕',
  radiant: '光辉',
}

/**
 * 计算一次开核桃的期望白金价值。
 * 没有价格（或不在 WM 上）的奖励按 0 计入期望，但会在 priced/total 里单独统计。
 */
export function valueRelic(
  rewards: RelicReward[],
  prices: Map<string, RewardPrice>,
  refinement: Refinement = 'intact',
): RelicValuation {
  const table = RELIC_PROBABILITIES[refinement]
  let expectedValue = 0
  let priced = 0
  const pricedRewards: PricedReward[] = rewards.map((reward) => {
    const probability = table[reward.rarity]
    const price = reward.slug ? prices.get(reward.slug) : undefined
    const platinum = price?.platinum ?? null
    const expected = platinum === null ? 0 : platinum * probability
    if (platinum !== null) priced += 1
    expectedValue += expected
    return {
      ...reward,
      probability,
      platinum,
      onlineSellers: price?.onlineSellers ?? 0,
      expected,
    }
  })
  return { refinement, expectedValue, priced, total: rewards.length, rewards: pricedRewards }
}
