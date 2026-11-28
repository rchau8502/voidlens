# VoidLens UI 风格调研

日期：2026-11-27 · 调研人：Chief · 状态：方向待定（未动代码）

## 0. 结论先说

- 现在的界面是「深色 + 金 + 紫」的通用暗色，没有 Warframe 的骨架：紫色和金色在抢同一个「强调色」位置，衬线标题偏编辑感，数据区没有数字排版。
- AlecaFrame 的做法值得抄结构、不值得抄皮肤：左侧图标轨 + 顶部标签 + 卡片网格 + 遗物奖励四卡横排，信息密度高但配色是它自己的深紫品牌色。
- Warframe 自己的视觉语言（Orbiter UI）是：炭黑/石墨底、青色能量描边、Orokin 金色装饰、细线框、字距拉开的全大写小标题、曲线包边。
- 建议：**以 Warframe 的 Orbiter 语言做骨架，用战术数据面板的密度做表格，青色只给交互/激活，金色只给价值/装饰**。三个候选方向在 §4，推荐方向 A。

## 1. 现状诊断（apps/web）

| 项 | 现状 | 问题 |
| --- | --- | --- |
| 底色 | `--bg #0b0b10`，卡片 `#14141d` / `#1b1b27` | 层级只靠一点点亮度差，卡片和背景粘在一起 |
| 强调色 | 金 `#d8b25c` + 紫 `#9b7bff` | 两个强调色抢注意力；紫色更接近 AlecaFrame 品牌色，不像 Warframe |
| 字体 | 标题宋体栈，正文系统无衬线 | 宋体在 Windows 回退成中易宋体，笔画细、屏显脏；标题像杂志不像工具 |
| 布局 | 1040px 单列，sticky header | 数据页（遗物/估价）偏窄，表格被挤；没有导航层级 |
| 组件 | 圆角卡片 + 描边 chip | chip 没有激活态规范，badge 颜色语义不统一（异常/存疑/在线） |
| 数字 | 普通字体 | 价格列不对齐，扫读成本高 |

结论：不是「换个配色」能解决的，需要一套 token + 组件规范，四个页面和悬浮窗共用。

## 2. 参照拆解

### 2.1 AlecaFrame（结构参照）

来源：官网截图 `OverlayRewards.png`、`relic.png`、`mainTest.png`、`riven.png`（本地 `/tmp/afimg/`）。

- **主界面**：左侧 64px 图标轨（图标 + 小字标签），顶部一行标签页，主体是 2–4 列卡片网格，卡片内是物品立绘 + 状态点（绿勾已拥有、紫标签分类、金色皇冠）。右侧可折叠的 Timers & Events 栏，用紫色小标题分组。
- **遗物规划**：两列卡片，每张卡左侧遗物图标 + 数量徽标，中间名字 + 期望白金（两个数：完整/光辉），右侧 6 个奖励圆形小图标（已拥有打绿勾）。选中卡是金色描边 + 轻微外发光。
- **奖励悬浮窗**：屏幕下方四张横排卡，物品立绘占主体，卡内有「Not crafted / 0/1」紫色小标签，底部是该奖励的白金总价（21/137/48）；选中的卡是白色描边。整体是半透明深色卡 + 细边。
- **紫卡浮层**：左侧竖排面板，紫底绿条（属性条）+ 金色数值，下方 Similar rivens 网格。

可抄：左侧图标轨、四卡奖励横排、状态徽标、选中卡描边逻辑、期望值放右侧双列。
不抄：紫色品牌色、Overwolf 的窗口 chrome、密集小字（中文更吃字号）。

### 2.2 Warframe Orbiter UI（视觉语言）

