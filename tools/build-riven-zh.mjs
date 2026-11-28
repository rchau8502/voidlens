import { readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const WPEP = resolve(ROOT, 'tools/node_modules/warframe-public-export-plus')
const OUT = resolve(ROOT, 'packages/core/src/data/riven-zh.json')

const upgrades = JSON.parse(await readFile(resolve(WPEP, 'ExportUpgrades.json'), 'utf8'))
const zh = JSON.parse(await readFile(resolve(WPEP, 'dict.zh.json'), 'utf8'))
const wpepPkg = JSON.parse(await readFile(resolve(WPEP, 'package.json'), 'utf8'))

const CLASS_BY_ENTRY = {
  '/Lotus/Upgrades/Mods/Randomized/LotusArchgunRandomModRare': 'archgun',
  '/Lotus/Upgrades/Mods/Randomized/LotusModularMeleeRandomModRare': 'zaw',
  '/Lotus/Upgrades/Mods/Randomized/LotusModularPistolRandomModRare': 'kitgun',
  '/Lotus/Upgrades/Mods/Randomized/LotusPistolRandomModRare': 'pistol',
  '/Lotus/Upgrades/Mods/Randomized/LotusRifleRandomModRare': 'rifle',
  '/Lotus/Upgrades/Mods/Randomized/LotusShotgunRandomModRare': 'shotgun',
  '/Lotus/Upgrades/Mods/Randomized/PlayerMeleeWeaponRandomModRare': 'melee',
}

const WEAPON_CLASSES = {
  rifle: '步枪',
  shotgun: '霰弹枪',
  pistol: '手枪',
  kitgun: '组合枪',
  melee: '近战',
  zaw: 'Zaw',
  archgun: '曲翼枪械',
  railjack: '航道星舰',
}

// 41 个 locTag 的语义键与 UI 短名。locTag 是 data 里的主键，游戏更新新增词条时这里会显式报错。
const STAT_META = {
  '/Lotus/Language/Upgrades/WeaponPunctureDamage': { key: 'puncture_damage', label: '穿刺伤害', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponCritChance': { key: 'crit_chance', label: '暴击几率', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponCritDamage': { key: 'crit_damage', label: '暴击伤害', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponElectricityDamage': { key: 'electricity_damage', label: '电击伤害', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponFireDamage': { key: 'heat_damage', label: '火焰伤害', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponFireRate': { key: 'fire_rate', label: '射速', unit: 'percent' },
  '/Lotus/Language/Upgrades/FireRateModDesc': { key: 'fire_rate', label: '射速', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponFreezeDamage': { key: 'cold_damage', label: '冰冻伤害', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponImpactDamage': { key: 'impact_damage', label: '冲击伤害', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponProcTimeModDesc': { key: 'status_duration', label: '触发时间', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponSlashDamage': { key: 'slash_damage', label: '切割伤害', unit: 'percent' },
  '/Lotus/Language/Upgrades/StatusChance': { key: 'status_chance', label: '触发几率', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponPoisonDamage': { key: 'toxin_damage', label: '毒素伤害', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponMaxAmmoModDesc': { key: 'max_ammo', label: '最大弹药', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponClipMaxModDesc': { key: 'magazine_capacity', label: '弹匣容量', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponDamageModDesc': { key: 'damage', label: '伤害', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponMultishotModDesc': { key: 'multishot', label: '多重射击', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponPunctureDepthModDesc': { key: 'punch_through', label: '穿透', unit: 'flat' },
  '/Lotus/Language/Upgrades/WeaponRecoilModDesc': { key: 'recoil', label: '后坐力', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponReloadSpeedModDesc': { key: 'reload_speed', label: '装填速度', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponFactionDamageCorpusDesc': { key: 'corpus_damage', label: '对 Corpus 伤害', unit: 'flat' },
  '/Lotus/Language/Upgrades/WeaponFactionDamageGrineerDesc': { key: 'grineer_damage', label: '对 Grineer 伤害', unit: 'flat' },
  '/Lotus/Language/Upgrades/WeaponZoomModDesc': { key: 'zoom', label: '变焦', unit: 'percent' },
  '/Lotus/Language/Upgrades/MeleeDamageBuffDesc': { key: 'melee_damage', label: '近战伤害', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponHeavyCritChance': { key: 'melee_crit_chance', label: '暴击几率（重击时 x2）', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponFactionDamageInfestedDesc': { key: 'infested_damage', label: '对 Infested 伤害', unit: 'flat' },
  '/Lotus/Language/Upgrades/WeaponMeleeAttackSpeed': { key: 'melee_attack_speed', label: '攻击速度', unit: 'percent' },
  '/Lotus/Language/Upgrades/ComboDurationSimpleModDesc': { key: 'combo_duration', label: '连击持续时间', unit: 'seconds' },
  '/Lotus/Language/Upgrades/SlideAttackCritChanceModDesc': { key: 'slide_crit_chance', label: '滑行攻击暴击几率', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponRangeModDesc': { key: 'melee_range', label: '攻击范围', unit: 'flat' },
  '/Lotus/Language/Upgrades/WeaponMeleeFinisherDmgModDesc': { key: 'finisher_damage', label: '处决伤害', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponMeleeComboUsageEfficiency': { key: 'heavy_attack_efficiency', label: '重击效率', unit: 'percent' },
  '/Lotus/Language/Upgrades/ComboInitialBonusModDesc': { key: 'initial_combo', label: '初始连击', unit: 'flat' },
  '/Lotus/Language/Upgrades/ComboPointsMissOnHitMod': { key: 'combo_chance_on_hit', label: '连击数获得几率', unit: 'percent' },
  '/Lotus/Language/Upgrades/MeleeComboGainExtraChance': { key: 'extra_combo_chance', label: '额外连击数几率', unit: 'percent' },
  '/Lotus/Language/Upgrades/WeaponProjectileSpeedModDesc': { key: 'projectile_speed', label: '投射物速度', unit: 'percent' },
  '/Lotus/Language/CrewShip/SalvageUpgradeElectricityDamagePctIncrease': { key: 'railjack_electricity_damage', label: '电击伤害', unit: 'percent' },
  '/Lotus/Language/CrewShip/SalvageUpgradeFireDamagePctIncrease': { key: 'railjack_heat_damage', label: '火焰伤害', unit: 'percent' },
  '/Lotus/Language/CrewShip/SalvageUpgradePuncDamagePctIncrease': { key: 'railjack_puncture_damage', label: '穿刺伤害', unit: 'percent' },
  '/Lotus/Language/CrewShip/SalvageUpgradeFreezeDamagePctIncrease': { key: 'railjack_cold_damage', label: '冰冻伤害', unit: 'percent' },
  '/Lotus/Language/CrewShip/SalvageUpgradeSlashDamagePctIncrease': { key: 'railjack_slash_damage', label: '切割伤害', unit: 'percent' },
}

function cleanTemplate(text) {
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/\|STAT1\|/g, '|val|')
    .replace(/\s+/g, ' ')
    .trim()
}

const statsByKey = new Map()
const affixPrefix = new Map()
const affixSuffix = new Map()
let skippedEntries = 0

for (const [entryKey, entry] of Object.entries(upgrades)) {
  if (!Array.isArray(entry.upgradeEntries)) continue
  const cls = CLASS_BY_ENTRY[entryKey]
  if (!cls) {
    if (entryKey.includes('/CrewShip/')) {
      // 航道星舰「神器」不是裂罅，词条保留但 affix 为空
      for (const item of entry.upgradeEntries) {
        const locTag = item.upgradeValues?.[0]?.locTag
        if (locTag && STAT_META[locTag]) {
          addStat(STAT_META[locTag], locTag, 'railjack', item)
        }
      }
      continue
    }
    skippedEntries += 1
    continue
  }

  for (const item of entry.upgradeEntries) {
    const locTag = item.upgradeValues?.[0]?.locTag
    if (!locTag) continue
    const meta = STAT_META[locTag]
    if (!meta) throw new Error(`未登记的紫卡词条 locTag: ${locTag} (${entryKey})`)
    addStat(meta, locTag, cls, item)
  }
}

function addStat(meta, locTag, cls, item) {
  let stat = statsByKey.get(meta.key)
  if (!stat) {
    stat = {
      key: meta.key,
      locTags: [],
      label: meta.label,
      template: '',
      unit: meta.unit,
      classes: [],
      prefixes: [],
      suffixes: [],
    }
    statsByKey.set(meta.key, stat)
  }
  if (!stat.locTags.includes(locTag)) stat.locTags.push(locTag)
  const template = cleanTemplate(zh[locTag] ?? '')
  if (!stat.template && template) stat.template = template
  if (!stat.classes.includes(cls)) stat.classes.push(cls)

  const prefix = zh[item.prefixTag] ?? null
  const suffix = zh[item.suffixTag] ?? null
  if (prefix) {
    stat.prefixes.push(prefix)
    if (!affixPrefix.has(prefix)) affixPrefix.set(prefix, { latin: prefix, tag: item.prefixTag, statKeys: [] })
    const bucket = affixPrefix.get(prefix)
    if (!bucket.statKeys.includes(meta.key)) bucket.statKeys.push(meta.key)
  }
  if (suffix) {
    stat.suffixes.push(suffix)
    if (!affixSuffix.has(suffix)) affixSuffix.set(suffix, { latin: suffix, tag: item.suffixTag, statKeys: [] })
    const bucket = affixSuffix.get(suffix)
    if (!bucket.statKeys.includes(meta.key)) bucket.statKeys.push(meta.key)
  }
}

if (skippedEntries > 0) console.warn(`跳过 ${skippedEntries} 个非裂罅 upgradeEntries 条目`)

const stats = [...statsByKey.values()]
  .map((stat) => ({
    key: stat.key,
    label: stat.label,
    template: stat.template,
    unit: stat.unit,
    classes: stat.classes,
    locTags: stat.locTags,
    namePart: stat.prefixes.length > 0 ? { prefixes: [...new Set(stat.prefixes)], suffixes: [...new Set(stat.suffixes)] } : null,
  }))
  .sort((a, b) => a.key.localeCompare(b.key))

const sortAffixes = (map) =>
  [...map.values()]
    .map((item) => ({ latin: item.latin, tag: item.tag, statKeys: item.statKeys }))
    .sort((a, b) => a.latin.localeCompare(b.latin))

const prefixedKeys = new Set([...affixPrefix.values()].flatMap((item) => item.statKeys))
const samples = [
  {
    weapon: 'Nataruk',
    latin: 'sati-critaata',
    labelOrder: ['multishot', 'crit_chance', 'damage'],
    zh: '多重射击·暴击几率·伤害',
    stats: [
      { key: 'crit_chance', value: 90.4 },
      { key: 'multishot', value: 60.2 },
      { key: 'damage', value: 94.2 },
      { key: 'recoil', value: 42.4, curse: true },
    ],
    source: 'https://switch.warframe.market/auction/6a4bc6178928a5000a3eb770',
  },
  {
    weapon: 'Cortege',
    latin: 'crita-vexitis',
    labelOrder: ['crit_chance', 'electricity_damage', 'crit_damage'],
    zh: '暴击几率·电击伤害·暴击伤害',
    stats: [
      { key: 'crit_damage', value: 67.9 },
      { key: 'crit_chance', value: 102 },
      { key: 'electricity_damage', value: 109.6 },
      { key: 'reload_speed', value: 79.4, curse: true },
    ],
    source: 'https://xbox.warframe.market/auction/6992f519dfac980289b2593f',
  },
  {
    weapon: 'Catchmoon',
    latin: 'critatis',
    labelOrder: ['crit_chance', 'crit_damage'],
    zh: '暴击几率·暴击伤害',
    stats: [
      { key: 'crit_damage', value: 65 },
      { key: 'crit_chance', value: 109.7 },
      { key: 'zoom', value: 20.3, curse: true },
    ],
    source: 'https://steamcommunity.com/app/230410/discussions/0/3378284761891684816/',
  },
]

const output = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString().slice(0, 10),
  source: {
    npm: 'warframe-public-export-plus',
    version: wpepPkg.version,
    license: wpepPkg.license ?? 'MIT',
    files: ['ExportUpgrades.json', 'dict.zh.json'],
    url: 'https://github.com/calamity-inc/warframe-public-export-plus',
  },
  weaponClasses: WEAPON_CLASSES,
  stats,
  affixes: {
    prefix: sortAffixes(affixPrefix),
    suffix: sortAffixes(affixSuffix),
  },
  naming: {
    affixAlphabet: 'latin',
    negativeStatsOmitted: true,
    structure: {
      twoPositive: '前缀 + 后缀，连写成一个词（例：critatis = crita + tis）',
      threePositive: '前缀-前缀 + 后缀，只在第一个前缀后加连字符，后缀与第二个前缀连写（例：crita-vexitis = crita + vexi + tis）',
      order: '词缀顺序由游戏内部属性顺序决定，社区无法稳定反推；负面词条不进名字',
    },
    parseSteps: [
      '统一转小写，按 - 切成 1 段或 2 段',
      '第 1 段是第一个前缀；最后一段是「前缀+后缀」的连写',
      '在最后一段上枚举切点，取「左半段命中前缀表、右半段命中后缀表」的最长左半段',
      '每段词缀查 statKeys，再按武器类别过滤（同一词缀在不同类别下含义不同）',
      '负面属性不在名字里，只能从卡面词条读',
    ],
    render: '把词缀解析出的 stat 用 label 以 · 连接；未识别的词缀保留拉丁原文，不要猜',
    ambiguities: [
      {
        affix: 'crita / cron',
        statKeys: ['crit_chance', 'melee_crit_chance'],
        note: '近战紫卡用的是「暴击几率（重击时 x2）」，词缀与远程暴击率相同，必须靠武器类别区分',
      },
      {
        affix: 'croni / dra',
        statKeys: ['fire_rate', 'melee_attack_speed'],
        note: '远程显示射速，近战显示攻击速度',
      },
      {
        affix: 'visi / ata',
        statKeys: ['damage', 'melee_damage'],
        note: '远程显示伤害，近战显示近战伤害',
      },
    ],
    guofuNote:
      '国际服简中客户端不翻译词缀名，显示拉丁词缀；国服（WeGame）把词缀翻成中文并用「·」连接，但官方中文词缀表没有公开数据源，本文件因此用词条中文名（label）生成中文名，语义等价。',
  },
  samples,
  notes: [
    `共 ${stats.length} 个 stat（${Object.keys(STAT_META).length} 个 locTag，射速的两个 locTag 合并）。`,
    `其中 ${prefixedKeys.size} 个 stat 参与紫卡词缀命名；连击数获得几率（combo_chance_on_hit）与航道星舰 5 个神器词条没有词缀，只作词典保留。`,
    '模板中的 |val| 是数值占位符，渲染时替换为带符号的数值；percent 词条拼 %，flat/seconds 按模板原样。',
    '数据随 warframe-public-export-plus 更新：npm run data:riven 重新生成（新 locTag 未登记时会直接报错，避免静默漏词条）。',
  ],
}

await writeFile(OUT, `${JSON.stringify(output, null, 2)}\n`, 'utf8')
console.log(
  `wrote ${OUT}: ${stats.length} stats, ${output.affixes.prefix.length} prefixes, ${output.affixes.suffix.length} suffixes, ${output.samples.length} samples`,
)
