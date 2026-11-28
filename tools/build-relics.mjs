import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const WM_ITEMS = resolve(ROOT, 'apps/web/data/wm-items.json')
const OUT = resolve(ROOT, 'apps/web/data/relics.json')
const WPEP = resolve(ROOT, 'tools/node_modules/warframe-public-export-plus')

const { default: relics } = await import(`${WPEP}/ExportRelics.json`, { with: { type: 'json' } })
const { default: rewards } = await import(`${WPEP}/ExportRewards.json`, { with: { type: 'json' } })
const wm = JSON.parse(await readFile(WM_ITEMS, 'utf8'))

const byGameRef = new Map(wm.items.filter((item) => item.gameRef).map((item) => [item.gameRef, item]))
const relicEntries = Object.entries(relics)
const wmRelics = wm.items.filter((item) => item.tags?.includes('relic'))

const RARITY = { COMMON: 'common', UNCOMMON: 'uncommon', RARE: 'rare' }
// WM 上没有的非交易奖励（Forma 蓝图等），用固定中文名补全，保证每组遗物显示 6 个奖励
const UNMAPPED = {
  '/Lotus/Types/Recipes/Components/FormaBlueprint': { zh: 'Forma 蓝图', en: 'Forma Blueprint' },
  '/Lotus/Types/Recipes/Components/WeaponUtilityUnlockerBlueprint': {
    zh: '武器通用解锁器 蓝图',
    en: 'Weapon Utility Unlocker Blueprint',
  },
  '/Lotus/Types/Items/MiscItems/Kuva': { zh: '赤毒', en: 'Kuva' },
  '/Lotus/Types/Items/MiscItems/RivenFragment': { zh: '裂罅碎片', en: 'Riven Fragment' },
}
const ERA_ZH = { Lith: '前纪', Meso: '中纪', Neo: '后纪', Axi: '遗珍', Requiem: '安魂' }

const QUALITIES = ['Bronze', 'Silver', 'Gold', 'Platinum']

function findRelicEntry(gameRef) {
  const exact = relics[gameRef]
  if (exact) return exact
  // 同一遗物的 Bronze/Silver/Gold/Platinum 变体共享 rewardManifest，取其一即可。
  // 注意必须精确匹配后缀：gameRef "T4VoidProjectionE" 也是 "T4VoidProjectionEquinox..." 的前缀。
  for (const quality of QUALITIES) {
    const entry = relics[`${gameRef}${quality}`]
    if (entry) return entry
  }
  return undefined
}

const output = []
let missingRelics = 0
let missingRewards = 0
let totalRewards = 0

for (const item of wmRelics) {
  const entry = item.gameRef ? findRelicEntry(item.gameRef) : undefined
  if (!entry?.rewardManifest) {
    missingRelics += 1
    continue
  }
  const manifest = rewards[entry.rewardManifest]
  if (!Array.isArray(manifest)) {
    missingRelics += 1
    continue
  }
  const rewardList = []
  for (const tier of manifest) {
    for (const reward of tier ?? []) {
      totalRewards += 1
      const gameRef = String(reward.type ?? '').replace('/Lotus/StoreItems', '/Lotus')
      const match = byGameRef.get(gameRef)
      if (match) {
        rewardList.push({
          slug: match.slug,
          zh: match.zh,
          en: match.en,
          rarity: RARITY[reward.rarity] ?? 'common',
        })
        continue
      }
      const fallback = UNMAPPED[gameRef]
      if (fallback) {
        rewardList.push({ ...fallback, rarity: RARITY[reward.rarity] ?? 'common' })
        continue
      }
      missingRewards += 1
    }
  }
  output.push({
    slug: item.slug,
    id: item.id,
    zh: item.zh,
    en: item.en,
    era: entry.era ?? 'Unknown',
    eraZh: item.zh.split(/\s+/)[0] || ERA_ZH[entry.era] || entry.era || '未知',
    rewards: rewardList,
  })
}

output.sort((a, b) => a.slug.localeCompare(b.slug))
await mkdir(dirname(OUT), { recursive: true })
await writeFile(
  OUT,
  `${JSON.stringify({
    generatedAt: new Date().toISOString(),
    source: 'warframe-public-export-plus 0.6.13 + warframe.market items',
    count: output.length,
    relics: output,
  })}\n`,
)

const eraCount = {}
for (const relic of output) eraCount[relic.era] = (eraCount[relic.era] ?? 0) + 1
console.log(`wrote ${OUT}`)
console.log(`relics=${output.length}/${wmRelics.length} missingRelics=${missingRelics}`)
console.log(`rewards=${totalRewards} missingRewards=${missingRewards}`)
console.log('eras', eraCount)
console.log('sample', JSON.stringify(output[0]).slice(0, 500))
