import { NextResponse } from 'next/server'
import { getIndex } from '../../../lib/server-data'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const url = new URL(request.url)
  if (url.searchParams.get('all') === '1') {
    const items = getIndex()
      .items.map((item) => ({ slug: item.slug, zh: item.zh, en: item.en, tags: item.tags }))
    return NextResponse.json(
      { count: items.length, items },
      { headers: { 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' } },
    )
  }
  const query = (url.searchParams.get('q') ?? '').trim()
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit') ?? 20)))
  if (!query) return NextResponse.json({ query, items: [] })
  return NextResponse.json({ query, items: getIndex().search(query, limit) })
}
