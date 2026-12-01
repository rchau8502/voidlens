'use client'

import { FRESHNESS_LABEL, ageText, freshnessOf } from '@voidlens/core'

interface Props {
  asOf: number | string
  source?: 'live' | 'cache' | 'snapshot'
  prefix?: string
}

const TONE: Record<string, string> = { live: 'ok', recent: 'ok', stale: 'warn', expired: 'muted' }

export function DataFreshness({ asOf, source = 'live', prefix }: Props) {
  const bucket = freshnessOf(asOf)
  const label = source === 'live' ? FRESHNESS_LABEL[bucket] : source === 'snapshot' ? '快照' : '缓存'
  const tone = source === 'live' ? TONE[bucket] : 'warn'
  return (
    <span className={`freshness ${tone ?? 'muted'}`} title={source === 'live' ? '实时接口' : '本地缓存或每日快照'}>
      <span className="dot" />
      {prefix ? `${prefix} · ` : ''}
      {label} · {ageText(asOf)}
    </span>
  )
}
