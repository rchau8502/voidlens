# VoidLens Windows 悬浮窗（实验版）

奖励界面出现时按一个热键，识别 4 个奖励的中文名，并在置顶小窗里显示每个物品的 warframe.market 最低价与中位价。只读屏幕像素，不注入游戏、不模拟点击。

加上 `--account`（默认关闭）还能同步你自己的仓库，把「已精通／已拥有／未拥有」标在价格前面——见 [`docs/account-sync.md`](../../docs/account-sync.md)。

## 环境要求

- Windows 10 / 11（x64）
- 本地构建用 Python 3.12（winsdk 自 3.13 起没有预编译 wheel，CI 固定 3.12）
- 中文 OCR 语言包：
  设置 → 时间和语言 → 语言 → 中文(简体) → 语言选项 → 安装「光学字符识别」。
  没装时程序会提示，英文界面会回退英文引擎。
- 游戏画面用「窗口化」或「无边框全屏」。独占全屏（exclusive fullscreen）下抓不到画面。

## 用法

下载 `VoidLensOverlay.exe` 后双击，或：

```bat
VoidLensOverlay.exe              :: 手动模式：奖励界面按 Ctrl+Alt+R
VoidLensOverlay.exe --auto       :: 读 EE.log，奖励选择界面出现时自动识别
VoidLensOverlay.exe --debug      :: 额外打印 OCR 原始行，排查识别问题
VoidLensOverlay.exe --no-prices  :: 只识别，不请求价格
```

- `Ctrl+Alt+R`：识别当前屏幕中央的奖励区
- `Esc`：隐藏小窗；再按热键会重新识别并显示
- 拖动标题栏移动小窗，`✕` 退出
- 结果里的「识别存疑」表示 OCR 只拿到名字的一部分或匹配分数不是 high，请以游戏画面为准

## macOS 版本（实验）

同一套匹配与定价口径的 Swift 实现，用来在没有 Windows 的机器上验证流程（Warframe 没有 macOS 客户端，真机使用请用 Windows 版）。

```bash
cd apps/overlay/macos
./build.sh                 # 生成 dist/VoidLensOverlay.app
open dist/VoidLensOverlay.app
```

- `Ctrl+Alt+R` 识别鼠标所在那块屏幕中央的奖励区（可用 `--hotkey ctrl+alt+t` 换键），`Esc` 隐藏；小窗置顶、可拖动。
- 首次识别前需要在 系统设置 → 隐私与安全性 → 屏幕与系统音频录制 里允许 VoidLensOverlay（macOS 14+）。**勾选后必须退出并重新打开程序**才会生效。
- 构建脚本用 ad-hoc 签名；每次重新构建后签名会变，可能需要重新授权屏幕录制。分发给其他人需要用固定的 Developer ID 签名。
- 首次识别要加载系统 OCR 模型，约 20 秒，之后单屏约 1 秒。
- 无窗口自测：

```bash
./build/VoidLensOverlay --image /tmp/test.png --items ../data/items.json --json --no-prices
```

- OCR 用系统 Vision（中文识别随系统语言包提供）；首次识别要加载模型，约 20–30 秒，之后单屏约 1 秒。
- 其余限制与 Windows 版相同。

## 已知限制

- 只做识别与查价，不自动选择奖励、不自动交易。
- HDR / 系统缩放可能导致颜色与坐标偏差；如识别差，可先切回 SDR 或 100% 缩放。
- 多显示器时抓鼠标所在的那块屏；虚拟分辨率/超采样下奖励区比例可能偏，后续版本加拖框校准。
- `Ctrl+Alt+R` 被其他程序占用时不会崩溃：窗口会提示热键不可用，可用「重新识别」按钮或 `--hotkey ctrl+alt+t` 换键。
- 缺少中文 OCR 语言包时直接报错并给安装指引，不回退英文引擎（英文引擎读中文只会输出乱码）。
- 价格来自 warframe.market 公开 API（只读，2 req/s，60 秒缓存），有延迟属正常。
- 首次运行 Windows SmartScreen 可能提示未知发布者：选「更多信息 → 仍要运行」。

## 本地构建

```bash
python -m pip install -r requirements.txt -r requirements-dev.txt
# 想要「桌面窗口 + 悬浮窗」一个入口，再加：
python -m pip install -r requirements-desktop.txt
python -m pytest tests -q
pyinstaller --onefile --console --name VoidLensOverlay \
  --add-data "data/items.json;data" --collect-all winsdk run_overlay.py
```

`data/items.json` 由仓库根目录的 `node tools/build-overlay-index.mjs` 从 `apps/web/data/wm-items.json` 生成。

## 合规

只读取屏幕像素、EE.log 与本机物品索引；`--account` 模式下额外以只读方式读游戏进程内存里的登录票据（不写、不注入、不加钩子），用于换取你自己的账号快照。不发游戏输入、不改游戏文件。第三方工具的使用风险由使用者自行承担。
