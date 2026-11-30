# 使用风险告知与承诺（v1.2）

> 这份文档不是法律合同，是把边界说清楚的一份确认单。
> 程序首次启用 `--account` 时会把同样内容弹给你，你点「我已阅读并同意」才会继续；
> 同意记录只存在本机（`%APPDATA%\VoidLens\consent.json`），`--revoke-consent` 随时删。

## 一、工具做什么

| 能力 | 读什么 | 默认 |
| --- | --- | --- |
| 开核桃识别 | 屏幕像素（Windows OCR） | 开 |
| 自动触发 | `EE.log`（游戏自己写的日志） | 可选 `--auto` |
| 账号同步（官方快照） | 游戏进程内的登录票据（`PROCESS_VM_READ`） | **默认关**，`--account` 才开 |
| 账号同步（零凭证） | 游戏进程内已有的库存 JSON（`PROCESS_VM_READ`） | **默认关**，`--account-local` 才开；**不发任何请求** |

账号同步的链路就三步：只读扫内存拿到游戏自己写入的 `accountId + nonce` → 请求 DE 官方
Companion 账号端点 `api.warframe.com/api/inventory.php` → 解析库存快照，给奖励标
「已精通 / 已拥有 / 未拥有」。

## 二、工具绝不做什么（代码里有护栏测试兜底）

| 红线 | 说明 |
| --- | --- |
| 不写游戏内存 | 不调用 `WriteProcessMemory` / `VirtualAllocEx` / `VirtualProtectEx` |
| 不注入 | 不 `CreateRemoteThread`、不 `SetWindowsHookEx`、不 `SetThreadContext`、不 `QueueUserAPC` |
| 不模拟输入 | 不 `SendInput` / `keybd_event` / `mouse_event` / 不驱动 UI 自动化 |
| 不改游戏 | 不改游戏文件、不拦包改包、不绕过反作弊或校验 |
| 不自动执行游戏动作 | 不做宏、不自动点击、不自动任务、不挂机 |
| 不上传账号数据 | 出站只允许 `api.warframe.market`（查价）与 `api.warframe.com`（你自己的快照） |
| 不持久化凭证 | 票据只在内存里；异常日志先过 `redact()` 遮掉 24 位 hex 与 nonce |

这些不是口头承诺：`apps/overlay/tests/test_safety_guards.py` 会扫描全部源码，
出现上述 API、或出现白名单以外的域名、或 `PROCESS_ALL_ACCESS`，CI 直接红。

## 三、风险，如实说

1. DE 不禁「只读辅助」，但也**不为任何第三方工具背书**；第三方工具始终是灰色地带，
   最坏情况下账号可能被处罚。
2. 账号端点没有公开文档，DE 可随时改动或封禁这类请求；被封时表现是「拿不到快照」。
3. 我们做的隔离能把风险压到和 AlecaFrame 同级甚至更低（只读、默认关闭、不注入、
   不自动化、限速、脱敏），但**无法承诺零风险**，也不对封号造成的损失负责。
4. 你如果在这份代码上二次开发去做自动化/挂机，风险和责任都归你，与本项目无关。

## 四、你需要承诺

1. 不修改本工具去实现自动化、宏、挂机或任何代替你操作游戏的行为。
2. 不用于账号共享、代练、脚本工作室。
3. 出现异常（崩溃、封禁提示、可疑请求）立刻停用并向项目反馈。
4. 你已年满 13 岁，或已获得监护人同意。

## 五、同意、撤回与举证

- 同意记录：`{"version","accepted_at","text_sha256","platform"}`，文本指纹对应本文的
  `AGREEMENT_TEXT`，文本一改（哪怕加一句话）旧同意自动失效并重新询问。
- 撤回：`VoidLensOverlay.exe --revoke-consent`，记录删除、账号同步立即失效。
- 无图形界面/批量部署：`--accept-risk` 直接记录同意（不会静默跳过）。
- 不想碰游戏进程：不加 `--account` / `--account-local` 即可，识别与价格功能完全不受影响。
- 想碰但不想联网：用 `--account-local`，它只读内存里的库存 JSON，出站请求为 0。
- 想整体关掉：`--disable-memory-read`（或 `VOIDLENS_NO_MEMORY=1`）立刻让内存读取不可用。
- 被 DE / 社区要求停用时：关闸 + 从 release 撤下 exe，即可在一分钟内自证「已停」。

## 六、我们还能怎么把风险再压低（接下来可做）

- **只读权限自检**：启动时打印实际请求的 access mask，让用户/社区可复核。
- **票据零缓存的证明**：把 `redact()` 的单测扩成「内存 dump 里不含票据」的集成测试。
- **可审计日志**：每次同步记录「读了哪个进程、请求了哪个域名、返回多少字节」，
  不含任何凭证，用户可自查。
- **社区复核**：仓库公开、MIT、护栏测试进 CI，任何人都能验证上面每一条。
