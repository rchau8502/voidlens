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
      const summary: ItemSummary = {
        slug: reward.slug,
        id: '',
        tags: [],
        zh: reward.zh,
        en: reward.en,
      }
      const stats = await getWfm().getPriceStats(summary)
      prices.set(reward.slug, {
        platinum: stats.sell?.median ?? null,
        onlineSellers: stats.onlineSellers,
      })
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
