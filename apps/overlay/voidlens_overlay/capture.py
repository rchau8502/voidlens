"""屏幕抓取：整屏 / 指定区域，按比例裁出奖励区。

只读屏幕像素，不注入、不模拟点击。游戏请用「窗口化」或「无边框全屏」，
独占全屏（exclusive fullscreen）下 GDI 抓屏拿不到画面。
"""

from __future__ import annotations

import ctypes
import sys
from dataclasses import dataclass

from PIL import Image, ImageGrab


@dataclass(frozen=True)
class Region:
    """屏幕区域，单位是物理像素。x/y 为左上角。"""

    x: int
    y: int
    width: int
    height: int

    @property
    def box(self) -> tuple[int, int, int, int]:
        return (self.x, self.y, self.x + self.width, self.y + self.height)


# 奖励卡在屏幕中央偏下：横向 10%–90%，纵向 25%–80%。留足余量给不同分辨率。
REWARD_BAND = (0.10, 0.25, 0.90, 0.80)


class _Point(ctypes.Structure):
    _fields_ = [("x", ctypes.c_long), ("y", ctypes.c_long)]


class _Rect(ctypes.Structure):
    _fields_ = [("left", ctypes.c_long), ("top", ctypes.c_long), ("right", ctypes.c_long), ("bottom", ctypes.c_long)]


class _MonitorInfo(ctypes.Structure):
    _fields_ = [("cbSize", ctypes.c_ulong), ("rcMonitor", _Rect), ("rcWork", _Rect), ("dwFlags", ctypes.c_ulong)]


def monitor_region() -> Region | None:
    """鼠标所在显示器的物理像素区域；非 Windows 返回 None（按整屏抓）。"""
    if sys.platform != "win32":
        return None
    try:
        point = _Point()
        ctypes.windll.user32.GetCursorPos(ctypes.byref(point))
        monitor = ctypes.windll.user32.MonitorFromPoint(point, 2)  # MONITOR_DEFAULTTONEAREST
        info = _MonitorInfo()
        info.cbSize = ctypes.sizeof(_MonitorInfo)
        if not ctypes.windll.user32.GetMonitorInfoW(monitor, ctypes.byref(info)):
            return None
        rect = info.rcMonitor
        return Region(rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top)
    except Exception:  # noqa: BLE001 - 取不到就退回整屏
        return None


def grab(region: Region | None = None) -> Image.Image:
    if region is None:
        region = monitor_region()
    return ImageGrab.grab(bbox=region.box if region else None)


def crop_reward_band(image: Image.Image, band: tuple[float, float, float, float] = REWARD_BAND) -> Image.Image:
    width, height = image.size
    left, top, right, bottom = band
    box = (int(width * left), int(height * top), int(width * right), int(height * bottom))
    return image.crop(box)


def upscale_for_ocr(image: Image.Image, min_height: int = 480) -> Image.Image:
    """小截图放大到 OCR 更稳的尺寸，最多放大 3 倍。"""
    if image.height >= min_height:
        return image
    scale = min(3.0, min_height / max(1, image.height))
    return image.resize((int(image.width * scale), int(image.height * scale)), Image.LANCZOS)
