import { NextResponse } from 'next/server'
import { getIndex } from '../../../lib/server-data'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const query = (url.searchParams.get('q') ?? '').trim()
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit') ?? 20)))
  if (!query) return NextResponse.json({ query, items: [] })
  return NextResponse.json({ query, items: getIndex().search(query, limit) })
}
