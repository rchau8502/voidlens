import { NextResponse } from 'next/server'
import { auctionPrice, summarizeAuctions } from '@voidlens/core'
import { getAuctions, listRivenAttributes } from '../../../../lib/server-data'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const weapon = url.searchParams.get('weapon')?.trim()
  if (!weapon) return NextResponse.json({ error: '缺少 weapon 参数' }, { status: 400 })

  const positive = (url.searchParams.get('pos') ?? '').split(',').filter(Boolean)
  const negative = (url.searchParams.get('neg') ?? '').split(',').filter(Boolean)
  const sortBy = url.searchParams.get('sort') === 'price_desc' ? 'price_desc' : 'price_asc'

  try {
    const auctions = await getAuctions().search({ weapon, positive, negative, sortBy })
    const attributes = new Map(listRivenAttributes().map((attribute) => [attribute.slug, attribute]))

    const rows = auctions
      .map((auction) => ({
        id: auction.id,
        price: auctionPrice(auction),
        isDirectSell: auction.isDirectSell,
        seller: auction.owner.ingameName,
        status: auction.owner.status,
        reputation: auction.owner.reputation,
        reRolls: auction.reRolls,
        modRank: auction.modRank,
        attributes: auction.attributes.map((attribute) => ({
          nameZh: attributes.get(attribute.urlName)?.nameZh ?? attribute.urlName,
          value: attribute.value,
          unit: attributes.get(attribute.urlName)?.unit ?? null,
          positive: attribute.positive,
        })),
      }))
      .sort((a, b) => {
        if (a.price === null) return 1
        if (b.price === null) return -1
        return a.price - b.price
      })
      .slice(0, 20)

    return NextResponse.json({ stats: summarizeAuctions(auctions), auctions: rows })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return NextResponse.json({ error: `warframe.market 拍卖接口失败：${message}` }, { status: 502 })
  }
}
