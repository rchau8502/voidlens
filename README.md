# VoidLens · 虚空透镜

中文 Warframe 助手：**中文查价、交易话术、遗物开核桃期望值**。

**线上地址：<https://voidlens.vercel.app>**（免费、公益，无需注册；部署在 Vercel iad1，国内访问偏慢）

做这个项目的原因很简单：AlecaFrame 功能强，但界面和开核桃识别卡在英文；中文用户要的不是翻译版，是「中文客户端直接能用、开核桃那一刻给答案」。

## 现在能做什么

- **中文查价**：中文名 / 英文名 / slug 都能搜（3,893 个可交易物品），显示 warframe.market 最低价、中位价、求购价、在线卖家数
- **交易话术**：一键复制中英双语私聊模板，省去中英转换
- **遗物规划**：772 个遗物，每次开核桃的 6 组奖励全部中文显示；按完整 / 光辉精炼计算期望白金（Σ 概率 × 在售中位价），标出最值奖励

数据全部只读：不注入游戏、不自动点击、不代下单。

## 技术结构

```
packages/core
  src/wfm/         warframe.market v2 客户端：令牌桶限速（2.5 req/s）、缓存 + single-flight、429/509 重试
  src/data/        中文物品索引：中文名 / 英文名 / slug / gameRef 搜索
  src/relics/      遗物期望值计算（官方概率表：完整/优良/无瑕/光辉）
apps/web            Next.js 16 网页版（查价 + 遗物规划 + 3 个 API route）
tools               数据构建：拉 WM 目录、由 wpep 生成遗物数据
```

## 数据

- `apps/web/data/wm-items.json`：warframe.market `/v2/items`（`Language: zh-hans`，3,893 条，含中英文名）
- `apps/web/data/relics.json`：warframe-public-export-plus 的遗物表 + WM 物品反查，772 个遗物、4,634 条奖励

更新数据：

```bash
npm --prefix tools install   # 首次，wpep 约 99MB
npm run data:wm
npm run data:relics
```

已知缺口：28 个 2026 年新遗物在 wpep 0.6.13 里还没有数据；Forma 蓝图等不可交易奖励按 0 白金计入期望。

## 开发

```bash
npm ci
npm run dev        # http://localhost:3000
npm test
npm run build
```

## 跨设备继续开发

仓库：`rchau8502/voidlens`（private）。新设备：

```bash
git clone git@github.com:rchau8502/voidlens.git && cd voidlens
node scripts/dev-sync.mjs          # 拉最新 + 缺依赖时装依赖 + 打印下一步
node scripts/dev-sync.mjs --check  # typecheck + 单测 + 构建
```

DS Bot 技能统一放在技能仓库 [`rchau8502/codex-skills`](https://github.com/rchau8502/codex-skills)，用它的 `scripts/dsh_sync.py` 同步到本机。

给 AI 代理的说明在 [AGENTS.md](AGENTS.md)，当前进度与坑在 [docs/handoff.md](docs/handoff.md)；每段工作结束更新 handoff 再提交。

## 界面

![首页](docs/screenshots/ui-home-desktop.png)
![遗物详情](docs/screenshots/ui-relic-detail.png)

## 合规

- 只读取屏幕/公开 API 与官方导出数据，不注入游戏进程，不自动点击、按键或挂机（DE 第三方政策红线，自动化操作会 2035）
- warframe.market 遵守其 API Rules：可识别 UA、缓存、限速、不镜像整站

## Roadmap

- v1（当前）：网页版中文查价 + 遗物规划
- v2：Windows 悬浮窗，中文客户端直接 OCR 识别开核桃奖励屏并实时给价（方案见 [docs/v2-ocr-overlay.md](docs/v2-ocr-overlay.md)；OCR 文本→物品匹配层已在 `packages/core/src/ocr/match.ts` 实现）
- v3：WM 账号只读绑定 + 用户确认后逐条上架/改价；国服 trade.wf.qq.com 只读参考

## Windows 悬浮窗（实验版）

`apps/overlay` 是一个独立的 Python 桌面程序：奖励界面按 `Ctrl+Alt+R`（或用 `--auto` 读 EE.log 自动触发），
截取屏幕中央奖励区 → Windows 自带中文 OCR → 匹配物品 → 置顶小窗显示 warframe.market 最低价/中位价。

- 只读屏幕与日志，不注入游戏、不自动点击
- Windows 构建由 GitHub Actions `overlay-windows.yml` 产出 `VoidLensOverlay.exe`
- 使用说明与限制见 [apps/overlay/README.md](apps/overlay/README.md)
- macOS 版（Swift + Vision + ScreenCaptureKit，用于无 Windows 机器上验证流程）在 `apps/overlay/macos`，`./build.sh` 生成 `.app`
