"""`python -m voidlens_overlay` 的统一入口。

不带参数 → 桌面壳（系统 WebView 装网页）；
带 --overlay → 原生 OCR 悬浮窗（等价于原来的 run_overlay.py）。
"""

from __future__ import annotations

import sys

OVERLAY_FLAGS = {
    "--auto",
    "--debug",
    "--account",
    "--account-local",
    "--account-probe",
    "--accept-risk",
    "--revoke-consent",
    "--disable-memory-read",
    "--enable-memory-read",
    "--memory-status",
    "--hotkey",
    "--items",
    "--log-path",
    "--no-prices",
}


def route(argv: list[str]) -> str:
    """判断这次该起哪个入口：只认显式浮窗参数，避免误判。"""
    if "--overlay" in argv:
        return "overlay"
    return "overlay" if any(flag in OVERLAY_FLAGS for flag in argv) else "desktop"


def main(argv: list[str] | None = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    if route(argv) == "overlay":
        argv = [flag for flag in argv if flag != "--overlay"]
        from .main import main as overlay_main

        return overlay_main(argv)

    from .desktop import main as desktop_main

    return desktop_main(argv)


if __name__ == "__main__":
    raise SystemExit(main())
