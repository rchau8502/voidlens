# 向 Digital Extremes 询问第三方工具态度（草稿）

> 目的：不是求「批准」（DE 官方明确说不会发布 approved 列表），而是留一份
> 「我们主动问过、并如实说明了技术边界」的记录。真要发，走
> [support.warframe.com](https://support.warframe.com) 工单，或 forums.warframe.com 的
> Players Helping Players / Feedback 区，附上仓库链接与下面这份技术事实表。

## 英文询问信（可直接用）

> Subject: Third-party companion tool (read-only, open source) — request for guidance
>
> Hello,
>
> I maintain VoidLens (https://github.com/rchau8502/voidlens), a free, open-source,
> non-commercial companion web app for Chinese-speaking Tenno. It shows warframe.market
> prices in Chinese and plans Void Fissure rewards. I am writing to ask for guidance on
> two optional desktop features, and I will follow whatever answer you give.
>
> What it does:
> - Reads the screen (Windows OCR) to identify the four reward cards while a relic is
>   being opened; no game input is sent.
> - Optionally reads the game process memory with PROCESS_VM_READ only, to show whether
>   the player already owns/mastered a reward.
>
> What it never does: it does not write to game memory, inject DLLs, hook APIs, simulate
> keyboard/mouse input, automate gameplay, modify game files, or intercept network
> traffic. The memory-read features are off by default and require explicit consent.
>
> I understand the official position is "use at your own risk" and that you do not
> publish a list of approved software. I am not asking for an endorsement — I would like
> to know whether the optional memory-read feature crosses a line you would prefer we
> remove, so I can remove it before wider distribution.
>
> Thank you for your time.

## 随信技术事实表

| 项目 | 事实 |
| --- | --- |
| 许可证 | MIT，源码公开，可审计 |
| 商业化 | 无收费、无广告、无赞助回报（公益项目） |
| 读取范围 | 屏幕像素、`EE.log`、可选 `PROCESS_VM_READ` 内存 |
| 写入/注入 | 无（CI 护栏测试：`apps/overlay/tests/test_safety_guards.py`） |
| 输入模拟 | 无（不 `SendInput`、不宏、不挂机） |
| 网络出站 | 仅 `api.warframe.market`（价格）、`api.warframe.com`（可选、用户自己的快照） |
| 凭证处理 | 票据只在内存，不落盘、不进日志；零凭证模式完全不发请求 |
| 默认状态 | 内存读取默认关闭，首启需阅读风险告知并同意 |

## 不要做的事

- 不要伪装 UA、不要冒充 Overwolf 客户端去读 GEP 数据——那会从「灰色」变成「违规」。
- 不要在信里承诺「绝不封号」或要求豁免；DE 不会给，问了反而显得不懂政策。
- 不要群发/刷论坛；一次工单 + 一次社区帖足够，重复打扰只会适得其反。

## 提交记录

| 日期 | 渠道 | 编号 | 状态 | 备注 |
| --- | --- | --- | --- | --- |
| 2026-11-30 | support.warframe.com | **#4423378** | open | 分类 Community / Marketing or Community Outreach，平台 PC；正文即 `docs/de-ticket.txt` 的 BODY 段，附件三个公开链接。 |

回信到来后：若是「可以用/自行承担风险」→ 保留默认关闭 + 同意门，把回信原文存到 `docs/de-reply-<date>.md` 并在 README FAQ 引用；若是「请移除」→ 删 `--account` / `--account-local` / `warframe_memory.py`，保留 OCR 与网页功能，用 `--disable-memory-read` 做过渡，release notes 说明原因。
