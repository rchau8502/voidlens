import rivenZh from '../data/riven-zh.json'

/**
 * 紫卡词缀的中英解析（数据由 tools/build-riven-zh.mjs 从 wpep 生成）。
 *
 * 游戏里的紫卡名是拉丁词缀拼出来的：
 *   2 正面词条：前缀 + 后缀连写（critatis = crita + tis）
 *   3 正面词条：前缀-前缀+后缀（crita-vexitis = crita + vexi + tis）
 * 负面词条不进名字；同一词缀在不同武器类别下含义可能不同（crita 在近战是「重击时 x2」），
 * 所以解析时尽量带上 weaponClass。
 */

export interface RivenStatDef {
  key: string
  label: string
  template: string
  unit: string
  classes: string[]
  locTags: string[]
  /** 不参与命名的词条（如连击时触发）没有词缀 */
  namePart: { prefixes: string[]; suffixes: string[] } | null
}

export interface RivenData {
  schemaVersion: number
  generatedAt: string
  source: string
  weaponClasses: Record<string, string>
  stats: RivenStatDef[]
  naming: Record<string, unknown>
  samples: unknown[]
  notes?: string[]
}

export const RIVEN_DATA = rivenZh as unknown as RivenData

export interface RivenAffixHit {
  part: 'prefix' | 'suffix'
  affix: string
  stat: RivenStatDef
}

export interface RivenParseResult {
  input: string
  affixes: RivenAffixHit[]
  /** 词条中文短名，按名字里的顺序 */
  labels: string[]
  /** 没能识别的词缀片段（保留拉丁原文，不猜） */
  unresolved: string[]
  /** 没给武器类别且词缀有歧义时置 true */
  ambiguous: boolean
  ok: boolean
}

const prefixIndex = new Map<string, RivenStatDef[]>()
const suffixIndex = new Map<string, RivenStatDef[]>()

for (const stat of RIVEN_DATA.stats) {
  if (!stat.namePart) continue
  for (const affix of stat.namePart.prefixes) {
    prefixIndex.set(affix, [...(prefixIndex.get(affix) ?? []), stat])
  }
  for (const affix of stat.namePart.suffixes) {
    suffixIndex.set(affix, [...(suffixIndex.get(affix) ?? []), stat])
  }
}

function filterByClass(stats: RivenStatDef[], weaponClass?: string): RivenStatDef[] {
  if (!weaponClass) return stats
  const filtered = stats.filter((stat) => stat.classes.includes(weaponClass))
  return filtered.length > 0 ? filtered : stats
}

/** 在最后一个词上找「最长左半段 = 前缀、右半段 = 后缀」的切点。 */
function findSplit(segment: string): { prefix: string; suffix: string } | undefined {
  for (let i = segment.length - 1; i >= 2; i -= 1) {
    const left = segment.slice(0, i)
    const right = segment.slice(i)
    if (prefixIndex.has(left) && suffixIndex.has(right)) return { prefix: left, suffix: right }
  }
  return undefined
}

function pushStat(
  target: RivenAffixHit[],
  part: 'prefix' | 'suffix',
  affix: string,
  stats: RivenStatDef[],
  weaponClass: string | undefined,
  state: { ambiguous: boolean },
): void {
  const candidates = filterByClass(stats, weaponClass)
  if (candidates.length > 1) state.ambiguous = true
  const stat = candidates[0]
  if (stat) target.push({ part, affix, stat })
}

export function describeRivenName(
  raw: string,
  options: { weaponClass?: string } = {},
): RivenParseResult {
  const input = raw.trim().toLowerCase()
  const weaponClass = options.weaponClass
  const affixes: RivenAffixHit[] = []
  const unresolved: string[] = []
  const state = { ambiguous: false }
  if (!input) return { input, affixes, labels: [], unresolved, ambiguous: false, ok: false }

  const segments = input.split('-').filter(Boolean)
  segments.forEach((segment, index) => {
    const isLast = index === segments.length - 1
    if (isLast) {
      const split = findSplit(segment)
      if (split) {
        pushStat(affixes, 'prefix', split.prefix, prefixIndex.get(split.prefix)!, weaponClass, state)
        pushStat(affixes, 'suffix', split.suffix, suffixIndex.get(split.suffix)!, weaponClass, state)
        return
      }
    }
    const prefixStats = prefixIndex.get(segment)
    if (prefixStats) {
      pushStat(affixes, 'prefix', segment, prefixStats, weaponClass, state)
      return
    }
    const suffixStats = suffixIndex.get(segment)
    if (suffixStats) {
      pushStat(affixes, 'suffix', segment, suffixStats, weaponClass, state)
      return
    }
    unresolved.push(segment)
  })

  const labels = affixes.map((hit) => hit.stat.label)
  return {
    input,
    affixes,
    labels,
    unresolved,
    ambiguous: state.ambiguous,
    ok: affixes.length > 0 && unresolved.length === 0,
  }
}
