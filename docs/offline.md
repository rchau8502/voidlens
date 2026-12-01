# 离线模式（价格快照 + PWA）

> 目标：断网、warframe.market 抖动、或用户在地铁里打开时，仍然能看到「上次同步的价格」，并清楚知道它不是实时价。

## 组成

| 层 | 文件 | 作用 |
| --- | --- | --- |
| 数据 | `scripts/snapshot-prices.mjs` → `apps/web/data/price-snapshot.json` | 每日抓一次「遗物奖励 ∪ Prime 部件/套装 ∪ 赋能」共约 1,000 个 slug 的订单统计 |
| 服务端降级 | `apps/web/app/api/price/route.ts` | WM 失败时自动回退快照，响应带 `source: "snapshot"` 与 `asOf`；`?mode=snapshot` 可强制走快照 |
| 快照接口 | `apps/web/app/api/offline/snapshot/route.ts` | 把全量快照发给浏览器缓存（`Cache-Control: max-age=300, swr=86400`） |
| 客户端缓存 | `apps/web/lib/client-cache.ts` | 网络优先、失败回退 localStorage，记录 `asOf`；`prefetchSnapshot()` 首次访问时把快照拉进本地 |
| 时效展示 | `packages/core/src/offline/index.ts` + `apps/web/app/ui/data-freshness.tsx` | 15 分钟 = 实时 / 6 小时 = 近期 / 24 小时 = 当天 / 更久 = 灰显；文案「缓存 · 12 分钟前」 |
| PWA | `apps/web/public/sw.js` + `manifest.webmanifest` + `public/icons/*` | 导航网络优先、API 网络优先回退缓存（命中缓存时加 `x-vl-from-cache: 1`）、静态资源缓存优先；可安装到桌面 |
| 离线搜索 | `/api/items?all=1` + `packages/core/src/offline/searchLocalItems` | 全量 3,893 个物品名索引（约 400KB）进 localStorage，断网时按中文/英文/slug 本地搜索 |

## 重新生成快照

```bash
node scripts/snapshot-prices.mjs            # 约 1,009 个 slug，320ms 间隔，约 13 分钟
node scripts/snapshot-prices.mjs --limit 20 # 冒烟
node scripts/snapshot-prices.mjs --out /tmp/s.json --gap 200
```

- 限速：串行 + 320ms（≈3 req/s），429 退避 5s × 3 次；失败条目跳过，不影响整体。
- 产物约 0.3–0.6 MB，随提交进入 git，构建时被 `/api/offline/snapshot` 内联（`force-static`）。

## 时效口径

| 距上次同步 | 角标 | 颜色 |
| --- | --- | --- |
| ≤ 15 分钟 | 实时 · 3 分钟前 | 青绿 |
| ≤ 6 小时 | 6 小时内 · 2 小时前 | 青绿 |
| ≤ 24 小时 | 24 小时内 · 8 小时前 | 金 |
| > 24 小时 | 超过 24 小时 · 2 天前 | 灰 |

缓存命中时统一显示「缓存 · X 前」并附一行说明「不含最新订单，联网后重新查询即可刷新」，避免用户把旧价当真。

## 坑

- **Service Worker 只在 production 注册**（`process.env.NODE_ENV !== 'production'` 直接 return），否则 `next dev` 会被旧壳缓存缠住。
- 改了 `sw.js` 记得改 `VERSION`（`vl-v1` → `vl-v2`），否则老客户端永远用旧策略。
- 快照是「常查物品」，不是全量 3,893 件；查不到时 `/api/price?mode=snapshot` 返回 503 并提示「暂无该物品的离线快照」，前端照常提示联网。
- 快照里的 `onlineSellers` 是生成时刻的在线数，离线显示要当成「历史在线数」，不能拿来判断现在有没有人在线。

## 验证记录（2026-11-30，本地 production build + Chromium）

| 场景 | 结果 |
| --- | --- |
| 联网查价 | 角标「实时 · 刚刚」，localStorage 写入 `vl.cache./api/price?slug=…` |
| 首次访问预取 | `vl.cache./api/offline/snapshot`（1,009 条）与 `vl.cache./api/items?all=1`（3,893 条）落盘 |
| 断网重载首页 | 顶部金色横幅「离线模式 · 显示上次缓存的价格」；Service Worker 用缓存的壳渲染 |
| 断网查已缓存物品 | 重放缓存并改写 `x-vl-from-cache`，角标「缓存 · 刚刚」，面板下方提示「不含最新订单」 |
| 断网查快照内物品 | 客户端直接用已预取的每日快照渲染（`source: 'snapshot'`，角标「快照 · N 小时前」，注明不含最新订单） |
| 断网查快照外物品 | 明确报错「离线，且这件物品没有本地缓存」，不会静默空白 |
| 断网搜索物品 | 本地索引命中 6 条，提示「离线搜索：在本地缓存的 3,893 个物品名里找」 |
| 断网看遗物 | 列表与「古纪 A5」详情（开一次期望 13.0p）全部可用，角标「缓存 · 刚刚」 |

顺带修了一个语义错误：「实时 / 缓存」之前只按距今天数判断，导致断网时缓存命中却显示「实时」；现在同时看 `x-vl-from-cache` 与 `navigator.onLine`。

## 自动日更（GitHub Actions）

`.github/workflows/snapshot.yml`：每天 `19:17 UTC`（北京次日 03:17）跑 `node scripts/snapshot-prices.mjs --gap 320`（2,394 件实测约 20 分钟，`timeout-minutes: 60`），再用 `scripts/snapshot-changed.mjs` 判断是否「有实质变化」——比较时忽略 `generatedAt` 与 `count`，所以只是抓取时间不同不会污染历史。

- 有变化 → 机器人（`voidlens-bot`）提交 `apps/web/data/price-snapshot.json` 并推送；推送同时触发 CI 与 Vercel 重新部署，线上快照随之更新。
- 无变化 → 不提交、不重新部署，保持仓库安静。
- 手动触发：Actions → **Refresh price snapshot** → Run workflow，可选 `limit`（只跑前 N 件做调试，**带 limit 时永不提交**）与 `dry_run`（只跑不提交）。
- 权限只用 `GITHUB_TOKEN`（`permissions: contents: write`），不需要任何 secret；`concurrency` 保证同一时间只有一个快照任务。
- 判断逻辑本地可复现：`npm run data:snapshot:check`（退出码 0 无变化 / 1 有变化，配合 `GITHUB_OUTPUT` 输出 `changed`/`summary`）。

## 已知限制

- 快照覆盖 2,393 个常用物品（2,394 个 slug 里 1 个当前无在售单）（遗物奖励 ∪ Prime ∪ 全部 MOD ∪ 赋能），未覆盖的多为皮肤/场景/鱼等低频物品；其余物品联网才有价。
- 日更任务依赖 `scripts/snapshot-prices.mjs` 与 WM 的可用性；连续 429 会退避重试，失败则本次红色，下次照常。
- 紫卡估价页（`/riven/price`）暂未做离线缓存——拍卖数据变化快，缓存意义小；断网时该页会提示请求失败。
- Service Worker 首装需要一次联网访问；`next dev` 下不注册。
