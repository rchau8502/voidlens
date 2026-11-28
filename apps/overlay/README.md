# VoidLens Windows 悬浮窗（实验版）

奖励界面出现时按一个热键，识别 4 个奖励的中文名，并在置顶小窗里显示每个物品的 warframe.market 最低价与中位价。只读屏幕像素，不注入游戏、不模拟点击。

## 环境要求

- Windows 10 / 11（x64）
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

## 已知限制

- 只做识别与查价，不自动选择奖励、不自动交易。
- HDR / 系统缩放可能导致颜色与坐标偏差；如识别差，可先切回 SDR 或 100% 缩放。
- 多显示器时抓主屏；虚拟分辨率/超采样下奖励区比例可能偏，后续版本加区域校准。
- 价格来自 warframe.market 公开 API（只读，2 req/s，60 秒缓存），有延迟属正常。
- 首次运行 Windows SmartScreen 可能提示未知发布者：选「更多信息 → 仍要运行」。

## 本地构建

```bash
python -m pip install -r requirements.txt -r requirements-dev.txt
python -m pytest tests -q
pyinstaller --onefile --console --name VoidLensOverlay \
  --add-data "data/items.json;data" --collect-all winsdk run_overlay.py
```

`data/items.json` 由仓库根目录的 `node tools/build-overlay-index.mjs` 从 `apps/web/data/wm-items.json` 生成。

## 合规

只读取屏幕像素、EE.log 与本机物品索引；不发游戏输入、不改游戏文件。第三方工具的使用风险由使用者自行承担。
