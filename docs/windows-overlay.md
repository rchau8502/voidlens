# Windows 悬浮窗：用法、环境依赖与限制

> 对应代码：`apps/overlay/`（Python 3.12 / Tkinter / Pillow / Windows 自带 OCR）。
> 本文的 API 结论均对照微软官方文档核验（链接见文末），但**没有在 Windows 实机跑过**；打包前按第 8 节 smoke test 逐项验。
> 最后更新：2026-11-28。

---

## 1. 它是什么

遗物奖励界面的中文识别悬浮窗：屏幕截图 → 裁出四张奖励卡 → Windows 自带 OCR → 用物品索引做候选集纠错 → 右侧浮窗显示四件奖励的中文名（P1 加卖单价格）。热键手动触发，或监听 `EE.log` 里的奖励界面事件自动触发。

只读屏幕、只置顶一个窗口、只注册一个全局热键：不注入游戏、不改游戏文件、不模拟输入。

## 2. 用法

```powershell
cd apps/overlay
python -m pip install -r requirements.txt
python run_overlay.py               # 手动模式；--auto 读 EE.log，--debug 打印 OCR 行
```

1. 首次启动自检（v0.1.3 起）：读 `OcrEngine.available_recognizer_languages`，没有中文引擎就在浮窗顶部**红字**标出「缺中文 OCR 包，中文会识别成乱码 / 没找到系统 OCR 引擎」，并给出装包路径；识别时仍按 `zh-Hans` → `zh-Hant` → `en-US` 回退（英文引擎读中文会出乱码）。自检只是提前把问题说清楚，不阻塞启动。
2. 进游戏，画面设为「窗口化」或「无边框全屏」（独占全屏下悬浮窗不可见，见第 9 节）。
3. 开核桃进入四选一奖励界面。
4. 按热键（默认 `Ctrl+Alt+R`）或等日志自动触发（`--auto`，默认读 `%LOCALAPPDATA%\Warframe\EE.log`）；浮窗出现在右下角，列出四张卡。
5. 置信度低的卡显示候选，点一下可改选；`Esc` 隐藏，`✕` 退出；拖标题移动窗口。
6. 价格列显示卖单最低价 / P25 / 中位价 / 在线卖家数（WM 只读，2 req/s、60 秒缓存）。

## 3. 环境依赖

| 项 | 要求 | 说明 |
| --- | --- | --- |
| 系统 | Windows 10 1809+ / Windows 11，x64 | ARM64 未验证；Win7/8 不支持 |
| Python | 3.12（CI 现用） | winsdk 支持 3.8–3.12；PyWinRT 4.x 支持 3.11–3.15；3.13+ 必须用 PyWinRT |
| Pillow | ≥10.0 | 截图与 PNG 编解码 |
| OCR | 现状 `winsdk` 1.0.0b10（cp38–cp312）；迁移目标 `winrt-runtime` 4.2.1 + `winrt-Windows.Media.Ocr`、`winrt-Windows.Graphics.Imaging`、`winrt-Windows.Globalization`、`winrt-Windows.Storage.Streams` | winsdk 停更于 2022；PyWinRT 拆分包是维护中的替代（3.11–3.15），缺类型会报 `ModuleNotFoundError` 并提示装哪个包 |
| OCR 语言包 | `Language.OCR~~~zh-cn~0.0.1.0` | 系统默认只装显示语言的 OCR；英文系统要手动装中文包 |
| 打包 | PyInstaller ≥6.0 | 用 PyWinRT 时自带 hook，无需 `--collect-all`；用 winsdk 时 CI 的 `--collect-all winsdk` 是保险 |
| 运行库 | VC++ 2015–2022 Redistributable | PyWinRT wheel 依赖 |
| 可选加速 | `dxcam` 0.3.0（+ numpy） | v2 用；v1 的 `PIL.ImageGrab` 够用 |

安装 OCR 语言包（管理员 PowerShell）：

```powershell
Add-WindowsCapability -Online -Name "Language.OCR~~~zh-cn~0.0.1.0"
# 离线机器：挂载 FOD ISO 后加 -Source D:\LanguagesAndOptionalFeatures
```

