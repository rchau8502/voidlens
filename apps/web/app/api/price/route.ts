import { NextResponse } from 'next/server'
import { findSnapshotEntry, isActiveOrder, snapshotStats, summarizeOrders } from '@voidlens/core'
import { getIndex, getPriceSnapshot, getWfm } from '../../../lib/server-data'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const slug = url.searchParams.get('slug') ?? ''
  const forceSnapshot = url.searchParams.get('mode') === 'snapshot'
  if (!slug) return NextResponse.json({ error: 'missing slug' }, { status: 400 })

  const item = getIndex().bySlug(slug)
  if (!item) return NextResponse.json({ error: 'unknown item' }, { status: 404 })

  const snapshot = getPriceSnapshot()
  const offlineFallback = () => {
    const entry = findSnapshotEntry(snapshot, slug)
    const stats = snapshotStats(item, entry)
    if (!stats) return null
    return NextResponse.json({
      item,
      stats,
      topSellers: [],
      source: 'snapshot',
      asOf: stats.updatedAt,
      snapshotGeneratedAt: snapshot?.generatedAt ?? null,
    })
  }

  if (forceSnapshot) {
    const fallback = offlineFallback()
    if (fallback) return fallback
    return NextResponse.json({ error: '暂无该物品的离线快照', slug, source: 'snapshot' }, { status: 503 })
  }

  try {
    const orders = await getWfm().getOrders(slug)
    const stats = summarizeOrders(item, orders)
    const topSellers = orders
      .filter((order) => order.type === 'sell' && order.visible && order.quantity > 0 && isActiveOrder(order))
      .sort((a, b) => a.platinum - b.platinum)
      .slice(0, 5)
      .map((order) => ({
        name: order.user.ingameName,
        platinum: order.platinum,
        quantity: order.quantity,
        status: order.user.status,
        crossplay: order.user.crossplay,
      }))
    return NextResponse.json({ item, stats, topSellers, source: 'live', asOf: stats.updatedAt })
  } catch (error) {
    const fallback = offlineFallback()
    if (fallback) {
      const response = await fallback
      return response
    }
    return NextResponse.json(
      {
        error: 'warframe.market 请求失败，且没有该物品的离线快照',
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 502 },
    )
  }
}
