// 生成 Windows 悬浮窗用的精简物品索引：apps/overlay/data/items.json
// 输入 apps/web/data/wm-items.json（fetch-wm-items.mjs 产出）
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const src = process.argv[2] ?? resolve(root, 'apps/web/data/wm-items.json')
const out = process.argv[3] ?? resolve(root, 'apps/overlay/data/items.json')

const data = JSON.parse(readFileSync(src, 'utf8'))
const items = (data.items ?? []).map((item) => ({
  s: item.slug,
  z: item.zh ?? '',
  e: item.en ?? '',
  ...(item.gameRef ? { g: item.gameRef } : {}),
}))

mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, JSON.stringify({ generatedAt: new Date().toISOString(), count: items.length, items }))
console.log(`overlay items: ${items.length} -> ${out}`)
