import { NextResponse } from 'next/server'
import { isActiveOrder, summarizeOrders } from '@voidlens/core'
import { getIndex, getWfm } from '../../../lib/server-data'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get('slug') ?? ''
  if (!slug) return NextResponse.json({ error: 'missing slug' }, { status: 400 })

  const item = getIndex().bySlug(slug)
  if (!item) return NextResponse.json({ error: 'unknown item' }, { status: 404 })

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
    return NextResponse.json({ item, stats, topSellers })
  } catch (error) {
    return NextResponse.json(
      { error: 'warframe.market 请求失败', detail: error instanceof Error ? error.message : String(error) },
      { status: 502 },
    )
  }
}
