# 交接文档（跨设备开发入口）

> 每次会话结束前更新「当前状态 / 下一步 / 已知坑」，并 commit。新设备先读这一页。

最后更新：2026-11-28

## 当前状态

- **网页版 v1 已上线可用**：中文查价（3,893 物品）、中英交易话术、遗物规划（772 个遗物、6 组奖励、期望白金）、紫卡词缀解析、紫卡拍卖估价、关于页、中文 404。
- **UI 已换成方向 A「轨道厅」**：青=交互、金=价值、76px 图标轨 + 移动端 5 tab，提交 54c5961。
- **悬浮窗**：Windows Python 版已发 release `overlay-v0.1.2`（exe 约 31MB）；macOS Swift 版可本地构建（`apps/overlay/macos/`）。两边都只读屏幕，OCR + 本地匹配 + WM 价格。
- **CI**：`.github/workflows/ci.yml`（Node 22 全量构建）、`overlay-windows.yml`（pytest + PyInstaller，tag `overlay-v*` 发 release）。
- **仓库**：`rchau8502/voidlens`（private），默认分支 `main`。
- **部署**：`apps/web` 已开 `output: 'standalone'` + `outputFileTracingRoot`，`Dockerfile` / `docs/deploy.md` 就绪；临时 trycloudflare 隧道已失效，公网暂无地址。

## 下一步（按优先级）

1. **离线模式**：价格快照（每日从 WM 拉最低价/P25/中位/在线数 → GitHub Release JSON）+ 本地缓存 + 时效标签（<15min 实时 / <6h 近期 / >24h 灰显）；随后 PWA。
2. 悬浮窗按 UI token 对齐（面板 94% 不透明、金线、金色价格）。
3. 紫卡估价：50 个正面词条收进「常用/更多」。
4. 部署：用户定「国内和国外都要」→ 单域名双线路（境外 Vercel / 境内港新 VPS，DNS 分线路）。资产已就绪：`Dockerfile`、`deploy/docker-compose.yml`、`deploy/nginx.voidlens.conf`、`scripts/vps-bootstrap.sh`、`.github/workflows/deploy-vps.yml`、`apps/web/app/api/health/route.ts`；详见 `docs/deploy.md`。**待用户提供 VPS + 域名**才能真上线；Dockerfile 未实测（本机无 Docker）。
5. Windows 实机验收 9 项（见 `docs/windows-overlay.md` 第 8 节）。
6. 数据缺口：28 个 2026 新遗物（wpep 0.6.13 无数据）；蓝图中文化用 dict.zh 模板拼接。

## 已知坑

- **TypeScript 7 移除了 `baseUrl`**：`apps/web/tsconfig.json` 不要再加，用了会 TS5102。
- **WM API 没有 CORS 头**：浏览器不能直连，必须走 `app/api/*` 服务端代理；`next export` 纯静态方案不可行。
- **WM 限速**：公开端点 3 req/s 文档值，实测第 4 个就可能 429，且 429 会持续 4–5 分钟；客户端已做令牌桶 + 退避 + 缓存，别绕过。
- **拍卖端点只有 v1**：`GET /v1/auctions/search`，固定 100 条、无分页，必须带可识别 UA（否则 Cloudflare 403）。
- **wpep 数据**：`tools/node_modules/warframe-public-export-plus` 约 99MB，不入 git；`npm --prefix tools install` 才能重建遗物数据。
- **悬浮窗依赖**：Windows 用 Python 3.12（winsdk 3.13 无 wheel）+ 系统中文 OCR 语言包；macOS 需要屏幕录制权限，ad-hoc 重新签名会重置 TCC。
- **macOS 抓屏**：`CGDisplayCreateImage` 在 macOS 15+ 已不可用，代码走 ScreenCaptureKit。
- **macOS npm 缓存**：本机 npm 默认缓存目录有 root 属主文件会 EPERM，必要时 `--cache /tmp/dsh-npm-cache`。

## 跨设备同步

```bash
git clone git@github.com:rchau8502/voidlens.git && cd voidlens
node scripts/dev-sync.mjs          # 拉最新 + 缺依赖时装依赖 + 打印状态
node scripts/dev-sync.mjs --check  # 额外跑 typecheck + 单测 + 构建
```

DS Bot 技能不在本仓库，统一放在 `rchau8502/codex-skills` → `personal-skills/`：

```bash
git clone git@github.com:rchau8502/codex-skills.git
python3 codex-skills/scripts/dsh_sync.py           # 装到 ~/.agents/skills
python3 codex-skills/scripts/dsh_sync.py --force   # 覆盖更新
```

提交前跑 `node scripts/dev-sync.mjs --check`，全绿再 push。

## 部署相关的坑（2026-11-30 补）

- **standalone 不含静态资源**：`next build` 产出的 `.next/standalone` 里没有 `.next/static` 和 `public/`，自托管时要手动拷进去，否则页面无 CSS/JS（Vercel 不需要）。
- **data 目录靠 tracing 进包**：`apps/web/data/*.json` 通过 `outputFileTracingIncludes: { '/api/**': ['./data/**'] }` 打进 standalone；新增数据文件必须改这里或确认已被引用。
- **monorepo 必须设 tracing 根**：`outputFileTracingRoot` 指向仓库根，否则 standalone 只打进 `apps/web`，`@voidlens/core` 缺失。
