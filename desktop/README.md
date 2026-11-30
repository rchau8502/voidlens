# VoidLens 桌面版（Electron 壳）

把线上站点装进一个常驻托盘的窗口，外加一个**无边框速查面板**（全局热键随时呼出）。

它**只是网页的容器**：不读游戏内存、不注入进程、不模拟键盘鼠标、不抓网络包——所有合规边界与网页版一致（见 `docs/risk-agreement.md`）。

## 运行

```bash
npm run desktop:install     # 首次，装 electron（约 100MB）
npm run desktop:start       # 打开主窗口（托盘常驻）
npm --prefix desktop run dev     # 指向本地 http://localhost:3000
npm --prefix desktop run local   # 同上，用 VOIDLENS_LOCAL=1
```

环境变量：

| 变量 | 作用 |
| --- | --- |
| `VOIDLENS_URL` | 覆盖加载地址（默认 `https://voidlens.vercel.app`） |
| `VOIDLENS_LOCAL=1` | 等价于 `VOIDLENS_URL=http://localhost:3000` |

命令行参数：`--panel` 启动即打开速查面板；`--remote-debugging-port=9222` 便于调试。

## 快捷键

| 快捷键 | 作用 |
| --- | --- |
| `Ctrl/Cmd + Alt + V` | 呼出/收起速查面板（420×660，置顶，失焦自动隐藏） |
| `Ctrl/Cmd + Alt + M` | 显示/隐藏主窗口 |

关闭主窗口只是收到托盘，真正退出用托盘菜单的「退出 VoidLens」。

## 已知限制

- **未打包**：现在只有开发形态（`electron .`），还没做 electron-builder 安装包与签名；macOS 未公证、Windows 未签名，分发前必须补。
- 没有自动更新（`electron-updater` 未接）。
- 面板加载的是网页 `/`，窄屏自动切到底部 tab 布局；还没做「游戏内 4 选 1 悬浮条」——那部分仍是 Python 悬浮窗（`apps/overlay/`）。
- 本机若设置了 `ELECTRON_RUN_AS_NODE=1`，`electron` 会退化成 node，需 `env -u ELECTRON_RUN_AS_NODE` 再启动。

## 验证（2026-11-30，macOS）

`env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron . --panel --remote-debugging-port=9222` 启动后：

- 主窗口 `page` 目标加载 `https://voidlens.vercel.app/`，截图渲染正常（2x，2560×1656）；
- `--panel` 打开 `/?panel=1` 目标，420 宽下移动端布局与底部 5 个 tab 均正常；
- Service Worker 已注册（`sw.js`）。
