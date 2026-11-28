import { NextResponse } from 'next/server'
import { auctionPrice, summarizeAuctions } from '@voidlens/core'
import type { RivenAuction } from '@voidlens/core'
import { getAuctions, getRivenWeapon, listRivenAttributes } from '../../../../lib/server-data'

export const dynamic = 'force-dynamic'

// riven 满级是 R8，词条随 rank 线性缩放：value_r ≈ 满级值 × (r+1)/9。
// 先把低 rank 数值归一到满级（×9/(r+1)），再和该词条 R8 样本上限×1.25 比较，
// 避免把 R4–R7 的高 roll 误判成「满级数值标成低 rank」。
const RIVEN_MAX_RANK = 8
const RANK_SCALE = 9
const CAP_MARGIN = 1.35
const FALLBACK_CAP = 400

function attributeName(slug: string, nameZh: string, rivenType: string | null): string {
  if (slug === 'fire_rate_/_attack_speed') return rivenType === 'melee' ? '攻击速度' : '射速'
  return nameZh
}

function normalizedPercent(value: number, modRank: number): number {
  return (Math.abs(value) * RANK_SCALE) / (modRank + 1)
}

function buildCaps(auctions: RivenAuction[], units: Map<string, string | null>): Map<string, number> {
  const caps = new Map<string, number>()
  for (const auction of auctions) {
    if (auction.modRank !== RIVEN_MAX_RANK) continue
    for (const attribute of auction.attributes) {
      if (units.get(attribute.urlName) !== 'percent') continue
      const current = caps.get(attribute.urlName) ?? 0
      caps.set(attribute.urlName, Math.max(current, Math.abs(attribute.value)))
    }
  }
  return caps
}

function isSuspicious(
  auction: RivenAuction,
  units: Map<string, string | null>,
  caps: Map<string, number>,
): boolean {
  if (auction.modRank === null || auction.modRank >= RIVEN_MAX_RANK) return false
  return auction.attributes.some((attribute) => {
    if (units.get(attribute.urlName) !== 'percent') return false
    const cap = caps.has(attribute.urlName) ? caps.get(attribute.urlName)! * CAP_MARGIN : FALLBACK_CAP
    return normalizedPercent(attribute.value, auction.modRank!) > cap
  })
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

    const caps = buildCaps(auctions, units)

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
        suspicious: isSuspicious(auction, units, caps),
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
