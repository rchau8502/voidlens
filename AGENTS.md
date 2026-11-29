# VoidLens — 给 AI 代理的项目说明

中文 Warframe 助手（查价 / 遗物 / 紫卡 / 悬浮窗），目标是取代 AlecaFrame 在中文用户群里的作用。
先读 `docs/handoff.md` 了解当前进度与下一步，再动手。

## 结构

- `packages/core/` — 与 UI 无关的纯逻辑：WM v2 客户端、物品索引、遗物估值、紫卡解析、OCR 匹配
- `apps/web/` — Next.js 16 网页版；`app/api/*` 是服务端代理（WM API 无 CORS，不能改成纯静态前端直连）
- `apps/overlay/` — 悬浮窗：`voidlens_overlay/` Python 版（Windows），`macos/` Swift 版
- `tools/` — 数据构建脚本；`tools/node_modules` 里的 wpep 约 99MB，不入 git
- `docs/` — 方案、交接、UI 规范、截图

## 命令

```bash
npm ci             # 安装全部 workspace 依赖
npm run dev        # http://localhost:3000
npm test           # core 单测（vitest）
npm run typecheck  # core 类型检查
npm run build      # web 构建
npm run data:wm    # 重拉 WM 物品目录
npm run data:relics
npm run data:riven
```

悬浮窗：

```bash
# Windows（Python 3.12）
pip install -r apps/overlay/requirements.txt
python -m pytest apps/overlay/tests
python apps/overlay/run_overlay.py --hotkey ctrl+alt+r

# macOS
./apps/overlay/macos/build.sh   # 产出 apps/overlay/macos/dist/VoidLensOverlay.app
```

## 硬规则

- warframe.market：可识别 User-Agent、必须缓存、限速 ≤2.5 req/s（拍卖端点 ≤2 req/s），不镜像整站、不批量转售数据
- 只读：不注入游戏进程、不模拟点击/按键、不自动挂机（DE 政策红线，自动化操作会 2035）
- 不提交任何 key/token；`.env*` 已在 `.gitignore`
- UI 用中文、深色 Orbiter 风格（token 见 `apps/web/app/globals.css`）；不用 Google Fonts（国内加载不了）
- 数据缺口要显式说明（例如 28 个 2026 新遗物不在 wpep 里），不要静默补假数据

## 交接

每完成一段工作：更新 `docs/handoff.md` 的「当前状态 / 下一步 / 已知坑」，然后提交。

跨设备：项目代码用 `node scripts/dev-sync.mjs` 同步；DS Bot 技能放在技能仓库 `rchau8502/codex-skills`（`personal-skills/`），用它的 `scripts/dsh_sync.py` 安装，不要在本仓库里再放技能。
