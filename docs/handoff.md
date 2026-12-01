# 交接文档（跨设备开发入口）

> 每次会话结束前更新「当前状态 / 下一步 / 已知坑」，并 commit。新设备先读这一页。

最后更新：2026-11-30

## 当前状态

- **网页版 v1 已上线可用**：中文查价（3,893 物品）、中英交易话术、遗物规划（772 个遗物、6 组奖励、期望白金）、紫卡词缀解析、紫卡拍卖估价、关于页、中文 404。
- **UI 已换成方向 A「轨道厅」**：青=交互、金=价值、76px 图标轨 + 移动端 5 tab，提交 54c5961。
- **悬浮窗**：Windows Python 版已发 release `overlay-v0.1.2`（exe 约 31MB）；macOS Swift 版可本地构建（`apps/overlay/macos/`）。两边都只读屏幕，OCR + 本地匹配 + WM 价格。
- **CI**：`.github/workflows/ci.yml`（Node 22 全量构建）、`overlay-windows.yml`（pytest + PyInstaller，tag `overlay-v*` 发 release）。
- **仓库**：`rchau8502/voidlens`（2026-11-30 转为 public，MIT 许可 + NOTICE 数据声明），默认分支 `main`。
- **线上**：<https://voidlens.vercel.app> 已上线（Vercel Hobby，root dir `apps/web`，Project ID `prj_yhQEASOSydBbPTUbf2aLRsdF7Ks2`，团队 `richs-projects-646d2c36`）。health 返回 items 3893 / relics 772；五个页面 200、`/nope` 404；`/api/riven/auctions` 实测 77 样本。Deployment Protection 已关闭，否则全站 302 到 Vercel 登录。
- **部署**：定位为**公益项目**（不收费/不接广告/不卖数据 → Vercel Hobby 非商业条款合规）。网页托管在 Vercel（作者无服务器）；`apps/web/next.config.ts` 按 `process.env.VERCEL` 分流 standalone；`docs/deploy.md` 为 Vercel 主线 + 排错表 + 公益合规边界；`.github/workflows/uptime.yml` 每 30 分钟探活、失败开 issue（需仓库变量 `VOIDLENS_URL`）。

## 现状（2026-11-30 晚）

- 线上站：<https://voidlens.vercel.app>（Vercel Hobby，push 即部署）。**遗物接口 502 已修**（提交 fbdf0ca，557 条无 WM slug 的奖励会让 548/772 个遗物整页失败，现在缺 slug 跳过、单条失败降级为无价）。
- 仓库公开：<https://github.com/rchau8502/voidlens>，MIT（LICENSE + NOTICE），description/homepage/topics 已配。
- 宣传物料（提交 bed0054）：
  - 成片 `docs/promo/voidlens-promo-1080p.mp4`（1920×1080 / 30fps / 52s / 无音轨，六段：痛点 6.8s · 查价 13.2s · 遗物 8.3s · 紫卡 9.7s · 悬浮窗示意 9.4s · 片尾 5.1s）
  - 封面 `docs/promo/cover-1280x720.png`（2560×1440 渲染）
  - 发布物料 `docs/promo/upload.md`（B 站/YouTube 标题、简介、标签、时间轴、可选竖屏与英文版）
  - 片头片尾卡与实拍底图 `docs/promo/cards/`（title.html / end.html / cover.html / cover-shot.png）
- 录制工具（不进仓库）：Playwright 1.65.1 + chromium-1255，脚本在 `/tmp/promo/capture3.mjs`（c2/c3/c4 分别为查价/遗物/紫卡场景），字幕由脚本注入 fixed 层 + 渐变遮罩；`clips3/*.webm` VP9 源。
- 编码坑：Playwright 自带 ffmpeg 只有 libvpx-vp9 + webm 容器，**没有 libx264**；用 `pip install imageio-ffmpeg` 拿到的 `/opt/anaconda3/lib/python3.13/site-packages/imageio_ffmpeg/binaries/ffmpeg-macos-aarch64-v7.1` 才是全量 ffmpeg（libx264/aac）。

## 账号同步（2026-11-30 深夜开工，未在真机验证）

