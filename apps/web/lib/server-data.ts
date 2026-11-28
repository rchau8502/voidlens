import 'server-only'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ItemIndex, WfmClient } from '@voidlens/core'
import type { ItemIndexData } from '@voidlens/core'

export interface RelicRewardRecord {
  slug: string
  zh: string
  en: string
  rarity: 'common' | 'uncommon' | 'rare'
}

export interface RelicRecord {
  slug: string
  id: string
  zh: string
  en: string
  era: string
  eraZh: string
  rewards: RelicRewardRecord[]
}

interface RelicData {
  generatedAt: string
  source: string
  count: number
  relics: RelicRecord[]
}

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(join(process.cwd(), 'data', file), 'utf8')) as T
}

let index: ItemIndex | null = null
export function getIndex(): ItemIndex {
  if (!index) index = new ItemIndex(readJson<ItemIndexData>('wm-items.json'))
  return index
}

let relicData: RelicData | null = null
function loadRelics(): RelicData {
  if (!relicData) relicData = readJson<RelicData>('relics.json')
  return relicData
}

export function listRelics(): RelicRecord[] {
  return loadRelics().relics
}

let relicsBySlug: Map<string, RelicRecord> | null = null
export function getRelic(slug: string): RelicRecord | undefined {
  if (!relicsBySlug) {
    relicsBySlug = new Map(loadRelics().relics.map((relic) => [relic.slug, relic]))
  }
  return relicsBySlug.get(slug)
}

let client: WfmClient | null = null
export function getWfm(): WfmClient {
  if (!client) client = new WfmClient()
  return client
}
