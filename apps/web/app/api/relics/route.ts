import { NextResponse } from 'next/server'
import { valueRelic } from '@voidlens/core'
import type { ItemSummary, RewardPrice } from '@voidlens/core'
import { getRelic, getWfm, listRelics } from '../../../lib/server-data'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const slug = url.searchParams.get('slug')

  if (!slug) {
    return NextResponse.json({
      count: listRelics().length,
      relics: listRelics().map((relic) => ({
        slug: relic.slug,
        zh: relic.zh,
        era: relic.era,
        eraZh: relic.eraZh,
      })),
    })
  }

  const relic = getRelic(slug)
  if (!relic) return NextResponse.json({ error: 'unknown relic' }, { status: 404 })

  try {
    const prices = new Map<string, RewardPrice>()
    for (const reward of relic.rewards) {
      // Forma 蓝图之类的奖励在 warframe.market 上没有对应物品（557 条 / 548 个遗物），
      // 没有 slug 就直接按「无价」计入期望；单个奖励查价失败也不该让整页 502。
      const slug = reward.slug
      if (!slug) continue
      const summary: ItemSummary = {
        slug,
        id: '',
        tags: [],
        zh: reward.zh,
        en: reward.en,
      }
      try {
        const stats = await getWfm().getPriceStats(summary)
        prices.set(slug, {
          platinum: stats.sell?.median ?? null,
          onlineSellers: stats.onlineSellers,
        })
      } catch {
        prices.set(slug, { platinum: null, onlineSellers: 0 })
      }
    }

    const rewards = relic.rewards.map((reward) => ({ ...reward }))
    return NextResponse.json({
      relic,
      intact: valueRelic(rewards, prices, 'intact'),
      radiant: valueRelic(rewards, prices, 'radiant'),
    })
  } catch (error) {
    return NextResponse.json(
      { error: 'warframe.market 请求失败', detail: error instanceof Error ? error.message : String(error) },
      { status: 502 },
    )
  }
}
