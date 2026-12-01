# AlecaFrame 功能对位（复刻清单）

> 目标：把 AlecaFrame（下称 AF）的**每一个模块**都对照一遍，标清「已复刻 / 部分 / 未做」，并给出证据与缺口。
> 状态口径（借用 REA 的结论分级）：**复刻** = 有可用的中文界面且实测通过；**部分** = 数据或底层能力在，界面/流程不全；**未做** = 没有实现。

AF 的功能清单来自官网 <https://alecaframe.com/> 的 Features 区（2026-11 快照），共 14 项。

| # | AF 模块 | AF 的能力 | VoidLens 状态 | 证据 | 缺口 |
| --- | --- | --- | --- | --- | --- |
| 1 | Foundry helper | 铸造计时、物品/资源进度、解锁状态 | **未做** | 账号库存已在 `apps/overlay/voidlens_overlay/warframe_memory.py` 解析（`Recipes`/`PendingRecipes`） | 没有 Foundry 视图；缺「还差什么材料」的计算 |
| 2 | Warframe/Weapon details | 属性、掉落来源、部件 | **部分** | 物品页 `/` 有中文名与价格；`packages/core` 有 `ItemIndex` 与 `gameRef` | 没有属性面板、没有掉落表（wpep 的 drops 数据未接 UI） |
| 3 | Crafting trees | 配方树、缺件高亮 | **未做** | — | 需要配方图 + 库存对照 |
| 4 | Inventory manager | 一键上架 WM | **未做** | `packages/core` 有 WM 写单客户端（`POST /v2/order`） | 无库存 UI；写单按计划必须「用户确认后逐条」 |
| 5 | Relic planner | 按遗物看奖励与收益 | **复刻（更强）** | `/relics`：772 个遗物、6 组奖励全中文、完整/光辉期望白金（`/api/relics?slug=`），含离线缓存 | 缺 28 个 2026 新遗物；无「按缺口推荐遗物」 |
| 6 | Set manager | 套装完成度、一键卖整套 | **部分** | `/` 可查「XXX 一套」价格 | 没有「接近完成的套装」计算与批量上架 |
| 7 | Relic overlay | 开核桃四选一悬浮 | **部分** | `apps/overlay/`（Windows）：OCR → 中文名 + 价格 + 已精通/已拥有 | 未在 Windows 真机验收；OCR 准确率未标定 |
| 8 | Riven overlay | 查看紫卡时显示评分/同类价/最佳词条 | **未做** | 紫卡解析 `packages/core/src/riven`、估价 `/riven/price` 已有 | 没有「查看紫卡时触发」的悬浮层 |
| 9 | Mastery helper | MR 提升清单 | **部分** | 账号同步能算「已精通」（`account.mastery_state`） | 没有 MR 清单界面、没有「下一步该练什么」 |
| 10 | Riven explorer | 整理自己的紫卡、批量上架 | **未做** | 账号里 `RawUpgrades` 可拿紫卡 | 没有紫卡库存视图 |
| 11 | Riven finder | 按词条找在售紫卡 | **复刻** | `/riven/finder`（本轮）：武器 + 正/负词条 AND、只看一口价/在线、价格排序、复制话术、跳 WM | 无「订阅式提醒」（那是 #12） |
| 12 | Riven sniper | 有匹配紫卡上架就通知 | **未做** | — | 需要轮询 + 桌面通知；WM 拍卖 2 req/s、缓存 90s |
| 13 | Stats & trading history | 白金/信用币/杜卡德收支 | **未做** | — | 需要交易记录来源（WM 订单历史 + 游戏内数据） |
| 14 | Trading analytics | 交易伙伴、最赚物品 | **未做** | — | 依赖 #13 的数据底座 |

## 现状总结

- **完全复刻 2 项**（遗物规划、紫卡找货），其中遗物规划在数据完整度与中文上超过 AF。
- **部分 4 项**（物品详情、套装管理、开核桃悬浮、精通助手），底层数据已具备，缺界面/流程/真机验证。
- **未做 8 项**，集中在「账号库存 → 视图」这条链（Foundry / 树 / 库存 / 紫卡库 / 精通）与「通知/统计」两条链。

## 建议的复刻顺序（按「复用已有数据」排）

1. **账号库存视图**（一次做完 1/3/9/10/6）：库存已经能零凭证解析，先把 `Suits`/`Weapons`/`Recipes`/`RawUpgrades` 渲染成「已拥有 / 缺件 / 可精通 / 紫卡列表」，再挂到 `/me` 页面。这是 AF 使用频率最高的一块。
2. **紫卡悬浮层**（#8）：复用 `/riven/price` 的解析与估价，接 Windows 截图触发。
3. **Riven sniper**（#12）：服务端轮询 + 本地通知，注意 WM 限流（2 req/s、缓存 90s）。
4. **一键上架**（#4/#6）：写单必须逐条确认 + 显示价格与税费，默认关闭。
5. **交易统计**（#13/#14）：最后做，数据来源最脏。

## 关于 REA

REA（reverse-engineer-anything）在本机跑不起来：要求 Node ≥ 22.23.4（本机 22.21.0），且它是给**二进制/JS 应用**做逆向的分析器，而 AF 是 Windows + Overwolf 扩展，本机没有安装产物。上面的对位用的是 REA 的方法（列 checklist → 逐项取证 → 标 observation/inference/unknown），不是它的工具。若要做真正的二进制级复刻分析，需要在 Windows 上装 AF 并升级 Node 后跑 REA。
