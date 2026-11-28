"""屏幕抓取：整屏 / 指定区域，按比例裁出奖励区。

只读屏幕像素，不注入、不模拟点击。游戏请用「窗口化」或「无边框全屏」，
独占全屏（exclusive fullscreen）下 GDI 抓屏拿不到画面。
"""

from __future__ import annotations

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


def grab(region: Region | None = None) -> Image.Image:
    if region is None:
        return ImageGrab.grab()
    return ImageGrab.grab(bbox=region.box)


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
