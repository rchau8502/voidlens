import 'server-only'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ItemIndex, WfmAuctionsClient, WfmClient } from '@voidlens/core'
import type { PriceSnapshot } from '@voidlens/core'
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

let priceSnapshot: PriceSnapshot | null | undefined

/** 每日价格快照（scripts/snapshot-prices.mjs 生成）。缺文件时返回 null，接口再降级。 */
export function getPriceSnapshot(): PriceSnapshot | null {
  if (priceSnapshot === undefined) {
    try {
      priceSnapshot = readJson<PriceSnapshot>('price-snapshot.json')
    } catch {
      priceSnapshot = null
    }
  }
  return priceSnapshot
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

let auctionClient: WfmAuctionsClient | null = null
export function getAuctions(): WfmAuctionsClient {
  if (!auctionClient) auctionClient = new WfmAuctionsClient()
  return auctionClient
}

export interface RivenAttributeRecord {
  slug: string
  nameEn: string
  nameZh: string
  prefix: string | null
  suffix: string | null
  unit: string | null
  group: string | null
  exclusiveTo: string[]
  positiveOnly: boolean
}

export interface RivenWeaponRecord {
  slug: string
  nameEn: string
  nameZh: string
  rivenType: string | null
  disposition: number | null
  reqMasteryRank: number | null
  group: string | null
}

interface RivenData {
  generatedAt: string
  source: string
  wpep?: string
  attributes: RivenAttributeRecord[]
  weapons: RivenWeaponRecord[]
}

let rivenData: RivenData | null = null
function loadRiven(): RivenData {
  if (!rivenData) rivenData = readJson<RivenData>('riven.json')
  return rivenData
}

export function listRivenAttributes(): RivenAttributeRecord[] {
  return loadRiven().attributes
}

function compact(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(/[\s·._-]+/g, '')
}

export function searchRivenWeapons(query: string, limit = 12): RivenWeaponRecord[] {
  const q = compact(query)
  const weapons = loadRiven().weapons
  if (!q) return [...weapons].sort((a, b) => a.nameZh.length - b.nameZh.length).slice(0, limit)

  const scored: Array<{ weapon: RivenWeaponRecord; score: number }> = []
  for (const weapon of weapons) {
    const zh = compact(weapon.nameZh)
    const en = compact(weapon.nameEn)
    const slug = compact(weapon.slug)
    let score = 0
    if (zh.startsWith(q)) score = 100
    else if (zh.includes(q)) score = 85
    else if (en.startsWith(q)) score = 80
    else if (slug.startsWith(q)) score = 70
    else if (en.includes(q)) score = 60
    else if (slug.includes(q)) score = 50
    if (score > 0) scored.push({ weapon, score })
  }

  scored.sort((a, b) => b.score - a.score || a.weapon.nameZh.length - b.weapon.nameZh.length)
  return scored.slice(0, limit).map((hit) => hit.weapon)
}

let rivenWeaponsBySlug: Map<string, RivenWeaponRecord> | null = null
export function getRivenWeapon(slug: string): RivenWeaponRecord | undefined {
  if (!rivenWeaponsBySlug) {
    rivenWeaponsBySlug = new Map(loadRiven().weapons.map((weapon) => [weapon.slug, weapon]))
  }
  return rivenWeaponsBySlug.get(slug)
}
