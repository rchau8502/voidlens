import { NextResponse } from 'next/server'
import { auctionPrice, summarizeAuctions } from '@voidlens/core'
import type { RivenAuction } from '@voidlens/core'
import { getAuctions, getRivenWeapon, listRivenAttributes } from '../../../../lib/server-data'

export const dynamic = 'force-dynamic'

// riven 满级是 R8：rank 不到 8 却出现 80%+ 的百分比词条，基本是「满级数值标成低 rank」的挂单。
const RIVEN_MAX_RANK = 8
const SUSPICIOUS_PERCENT = 80

function attributeName(slug: string, nameZh: string, rivenType: string | null): string {
  if (slug === 'fire_rate_/_attack_speed') return rivenType === 'melee' ? '攻击速度' : '射速'
  return nameZh
}

function isSuspicious(auction: RivenAuction, units: Map<string, string | null>): boolean {
  if (auction.modRank === null || auction.modRank >= RIVEN_MAX_RANK) return false
  return auction.attributes.some(
    (attribute) => units.get(attribute.urlName) === 'percent' && attribute.value > SUSPICIOUS_PERCENT,
  )
}

export async function GET(request: Request) {
  const url = new URL(request.url)
  const weaponSlug = url.searchParams.get('weapon')?.trim()
  if (!weaponSlug) return NextResponse.json({ error: '缺少 weapon 参数' }, { status: 400 })

  const weapon = getRivenWeapon(weaponSlug)
  if (!weapon) return NextResponse.json({ error: `未知紫卡武器：${weaponSlug}` }, { status: 404 })

  const positive = (url.searchParams.get('pos') ?? '').split(',').filter(Boolean)
  const negative = (url.searchParams.get('neg') ?? '').split(',').filter(Boolean)
  const sortBy = url.searchParams.get('sort') === 'price_desc' ? 'price_desc' : 'price_asc'

  try {
    const auctions = await getAuctions().search({ weapon: weaponSlug, positive, negative, sortBy })
    const attributeRecords = new Map(listRivenAttributes().map((attribute) => [attribute.slug, attribute]))
    const units = new Map(listRivenAttributes().map((attribute) => [attribute.slug, attribute.unit]))

    const rows = auctions.map((auction) => {
      const attributes = auction.attributes.map((attribute) => {
        const record = attributeRecords.get(attribute.urlName)
        return {
          slug: attribute.urlName,
          nameZh: attributeName(attribute.urlName, record?.nameZh ?? attribute.urlName, weapon.rivenType),
          value: attribute.value,
          unit: record?.unit ?? null,
          positive: attribute.positive,
        }
      })
      return {
        id: auction.id,
        price: auctionPrice(auction),
        buyoutPrice: auction.buyoutPrice,
        startingPrice: auction.startingPrice,
        isDirectSell: auction.isDirectSell,
        seller: auction.owner.ingameName,
        status: auction.owner.status,
        reputation: auction.owner.reputation,
        reRolls: auction.reRolls,
        modRank: auction.modRank,
        suspicious: isSuspicious(auction, units),
        attributes,
      }
    })

    const suspiciousIds = new Set(rows.filter((row) => row.suspicious).map((row) => row.id))
    const stats = summarizeAuctions(
      auctions.filter((auction) => !suspiciousIds.has(auction.id)),
      { mode: 'buyout' },
    )
    const buyoutCount = auctions.filter((auction) => auction.isDirectSell && (auction.buyoutPrice ?? 0) > 0).length

    const sortedRows = rows.sort((a, b) => {
      if (a.price === null) return 1
      if (b.price === null) return -1
      return a.price - b.price
    })

    return NextResponse.json({
      stats,
      samples: {
        total: auctions.length,
        buyout: buyoutCount,
        auction: auctions.length - buyoutCount,
        suspicious: rows.filter((row) => row.suspicious).length,
      },
      auctions: sortedRows,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return NextResponse.json({ error: `warframe.market 拍卖接口失败：${message}` }, { status: 502 })
  }
}
