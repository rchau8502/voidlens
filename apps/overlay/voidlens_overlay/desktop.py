"""VoidLens 桌面壳：用系统 WebView 装网页 + 托盘 + 热键，不额外塞一个浏览器。

这是「最优解」里的统一入口：前端复用 voidlens.vercel.app（或本地 dev server），
OCR / 只读内存那些 Windows 专属能力留在原来的浮窗里，需要时从托盘打开。

用法：
    python -m voidlens_overlay                 打开桌面窗口（默认线上站）
    python -m voidlens_overlay --local         指向 http://localhost:3000
    python -m voidlens_overlay --url <url>     指定任意地址
    python -m voidlens_overlay --panel         启动即打开速查面板
    python -m voidlens_overlay --no-tray       不建托盘（调试用）

热键：Ctrl/Cmd+Alt+V 呼出速查面板，Ctrl/Cmd+Alt+M 显示主窗口。
安全边界：本模块只开窗口，不读游戏内存、不注入、不模拟输入。
"""

from __future__ import annotations

import argparse
import os
import sys
import threading
from urllib.parse import urlparse

DEFAULT_URL = "https://voidlens.vercel.app"
LOCAL_URL = "http://localhost:3000"
ENV_URL = "VOIDLENS_URL"
PANEL_SIZE = (420, 660)
MAIN_SIZE = (1280, 860)
HOTKEY_PANEL = "ctrl+alt+v"
HOTKEY_MAIN = "ctrl+alt+m"


def resolve_url(*, explicit: str | None = None, local: bool = False, env: dict[str, str] | None = None) -> str:
    """决定要加载哪个地址：显式参数 > 环境变量 > --local > 线上站。

    只接受 http/https，其它协议直接报错——避免被 VOIDLENS_URL 指到 file:// 之类的本地路径。
    """
    env = os.environ if env is None else env
    candidate = explicit or env.get(ENV_URL) or (LOCAL_URL if local else DEFAULT_URL)
    parsed = urlparse(candidate)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError(f"不支持的地址：{candidate}（只允许 http/https）")
    return candidate.rstrip("/")


def panel_url(url: str) -> str:
    """面板用同一个页面，带 ?panel=1（前端会据此收紧留白）。"""
    separator = "&" if "?" in url else "?"
    return f"{url}{separator}panel=1"


def _require_webview():
    try:
        import webview  # noqa: PLC0415 - 可选依赖，只有桌面模式才需要
    except ModuleNotFoundError:
        print(
            "缺少 pywebview。安装：pip install -r requirements-desktop.txt",
            file=sys.stderr,
        )
        raise SystemExit(3) from None
    return webview


class DesktopShell:
    """主窗口 + 速查面板 + 可选托盘/热键。所有回调都在 UI 线程里排队执行。"""

    def __init__(self, url: str, *, start_with_panel: bool = False, tray: bool = True):
        self.url = url
        self.start_with_panel = start_with_panel
        self.tray_enabled = tray
        self.main_window = None
        self.panel_window = None
        self.panel_visible = False
        self._tray_icon = None
        self._hotkeys = None
        self._lock = threading.Lock()

    # ---- 窗口 -----------------------------------------------------
    def _build_windows(self, webview):
        self.main_window = webview.create_window(
            "VoidLens · 虚空透镜",
            self.url,
            width=MAIN_SIZE[0],
            height=MAIN_SIZE[1],
            min_size=(960, 640),
        )
        self.panel_window = webview.create_window(
            "VoidLens 速查",
            panel_url(self.url),
            width=PANEL_SIZE[0],
            height=PANEL_SIZE[1],
            frameless=True,
            on_top=True,
            hidden=not self.start_with_panel,
        )
        self.panel_visible = self.start_with_panel

    def show_main(self) -> None:
        if self.main_window is not None:
            self.main_window.show()
            self.main_window.restore() if hasattr(self.main_window, "restore") else None

    def toggle_panel(self) -> None:
        with self._lock:
            if self.panel_window is None:
                return
            if self.panel_visible:
                self.panel_window.hide()
            else:
                self.panel_window.show()
            self.panel_visible = not self.panel_visible

    # ---- 托盘 -----------------------------------------------------
    def _build_tray(self) -> None:
        """托盘只在 Windows 上开（pystray 的 run_detached 在 macOS 上不可靠）。"""
        if not self.tray_enabled or sys.platform != "win32":
            return
        try:
            import pystray  # noqa: PLC0415
            from PIL import Image, ImageDraw  # noqa: PLC0415
        except ModuleNotFoundError:
            return
        image = Image.new("RGBA", (64, 64), (10, 12, 16, 255))
        draw = ImageDraw.Draw(image)
        draw.ellipse((14, 14, 50, 50), outline=(94, 234, 212, 255), width=4)
        draw.ellipse((28, 28, 36, 36), fill=(245, 199, 107, 255))
        menu = pystray.Menu(
            pystray.MenuItem("打开主窗口", lambda: self.show_main(), default=True),
            pystray.MenuItem("速查面板", lambda: self.toggle_panel()),
            pystray.MenuItem("退出", lambda icon, item: icon.stop()),
        )
        self._tray_icon = pystray.Icon("voidlens", image, "VoidLens · 虚空透镜", menu)
        try:
            self._tray_icon.run_detached()
        except Exception:  # noqa: BLE001 - 托盘失败不影响主窗口
            self._tray_icon = None

    # ---- 热键 -----------------------------------------------------
    def _build_hotkeys(self) -> None:
        try:
            from pynput import keyboard  # noqa: PLC0415
        except ModuleNotFoundError:
            return
        mapping = {
            f"<ctrl>+<alt>+v": self.toggle_panel,
            f"<ctrl>+<alt>+m": self.show_main,
        }
        try:
            self._hotkeys = keyboard.GlobalHotKeys(mapping)
            self._hotkeys.daemon = True
            self._hotkeys.start()
        except Exception:  # noqa: BLE001 - macOS 未授权辅助功能时会失败
            self._hotkeys = None

    def run(self) -> int:
        webview = _require_webview()
        self._build_windows(webview)
        self._build_tray()
        self._build_hotkeys()
        webview.start(debug=os.environ.get("VOIDLENS_DEBUG") == "1")
        if self._hotkeys is not None:
            try:
                self._hotkeys.stop()
            except Exception:  # noqa: BLE001
                pass
        return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m voidlens_overlay", add_help=True)
    parser.add_argument("--url", help="要加载的地址（默认线上站）")
    parser.add_argument("--local", action="store_true", help="使用本机 dev server（:3000）")
    parser.add_argument("--panel", action="store_true", help="启动即打开速查面板")
    parser.add_argument("--no-tray", action="store_true", help="不建托盘")
    parser.add_argument("--overlay", action="store_true", help="改为启动原生悬浮窗（OCR 模式）")
    args = parser.parse_args(argv)

    if args.overlay:
        from .main import main as overlay_main

        return overlay_main([])

    url = resolve_url(explicit=args.url, local=args.local)
    return DesktopShell(url, start_with_panel=args.panel, tray=not args.no_tray).run()


if __name__ == "__main__":
    raise SystemExit(main())
