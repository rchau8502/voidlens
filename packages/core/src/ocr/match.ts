import type { ItemSummary } from '../types'

/**
 * OCR 文本 → 物品的匹配层（v2 悬浮窗/截图查价共用）。
 *
 * OCR 输出常见的错法：多余空格、全半角混排、竖线/引号噪声、Prime 被认成 Prlme、
 * 名字尾部被截断。这里不依赖任何 Windows 能力，先用真实奖励名写测试把准确率钉住。
 */

export type OcrConfidence = 'high' | 'medium' | 'low'

export interface OcrMatch {
  item: ItemSummary
  score: number
  confidence: OcrConfidence
  /** 归一化后的 OCR 文本与命中名称不完全一致（走了近似匹配）时为 true */
  corrected: boolean
}

const NOISE = /[|_~`^\\[\]{}<>()（）【】「」『』《》"'“”‘’]/g

/** OCR 专用归一化：去掉空白、噪声符号与常见分隔符，只留内容字符。 */
export function normalizeOcrText(raw: string): string {
  return raw
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\u3000]+/g, '')
    .replace(NOISE, '')
    .replace(/[·•・._\-/]/g, '')
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i += 1) {
    const curr = [i]
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      curr[j] = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost)
    }
    prev = curr
  }
  return prev[b.length]!
}

function bigramCounts(input: string): Map<string, number> {
  const counts = new Map<string, number>()
  if (input.length < 2) {
    counts.set(input, 1)
    return counts
  }
  for (let i = 0; i < input.length - 1; i += 1) {
    const gram = input.slice(i, i + 2)
    counts.set(gram, (counts.get(gram) ?? 0) + 1)
  }
  return counts
}

/** Sørensen–Dice 系数：对中文的插入/漏字比编辑距离更宽容。 */
export function diceCoefficient(a: string, b: string): number {
  if (a === b) return 1
  if (a.length < 2 || b.length < 2) return 0
  const left = bigramCounts(a)
  const right = bigramCounts(b)
  let overlap = 0
  for (const [gram, count] of left) {
    const other = right.get(gram)
    if (other) overlap += Math.min(count, other)
  }
  return (2 * overlap) / (a.length - 1 + b.length - 1)
}

/**
 * 0–1 相似度：编辑距离为主、bigram 为辅；一方完整包含另一方（OCR 截断）给 0.85 兜底。
 */
export function similarity(a: string, b: string): number {
  const left = normalizeOcrText(a)
  const right = normalizeOcrText(b)
  if (!left || !right) return 0
  if (left === right) return 1
  const longest = Math.max(left.length, right.length)
  const edit = 1 - levenshtein(left, right) / longest
  const dice = diceCoefficient(left, right)
  const blended = 0.65 * edit + 0.35 * dice
  const shorter = Math.min(left.length, right.length)
  const containment = shorter >= 4 && (left.includes(right) || right.includes(left)) ? 0.85 : 0
  return Math.max(blended, containment)
}

function confidenceOf(score: number): OcrConfidence {
  if (score >= 0.88) return 'high'
  if (score >= 0.7) return 'medium'
  return 'low'
}

const RANK: Record<OcrConfidence, number> = { low: 0, medium: 1, high: 2 }

function lower(a: OcrConfidence, b: OcrConfidence): OcrConfidence {
  return RANK[a] <= RANK[b] ? a : b
}

/**
 * 从候选物品里挑最像的 1–N 个。`limit` 默认 3，低置信度时由 UI 让用户点选。
 * 中文名优先；英文名命中保留，兼容英文客户端/截图。
 */
export function matchOcr(raw: string, items: ItemSummary[], limit = 3): OcrMatch[] {
  const text = normalizeOcrText(raw)
  if (!text) return []
  const scored: OcrMatch[] = []
  for (const item of items) {
    const zh = similarity(text, item.zh)
    const en = similarity(text, item.en)
    const score = Math.max(zh, en)
    if (score <= 0) continue
    const zhNorm = normalizeOcrText(item.zh)
    const enNorm = normalizeOcrText(item.en)
    const exact = text === zhNorm || text === enNorm
    // OCR 只抓到名字的前半截时可能同时命中多个候选，最高只给 medium，交给用户点选
    const truncated = !exact && text.length >= 4 && (zhNorm.includes(text) || enNorm.includes(text))
    const confidence = truncated ? lower(confidenceOf(score), 'medium') : confidenceOf(score)
    scored.push({ item, score, confidence, corrected: !exact })
  }
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      a.item.zh.length - b.item.zh.length ||
      a.item.zh.localeCompare(b.item.zh, 'zh-Hans-CN'),
  )
  return scored.slice(0, limit)
}