图形界面路径：设置 → 时间和语言 → 语言和区域 → 中文(简体) → 语言选项 → 可选功能 → 光学字符识别。

### 3.1 关于 `winsdk`：能跑，但已停更

`requirements.txt` 锁的是 `winsdk>=1.0.0b9`。`winsdk` 最后一版 **1.0.0b10（2022-01）**，wheel 覆盖 CPython 3.8–3.12（含 win_amd64/arm64），之后没有更新：

- **Python 3.12 及以下**：`winsdk` 能装能跑，CI 现在用 3.12 没问题。
- **Python 3.13+**：没有 wheel，只有 sdist，缺 WinRT 工具链基本构建失败 —— 届时必须迁到 PyWinRT 4.x。
- PyWinRT 4.x 拆分包：`winrt-runtime` 4.2.1（MIT），Python 3.11–3.15，x86/x64/ARM64；每个命名空间一个包，装用到的即可，别装 `[all]`（会拉 80+ 个包）。

迁移就是改 import：

```diff
- from winsdk.windows.media.ocr import OcrEngine
+ from winrt.windows.media.ocr import OcrEngine
```

建议：v1 先不动（3.12 能装能跑，CI 也是 3.12），但把「Python 不升 3.13、窗口期迁移 PyWinRT」写进 README，避免以后被动。

### 3.2 线程与 apartment

- 纯后台进程（现在的 `ocr.py` 在 worker 线程里 `asyncio.run`）不用管 apartment，线程会自动加入 MTA。
- 只有创建 WinUI/XAML 窗口的 UI 线程需要先 `init_apartment(ApartmentType.SINGLE_THREADED)`；Tkinter 窗口不算 WinRT UI，不需要。
- 若以后引入 pywin32/comtypes，它们导入时会把当前线程设成 STA，导致 `get()/wait()` 抛 `RuntimeError`；先 `sys.coinit_flags = 0` 再导入。
- STA 线程上不能阻塞等异步操作，只能 `await`（PyWinRT 的 `IAsyncOperation` 支持 await）。

## 4. OCR API 核验（Windows.Media.Ocr）

```python
from winrt.windows.globalization import Language
from winrt.windows.media.ocr import OcrEngine

engine = OcrEngine.try_create_from_language(Language("zh-Hans"))
if engine is None:                      # 语言包缺失返回 None，不抛异常
    raise SystemExit("缺中文 OCR 语言包")

langs = [lang.language_tag for lang in OcrEngine.available_recognizer_languages]
```

要点：

- `try_create_from_language(Language("zh-Hans"))`：`zh-Hans` / `zh-Hant` 是 BCP-47 标签，不是 `zh-CN`。
- 找不到语言包时返回 **null**，不是异常 —— 所以「英文引擎兜底」会静默产出乱码，必须显式判断并报错。
- `recognize_async(SoftwareBitmap)` → `OcrResult`；结构是 `result.lines[]`，每行 `.text`，每行 `.words[]`，每个词 `.bounding_rect`（x/y/width/height）。
- `OcrEngine.max_image_dimension` 是运行时只读属性；超过就等比缩小再识别。
- 输入必须是非压缩位图 `SoftwareBitmap`：统一转 `Bgra8`（`BitmapAlphaMode.Ignore`），或转 `Gray8`；其它格式先 `SoftwareBitmap.Convert`。
- 单引擎只认一种语言；中文引擎对英文/数字也有一定识别力，但别指望它认英文物品名。

建议的喂图路径（比现在「PNG → BitmapDecoder」少一次编解码）：

```python
import asyncio
from winrt.windows.graphics.imaging import BitmapAlphaMode, BitmapPixelFormat, SoftwareBitmap
from winrt.windows.storage.streams import DataWriter

async def ocr_bgra(engine, frame):      # frame: numpy HxWx4，BGRA
    h, w = frame.shape[:2]
    writer = DataWriter()
    writer.write_bytes(frame.tobytes())
    bitmap = SoftwareBitmap.create_copy_from_buffer(
        writer.detach_buffer(), BitmapPixelFormat.BGRA8, w, h, BitmapAlphaMode.IGNORE
    )
    return await engine.recognize_async(bitmap)

result = asyncio.run(ocr_bgra(engine, frame))
```

