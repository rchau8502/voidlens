import { NextResponse } from 'next/server'
import { listRivenAttributes, searchRivenWeapons } from '../../../../lib/server-data'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const query = url.searchParams.get('q') ?? ''
  return NextResponse.json({
    attributes: listRivenAttributes(),
    weapons: searchRivenWeapons(query),
  })
}
