# REA 运行记录：工具链升级与对 AlecaFrame 的可得性

日期：2026-11-30 · 机器：macOS（arm64）

## 1. 工具链升级

| | 之前 | 之后 |
| --- | --- | --- |
| Node | v22.21.0 | **v22.23.5**（`nvm install 22.23.5`，`nvm alias default 22.23.5`） |
| npm | 10.9.4 | 10.9.9 |
| REA | 跑不起来（要求 ≥22.23.4） | `npx rea-agents@latest` → **7.0.0** 正常启动 |

注：升级只影响 nvm 的 default 别名，旧版本 22.21.0 仍在磁盘上可回退；`voidlens` 项目本身仍在 22.21.0 下通过 CI（`engines` 未改）。

## 2. `rea doctor` 结果

`healthy: false`，原因与本次目标相关的是**缺少二进制分析引擎**（都不是 JS/Electron 分析必需）：

- `ghidra`：`GHIDRA_INSTALL_DIR` 未设置
- `ida`：`REA_IDA_MCP_CONFIG` 未设置
- `jadx`：`REA_JADX_MCP_JAR` 未设置
- `kuna`：`REA_KUNA_COMMAND` 未设置

可用的 provider 包含 `native-macos`、CDP 浏览器观察（`rea-cdp-browser`）与 JavaScript 静态分析，足够做 Web/Electron 目标。

## 3. 目标可得性：AlecaFrame 拿不到

AlecaFrame 是 **Windows + Overwolf 闭源扩展**。本机（macOS）没有它的安装产物，尝试从官方分发链路取包全部被拒：

| 尝试 | 结果 |
| --- | --- |
| `console-apps.overwolf.com/prod/apps/<uid>/manifest.json` | 403 AccessDenied |
| `owcdn.net/app/<uid>/manifest.json` | 403 AccessDenied |
| `api.overwolf.com/v2/apps/<uid>`、`/v1/apps/<uid>/versions`、`/v3/apps/<uid>` | 200 + `{"Error":"Not found"}` |
| `api.overwolf.com/v2/apps/updates?uid=…` | 200 + `{"Error":"Not found"}` |

结论：**没有产物就没有真正的逆向对象**，REA 再全也分析不了不存在的东西。

## 4. 实际跑通的一次 REA 分析（对官方文档站）

用 Playwright 起一个带 CDP 的无头 Chromium（`--remote-debugging-port=9333`）打开 `https://docs.alecaframe.com/`，然后：

```bash
rea list-browser-targets http://127.0.0.1:9333
# → target 235D88F5F983B7826C54D16B02622C48  https://docs.alecaframe.com/

rea analyze-web-bundle http://127.0.0.1:9333 235D88F5F983B7826C54D16B02622C48 \
  --detail summary --evidence_output /tmp/af-docs-evidence.json
```

结果（REA 自己报告的计数）：

- `scripts_observed: 7`，`scripts_analyzed: 7`，`parse_failures: 0`
- `routes: 1`，`endpoint candidates: 1`，`endpoints: 0`，`inferences: 3`
- `completeness.status: partial`（`visited_ast_nodes: 61572`）
- 证据包 23KB，已存 `docs/research/af-docs-evidence.json`（可用 `rea evidence-import` 校验）

这次分析证明 **CDP → REA → Evidence 这条管线在本机是通的**；但它分析的是文档站的前端 bundle，对「复刻 AF 功能」的价值有限——文档站不需要逆向。

## 5. 真要做 AF 的 REA 分析，需要在 Windows 上

1. 在 Windows 装 AlecaFrame（Overwolf 会把它解到
   `%LOCALAPPDATA%\Overwolf\Extensions\afmcagbpgggkpdkokjhjkllpegnadmkignlonpjm\<version>\`）。
2. 把该目录打 zip 拷到任意机器，跑：
   ```bash
   rea analyze-javascript-application <解压目录>
   rea capture-desktop-application           # 录交互流程，产出 checkpoint 与状态
   rea audit-release-exposure <目录>          # 看发布产物泄露了什么
   ```
3. 若要在本机做：用 Parallels/UTM 起 Windows 虚拟机装 AF，再把扩展目录拷出来——REA 的分析是静态的，不需要在 Windows 上跑。

## 6. 现状小结

- 工具链：已升级，REA 可用。
- 目标：AlecaFrame 仍不可得（闭源 + Windows 分发），所以「用 REA 逆向 AF」这一步**卡在取证环节**，不是工具问题。
- 已产出：一次真实 REA 分析（文档站）+ 证据包 + 本记录。