识别质量建议：奖励卡先放大 2×、转灰度、拉对比度；只裁名字区域，别把图标和边框喂进去；游戏字体有发光描边，二值化阈值别太狠。

## 5. 热键 API 核验（RegisterHotKey）

```python
import ctypes
from ctypes import wintypes

MOD_CONTROL, MOD_ALT, MOD_NOREPEAT = 0x0002, 0x0001, 0x4000
WM_HOTKEY = 0x0312

user32 = ctypes.windll.user32
if not user32.RegisterHotKey(None, 1, MOD_CONTROL | MOD_ALT | MOD_NOREPEAT, 0x52):  # R
    raise RuntimeError("热键被占用")
msg = wintypes.MSG()
while user32.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
    if msg.message == WM_HOTKEY and msg.wParam == 1:
        on_hotkey()
```

要点：

- `hWnd = NULL` 时 `WM_HOTKEY` 投递到**调用线程**的消息队列，所以必须跑 `GetMessage` 循环；`hotkey.py` 已有独立线程 + 消息循环，写法正确。
- `MOD_NOREPEAT`（Vista+）防止按住重复触发，建议总是带上。
- `id` 范围 `0x0000–0xBFFF`，同一进程内唯一。
- 注册失败返回 0（组合被别的程序占用、或 hWnd 属于别的线程）；必须提示用户并可改键，不能只抛异常。
- `F12` 保留给调试器，永远注册不上；`Win+*` 组合归系统，别用。
- 与游戏按键冲突：全局热键优先，但某些游戏用 raw input 仍会收到；`Ctrl+Alt+R` 这类组合冲突概率低。

## 6. 悬浮窗与 DPI

### 6.1 窗口样式

```python
GWL_EXSTYLE = -20
WS_EX_LAYERED     = 0x00080000
WS_EX_TRANSPARENT = 0x00000020   # 点击穿透
WS_EX_NOACTIVATE  = 0x08000000   # 不抢焦点
WS_EX_TOOLWINDOW  = 0x00000080   # 不进 Alt+Tab

user32 = ctypes.windll.user32
hwnd = user32.GetParent(root.winfo_id()) or root.winfo_id()  # overrideredirect 下父窗可能为 0
style = user32.GetWindowLongPtrW(hwnd, GWL_EXSTYLE)
user32.SetWindowLongPtrW(hwnd, GWL_EXSTYLE, style | WS_EX_LAYERED | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW)
user32.SetWindowPos(wintypes.HWND(hwnd), wintypes.HWND(-1), 0, 0, 0, 0,
                    0x0001 | 0x0002 | 0x0040)  # HWND_TOPMOST | NOSIZE | NOMOVE | SHOWWINDOW
```

- `SetWindowLongPtrW` 改完必须 `SetWindowPos` 才生效（样式有缓存）。
- 64 位下 `HWND_TOPMOST` 要传 `wintypes.HWND(-1)`，直接传 `-1` 会被截成 32 位；`ctypes` 调用建议显式设 `argtypes/restype`（HWND 是指针宽度）。
- `WS_EX_TRANSPARENT` 是点击穿透：窗口不再吃鼠标，代价是窗上的「重新识别」「✕」也点不到。建议做成两种模式（只读模式穿透 / 交互模式不穿透），或只让卡片区域穿透。
- Tk 的 `-alpha` 是整窗透明度，不是逐像素；要圆角、阴影、半透明卡片就得换 PySide6（体积 +80–120MB），v1 不值得。
- 置顶：Tk `-topmost` 或 `SetWindowPos(HWND_TOPMOST)`；对管理员权限运行的窗口改样式会失败（UIPI）。

### 6.2 DPI（必须最先设）

必须在任何 UI / 截屏之前调用：

```python
ctypes.windll.user32.SetProcessDpiAwarenessContext(-4)  # PER_MONITOR_AWARE_V2
```

否则 125%/150% 缩放下 `ImageGrab` 返回的是被系统缩放的坐标，浮窗位置和截图区域都会错位。官方推荐用 manifest 声明；用 `python.exe` 跑时改不了 manifest，就在入口第一行调用。重复调用会 `ERROR_ACCESS_DENIED`，忽略即可。

