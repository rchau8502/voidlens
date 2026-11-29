---
name: voidlens-dev
description: Continue the VoidLens Warframe assistant project on any device (macOS/Windows) — sync the repo, rebuild data, run verification, and follow the offline-price roadmap.
---

# VoidLens 开发技能

用于在任意设备（macOS / Windows）继续 VoidLens（中文 Warframe 助手）的开发。仓库：`rchau8502/voidlens`。

## 第一次在新设备

1. 确认前提：Node 22+、npm 10+、git；Windows 悬浮窗还要 Python 3.12 + 系统中文 OCR 语言包；macOS 悬浮窗要 Xcode Command Line Tools。
2. `git clone git@github.com:rchau8502/voidlens.git && cd voidlens`
3. `node scripts/dev-sync.mjs` —— 拉最新、按需装依赖、打印最近提交与下一步。
4. 读 `docs/handoff.md`、`AGENTS.md`，再动手。

## 日常

```bash
node scripts/dev-sync.mjs --check   # typecheck + 单测 + 构建，全绿再提交
npm run dev                         # http://localhost:3000
```

数据重建（只在需要时）：

```bash
npm --prefix tools install   # wpep 约 99MB，一次即可
npm run data:wm && npm run data:relics && npm run data:riven
```

悬浮窗：

```bash
# Windows
python -m pytest apps/overlay/tests && python apps/overlay/run_overlay.py
# macOS
./apps/overlay/macos/build.sh && open apps/overlay/macos/dist/VoidLensOverlay.app
```

## 规则

- 每段工作结束更新 `docs/handoff.md`（当前状态 / 下一步 / 已知坑）并提交，提交信息写清楚改了什么。
- warframe.market：可识别 UA、必须缓存、≤2.5 req/s（拍卖 ≤2 req/s），不镜像、不批量转售。
- 只读：不注入游戏、不模拟点击、不自动挂机。
- 不把 key/token 写进仓库；数据缺口要显式说明，不要补假数据。
- UI 中文 + 深色 Orbiter 风格，token 在 `apps/web/app/globals.css`，不用 Google Fonts。

## 当前优先级

1. 离线价格快照（每日快照 + 本地缓存 + 时效标签）
2. 悬浮窗 UI token 对齐
3. 紫卡估价词条分组
4. 永久部署平台（等用户选）
