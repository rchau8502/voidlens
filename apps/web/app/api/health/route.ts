import { NextResponse } from 'next/server'
import { getIndex, listRelics } from '../../../lib/server-data'

export const dynamic = 'force-dynamic'

/** 部署探活：确认进程活着、数据文件读得到、跑在哪个 Node 上。 */
export async function GET() {
  try {
    return NextResponse.json({
      ok: true,
      items: getIndex().items.length,
      relics: listRelics().length,
      node: process.version,
      time: new Date().toISOString(),
    })
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'unknown' },
      { status: 500 },
    )
  }
}