多显示器：浮窗放到游戏所在那块屏，坐标用该屏的物理像素；混合 DPI 时每块屏分别算。

## 7. 打包（PyInstaller）

### 7.1 入口与现有构建

仓库现在已有可用入口：

```text
apps/overlay/run_overlay.py                    # PyInstaller 入口，调 main()
apps/overlay/voidlens_overlay/__init__.py
apps/overlay/voidlens_overlay/main.py          # 参数、DPI、线程、结果轮询
```

`main.py` 的 `enable_dpi_awareness()` 用 `shcore.SetProcessDpiAwareness(2)`（per-monitor v1），在 `Tk()` 之前调用，位置正确；想更稳可换 `SetProcessDpiAwarenessContext(-4)`（per-monitor v2，见 6.2）。

### 7.2 命令

```powershell
pyinstaller --noconfirm --windowed --onedir --name VoidLensOverlay ^
  --add-data "data/items.json;data" ^
  run_overlay.py
```

CI 现在用的是 `--onefile --console --collect-all winsdk`（能出 exe，适合先跑通）；正式发布建议改 `--onedir --windowed`：启动快、杀软误报少、日志能落文件。

- `winrt-runtime` 自带 PyInstaller hook（注册在 `pyinstaller40` entry point），会自动收集所有已安装 projection 包的 `_table.pywinrt`、hidden imports 和组件 DLL，**不需要** `--collect-all winrt`。用 `winsdk` 时它自带全部命名空间，`--collect-all winsdk` 是保险但会显著增大体积。
- 但投影表必须是磁盘上的真实文件：不要把它们塞进 zip；`onefile` 运行时解压到临时目录，能用，但启动慢 2–5 秒、更容易被杀软误报，优先 `onedir`。
- 数据文件用 `--add-data`，代码里已用 `sys._MEIPASS` 兜底读取（`index.py`）。
- **必须在没装 Python / PyWinRT 的干净 Win10/11 上验一次**，这是唯一能证明包完整的方式。

典型报错：

| 报错 | 原因 |
| --- | --- |
| `ImportError: winrt.windows.foundation could not read its projection table ... _table.pywinrt failed` | 投影表没被收集进包 |
| `AttributeError: module 'winrt.windows.foundation.collections' has no attribute '_IIterator'` | 某个命名空间包没被收集 |

体积预估：Python 3.12 + Tk + Pillow + winrt ≈ 80–120 MB（onedir）；再加 numpy + dxcam 约 +30 MB。

## 8. 验收清单（上线前逐项打勾）

- [ ] `Get-WindowsCapability -Online -Name "Language.OCR*"` 显示 zh-cn 已安装
- [ ] `OcrEngine.available_recognizer_languages` 里含 `zh-Hans`
- [ ] 删掉中文语言包后启动，UI 给明确安装指引，且不静默用英文引擎出乱码
- [ ] 125% / 150% 缩放下，截图区域与浮窗位置对齐
- [ ] 无边框全屏与窗口化都能截到四张卡；独占全屏时给出提示
- [ ] 热键被占用时弹提示并允许改键；`F12` 不崩
- [ ] 四卡 OCR 单次 ≤500 ms（i5 级 CPU）
- [ ] 打包产物在干净机器上能启动、能识别、能查价
- [ ] 任务管理器里没有注入/挂钩行为；退出后热键注销

## 9. 限制与坑