来源：[Curio 的 Orbiter UI 风格指南](https://designbycurio.com/learn/warframe-orbiter-ui)。

- 炭黑/石墨底是「船体」，不是空白画布；深色负责分隔与氛围。
- 青色/蓝绿是「能量」：只出现在边缘、选中、激活处，有方向性，不铺满。
- Orokin 金是「遗物/仪式」：细金线、卷草纹、包边；用来说明价值与地位，不做大面积填充。
- 曲线包边 + 细发光边：面板像嵌在船体里的仪器。
- 字体：细体、字距拉开的全大写小标题，像刻在控制面上的标签；正文克制。
- 关键原则：**金色和青色分工**——金=价值/装饰/框架，青=激活/连接/状态。

### 2.3 Warframe.market / 市场工具（数据参照）

来源：[wfm-themes 贡献指南](https://docs.warframe.market/docs/contributing/wfm-themes/)。

- 主题质量的硬指标：正文对比度、买卖状态可区分、在线/离线点、focus 可见、表格/卡片/侧栏一致。
- 市场页的核心是「行」：物品、单价、数量、卖家状态、信誉；密度高、对齐严。
- 对我们：价格表要用等宽数字 + 右对齐 + 状态点；在线状态用绿点，不用整行染色。

### 2.4 中文游戏工具（本地化参照）

- 常见做法：思源黑体/苹方做正文，标题用同族粗体而不是宋体；中英混排时英文用拉丁字体、数字用 tabular。
- 中文界面里小字低于 12px 会糊；悬浮窗在游戏画面上更需要 13–14px 起。
- 不用 Google Fonts（国内加载失败），字体栈本地化：`"PingFang SC", "Noto Sans SC", "Microsoft YaHei", system-ui`。

## 3. 设计原则（拟）

1. **深色是船体，不是背景**：用 3 级表面（bg / panel / raised）+ 1px 线，别靠阴影堆层级。
2. **青色只做交互**：hover、focus、选中、加载、在线——一处只能有一个青色焦点。
3. **金色只做价值**：白金价格、稀有度、关键数字；不做按钮底色。
4. **中文用无衬线**：标题同族 600，字距 0.02em；全大写只给拉丁短词（VOIDLENS / RELICS）。
5. **数字等宽右对齐**：价格、期望值、百分比全部 `font-variant-numeric: tabular-nums`。
6. **密度分层**：列表页紧凑（行高 36–40），详情页舒展（卡间距 16–24）。
7. **悬浮窗与网页同 token**：同一套色值/圆角/字号，悬浮窗只做「更暗、更小、更亮」的局部覆盖。

## 4. 三个方向

### 方向 A：「轨道厅」Orbiter + 战术数据（推荐）

炭黑底 + 细金线框架 + 青色交互，表格密度高但不拥挤。

- 底色 `#0a0c10`，面板 `#10141a`，浮起 `#161c24`，线 `rgba(255,255,255,.08)`，金线 `rgba(201,162,39,.35)`
- 交互青 `#5ad1e6`，价值金 `#d8b25c`（比现在更暖一点），正文 `#e8e4da`，次要 `#a7a294`
- 稀有度：铜 `#b08d57` / 银 `#c7ccd4` / 金 `#d6b25e` / 白金 `#9fe8f2`
- 结构：左 64px 图标轨（桌面）+ 顶栏品牌与状态；卡片 10px 圆角、顶部 1px 金线渐变；主按钮青色描边、hover 才填充
- 气质：像 Orbiter 里的终端，不像通用 SaaS。风险：金色用多会腻，需要严格限制在价格与稀有度。

### 方向 B：「数据舱」Tactical Panel（更像 AlecaFrame 的干净版）

石墨底 + 单一琥珀金强调，去掉紫色，全部精力放在表格与状态。

- 底色 `#0d0f13`，面板 `#141821`，线 `rgba(255,255,255,.07)`，强调 `#e0a93f`
- 无青色；在线用绿点、异常用红描边、存疑用琥珀
- 左轨改成顶部横向 tab；卡片更方（6px），表格行 hover 用 4% 白
- 气质：工具感最强、开发量最小、和悬浮窗最容易统一。风险：缺少 Warframe 辨识度，容易被当成另一个 WM 客户端。

### 方向 C：「轻量高对比」Utility

近黑底 + 只有金色一个强调，极简 chrome，为「一眼扫价格」服务。

- 底色 `#08090c`，面板 `#0f1116`，无渐变无装饰，字号加大（正文 15px）
- 价格用 20px 金色粗体，状态用小圆点
- 气质：快、清楚、手机上最好用。风险：品牌感弱，紫卡/遗物页会显得空。

## 5. 推荐：A 的骨架 + B 的表格纪律

- 外壳、导航、卡片、hero 用 A（Orbiter）；
- 表格、筛选、状态点、数字排版用 B（数据舱）；
- 悬浮窗按 A 的 token 缩小：面板 `rgba(10,12,16,.94)`、1px 金线、价格金色、置信度徽标；
- 紫色只保留一个用途：紫卡相关（词缀/紫卡估价）的弱提示，不再做全局强调色。

## 6. Token 草案（CSS 变量）

```css
:root {
  /* surfaces */
  --bg: #0a0c10;
  --panel: #10141a;
  --panel-2: #161c24;
  --line: rgba(255, 255, 255, 0.08);
  --line-strong: rgba(255, 255, 255, 0.16);
  --line-gold: rgba(201, 162, 39, 0.35);

  /* ink */
  --ink: #e8e4da;
  --ink-2: #a7a294;
  --ink-3: #6f6b62;

  /* accents */
  --cyan: #5ad1e6;        /* 交互 / 激活 / 在线 */
  --cyan-dim: #2a6f7d;
  --gold: #d8b25c;        /* 价值 / 稀有度 / 关键数字 */
  --gold-soft: rgba(216, 178, 92, 0.14);

  /* states */
  --green: #69d18f;
  --amber: #e0a93f;
  --red: #e07a72;

  /* rarity */
  --bronze: #b08d57;
  --silver: #c7ccd4;
  --gold-r: #d6b25e;
  --platinum: #9fe8f2;

  /* geometry */
  --r-chip: 6px;
  --r-card: 10px;
  --r-panel: 14px;
  --container: 1180px;

  /* type */
  --font-sans: 'PingFang SC', 'Noto Sans SC', 'Microsoft YaHei', system-ui, sans-serif;
  --font-mono: 'SF Mono', 'JetBrains Mono', ui-monospace, monospace;
}
```

字号：display 30/600、h1 24/600、h2 18/600、body 14/1.65、small 12、micro 11（仅徽标）、数字 14–20 tabular。

## 7. 组件规范（要落地的）

1. **TopBar**：左 brand（`VOIDLENS` 拉丁字距 0.18em + 透镜图标），中间 nav，右侧状态（`WM · 在线` / 缓存时间）。
2. **NavRail（≥1024px）**：5 项，图标 18px + 标签 11px；激活 = 左侧 2px 青线 + 金色标签；移动端收成底部 5 个 tab。
3. **Card**：`--panel` 底、1px `--line`、顶部 1px 金线渐变（透明度 0→.35→0）；hover 只改描边为 `--line-strong`，不做位移。
4. **PriceTable**：表头 11px 大写色 `--ink-3`；行 40px；价格列右对齐 tabular；`在线` 绿点 + 文案；`异常` 红描边 badge；sticky 表头。
5. **Chip**：默认 1px line、`--ink-2`；激活 = 金色文字 + `--gold-soft` 底；禁用降低透明度不改布局。
6. **Badge**：`在线`（绿点）、`存疑`（琥珀描边）、`异常`（红描边）、稀有度（四色描边）。
7. **Empty / Loading**：骨架屏 1.2s shimmer；空态一句中文 + 下一步动作（示例 chip）。
8. **Focus**：`outline: 2px solid var(--cyan); outline-offset: 2px`，全站统一。
9. **悬浮窗**：同 token，面板 94% 不透明、1px 金线、价格金色 20px、置信度 badge、首次加载文案。

## 8. 页面级改造清单

- **首页**：hero 改成「大搜索 + 结果卡」；结果卡左侧图标/名称（zh + en 小字），右侧价格三列（最低/P25/中位）+ 在线数，底部话术复制按钮；下面「最近查询」空态示例。
- **遗物**：桌面改左右分栏（左列表 360px + 右详情），详情顶部遗物名 + 纪元 chip，四个精炼档的期望值横向条；奖励行用图标 + 稀有度描边；移动端单列。
- **紫卡解析**：输入框下方实时拆词 chip（前缀/后缀分色），结果卡展示 3 条属性 + 武器类别；未识别词用琥珀。
- **紫卡估价**：武器组合框 + 词条 chips，统计条（最低/P25/中位/在线）用 4 个 metric；表格带 R 等级与异常 badge。
- **关于**：三段文案 + 数据来源列表 + 合规说明。
- **悬浮窗**：按 §7.9 对齐；奖励四卡横排，卡内价格总和金色。

## 9. 验收标准

- 正文对比度 ≥ 4.5:1，大字号 ≥ 3:1（用 WebAIM 公式抽查 10 组）。
- 390px 宽无横向滚动；表格在窄屏改为卡片行。
- 键盘 Tab 能走完搜索 → 结果 → 复制；focus 可见。
- 价格列 `tabular-nums` 对齐；数字不因字体回退错位。
- 无 Google Fonts 请求；首屏字体只加载系统栈。
- 1600 / 390 两个宽度截图对比通过。

## 10. 参考

- Curio：Warframe Orbiter UI 风格指南 https://designbycurio.com/learn/warframe-orbiter-ui
- AlecaFrame 官网截图（OverlayRewards / relic / riven / mainTest）https://alecaframe.com/
- AlecaFrame 文档（功能与 overlay 说明）https://docs.alecaframe.com/overlays/overview.html
- Warframe.market 主题贡献指南（对比度与状态可读性）https://docs.warframe.market/docs/contributing/wfm-themes/
- NGA 长评（中文用户对 AF 的实际评价）https://ngabbs.com/read.php?tid=47351013

## 11. 落地记录（方向 A）

- token 全量替换：`apps/web/app/globals.css`（青=交互、金=价值、ink-3 对比度从 3.69:1 提到 5.27:1）。
- 外壳：`apps/web/app/layout.tsx` + `apps/web/app/ui/nav-links.tsx`——桌面 76px 图标轨（激活项青线+青光）、移动端底部 5 tab、顶栏「VOIDLENS 虚空透镜」与只读状态。
- 首页：eyebrow、搜索框、空态三张入口卡（遗物/紫卡解析/紫卡估价）、结果面板 metrics 与中英话术。
- 遗物：纪元 chips、加载骨架屏、右侧空态卡、稀有度四色、EV 金色大数字、表格等宽数字。
- 紫卡估价：三口径信息卡（只算一口价/异常剔除/限流缓存）、select 与 primary 按钮改用 token、异常 badge、表格属性正绿负红。
- 紫卡解析：空态卡 + 词条明细沿用面板。
- 关于：三块 panel 统一金线顶边。
- 截图：`docs/screenshots/ui-home-desktop.png`、`ui-relic-detail.png`、`ui-price-table.png`、`ui-home-mobile.png`。
- 验证：390 宽五个页面 `scrollWidth === innerWidth`；正文对比度抽查 ≥4.5:1；`next build` 通过。

待办：悬浮窗按同 token 对齐（面板 94% 不透明 + 金线 + 金色价格）；紫卡估价正面词条 50 个全展开，下一版收进「常用/更多」。
