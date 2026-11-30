"""Windows 10/11 自带 OCR（Windows.Media.Ocr）。

零安装、离线、无需模型文件；中文识别依赖系统里装有中文 OCR 语言包
（设置 → 时间和语言 → 语言 → 中文(简体) → 可选功能/语言功能里安装「光学字符识别」）。
找不到中文引擎时回退英文，并在界面上明确提示。
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass

from PIL import Image

PREFERRED_LANGUAGES = ("zh-Hans", "zh-Hant")


class OcrUnavailable(RuntimeError):
    pass


@dataclass(frozen=True)
class OcrLine:
    text: str
    x: float
    y: float
    width: float
    height: float


@dataclass(frozen=True)
class OcrResult:
    language: str | None
    lines: list[OcrLine]


def _encode_png(image: Image.Image) -> bytes:
    import io

    buffer = io.BytesIO()
    image.convert("RGB").save(buffer, format="PNG")
    return buffer.getvalue()


async def _recognize_async(image_bytes: bytes, language: str) -> tuple[str, list[OcrLine]]:
    from winsdk.windows.globalization import Language
    from winsdk.windows.graphics.imaging import BitmapAlphaMode, BitmapDecoder, BitmapPixelFormat
    from winsdk.windows.media.ocr import OcrEngine
    from winsdk.windows.storage.streams import DataWriter, InMemoryRandomAccessStream

    engine = OcrEngine.try_create_from_language(Language(language))
    if engine is None:
        raise OcrUnavailable(language)

    stream = InMemoryRandomAccessStream()
    writer = DataWriter(stream.get_output_stream_at(0))
    writer.write_bytes(image_bytes)
    await writer.store_async()
    await writer.flush_async()
    writer.detach_stream()
    stream.seek(0)

    decoder = await BitmapDecoder.create_async(stream)
    bitmap = await decoder.get_software_bitmap_async(
        BitmapPixelFormat.BGRA8, BitmapAlphaMode.PREMULTIPLIED
    )
    result = await engine.recognize_async(bitmap)
    lines = []
    for line in result.lines:
        rects = [word.bounding_rect for word in line.words]
        if rects:
            x = min(rect.x for rect in rects)
            y = min(rect.y for rect in rects)
            right = max(rect.x + rect.width for rect in rects)
            bottom = max(rect.y + rect.height for rect in rects)
            lines.append(OcrLine(line.text, x, y, right - x, bottom - y))
        else:
            lines.append(OcrLine(line.text, 0.0, 0.0, 0.0, 0.0))
    return language, lines


def recognize(image: Image.Image) -> OcrResult:
    """同步入口：worker 线程里调用。找不到任何引擎时抛 OcrUnavailable。"""
    try:
        import winsdk.windows.media.ocr  # noqa: F401
    except ImportError as exc:  # pragma: no cover - 非 Windows
        raise OcrUnavailable("winsdk") from exc

    image_bytes = _encode_png(image)
    last_error: Exception | None = None
    for language in PREFERRED_LANGUAGES:
        try:
            used, lines = asyncio.run(_recognize_async(image_bytes, language))
        except OcrUnavailable as exc:
            last_error = exc
            continue
        return OcrResult(language=used, lines=lines)
    raise OcrUnavailable("no-language") from last_error


def installed_language_tags() -> list[str]:
    """系统可用的 OCR 语言标签；非 Windows 或 WinRT 不可用时返回空列表。"""
    try:
        from winsdk.windows.media.ocr import OcrEngine
    except ImportError:  # pragma: no cover - 非 Windows
        return []
    try:
        return [str(language.language_tag) for language in OcrEngine.available_recognizer_languages]
    except Exception:  # pragma: no cover - WinRT 初始化失败
        return []


def chinese_engine_present(tags: list[str]) -> bool:
    """判断语言列表里有没有中文 OCR 引擎（zh-Hans / zh-Hant / zh-CN 都算）。"""
    for tag in tags:
        normalized = tag.lower().replace("_", "-")
        if normalized.startswith("zh"):
            return True
    return False


def ocr_language_hint() -> str:
    return (
        "没有可用的 OCR 引擎。Windows 10/11 请安装中文语言包："
        "设置 → 时间和语言 → 语言 → 中文(简体) → 语言选项 → 安装「光学字符识别」。"
    )


def ocr_chinese_missing_hint() -> str:
    return (
        "系统里有 OCR 引擎，但缺中文包，读中文会出乱码。请安装："
        "设置 → 时间和语言 → 语言 → 中文(简体) → 语言选项 → 安装「光学字符识别」，然后重启本程序。"
    )
