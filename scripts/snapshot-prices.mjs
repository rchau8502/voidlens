// 生成离线价格快照：对「遗物奖励 ∪ Prime 部件/套装」逐个拉 warframe.market 订单，
// 聚合出 最低/P25/中位/求购/在线卖家，写到 apps/web/data/price-snapshot.json。
// 用途：断网或 WM 抖动时，网页与桌面端仍能显示「上次同步」的价格。
//
// 用法：node scripts/snapshot-prices.mjs [--limit 20] [--out apps/web/data/price-snapshot.json]
// 限速：串行 + 间隔 320ms（≈3 req/s，WM 文档值），429 退避 5s 重试 3 次。

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}

const OUT_ARG = arg('out', 'apps/web/data/price-snapshot.json')
const OUT = OUT_ARG.startsWith('/') ? OUT_ARG : join(ROOT, OUT_ARG)
const LIMIT = Number(arg('limit', '0')) || 0
const GAP_MS = Number(arg('gap', '320'))
const SET = arg('set', 'expanded')
const BASE = 'https://api.warframe.market/v2'
const UA = 'voidlens/0.1 (+https://github.com/rchau8502/voidlens)'
const HOUR = 60 * 60 * 1000

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function percentile(sorted, ratio) {
  if (sorted.length === 0) return 0
  const position = Math.min(sorted.length - 1, Math.max(0, (sorted.length - 1) * ratio))
  const lower = Math.floor(position)
  const upper = Math.ceil(position)
  const low = sorted[lower] ?? 0
  const high = sorted[upper] ?? low
  return Math.round((low + (high - low) * (position - lower)) * 100) / 100
}

function summarize(slug, orders, now = Date.now()) {
  const active = orders.filter((o) => {
    if (!o.visible || !(o.quantity > 0)) return false
    const ts = Date.parse(o.user?.lastSeen ?? '')
    return Number.isNaN(ts) ? true : now - ts <= 48 * HOUR
  })
  const sells = active.filter((o) => o.type === 'sell').map((o) => o.platinum).sort((a, b) => a - b)
  const buys = active.filter((o) => o.type === 'buy').map((o) => o.platinum).sort((a, b) => b - a)
  const online = new Set(
    active
      .filter((o) => o.type === 'sell' && (o.user.status === 'online' || o.user.status === 'ingame'))
      .map((o) => o.user.id),
  )
  return {
    sell: sells.length ? { min: sells[0], p25: percentile(sells, 0.25), median: percentile(sells, 0.5), count: sells.length } : null,
    buy: buys.length ? { max: buys[0], median: percentile(buys, 0.5), count: buys.length } : null,
    onlineSellers: online.size,
    updatedAt: new Date(now).toISOString(),
  }
}

async function requestOrders(slug) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const response = await fetch(`${BASE}/orders/item/${encodeURIComponent(slug)}`, {
      headers: { Accept: 'application/json', 'User-Agent': UA },
      signal: AbortSignal.timeout(15000),
    })
    if (response.ok) {
      const body = await response.json()
      return Array.isArray(body) ? body : (body.payload ?? body.data ?? [])
    }
    if (response.status === 429) {
      await sleep(5000 * attempt)
      continue
    }
    throw new Error(`${response.status} ${response.statusText}`)
  }
  throw new Error('rate limited')
}

function buildSlugList() {
  const items = JSON.parse(readFileSync(join(ROOT, 'apps/web/data/wm-items.json'), 'utf8')).items ?? []
  const relics = JSON.parse(readFileSync(join(ROOT, 'apps/web/data/relics.json'), 'utf8')).relics ?? []
  const slugs = new Set()
  const EXPANDED_TAGS = ['prime', 'set', 'arcane_enhancement', 'mod', 'riven_mod']
  for (const item of items) {
    if (!item.slug) continue
    const tags = item.tags ?? []
    const wanted = SET === 'expanded' ? EXPANDED_TAGS : ['prime', 'set', 'arcane_enhancement']
    if (tags.some((tag) => wanted.includes(tag))) slugs.add(item.slug)
  }
  for (const relic of relics) {
    for (const reward of relic.rewards ?? []) if (reward.slug) slugs.add(reward.slug)
  }
  return [...slugs].sort()
}

const slugs = buildSlugList()
const targets = LIMIT > 0 ? slugs.slice(0, LIMIT) : slugs
console.error(`[${SET}] slug 总数 ${slugs.length}，本次抓取 ${targets.length}（间隔 ${GAP_MS}ms）`)
console.error(`预计耗时约 ${Math.round((targets.length * (GAP_MS + 260)) / 60000)} 分钟`)

const prices = {}
if (args.includes('--resume') && existsSync(OUT)) {
  try {
    const previous = JSON.parse(readFileSync(OUT, 'utf8'))
    Object.assign(prices, previous.prices ?? {})
    console.error(`--resume：沿用 ${Object.keys(prices).length} 条已有价格`)
  } catch {
    console.error('--resume：旧快照无法解析，忽略')
  }
}

function writeSnapshot() {
  writeFileSync(
    OUT,
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      source: 'https://api.warframe.market/v2 (orders/item/<slug>)',
      count: Object.keys(prices).length,
      prices,
    }) + '\n',
  )
}

function saveCheckpoint(done) {
  try {
    writeSnapshot()
    console.error(`  检查点：已写 ${Object.keys(prices).length} 条（${done}/${targets.length}）`)
  } catch (error) {
    console.error(`  检查点写入失败：${error instanceof Error ? error.message : error}`)
  }
}

let failed = 0
const startedAt = Date.now()
for (let i = 0; i < targets.length; i++) {
  const slug = targets[i]
  try {
    const orders = await requestOrders(slug)
    if (orders.length) prices[slug] = summarize(slug, orders)
  } catch (error) {
    failed++
    console.error(`  ! ${slug}: ${error instanceof Error ? error.message : error}`)
  }
  if ((i + 1) % 25 === 0) saveCheckpoint(i + 1)
  if ((i + 1) % 50 === 0) {
    const rate = (i + 1) / ((Date.now() - startedAt) / 1000)
    console.error(`  ${i + 1}/${targets.length}  ${rate.toFixed(1)}/s  有价 ${Object.keys(prices).length}  失败 ${failed}`)
  }
  await sleep(GAP_MS)
}

writeSnapshot()
console.error(`完成：${Object.keys(prices).length} 条价格 → ${OUT}（${(readFileSync(OUT, 'utf8').length / 1024 / 1024).toFixed(2)} MB）`)
