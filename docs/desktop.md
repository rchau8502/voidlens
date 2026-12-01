# 桌面形态：为什么是 Python 壳（以及 Electron 的下场）

> 目标：一个入口，同时有「网页查价」和「Windows 原生悬浮窗」，安装体积和启动速度不拖后腿。

## 三种壳的对比（实测/估算）

| | Python + pywebview（当前选型） | Electron（`desktop/`，保留为可选） | Rust / Tauri |
| --- | --- | --- | --- |
| 复用现有能力 | OCR / 截屏 / 只读内存 100% 复用 | 只能装网页，悬浮窗仍是 Python | 全部重写 |
| 安装包 | 40–60MB（含 OCR 依赖） | 100MB+ | 3–8MB |
| 冷启动 | 1–2s | <1s | <1s |
| 内存 | 80–120MB | 150–250MB | 30–60MB |
| 中文 OCR | 现成最优（系统 OCR / PaddleOCR） | 无（还是调 Python） | 要自己接 ONNX，工期最长 |
| 杀软误报 | 需签名 + 白名单申报 | 同样要签名，概率略低 | 最低 |

## 结论

短期用 **Python + pywebview**：界面复用线上站（系统 WebView2 / WKWebView，不打包 Chromium），逻辑复用现有悬浮窗，一个入口起两个窗口。Electron 壳保留在 `desktop/`，作为「只想装个网页容器」的可选方案；等真正要「单 exe、签名分发、自动更新」时再评估 Rust/Tauri（届时现有 Python OCR 管线可以当对拍基准）。

## 用法

```bash
cd apps/overlay
python -m pip install -r requirements.txt -r requirements-desktop.txt
python -m voidlens_overlay                # 桌面窗口（默认线上站）
python -m voidlens_overlay --local        # 指向 http://localhost:3000
python -m voidlens_overlay --panel        # 启动即打开速查面板
python -m voidlens_overlay --overlay      # 原生 OCR 悬浮窗（原 run_overlay.py）
python -m voidlens_overlay --account-probe # 账号票据诊断（Windows）
```

- 热键：`Ctrl/Cmd + Alt + V` 速查面板，`Ctrl/Cmd + Alt + M` 主窗口（需要 pynput；macOS 要在「辅助功能」里授权）。
- 托盘只在 Windows 上创建（pystray `run_detached` 在 macOS 上不可靠）。
- 地址优先级：`--url` > `VOIDLENS_URL` > `--local` > 线上站；只接受 http/https。

## 截图

主窗口（1280×860）：

![桌面主窗口](screenshots/desktop-shell-main.png)

速查面板（420×660，无边框置顶，`--panel`）：

![速查面板](screenshots/desktop-shell-panel.png)

## 已验证 / 未验证

- macOS 13 实测：主窗 1280×860 + 面板 420×660（无边框置顶、失焦不隐藏——这点与 Electron 版不同）渲染正常，站点在 WebKit 下样式无异常。
- 未验证：Windows WebView2 下的渲染（需要真机）；托盘与热键的实际触发；打包成 exe 后的体积与启动。

## 安全边界

桌面壳只开窗口加载网页，不读游戏内存、不注入、不模拟输入；OCR 与只读内存能力仍然只在 `--overlay` 模式里，且默认关闭（见 [`risk-agreement.md`](risk-agreement.md)）。