- 用户拍板：走 **Windows 内存读取**（AlecaFrame 同级）。当前没有可用的 Windows 机器，所以只做了能在 macOS 验证的部分。
- 关键做法（不是逆向整个背包结构）：游戏登录时会把 `?accountId=<24 hex>&nonce=<digits>` 写进内存；只读扫出这张票据，再请求 `https://api.warframe.com/api/inventory.php?accountId=…&nonce=…`（DE 官方 Companion 用的端点）拿完整账号快照（约 964KB）。比读结构稳，因为票据位置比结构稳定，数据也是权威的。
- 代码：`apps/overlay/voidlens_overlay/account.py`（票据正则 `scan_auth_tuple`、`parse_inventory`、`mastery_state`、`badge_text`、`redact`）、`warframe_memory.py`（Toolhelp 找进程 + VirtualQueryEx 遍历可读区 + ReadProcessMemory 分块 + urllib 取快照，`probe_only()` 只诊断）、`main.py`（`--account` 后台每 10 分钟同步、`--account-probe` 诊断、奖励行前缀「已精通/已拥有/未拥有」）。
- 口径：战甲/守护 90 万经验算满级，武器 45 万（启发式，只用于排序）。票据只存内存、不落盘、不进日志，异常先 `redact()`。
- 测试：`apps/overlay/tests/test_account.py` 10 项（票据三种写法、坏票据拒绝、repr 脱敏、快照解析、三态判定、redact），overlay 全套 35 项通过。
- 文档 `docs/account-sync.md`（流程、隐私、DE 政策边界、三步标定、排查表）；README / NOTICE / overlay README 已改口径为「不写游戏内存；可选账号同步」。
- 版本 0.2.0，tag `overlay-v0.2.0`（CI 打包 exe）。

**下一步（拿到 Windows 后按顺序）**：`--account-probe` 看能否找到票据 → `--account --debug` 看面板「账号已同步 · N 件」→ 对照游戏库存抽验 5 件 → 再补「套装缺件」与「紫卡清点」。

## 风险告知与护栏（v0.2.1）

- `docs/risk-agreement.md`：v1.0 告知书——做什么/绝不做什么/风险/用户承诺/撤回方式；程序首启 `--account` 弹同文确认（`--accept-risk` 免窗、`--revoke-consent` 撤回）。
- `voidlens_overlay/consent.py`：`AGREEMENT_TEXT` + `agreement_digest()`，记录 `version/accepted_at/text_sha256/platform` 存 `%APPDATA%\VoidLens\consent.json`（0600）；文本一改旧同意自动失效。
- `tests/test_safety_guards.py`：扫源码禁止 `WriteProcessMemory`/`VirtualAllocEx`/`CreateRemoteThread`/`SetWindowsHookEx`/`SendInput`/`keybd_event` 等 14 个 API；域名白名单只允许 `api.warframe.market`/`api.warframe.com`/`mobile.warframe.com`（+注释里的 github.com）；断言 `PROCESS_VM_READ` 且无 `0x1F0FFF`/`PROCESS_VM_WRITE`；断言 `redact()` 存在且被 memory 层调用。
- 测试 63 项（35 → 63：account 10、consent 10、safety 8 参数化）。
- 未做：只读权限自检打印、可审计日志、社区复核清单（都写进 risk-agreement 第六节）。

## 待做

1. **上传视频**（需要账号登录）：B 站 / YouTube，物料见 `docs/promo/upload.md`。
2. 成片可选加工：加 BGM（-22dB）、竖屏版、英文版（站点暂无 i18n）。
3. 正式版 = Electron/Tauri 一体化桌面应用（本地起服务 + 内置界面 + 悬浮窗 + 离线快照）。
4. 新增奖励/拍卖这类可空 slug 的批量查价，必须先判空 + 单条降级（本次 502 的教训）。

## 下一步（按优先级）

0. **正式版 = Electron/Tauri 一体化桌面应用**（2026-11-30 定案）：本地起服务、不依赖托管，用户电脑即伺服器；整合网页版界面 + 悬浮窗，内置价格快照做离线可用。名字定案 **VoidLens · 虚空透镜**；仓库已公开，宣传视频由本仓库自制（网页实拍 + 悬浮窗界面示意）。
1. **离线模式**：价格快照（每日从 WM 拉最低价/P25/中位/在线数 → GitHub Release JSON）+ 本地缓存 + 时效标签（<15min 实时 / <6h 近期 / >24h 灰显）；随后 PWA。
2. 悬浮窗按 UI token 对齐（面板 94% 不透明、金线、金色价格）。
3. 紫卡估价：50 个正面词条收进「常用/更多」。
4. ~~部署~~ **已完成（2026-11-30）**：<https://voidlens.vercel.app> 线上可用。Vercel Hobby、root dir `apps/web`、Git 已连 `main`（push 即部署，`Skip deployments when no changes` 开启，所以只改 docs 不会触发构建）。**坑**：`next`/`react` 写 `*` 会被 Vercel 误判为 Next 7 走 `now-build --lambdas` 旧路径而失败，已锁死 16.4.6/19.3.1；新项目默认开 Deployment Protection，关掉后才是公开站。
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