1. **独占全屏**：置顶窗口不显示，GDI 截屏可能全黑。必须让用户用「窗口化」或「无边框全屏」；这是 AF 同类工具都绕不开的限制。
2. **HDR**：开启后截屏颜色/亮度变化，灰度化与阈值要重调；建议检测到 HDR 时提示关掉。
3. **分辨率与 UI 缩放**：奖励卡位置随分辨率、宽高比、游戏内 UI 缩放变化；固定比例裁切只能兜底，正式版要按 WFInfo 思路做自动拟合 + 手动拖框校准。
4. **OCR 语言包**：Windows 默认只装显示语言的 OCR；英文系统上中文包要管理员装，离线机器要 FOD ISO。
5. **不能自定义词典**：Windows OCR 不支持热词/自定义词表，只能靠候选集 + 编辑距离 + 拼音纠错（`match.py` 已实现），所以「未识别」比「猜错」好。
6. **字体与背景**：游戏字体发光、描边、半透明底会拉低识别率；裁剪、放大、灰度、对比度这几步不能省。
7. **性能**：单帧四卡 OCR 约 150–400 ms（CPU），只能事件触发，不能逐帧轮询；`EE.log` 监听本身要轻（tail + 0.4 s poll）。
8. **日志延迟**：`EE.log` 有写缓冲，奖励界面可能已经出现但日志还没落盘；热键必须保留为兜底，自动触发失败不能卡 UI。
9. **多显示器混合 DPI**：坐标必须按物理像素算，别用逻辑像素。
10. **全屏优化**：Windows 的「全屏优化」可能盖住置顶窗，可在 exe 属性里禁用。
11. **杀软误报**：PyInstaller onefile + 全局热键 + 截屏，是误报高发组合；`onedir` + 代码签名能缓解。
12. **合规红线**：只读屏幕像素、只置顶窗口、只注册热键；不注入、不改文件、不模拟输入、不做自动点击/宏/挂机。DE 第三方软件政策明确「自担风险、不提供白名单」，产品文案要写清。

## 10. 对现有实现的 6 处改动建议

1. **P1 · DPI**：`main.py` 已设 per-monitor v1，够用；混合 DPI / 多屏时建议升 `SetProcessDpiAwarenessContext(-4)`（v2），并保留 `shcore` 兜底。
2. **P1 · winsdk**：3.12 能跑先不动，但 README 要写「Python 不升 3.13」；未来迁 PyWinRT（import 改 `winrt.windows.*`，requirements 换拆分包）。
3. **P1 · OCR 回退**：`ocr.py` 现在找不到 zh-Hans 会回退 `zh-Hant` → `en-US`。英文引擎读中文奖励名会输出乱码且不报错，用户只会觉得「识别不准」。建议：中文包缺失时直接 `OcrUnavailable("no-language")`，走安装指引；或至少在 UI 上红色标明「当前英文引擎，中文识别不可用」。
4. **P1 · 热键失败**：`HotkeyListener.start()` 抛 `RuntimeError`，`main()` 只捕获 `OcrUnavailable`，结果用户看到的是控制台 traceback 而不是提示。建议 catch 后弹窗说明「热键被占用」并提示用 `--hotkey` 换一个。
5. **P1 · 打包**：CI 的 `--onefile --console` 适合跑通；发布改 `--onedir --windowed`，并补一个「干净机器」job。
6. **P2 · 多显示器**：`ImageGrab.grab()` 默认只抓主屏（README 已注明）；正式版按游戏所在显示器抓，并给奖励区拖框校准。

## 参考

- [OcrEngine 类（Windows.Media.Ocr）](https://learn.microsoft.com/en-us/uwp/api/windows.media.ocr.ocrengine)
- [OcrEngine.TryCreateFromLanguage](https://learn.microsoft.com/en-us/uwp/api/windows.media.ocr.ocrengine.trycreatefromlanguage)
- [RegisterHotKey](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-registerhotkey)
- [扩展窗口样式（WS_EX_*）](https://learn.microsoft.com/en-us/windows/win32/winmsg/extended-window-styles)
- [SetProcessDpiAwarenessContext](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setprocessdpiawarenesscontext)
- [Windows 可选功能 / 语言包（FOD）](https://learn.microsoft.com/en-us/windows/deployment/update/optional-content)
- [PyWinRT：安装](https://pywinrt.readthedocs.io/en/latest/installing/)
- [PyWinRT：线程与 apartment](https://pywinrt.readthedocs.io/en/latest/threads/)
- [PyWinRT：冻结应用（PyInstaller）](https://pywinrt.readthedocs.io/en/latest/freezing/)
- [winrt-runtime（PyPI）](https://pypi.org/project/winrt-runtime/)
- [dxcam（PyPI）](https://pypi.org/project/dxcam/)
