# 在 Windows 上用 REA 逆向 AlecaFrame

目标：拿到 AlecaFrame（Overwolf 扩展）的静态分析证据，产出「界面元素 / 字段 / 数据来源」清单，用于 VoidLens 的功能对位。

> 为什么必须在 Windows：AF 是 Windows + Overwolf 应用，包只落在 Windows 的 `%LOCALAPPDATA%\Overwolf\Extensions\` 下；官方 CDN/API 对匿名请求一律 403/404。REA 的分析本身是静态的，拿到包之后在哪个系统跑都行。

## 一、准备（一次性）

1. 装 Node LTS **≥ 22.23.4**（推荐 22.23.5）：
   ```powershell
   winget install OpenJS.NodeJS.LTS
   node -v
   ```
2. 确认 AlecaFrame 已装过并**至少启动过一次**（否则 Overwolf 不会把扩展解到本地）。

## 二、收集扩展包

在本仓库的 `tools/rea-windows/` 目录打开 PowerShell：

```powershell
powershell -ExecutionPolicy Bypass -File .\collect-alecaframe.ps1
```

它会：
- 找到 `%LOCALAPPDATA%\Overwolf\Extensions\afmcagbpgggkpdkokjhjkllpegnadmkignlonpjm\`
- 选版本号最大的子目录
- 打包到桌面：`alecaframe-ext-<版本>.zip`（打印文件数与体积）

## 三、跑 REA

```powershell
powershell -ExecutionPolicy Bypass -File .\run-rea.ps1 -Zip "$env:USERPROFILE\Desktop\alecaframe-ext-<版本>.zip"
```

它会依次执行并把输出都存到 `%USERPROFILE%\rea-work\rea-out\`：

| 文件 | 内容 |
| --- | --- |
| `doctor.txt` | 环境自检（缺 Ghidra/JADX 不影响 JS 分析） |
| `analyze.txt` | 终端摘要（脚本数、路由、端点、推断数、完整度） |
| `alecaframe-evidence.json` | 完整证据包（这是重点） |
| `exposure.txt` | 发布面审计（源码/调试符号是否泄漏） |

最后自动打包成桌面上的 `voidlens-rea-out.zip`。

## 四、回传

把 `voidlens-rea-out.zip` 发回来即可。**只发这个**——不要发 Overwolf 扩展原包（体积大且没必要），也不要发任何账号/日志文件。

## 五、我拿到之后会做什么

1. `rea evidence-import` 校验证据包；
2. 从证据里抽「窗口/面板/字段/事件」结构，和 `docs/parity.md` 的 14 项逐条对位；
3. 补出 AF 的隐藏行为（例如它到底怎么算紫卡评分、库存管理怎么分组），写进对位文档，再排实现顺序。

## 排错

- `找不到 AlecaFrame 扩展目录`：AF 没装或没启动过；也确认 Overwolf 不是便携版。
- `Node 版本过低`：`node -v` 必须 ≥ 22.23.4。
- `npx` 首次很慢：在下载 `rea-agents`（约几十 MB），耐心等。
- 分析超时：把 `run-rea.ps1` 里的 `--detail summary` 改成 `--detail complete` 会更大更慢，一般不需要；如果要限制范围，可加 `--source-path`。