## 离线模式（2026-11-30，已完成并验证）

- 数据：`apps/web/data/price-snapshot.json`（1,009 个常查物品，173KB，`npm run data:snapshot` 生成，串行 320ms、429 退避、每 25 条落检查点、`--resume` 续跑）。
- 服务端：`/api/price` 失败自动回退快照（`source: "snapshot"`，`?mode=snapshot` 强制）；`/api/offline/snapshot` 静态输出全量快照；`/api/items?all=1` 输出精简物品索引。
- 客户端：`lib/client-cache.ts`（网络优先 + localStorage 回退 + `x-vl-from-cache` 识别重放）；`app/ui/data-freshness.tsx`（15min 实时 / 6h 近期 / 24h 当天 / 更久灰显）；离线时 `/` 用本地索引搜索（`searchLocalItems`）。
- PWA：`manifest.webmanifest` + `sw.js`（vl-v2）+ `public/icons/*`；`next dev` 不注册 SW。
- 实测（本地 production + Chromium）：断网重载有横幅；缓存物品出价 + 「缓存 · 刚刚」；未缓存物品明确报错；离线搜索命中；遗物详情离线可用。详见 `docs/offline.md`。
- 顺带修：查价页示例词「Forma 蓝图 / 皇家拐刃 Prime 刀刃 / 高阶 持久力」都不在索引里（WM 已无 Forma），换成 Mesa / 战刃 Prime 刀刃 / 持久力 Prime / 绝路。

**自动日更**：`.github/workflows/snapshot.yml` 每天 19:17 UTC 跑全量（实测 12 分钟），`scripts/snapshot-changed.mjs` 判定有无实质变化（忽略 `generatedAt`），有变化才由 `voidlens-bot` 提交 → 触发 CI + Vercel 重新部署。推送前会 `git fetch` + `merge -X ours origin/main` 再试（最多 3 次），避免别人同时推提交时非快进被拒（2026-11-30 真踩过，run 46512123105 抓取成功但 push 失败）。带 `--limit` 的调试运行**禁止提交**（防止部分快照覆盖全量）；`dry_run` 可只跑不交。首次端到端演练：run 46509585156 → 提交 c5fe156 → 线上快照 `generatedAt` 同步更新。

**遗留**：紫卡估价页未做离线缓存；快照覆盖 2,393 件（未覆盖的多为皮肤/场景/鱼等低频物品）；`sw.js` 改策略要升 `VERSION`。

## AlecaFrame 对位

`docs/parity.md` 按官网 14 个模块逐条标了「复刻 / 部分 / 未做」与证据。当前：完全复刻 2（遗物规划、紫卡找货），部分 4，未做 8。下一步优先做「账号库存视图」（一次覆盖 Foundry/Crafting/Mastery/Riven explorer/Set manager），因为库存已能零凭证解析，只差界面。

## 桌面版

**选型已改**：不再以 Electron 为主入口。桌面壳用 `apps/overlay/voidlens_overlay/desktop.py`（pywebview + 可选 pystray/pynput），
`python -m voidlens_overlay` 同时提供网页窗口与 `--overlay` 原生悬浮窗；`desktop/`（Electron）保留为可选，理由与对比见 `docs/desktop.md`。
macOS 13 实测主窗 1280×860 + 面板 420×660 渲染正常；Windows WebView2、托盘/热键、打包体积仍未验。

## 桌面版（Electron，可选，已降级）（Electron 壳，2026-11-30）

`desktop/`（独立子包，不在 npm workspaces 里，避免 CI 拉 100MB electron）：`main.cjs` 托盘常驻 + 全局热键（`Ctrl/Cmd+Alt+V` 面板、`+M` 主窗）+ 无边框置顶速查面板（420×660、失焦隐藏、Esc 收起、顶部 26px 可拖动条）+ 窗口位置记忆 + 单实例；`preload.cjs` 只暴露 `platform/chrome/electron`；`contextIsolation`/`sandbox` 开、`nodeIntegration` 关、外链走系统浏览器、`will-navigate` 限定同源。

试用：`npm run desktop:install` → `npm run desktop:start`；`npm --prefix desktop run dev` 指本地 3000；`--panel` 启动即开面板。CI 里只做 `node --check`（不装 electron）。实测 macOS：主窗与面板两个 CDP page 目标均正常渲染，面板触发 SW 注册。

坑：本机 shell 有 `ELECTRON_RUN_AS_NODE=1`，会让 `electron` 退化成 node（`--version` 打出 Node 版本），启动要 `env -u ELECTRON_RUN_AS_NODE`。
未做：electron-builder 打包/签名/公证、自动更新、面板里的 OCR 悬浮条（仍是 Python 那套）。
