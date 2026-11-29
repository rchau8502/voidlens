#!/usr/bin/env node
// 跨设备开发同步：拉最新、按需装依赖、可选跑检查、打印当前进度。
// 用法：
//   node scripts/dev-sync.mjs            # pull + 依赖 + 状态
//   node scripts/dev-sync.mjs --check    # 额外 typecheck / test / build
//   node scripts/dev-sync.mjs --no-pull  # 只看状态
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const args = new Set(process.argv.slice(2))
const isWin = process.platform === 'win32'
const npm = isWin ? 'npm.cmd' : 'npm'

function run(cmd, cmdArgs, opts = {}) {
  const r = spawnSync(cmd, cmdArgs, { cwd: root, stdio: 'inherit', shell: false, ...opts })
  if (r.status !== 0) {
    console.error(`\n[dev-sync] 失败：${cmd} ${cmdArgs.join(' ')}`)
    process.exit(r.status ?? 1)
  }
}

function quiet(cmd, cmdArgs) {
  const r = spawnSync(cmd, cmdArgs, { cwd: root, encoding: 'utf8' })
  return r.status === 0 ? r.stdout.trim() : ''
}

console.log(`[dev-sync] ${root}`)

if (!args.has('--no-pull')) {
  if (quiet('git', ['rev-parse', '--is-inside-work-tree']) === 'true') {
    const dirty = quiet('git', ['status', '--porcelain'])
    if (dirty) {
      console.log('[dev-sync] 工作区有未提交改动，跳过 pull')
    } else {
      console.log('[dev-sync] git pull --ff-only')
      run('git', ['pull', '--ff-only'])
    }
  }
}

// 依赖：node_modules 不存在，或 lock 比已安装的新，就 npm ci
const lock = path.join(root, 'package-lock.json')
const stamp = path.join(root, 'node_modules', '.package-lock.json')
let needInstall = !existsSync(stamp)
if (!needInstall && existsSync(lock)) needInstall = statSync(lock).mtimeMs > statSync(stamp).mtimeMs
if (needInstall) {
  console.log('[dev-sync] 安装依赖（npm ci）')
  run(npm, ['ci'])
}

if (existsSync(path.join(root, 'tools', 'package.json')) && !existsSync(path.join(root, 'tools', 'node_modules'))) {
  console.log('[dev-sync] tools 依赖缺失（wpep 约 99MB，重建遗物数据才需要）：')
  console.log('           npm --prefix tools install')
}

if (args.has('--check')) {
  console.log('[dev-sync] typecheck')
  run(npm, ['run', 'typecheck'])
  console.log('[dev-sync] test')
  run(npm, ['test'])
  console.log('[dev-sync] build')
  run(npm, ['run', 'build'])
}

console.log('\n[dev-sync] 最近提交：')
console.log(quiet('git', ['log', '--oneline', '-5']) || '(无)')
const handoff = path.join(root, 'docs', 'handoff.md')
if (existsSync(handoff)) {
  const text = readFileSync(handoff, 'utf8')
  const m = text.match(/## 下一步[\s\S]*?(?=\n## |$)/)
  if (m) console.log(`\n${m[0].trim()}`)
}
console.log('\n[dev-sync] 完成。开始开发：npm run dev')
