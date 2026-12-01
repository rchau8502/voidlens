# VoidLens · 虚空透镜

**中文 Warframe 助手：中文查价、开核桃（遗物）期望值、紫卡词条解析与估价。**

[![CI](https://github.com/rchau8502/voidlens/actions/workflows/ci.yml/badge.svg)](https://github.com/rchau8502/voidlens/actions/workflows/ci.yml)
[![Overlay (Windows)](https://github.com/rchau8502/voidlens/actions/workflows/overlay-windows.yml/badge.svg)](https://github.com/rchau8502/voidlens/actions/workflows/overlay-windows.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**在线体验：<https://voidlens.vercel.app>**（免费、无需注册）

![首页](docs/screenshots/ui-home-desktop.png)

AlecaFrame 功能很强，但界面和开核桃识别都卡在英文客户端。VoidLens 解决的不是「翻译」，而是「中文客户端直接能用、开核桃那一刻给答案」。

## 能做什么

- **中文查价**：中文名 / 英文名 / slug 都能搜（3,893 个可交易物品），显示 warframe.market 最低价、中位价、求购价、在线卖家数，一键复制中英双语交易话术
- **遗物规划**：772 个遗物、每次开核桃的 6 组奖励全部中文显示；按完整 / 光辉精炼算期望白金（Σ 概率 × 在售中位价），标出最值奖励
- **紫卡词条解析**：粘贴拉丁名，还原中文词条顺序，按武器类别消歧
- **紫卡估价**：选武器 + 词条，查 warframe.market 紫卡拍卖一口价，给出最低 / P25 / 中位与异常单标注
- **离线可用**：断网也能查——每日价格快照（约 1,000 个常查物品）+ 浏览器缓存，角标标清「缓存 · X 分钟前」；可装成桌面应用（PWA）。见 [`docs/offline.md`](docs/offline.md)
- **Windows 悬浮窗（实验版）**：开核桃奖励界面按 `Ctrl+Alt+R`，自动 OCR 出四件奖励的中文名与价格，置顶显示

数据全部只读：不注入游戏、不自动点击、不代下单。悬浮窗可选「账号同步」，读游戏进程里的登录票据换取官方快照，判断奖励是否已拥有／已精通——默认关闭。

## 快速开始

**桌面版（推荐）**：

```bash
cd apps/overlay
python -m pip install -r requirements.txt -r requirements-desktop.txt
python -m voidlens_overlay          # 网页窗口 + 速查面板；加 --overlay 起原生 OCR 悬浮窗
```

**网页版**：直接开 <https://voidlens.vercel.app>，不用装任何东西。想装成桌面图标：Chrome / Edge 地址栏右侧点「安装」即可（PWA，断网可用）。

**Windows 悬浮窗**：到 [Releases](https://github.com/rchau8502/voidlens/releases) 下载 `VoidLensOverlay.exe`（单文件，双击即用，不需要 Python）。

- 前提：系统装了**中文 OCR 语言包**（中文版 Windows 一般自带；否则 设置 → 时间和语言 → 语言 → 中文(简体) → 语言选项 → 光学字符识别）。v0.1.3 起启动会自检，缺包会在浮窗顶部红字提示。
- 游戏需用**窗口化 / 无边框全屏**，独占全屏下浮窗不显示。
- 详细用法、限制与已知坑见 [apps/overlay/README.md](apps/overlay/README.md) 与 [docs/windows-overlay.md](docs/windows-overlay.md)。

## 项目结构

```
packages/core        WM v2 客户端（限速/缓存/single-flight）、中文物品索引、遗物估值、紫卡解析、OCR 匹配层
apps/web             Next.js 16 网页版（查价 / 遗物 / 紫卡 / 估价 + API routes）
apps/overlay         Windows 悬浮窗（Python 3.12 + Windows 自带 OCR）；macos/ 下有 Swift 参考实现
tools                数据构建：拉 WM 目录、由 warframe-public-export-plus 生成遗物与紫卡数据
```

## 数据

- `apps/web/data/wm-items.json`：warframe.market `/v2/items`（`Language: zh-hans`，3,893 条，含中英文名）
- `apps/web/data/relics.json`：warframe-public-export-plus 的遗物表 + WM 物品反查，772 个遗物、4,634 条奖励
- `apps/web/data/riven.json`、`packages/core/src/data/riven-zh.json`：紫卡词条与前后缀中文映射
- `apps/web/data/price-snapshot.json`：每日价格快照（`npm run data:snapshot`，约 1,009 个常查物品，离线兜底）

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
npm test           # 38 项单测（core + web）
npm run build
node scripts/dev-sync.mjs --check   # typecheck + 单测 + 构建
```

需要 Node 22+。悬浮窗要 Python 3.12（`winsdk` 在 3.13 没有 wheel）。

## Roadmap

- **v1（已完成）**：网页版中文查价 + 遗物规划 + 紫卡解析/估价，已上线
- **v2（进行中）**：~~离线模式（价格快照 + 缓存 + 时效角标 + PWA）~~ 已完成；桌面版改成 **Python + pywebview 单入口**（`python -m voidlens_overlay`，同时开网页窗口和原生悬浮窗），Electron 壳保留为可选项，见 [`docs/desktop.md`](docs/desktop.md)。剩 Windows 悬浮窗真机验收。
- **v3**：WM 账号只读绑定 + 用户确认后逐条上架/改价；国服 `trade.wf.qq.com` 只读参考

## 合规与免责

- 只读取屏幕 / 公开 API / 官方导出数据；**不注入游戏进程、不写游戏内存、不自动点击、不宏、不挂机**（DE 第三方政策红线）
- 可选「账号同步」（默认关闭）：`--account` 只读地扫出游戏自己写进内存的登录票据，向 DE 官方 Companion 端点要一份账号快照；`--account-local` 则完全离线——直接解析内存里已有的库存 JSON，不发任何请求。用来标注奖励「已拥有／已精通」。票据不落盘、不进日志；首次启用要过[风险告知确认](docs/risk-agreement.md)，`--revoke-consent` 可撤回。细节见 [`docs/account-sync.md`](docs/account-sync.md)
- 遵守 warframe.market API Rules：可识别 UA、本地缓存、限速、不镜像整站
- 本项目是非官方粉丝作品，与 Digital Extremes 无关；Warframe 及相关名称是其商标
- 价格来自玩家挂单，仅供参考；交易盈亏自负

## 许可

代码以 [MIT](LICENSE) 发布。第三方数据与商标声明见 [NOTICE](NOTICE)。
