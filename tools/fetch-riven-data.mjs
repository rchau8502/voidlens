// 拉取 warframe.market 的紫卡字典（v2 /riven/attributes + /riven/weapons，带 Language: zh-hans），
// 中文名以 WM 官方本地化为主，需更准的用 OVERRIDES 覆盖；武器名优先 wpep 官方词条。
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const WPEP = resolve(ROOT, 'tools/node_modules/warframe-public-export-plus')
const OUT = resolve(ROOT, 'apps/web/data/riven.json')

const UA = 'voidlens/0.1 (+https://github.com/rchau8502/voidlens)'
const BASE = 'https://api.warframe.market'

// WM 本地化里少数词条不如社区/官方客户端用词准，覆盖掉。
const ATTR_OVERRIDES = {
  critical_chance: '暴击几率',
  recoil: '后坐力',
  chance_to_gain_combo_count: '获得连击数的几率',
}

async function getJson(path) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'User-Agent': UA, Accept: 'application/json', Language: 'zh-hans' },
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) throw new Error(`${path} -> ${res.status}`)
  return res.json()
}

const [attrsRes, weaponsRes] = await Promise.all([
  getJson('/v2/riven/attributes'),
  getJson('/v2/riven/weapons'),
])

const weapons = JSON.parse(await readFile(resolve(WPEP, 'ExportWeapons.json'), 'utf8'))
const zh = JSON.parse(await readFile(resolve(WPEP, 'dict.zh.json'), 'utf8'))
const wpepPkg = JSON.parse(await readFile(resolve(WPEP, 'package.json'), 'utf8'))

function zhHans(entry) {
  return entry?.i18n?.['zh-hans']?.name ?? null
}

const attributes = attrsRes.data.map((attr) => ({
  slug: attr.slug,
  nameEn: attr.i18n.en.name,
  nameZh: ATTR_OVERRIDES[attr.slug] ?? zhHans(attr) ?? attr.i18n.en.name,
  prefix: attr.prefix ?? null,
  suffix: attr.suffix ?? null,
  unit: attr.unit ?? null,
  group: attr.group ?? null,
  exclusiveTo: attr.exclusiveTo ?? [],
  positiveOnly: Boolean(attr.positiveOnly),
}))

let weaponZhHit = 0
const weaponsOut = weaponsRes.data.map((weapon) => {
  const entry = weapons[weapon.gameRef]
  const official = entry?.name ? zh[entry.name] : undefined
  if (official) weaponZhHit += 1
  return {
    slug: weapon.slug,
    nameEn: weapon.i18n.en.name,
    nameZh: official || zhHans(weapon) || weapon.i18n.en.name,
    rivenType: weapon.rivenType ?? null,
    disposition: weapon.disposition ?? null,
    reqMasteryRank: weapon.reqMasteryRank ?? null,
    group: weapon.group ?? null,
  }
})

await writeFile(
  OUT,
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      source:
        'warframe.market v2 /riven/attributes + /riven/weapons (Language: zh-hans); weapon zh prefers wpep dict.zh',
      wpep: wpepPkg.version,
      attributes,
      weapons: weaponsOut,
    },
    null,
    2,
  ),
)

console.log(`attributes ${attributes.length} (zh ${attributes.filter((a) => a.nameZh).length})`)
console.log(`weapons ${weaponsOut.length} (wpep zh ${weaponZhHit})`)
