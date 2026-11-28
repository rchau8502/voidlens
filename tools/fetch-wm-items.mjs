import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = resolve(ROOT, 'apps/web/data/wm-items.json')
const UA = 'voidlens/0.1 (+https://github.com/rchau8502/voidlens)'

const response = await fetch('https://api.warframe.market/v2/items', {
  headers: { 'User-Agent': UA, Accept: 'application/json', Language: 'zh-hans' },
})
if (!response.ok) throw new Error(`warframe.market ${response.status}`)
const body = await response.json()
const items = body.data
  .map((item) => {
    const zh = item.i18n?.['zh-hans']?.name ?? item.i18n?.en?.name ?? item.slug
    const en = item.i18n?.en?.name ?? item.slug
    return {
      id: item.id,
      slug: item.slug,
      gameRef: item.gameRef,
      tags: item.tags ?? [],
      zh,
      en,
      thumb: item.i18n?.en?.thumb ?? item.i18n?.['zh-hans']?.thumb,
    }
  })
  .sort((a, b) => a.slug.localeCompare(b.slug))

await mkdir(dirname(OUT), { recursive: true })
await writeFile(
  OUT,
  `${JSON.stringify({
    generatedAt: new Date().toISOString(),
    source: 'warframe.market v2 /items (Language: zh-hans)',
    count: items.length,
    items,
  })}\n`,
)

const withZh = items.filter((item) => /[\u4e00-\u9fff]/.test(item.zh)).length
console.log(`wrote ${OUT}`)
console.log(`items=${items.length} zh=${withZh} missingZh=${items.length - withZh}`)
