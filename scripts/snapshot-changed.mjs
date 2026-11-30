// 判断价格快照是否「有实质变化」（忽略 generatedAt 与 count），供每日 Actions 决定是否提交。
// 用法：node scripts/snapshot-changed.mjs [--file apps/web/data/price-snapshot.json]
// 退出码：0 无变化 / 1 有变化 / 2 出错
// 设置 GITHUB_OUTPUT 时额外写出 changed=true|false，并附一段可读摘要。

import { execFileSync } from 'node:child_process'
import { readFileSync, appendFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}

const FILE = arg('file', 'apps/web/data/price-snapshot.json')
const rel = FILE.startsWith('/') ? FILE : join(ROOT, FILE)

function readOld() {
  try {
    const raw = execFileSync('git', ['show', `HEAD:${FILE}`], { cwd: ROOT, encoding: 'utf8' })
    return JSON.parse(raw)
  } catch {
    return null
  }
}

const oldSnapshot = readOld()
const newSnapshot = JSON.parse(readFileSync(rel, 'utf8'))

const strip = (snapshot) => {
  if (!snapshot) return null
  const { generatedAt: _generatedAt, count: _count, ...rest } = snapshot
  return JSON.stringify(rest)
}

const changed = strip(oldSnapshot) !== strip(newSnapshot)

let summary = '快照无实质变化'
if (oldSnapshot && changed) {
  const before = oldSnapshot.prices ?? {}
  const after = newSnapshot.prices ?? {}
  const slugs = new Set([...Object.keys(before), ...Object.keys(after)])
  let updated = 0
  let added = 0
  let removed = 0
  for (const slug of slugs) {
    if (!before[slug]) added += 1
    else if (!after[slug]) removed += 1
    else if (JSON.stringify(before[slug]) !== JSON.stringify(after[slug])) updated += 1
  }
  summary = `快照有变化：新增 ${added} / 消失 ${removed} / 更新 ${updated}（共 ${after ? Object.keys(after).length : 0} 件）`
}

console.log(summary)
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`)
  appendFileSync(process.env.GITHUB_OUTPUT, `summary=${summary}\n`)
}
process.exit(changed ? 1 : 0)
