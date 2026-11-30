import { NextResponse } from 'next/server'
import { getPriceSnapshot } from '../../../../lib/server-data'

export const dynamic = 'force-static'

/** 全量价格快照，供前端缓存到 localStorage 后离线查询。 */
export async function GET() {
  const snapshot = getPriceSnapshot()
  if (!snapshot) {
    return NextResponse.json(
      { error: 'offline snapshot not built', hint: 'node scripts/snapshot-prices.mjs' },
      { status: 503 },
    )
  }
  return NextResponse.json(
    { generatedAt: snapshot.generatedAt, count: snapshot.count, prices: snapshot.prices },
    {
      headers: {
        'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
      },
    },
  )
}
