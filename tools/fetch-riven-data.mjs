// 拉取 warframe.market 的紫卡字典（v2 /riven/attributes + /riven/weapons），
// 并把英文名接到 wpep 的官方中文（ExportWeapons/ExportUpgrades 的 locTag → dict.zh）。
// 已退役的 18 个旧词条在 wpep 里没有 locTag，用社区通用中文名兜底。
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const WPEP = resolve(ROOT, 'tools/node_modules/warframe-public-export-plus')
const OUT = resolve(ROOT, 'apps/web/data/riven.json')

const UA = 'voidlens/0.1 (+https://github.com/rchau8502/voidlens)'
const BASE = 'https://api.warframe.market'

const OLD_ATTR_ZH = {
  ammo_efficiency: '弹药效率',
  blast: '爆炸伤害',
  corrosive: '腐蚀伤害',
  damage_to_orokin: '对 Orokin 伤害',
  damage_to_scaldra: '对 Scaldra 伤害',
  damage_to_techrot: '对 Techrot 伤害',
  gas: '毒气伤害',
  heavy_attack_wind_up_speed: '重击蓄力速度',
  magazine_reloaded_s_when_holstered: '收起时弹匣装填',
  magnetic: '磁力伤害',
  melee_damage_on_heavy_attack: '重击伤害',
  parry_angle: '格挡角度',
  radiation: '辐射伤害',
  slam_attack_damage: '震地攻击伤害',
  status_damage: '状态伤害',
  viral: '病毒伤害',
  weak_point_critical_chance: '弱点暴击几率',
  weak_point_damage: '弱点伤害',
}

function cleanTemplate(text) {
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/\|val\|%?/g, '')
    .replace(/\|[^|]*\|/g, '')
    .replace(/^%\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

async function getJson(path) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) throw new Error(`${path} -> ${res.status}`)
  return res.json()
}

const [attrsRes, weaponsRes] = await Promise.all([
  getJson('/v2/riven/attributes'),
  getJson('/v2/riven/weapons'),
])

const upgrades = JSON.parse(await readFile(resolve(WPEP, 'ExportUpgrades.json'), 'utf8'))
const weapons = JSON.parse(await readFile(resolve(WPEP, 'ExportWeapons.json'), 'utf8'))
const zh = JSON.parse(await readFile(resolve(WPEP, 'dict.zh.json'), 'utf8'))
const wpepPkg = JSON.parse(await readFile(resolve(WPEP, 'package.json'), 'utf8'))

const attrByTag = new Map()
for (const entry of Object.values(upgrades)) {
  if (!Array.isArray(entry.upgradeEntries)) continue
  for (const item of entry.upgradeEntries) {
    if (!item.tag) continue
    const locTag = item.upgradeValues?.[0]?.locTag
    const previous = attrByTag.get(item.tag)
    // 同一 tag 可能同时出现在普通与重击版本里（如 WeaponCritChanceMod），
    // 优先不带 Heavy 的通用词条，避免把「暴击几率」显示成「暴击几率（重击时 x2）」。
    if (!previous || (previous.includes('Heavy') && !String(locTag).includes('Heavy'))) {
      attrByTag.set(item.tag, locTag)
    }
  }
}

let attrZhHit = 0
let attrZhFallback = 0
const attributes = attrsRes.data.map((attr) => {
  const locTag = attrByTag.get(attr.gameRef)
  const official = locTag ? zh[locTag] : undefined
  const officialClean = official ? cleanTemplate(official) : undefined
  const nameZh = officialClean || OLD_ATTR_ZH[attr.slug] || attr.i18n.en.name
  if (officialClean) attrZhHit += 1
  else attrZhFallback += 1
  return {
    slug: attr.slug,
    nameEn: attr.i18n.en.name,
    nameZh,
    prefix: attr.prefix ?? null,
    suffix: attr.suffix ?? null,
    unit: attr.unit ?? null,
    group: attr.group ?? null,
    exclusiveTo: attr.exclusiveTo ?? [],
    positiveOnly: Boolean(attr.positiveOnly),
  }
})

let weaponZhHit = 0
const weaponsOut = weaponsRes.data.map((weapon) => {
  const entry = weapons[weapon.gameRef]
  const official = entry?.name ? zh[entry.name] : undefined
  if (official) weaponZhHit += 1
  return {
    slug: weapon.slug,
    nameEn: weapon.i18n.en.name,
    nameZh: official || weapon.i18n.en.name,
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
      source: 'warframe.market v2 /riven/attributes + /riven/weapons; zh: wpep dict.zh (locTag) + community fallback',
      wpep: wpepPkg.version,
      attributes,
      weapons: weaponsOut,
    },
    null,
    2,
  ),
)

console.log(
  `attributes ${attributes.length} (zh official ${attrZhHit}, fallback ${attrZhFallback})`,
)
console.log(`weapons ${weaponsOut.length} (zh official ${weaponZhHit})`)
