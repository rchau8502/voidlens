#!/usr/bin/env node
// 把仓库里的 DSH 技能安装到本机 DS Bot，并检查能力清单。
// 用法：
//   node scripts/dsh-sync.mjs            # 安装 .dsh/skills/* 到 ~/.agents/skills
//   node scripts/dsh-sync.mjs --dry-run  # 只看会装什么
//   node scripts/dsh-sync.mjs --target /path/to/skills
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const targetIdx = args.indexOf('--target')
const target = targetIdx >= 0 ? path.resolve(args[targetIdx + 1]) : process.env.DSH_SKILLS_DIR || path.join(os.homedir(), '.agents', 'skills')

const skillsDir = path.join(root, '.dsh', 'skills')
if (!existsSync(skillsDir)) {
  console.log('[dsh-sync] 仓库里没有 .dsh/skills，跳过')
  process.exit(0)
}

const names = readdirSync(skillsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
if (names.length === 0) {
  console.log('[dsh-sync] .dsh/skills 为空')
  process.exit(0)
}

console.log(`[dsh-sync] 目标：${target}`)
if (!dryRun) mkdirSync(target, { recursive: true })
for (const name of names) {
  const from = path.join(skillsDir, name)
  const to = path.join(target, name)
  if (dryRun) {
    console.log(`  会安装 ${name} → ${to}`)
    continue
  }
  cpSync(from, to, { recursive: true, force: true })
  console.log(`  已安装 ${name} → ${to}`)
}

const manifest = path.join(root, '.dsh', 'capabilities.json')
if (existsSync(manifest)) {
  const m = JSON.parse(readFileSync(manifest, 'utf8'))
  console.log(`\n[dsh-sync] 能力清单：skills=${(m.skills || []).join(',') || '-'} mcp=${(m.mcp || []).join(',') || '-'}`)
  if ((m.mcp || []).length > 0) console.log('  MCP 需要在本机 DS Bot 里自行添加（不含 key 也需登录），见 docs/handoff.md')
}
console.log('\n[dsh-sync] 完成。重开 DS Bot 会话即可看到技能。')
